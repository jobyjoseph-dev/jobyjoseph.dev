---
title: "No more long-lived keys: deploying to GCP and Azure from GitHub Actions"
description: "How to replace stored cloud credentials in CI with short-lived tokens, using workload identity federation on GCP and Azure."
date: 2026-12-07
tags: ["gcp", "azure", "github-actions", "security", "platform-engineering"]
---

Somewhere in most organisations there is a cloud key sitting in a CI secret. It was created for a pipeline years ago, it has more permissions than anyone remembers granting, and nobody is quite sure who would notice if it leaked.

The good news is that you can get rid of it. Both GCP and Azure can trust GitHub Actions directly, so the pipeline proves who it is and receives a token that expires on its own. There is nothing stored to steal and nothing to rotate. It has become my default whenever a pipeline needs to reach GCP or Azure, and the more I've used it, the more I've found that the setup is easy but the details are unforgiving.

In this post I'll cover how the idea works, how to set it up on each cloud, where the two differ, and the hardening steps that people skip.

## The problem with stored keys

A stored key is a standing risk. It works from anywhere, it works at any time, and it works until someone revokes it. Rotation helps, but it adds operational work and still leaves a window in which a leaked key is valid.

What you actually want is for access to be tied to *who is asking* (this repository, this branch, this environment) and to expire within minutes or hours.

## The idea in plain English

This works through OpenID Connect (OIDC), and the flow is the same on both clouds:

1. A GitHub Actions job asks GitHub for a signed identity token. The token says which repository, branch and environment the job is running for.
2. The job presents that token to the cloud.
3. The cloud checks the signature and your trust rules, and if they match, exchanges the token for a short-lived access token.
4. The job uses that access token to deploy. Nothing is stored anywhere.

![A four-step flow: the job asks GitHub for a signed identity token, presents it to GCP or Azure, the cloud checks its trust rules, and the job deploys with a short-lived access token. No keys are stored in CI secrets.](/images/no-more-long-lived-keys.svg)

For this to work, the workflow needs permission to request the identity token:

```yaml
permissions:
  contents: read
  id-token: write
```

Forgetting `id-token: write` is the most common reason a first attempt fails.

## On GCP: workload identity federation

On Google Cloud, you create a **workload identity pool** and add a **provider** that trusts GitHub. All names below are invented for illustration.

```bash
gcloud iam workload-identity-pools create "github-pool" \
  --project="PROJECT_ID" --location="global" \
  --display-name="GitHub Actions"

gcloud iam workload-identity-pools providers create-oidc "github-provider" \
  --project="PROJECT_ID" --location="global" \
  --workload-identity-pool="github-pool" \
  --issuer-uri="https://token.actions.githubusercontent.com" \
  --attribute-mapping="google.subject=assertion.sub,attribute.repository_id=assertion.repository_id,attribute.repository_owner_id=assertion.repository_owner_id" \
  --attribute-condition="assertion.repository_owner_id == 'OWNER_ID'"
```

Two details matter here:

- **The attribute condition is not optional.** GitHub uses one issuer for every organisation, so without a condition, tokens from other organisations could be accepted. Google's documentation treats the condition as mandatory.
- **Prefer numeric IDs to names.** Names can be deleted and then reclaimed by someone else, which opens the door to impersonation. The numeric repository and owner IDs can't be reused. You can find them in the GitHub API response for your repository.

Then decide how the pipeline gets permissions. Google's recommended first choice is **direct resource access**: grant roles straight to the federated identity, and leave the service account out. Some Google Cloud products don't support federated identities yet. For those, use **service account impersonation**:

```bash
gcloud iam service-accounts add-iam-policy-binding \
  "deployer@PROJECT_ID.iam.gserviceaccount.com" \
  --project="PROJECT_ID" \
  --role="roles/iam.workloadIdentityUser" \
  --member="principalSet://iam.googleapis.com/projects/PROJECT_NUMBER/locations/global/workloadIdentityPools/github-pool/attribute.repository_id/REPOSITORY_ID"
```

Note that the member string uses the project *number*, not the project ID. In the workflow:

```yaml
- uses: google-github-actions/auth@7c6bc770dae815cd3e89ee6cdf493a5fab2cc093 # v3
  with:
    workload_identity_provider: projects/PROJECT_NUMBER/locations/global/workloadIdentityPools/github-pool/providers/github-provider
    service_account: deployer@PROJECT_ID.iam.gserviceaccount.com
```

Leave out `service_account` if you're using direct resource access.

## On Azure: federated credentials

On Azure, the trust is configured on an identity: an app registration, or a user-assigned managed identity. You add a **federated identity credential** that says which GitHub token to trust:

```json
{
  "name": "github-production",
  "issuer": "https://token.actions.githubusercontent.com",
  "subject": "repo:example-org/example-repo:environment:production",
  "audiences": ["api://AzureADTokenExchange"]
}
```

Then give that identity an Azure RBAC role at the narrowest sensible scope, such as a resource group rather than a whole subscription. In the workflow:

```yaml
- uses: azure/login@a641126d1b8aa4d1fa005f4f92df94a3a4c4c906 # v3.1.0
  with:
    client-id: ${{ vars.AZURE_CLIENT_ID }}
    tenant-id: ${{ vars.AZURE_TENANT_ID }}
    subscription-id: ${{ vars.AZURE_SUBSCRIPTION_ID }}
```

No secret appears anywhere. The client, tenant and subscription IDs identify things, but they don't grant access, so they can live in repository variables.

The **subject** is what ties the credential to a specific context, and its format depends on how the job runs:

| The job runs... | Subject format |
| --- | --- |
| Against an environment | `repo:ORG/REPO:environment:NAME` |
| On a branch or tag | `repo:ORG/REPO:ref:refs/heads/BRANCH` |
| For a pull request | `repo:ORG/REPO:pull-request` |

## How the two compare

| | GCP | Azure |
| --- | --- | --- |
| Where trust is defined | A pool and provider in the project | A federated credential on an identity |
| How scope is expressed | Attribute mapping and a condition expression | An exact match on the subject claim |
| How permissions are granted | IAM roles, directly or via a service account | Azure RBAC role assignments |
| The easy way to go wrong | Missing or over-broad condition | A subject that doesn't match exactly |
| Worth knowing | Some products need service account impersonation | A limit of 20 credentials per identity, and no wildcards |

GCP gives you more flexibility in expressing who may get in. Azure is simpler but stricter: because the subject must match exactly, you typically end up with one credential per environment or branch.

## Lock it down: the part people skip

Moving to short-lived tokens is a big step forward, but only if the trust rules are tight.

**1. Split plan from apply.** Give pull request jobs a read-only identity so they can run a plan. Allow write permissions only for an identity that is tied to a protected environment with required reviewers. Otherwise anyone who can open a pull request can potentially change infrastructure.

**2. Scope trust as narrowly as you can.** Restrict to a specific repository, and to a specific branch or environment. On GCP, a condition on the repository owner alone is the minimum, not the goal.

**3. Use least privilege.** A pipeline with Owner or Contributor across a subscription or project turns a small mistake into a large incident. Grant what the deployment actually needs.

**4. Pin your actions.** Reference third-party actions by commit SHA rather than a version tag, since the action runs with your pipeline's access. The snippets above are pinned this way, with the version in a comment, but check for newer releases before you copy them.

**5. Don't forget your state backend.** If you use Terraform or Pulumi, the pipeline identity also needs access to the state bucket or storage account, and state often contains sensitive values. Treat that access with the same care.

## Common mistakes

- **Missing `id-token: write`.** The job can't request a token at all.
- **A subject that doesn't match exactly.** On Azure, an incorrect subject is accepted when you create the credential, and the failure only shows up when the pipeline tries to log in. Check capitalisation and the environment name.
- **Testing too soon.** Changes on both clouds can take a few minutes to propagate, so a first attempt may fail even when the configuration is right.
- **A renamed repository.** The subject changes with the name, so trust breaks. That's annoying, but it's also a reminder that the trust is tied to identity.
- **Mixing up the project number and project ID** on GCP, in the principal member string.

## What this means for Terraform and Pulumi

The same approach works for infrastructure as code. Once the login step has run, current versions of the major Terraform and Pulumi providers for both clouds can pick up the federated identity from the environment, so your code doesn't need to change. For example, the azurerm Terraform provider can authenticate with OIDC, the Google provider reads the credentials that the authentication step configures, and Pulumi's providers for both clouds support the same approach. Check each provider's documentation for the exact settings, since they differ by provider and version.

## A short checklist

- [ ] The workflow has `id-token: write`
- [ ] The GCP provider has an attribute condition, ideally based on numeric IDs
- [ ] The Azure subject matches your environment or branch exactly
- [ ] Plan and apply use separate identities, and apply requires approval
- [ ] Roles are scoped to the smallest resource that works
- [ ] Third-party actions are pinned to a commit SHA
- [ ] No cloud keys remain in CI secrets, and the old ones are revoked

## Why this matters beyond CI

Identity is the foundation of any platform, and it matters even more for AI platforms, where pipelines, agents and services all need access to powerful resources. Getting the habit right at the CI layer, where credentials are short-lived and scoped to who is asking, is a good first step towards getting it right everywhere else.

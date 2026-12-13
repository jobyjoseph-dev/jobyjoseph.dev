---
title: "How an AI agent connects to a GKE cluster"
description: "Reach the cluster through a tool server with a narrow Google Cloud identity, never a kubeconfig the agent holds. Reads go through the tool server; changes go through Git."
date: 2026-12-13
tags: ["ai", "gke", "gcp", "mcp", "security"]
---

If you let an AI agent near a GKE cluster, don't hand it a kubeconfig. Put a tool server in between, give that server a narrow Google Cloud identity, and let the agent read through it. Anything that changes the cluster goes through Git.

I wrote the same thing for Azure in the [AKS post](/blog/how-an-ai-agent-connects-to-aks/). The shape is identical, only the identity, network and policy pieces differ.

## Don't give the agent the keys

An agent's reasoning is probabilistic, so its permissions shouldn't be. Give it a tool interface instead of credentials.

- No kubeconfig or downloaded service account key on the agent's host, or pasted into its prompt.
- No long-lived secrets. Use short-lived tokens issued to a workload identity.
- Limits are enforced by IAM and Kubernetes RBAC, not by the agent's instructions.

Google's guidance points the same way. Workload Identity Federation for GKE lets you [use IAM policies to give Kubernetes workloads access to Google Cloud APIs](https://docs.cloud.google.com/kubernetes-engine/docs/concepts/workload-identity) without service account key files. Anything the tool server's identity can do, every caller of its tools can do. So that identity's scope is effectively your security boundary.

## The connection path

The agent has two routes to the cluster. The read path runs through a tool server that authenticates with a workload identity. The change path runs through a pull request and your normal pipeline.

![Two lanes from agent to GKE: reads go through the tool server using a workload identity, changes go through a pull request and pipeline. Both end at the cluster, where IAM, Kubernetes RBAC and admission policy decide.](/images/ai-agent-gke-connection.png)

Both paths end at the same cluster, where IAM, Kubernetes RBAC and admission policy have the final say.

## Identity and permissions

Google offers a [remote GKE MCP server](https://docs.cloud.google.com/kubernetes-engine/docs/how-to/use-gke-mcp) that runs on Google's infrastructure and is enabled per project with `gcloud beta services mcp enable container.googleapis.com`. Google recommends enabling MCP servers only for the services your application needs. Callers authenticate through IAM, and the Kubernetes Engine Cluster Viewer role (`roles/container.clusterViewer`) gives read-only access.

The [server's reference](https://docs.cloud.google.com/kubernetes-engine/docs/reference/mcp) splits its tools across three endpoints by risk:

| Endpoint | What it exposes |
| --- | --- |
| `/mcp/read-only` | List and get for clusters, operations, node pools and Kubernetes resources |
| `/mcp` | Read and mutating tools, excluding deletes |
| `/mcp/delete-tools` | Deleting clusters and node pools |

Point diagnostic agents at the read-only endpoint. The how-to page talks about read access, but the reference also lists mutating tools, so check which endpoint your agent is really hitting.

If you host your own tool server, run it as a Kubernetes workload and give it a federated identity. With [Workload Identity Federation for GKE](https://docs.cloud.google.com/kubernetes-engine/docs/concepts/workload-identity), you create an IAM allow policy that grants a role to a principal matching the workload's identity. Keep two identities: a read-only one for diagnostics, and a separate, narrowly scoped one for any write path, with human approval in front of it. Inside the cluster, use Kubernetes RBAC to limit namespaces and resource types.

## Network placement

Make the control plane private. GKE can [expose it on the internal endpoint only](https://docs.cloud.google.com/kubernetes-engine/docs/authorized-networks), so internet clients cannot connect and access comes from your cluster's VPC network. If you keep IP-based endpoints, use authorized networks: [without them, the control plane is reachable from any external IP address](https://docs.cloud.google.com/kubernetes-engine/docs/how-to/private-clusters). GKE also offers a [DNS-based endpoint](https://docs.cloud.google.com/kubernetes-engine/docs/how-to/private-clusters) for control plane access.

Agents should reach only the tool server, over authenticated HTTPS, and never the control plane directly. If you host your own tool server on GKE, Google's guide to [deploying a remote MCP server on GKE](https://cloud.google.com/blog/topics/developers-practitioners/build-and-deploy-a-remote-mcp-server-to-gke-in-30-minutes) uses the Gateway API with a managed SSL certificate, and notes that a central server gives teams one shared point of access.

I haven't confirmed how Google's remote MCP server reaches a cluster with a private-only control plane. Try it on a non-production cluster before you rely on it.

## Reads through the tool server, writes through Git

Diagnostics are fine to automate. Changes aren't. If the agent wants to change something, it opens a pull request against the repository that defines the cluster: Config Sync or Argo CD manifests for workloads, Terraform or Pulumi for cluster-level resources.

Your usual review, policy checks and pipeline run from there. The pull request doubles as the approval, the audit record and the rollback. A human still signs off for production, and if you allow direct writes at all, keep them to sandbox clusters.

## Guardrails and audit

The agent will get something wrong eventually, so the cluster needs to be able to say no.

- **Admission control.** A policy engine such as Policy Controller or OPA Gatekeeper rejects non-compliant objects, whoever or whatever submitted them.
- **Data Access audit logs.** GKE's [Admin Activity logs can't be disabled, but Data Access logs must be explicitly enabled](https://docs.cloud.google.com/kubernetes-engine/docs/how-to/audit-logging). Reads such as [listing Pods or reading Pod logs fall under the Data Access categories](https://docs.cloud.google.com/kubernetes-engine/docs/concepts/audit-policy), so a read-only agent leaves no trail until you turn them on.
- **A fast off switch.** Removing the identity's IAM role bindings cuts access immediately. Try it once before you need it.
- **Small blast radius.** Start on a non-production cluster, read-only, and widen access once you've seen it behave.

## Checklist before you connect an agent

- [ ] The agent holds no kubeconfig, service account key or long-lived secret.
- [ ] The tool server runs with a federated workload identity, or as Google's remote server with IAM roles.
- [ ] A read-only identity exists, pointed at the read-only endpoint.
- [ ] The control plane uses the internal endpoint, or authorized networks at minimum.
- [ ] Every change goes through a pull request and your normal pipeline.
- [ ] Admission policy, Data Access audit logs and an off switch are in place and tested.

## Sources

- [Use the GKE remote MCP server (Google Cloud)](https://docs.cloud.google.com/kubernetes-engine/docs/how-to/use-gke-mcp)
- [MCP reference: container.googleapis.com (Google Cloud)](https://docs.cloud.google.com/kubernetes-engine/docs/reference/mcp)
- [About Workload Identity Federation for GKE (Google Cloud)](https://docs.cloud.google.com/kubernetes-engine/docs/concepts/workload-identity)
- [About network isolation in GKE (Google Cloud)](https://docs.cloud.google.com/kubernetes-engine/docs/authorized-networks)
- [Customize your network isolation in GKE (Google Cloud)](https://docs.cloud.google.com/kubernetes-engine/docs/how-to/private-clusters)
- [Build and deploy a remote MCP server to GKE (Google Cloud blog)](https://cloud.google.com/blog/topics/developers-practitioners/build-and-deploy-a-remote-mcp-server-to-gke-in-30-minutes)
- [GKE audit logging information (Google Cloud)](https://docs.cloud.google.com/kubernetes-engine/docs/how-to/audit-logging)
- [GKE audit policy (Google Cloud)](https://docs.cloud.google.com/kubernetes-engine/docs/concepts/audit-policy)

---
title: "How an AI agent connects to a GKE cluster"
description: "Reach the cluster through a tool server with a narrow Google Cloud identity, never a kubeconfig the agent holds. Reads go through the tool server; changes go through Git."
date: 2026-12-13
tags: ["ai", "gke", "gcp", "mcp", "security"]
---

An AI agent should reach a GKE cluster through a tool server, using a narrow Google Cloud identity, and never through a kubeconfig it holds itself. Reads go through the tool server. Changes go through Git.

This is the GCP counterpart to the [AKS pattern](/blog/how-an-ai-agent-connects-to-aks/): the same shape, with Google Cloud's identity, network and policy controls in each role. It covers the connection path, the identity, the network and the guardrails.

## Agents should never hold the keys

An agent's reasoning is probabilistic, so its permissions must not be. Give it a tool interface, not credentials.

- No kubeconfig, and no downloaded service account key file, on the agent's host or in its prompt.
- No long-lived secrets. Use short-lived tokens issued to a workload identity.
- Limits are enforced by IAM and Kubernetes RBAC, not by the agent's instructions.

Google's guidance points the same way. Workload Identity Federation for GKE lets you [use IAM policies to give Kubernetes workloads access to Google Cloud APIs](https://docs.cloud.google.com/kubernetes-engine/docs/concepts/workload-identity) without service account key files. Whatever the tool server's identity can do, every caller of its tools can do, so that identity's scope is your security boundary.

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

Point diagnostic agents at the read-only endpoint. The how-to page describes the server as read access while the reference also lists mutating tools, so confirm which endpoint an agent actually uses.

If you host your own tool server, run it as a Kubernetes workload and give it a federated identity. With [Workload Identity Federation for GKE](https://docs.cloud.google.com/kubernetes-engine/docs/concepts/workload-identity), you create an IAM allow policy that grants a role to a principal matching the workload's identity. Keep two identities: a read-only one for diagnostics, and a separate, narrowly scoped one for any write path, with human approval in front of it. Inside the cluster, use Kubernetes RBAC to limit namespaces and resource types.

## Network placement

Make the control plane private. GKE can [expose it on the internal endpoint only](https://docs.cloud.google.com/kubernetes-engine/docs/authorized-networks), so internet clients cannot connect and access comes from your cluster's VPC network. If you keep IP-based endpoints, use authorized networks: [without them, the control plane is reachable from any external IP address](https://docs.cloud.google.com/kubernetes-engine/docs/how-to/private-clusters). GKE also offers a [DNS-based endpoint](https://docs.cloud.google.com/kubernetes-engine/docs/how-to/private-clusters) for control plane access.

Agents should reach only the tool server, over authenticated HTTPS, and never the control plane directly. If you host your own tool server on GKE, Google's guide to [deploying a remote MCP server on GKE](https://cloud.google.com/blog/topics/developers-practitioners/build-and-deploy-a-remote-mcp-server-to-gke-in-30-minutes) uses the Gateway API with a managed SSL certificate, and notes that a central server gives teams one shared point of access.

One thing to test first: how Google's remote MCP server reaches a cluster whose control plane is private-only. Try it on a non-production cluster before you rely on it.

## Reads through the tool server, writes through Git

Diagnostics are safe to automate. Changes are not. When the agent needs to change something, it opens a pull request against the repository that defines the cluster: Config Sync or Argo CD manifests for workloads, Terraform or Pulumi for cluster-level resources.

Your normal review, policy checks and apply pipeline then run. The pull request is the approval step, the audit record and the rollback in one. Humans keep the final say in production. If you allow direct writes at all, confine them to sandbox clusters.

## Guardrails and audit

Assume the agent will eventually be wrong, and make sure the cluster can say no.

- **Admission control.** A policy engine such as Policy Controller or OPA Gatekeeper rejects non-compliant objects, whoever or whatever submitted them.
- **Data Access audit logs.** GKE's [Admin Activity logs can't be disabled, but Data Access logs must be explicitly enabled](https://docs.cloud.google.com/kubernetes-engine/docs/how-to/audit-logging). Reads such as [listing Pods or reading Pod logs fall under the Data Access categories](https://docs.cloud.google.com/kubernetes-engine/docs/concepts/audit-policy), so a read-only agent leaves no trail until you turn them on.
- **A fast off switch.** Removing the identity's IAM role bindings cuts its access at once. Rehearse it before you need it.
- **Small blast radius.** Start in a non-production cluster with read-only access, and widen only as the evidence supports it.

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

---
title: "How an AI agent connects to an AKS cluster"
description: "Reach the cluster through a tool server with a narrow Azure identity, never a kubeconfig the agent holds. Reads go through the tool server; changes go through Git."
date: 2026-12-13
tags: ["ai", "aks", "azure", "mcp", "security"]
---

Don't give an AI agent a kubeconfig for your AKS cluster. Let it go through a tool server that runs with a narrow Azure identity, and send anything that changes the cluster through Git.

More platform teams are letting agents diagnose clusters, explain failures and propose fixes. The hard question isn't what the agent can say, it's what the agent can touch. This post covers a connection pattern that leaves the cluster's own controls in charge: path, identity, network and guardrails. The same pattern on Google Cloud is in [How an AI agent connects to a GKE cluster](/blog/how-an-ai-agent-connects-to-gke/).

## Don't give the agent the keys

An agent's reasoning is probabilistic, so its permissions shouldn't be. Give it a tool interface instead of credentials.

- No kubeconfig or admin certificate on the agent's host or in its prompt.
- No long-lived secrets. Use short-lived tokens issued to a managed identity.
- Limits are enforced by Azure and Kubernetes, not by the agent's instructions.

The AKS-MCP project is blunt about this: anyone who can call its tools effectively has the full Azure and Kubernetes privileges of the identity it runs as, including the ability to get reusable credentials. So that identity's scope is your security boundary.

## The connection path

The agent has two routes to the cluster. The read path runs through a tool server that authenticates as a managed identity. The change path runs through a pull request and your normal pipeline.

![Two lanes from agent to AKS: reads go through the tool server using a managed identity, changes go through a pull request and pipeline. Both end at the cluster, where Azure RBAC and admission policy decide.](/images/ai-agent-aks-connection.png)

Both paths end at the same cluster, where Azure RBAC and admission policy have the final say.

## Identity and permissions

Run the tool server as a user-assigned managed identity and federate it with workload identity, so no secret is stored. Microsoft's walkthrough deploys the AKS MCP server inside a cluster as a Streamable HTTP service, authenticated this way. The server relies on the Azure SDK's `DefaultAzureCredential`, so Azure RBAC decides what it can do.

Split identities by what they are allowed to do:

| Identity | Used for | Scope |
| --- | --- | --- |
| Diagnostics (read-only) | Get, list, logs, events | Reader roles on approved namespaces only |
| Change (write) | A write path, if you build one | Narrow role, separate identity, human-approved |

Let the cluster enforce the limits through Azure RBAC for Kubernetes or native Kubernetes RBAC. The AKS-MCP server also has `aks.access_level` and `aks.allow_namespaces` settings for restricting access. Keep `kube-system` and secret reads out of scope unless you have a specific need.

## Network placement

Keep the Kubernetes API private. Use a private AKS cluster and run the tool server inside the same virtual network, or a peered one. Agents reach only the tool server, over an authenticated HTTPS endpoint, and never the API server itself.

Hosting the server centrally also gives you one place for evidence. Microsoft notes that central deployment keeps authentication and audit trails in one place, with logs showing every tool invocation.

A warning: the docs describe the supported transports and deployment models differently in different places. Read the current AKS-MCP README before you settle on a hosting design.

## Reads through the tool server, writes through Git

Diagnostics are fine to automate. Changes aren't. If the agent wants to change something, it opens a pull request against the repository that defines the cluster: Flux or Argo CD manifests for workloads, Terraform or Pulumi for cluster-level resources.

Your usual review, policy checks and pipeline run from there. The pull request doubles as the approval, the audit record and the rollback. A human still signs off for production, and if you allow direct writes at all, keep them to sandbox clusters.

## Guardrails and audit

The agent will get something wrong eventually, so the cluster needs to be able to say no.

- **Admission control.** Azure Policy for Kubernetes or Gatekeeper rejects non-compliant objects, whoever or whatever submitted them.
- **Audit logs.** Turn on AKS control-plane diagnostic logs and keep the tool server's logs beside them, so each action traces to an agent identity and a request.
- **A fast off switch.** Removing the identity's role assignment cuts access immediately. Try it once before you need it.
- **Small blast radius.** Start on a non-production cluster, read-only, and widen access once you've seen it behave.

## Checklist before you connect an agent

- [ ] The agent holds no kubeconfig, certificate or long-lived secret.
- [ ] The tool server runs as a managed identity with workload identity.
- [ ] A read-only identity exists, limited to approved namespaces.
- [ ] The API server is private, and agents reach only the tool server.
- [ ] Every change goes through a pull request and your normal pipeline.
- [ ] Admission policy, audit logs and an off switch are in place and tested.

## Sources

- [Connect AKS to AI agents using the MCP server (Microsoft Learn)](https://learn.microsoft.com/azure/aks/aks-model-context-protocol-server)
- [Announcing the AKS-MCP Server (AKS blog)](https://blog.aks.azure.com/2025/08/06/aks-mcp-server)
- [Deploy the AKS MCP server with workload identity (AKS blog)](https://blog.aks.azure.com/2025/10/22/deploy-mcp-server-aks-workload-identity)
- [AKS-MCP configuration options (Docker MCP catalogue)](https://hub.docker.com/mcp/server/aks/config)
- [AKS-MCP project README (GitHub)](https://raw.githubusercontent.com/Azure/aks-mcp/HEAD/README.md)
- [AKS-MCP listing quoting the project's security notes](https://www.typingmind.com/mcp/aks-mcp)

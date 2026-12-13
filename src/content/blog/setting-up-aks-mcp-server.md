---
title: "Setting up and configuring the AKS MCP server"
description: "Run Microsoft's AKS MCP server read-only, limited to approved namespaces, and authenticated as a managed identity rather than a person. Prerequisites, deployment models, settings and verification."
date: 2026-12-13
tags: ["ai", "aks", "azure", "mcp", "security"]
---

The AKS MCP server is Microsoft's open-source tool server that lets an AI agent work with AKS clusters. Start it read-only, limited to approved namespaces, and authenticated as a managed identity rather than a person.

This post covers the prerequisites, the two deployment models, the main settings and a way to verify the result. It follows the project's own documentation, and flags where that documentation differs between sources.

## Prerequisites

You need three things in place before you install anything.

- Azure CLI on your path, signed in with `az login`. The server uses it for Azure operations.
- An AKS cluster you have permission to access. The server uses your current kubeconfig context.
- A local machine to run it on. Building from source also needs Go 1.24 or later, Bash and GNU Make 4 or later, per the project README.

Settings in this post follow the README and the Microsoft Learn page as they stood in November 2026. The project moves quickly, so check the current README before you rely on a flag.

## Choosing a deployment model

Run the server locally over stdio unless you accept running an unsupported shape. The README states that AKS-MCP supports only stdio and must be launched as a local subprocess by an MCP client. It lists HTTP, SSE, containers, Helm, Kubernetes, proxies and gateways as unsupported deployment models. The Learn page says the same: as of version 0.0.20, remote deployments with Helm or containers aren't supported.

| Model | Status | Use it when |
| --- | --- | --- |
| Local stdio subprocess | Supported and recommended | One engineer or one agent host, signed in with its own identity |
| In-cluster, streamable HTTP | Demonstrated in a 2025 AKS blog post; the README lists it as unsupported | A shared server for several clients, if you accept the support risk |

The in-cluster pattern is covered later in this post, with its caveats. Decide deliberately: a shared server gives you central logs and one identity to govern, but you carry the support risk yourself.

## Running it locally

There are three ways to get the server, all listed in the README:

- **VS Code AKS extension.** Run "AKS: Setup AKS MCP Server" from the Command Palette. Microsoft recommends this route for VS Code with GitHub Copilot.
- **Release binary.** Download the build for your platform and point your client at its path.
- **Build from source.** Run `go build -o aks-mcp ./cmd/aks-mcp`, or `make build`.

Your MCP client launches the binary as a subprocess. In VS Code, the entry goes in `.vscode/mcp.json` under a top-level `servers` object. Most other clients, including Claude Desktop, use a top-level `mcpServers` object. The entry names the binary and any arguments:

```json
{
  "servers": {
    "aks-mcp": {
      "type": "stdio",
      "command": "/path/to/aks-mcp",
      "args": ["--access-level", "readonly"]
    }
  }
}
```

The server name is yours to choose. On Windows with WSL, set the command to `wsl`, or call the binary directly if VS Code itself runs inside WSL.

## Configuration

The settings that matter most for safety are the access level, the allowed namespaces and the enabled components. The README documents these flags and environment variables:

| Setting | Default | What it does |
| --- | --- | --- |
| `--access-level` | `readonly` | `readonly`, `readwrite` or `admin`. A guardrail, not a security boundary |
| `--allow-namespaces` | All namespaces | Comma-separated list of namespaces the tools may touch |
| `--enabled-components` | All components | Limits tool groups, such as kubectl, helm, cilium, monitor, fleet and az_cli |
| `--timeout` | 600 seconds | Command timeout |
| `--log-level` | `info` | `debug`, `info`, `warn` or `error` |
| `--otlp-endpoint` | None given | Sends OpenTelemetry data, for example to `localhost:4317` |
| `USE_LEGACY_TOOLS` | `false` | Set to `true` for the older, specialised tools |
| `AKS_MCP_COLLECT_TELEMETRY` | On | Set to `false` to opt out of telemetry |

By default the server exposes two unified tools, `call_az` and `call_kubectl`, plus others for networking, monitoring, Fleet, detectors, Helm, Cilium and Hubble. In readonly mode, `call_az` allows only read operations, and commands can't contain pipes, redirects or semicolons.

For an agent, I'd start from the narrowest setting that works:

- Keep `readonly`, and raise it only for a named task.
- Set `--allow-namespaces` to the namespaces the agent needs.
- Trim `--enabled-components` to the groups you will use, for example dropping helm and cilium if you don't.

The Learn page gives the same advice: keep readonly by default, rely on Azure and Kubernetes RBAC, and disable tools you don't need.

## Authentication and permissions

The server authenticates through the Azure CLI. It tries these methods in order, according to the README, and uses the first whose variables are set:

1. Service principal: `AZURE_CLIENT_ID`, `AZURE_CLIENT_SECRET` and `AZURE_TENANT_ID`.
2. Workload identity: `AZURE_CLIENT_ID`, `AZURE_TENANT_ID` and `AZURE_FEDERATED_TOKEN_FILE`. The token file must be `/var/run/secrets/azure/tokens/azure-identity-token`.
3. User-assigned managed identity: only `AZURE_CLIENT_ID`.
4. System-assigned managed identity: `AZURE_MANAGED_IDENTITY=system`.
5. Existing login: none of the above, so the current `az login` session is used.

If `AZURE_SUBSCRIPTION_ID` is set, the server runs `az account set` after logging in. Prefer options 2 to 4 for anything that isn't a person at a keyboard, because they avoid stored secrets.

Whatever identity wins, the server inherits its permissions. All actions are constrained by Kubernetes RBAC and Azure RBAC, and the server grants nothing extra. Give an agent its own identity with a read-only Azure role and a read-only Kubernetes role, for example the built-in Azure Kubernetes Service RBAC Reader. Confirm the role names in your tenant.

Treat the README's security notes as binding:

- Anyone who can invoke the tools effectively has the full Azure and Kubernetes privileges of the server's identity.
- `--access-level` is not a security boundary against a deliberately malicious caller.
- A denylist blocks `az account get-access-token` and `az aks get-credentials`. It is not a boundary, and it does not cover kubectl, helm, cilium or hubble.
- The README recommends running locally as a subprocess, signing in with your own identity and granting only the permissions you need.

## Running it in a cluster

A 2025 AKS blog post runs the server inside AKS with workload identity, so no secret is stored. Treat it as a demonstration. The README lists this shape as unsupported, the blog uses image v0.0.9, and its demo permissions are deliberately broad.

![In-cluster AKS MCP server: an MCP client calls a ClusterIP service on port 8000, which fronts the aks-mcp pod. The pod's service account and label tie it to a user-assigned managed identity with a federated credential, and Azure RBAC and Kubernetes RBAC decide what it can do.](/images/aks-mcp-in-cluster-workload-identity.png)

The blog's steps, with the demo shortcuts replaced:

1. Create a cluster with `--enable-workload-identity` and `--enable-oidc-issuer`, and note the OIDC issuer URL.
2. Create a user-assigned managed identity, and note its principal ID and client ID.
3. Add a federated credential to the identity. Use the issuer URL, the subject `system:serviceaccount:default:aks-mcp` and the audience `api://AzureADTokenExchange`.
4. Assign the identity a role at the narrowest scope that works. The blog uses Contributor on a resource group for demonstration only. Use a read-only role.
5. Create a service account named `aks-mcp`, annotated `azure.workload.identity/client-id` with the client ID. The blog also binds cluster-admin to it and flags that as demonstration only. Bind a read-only Kubernetes role instead.
6. Deploy aks-mcp with the pod label `azure.workload.identity/use: "true"`, that service account and container port 8000. Pass `--transport=streamable-http`, `--host=0.0.0.0` and `--port=8000`, with `--access-level=readonly`. The blog uses `readwrite` for its demo.
7. Expose it with a ClusterIP service on port 8000. The endpoint is `/mcp`. Reach it with `kubectl port-forward svc/aks-mcp 8000:8000`, or put an ingress in front for shared access.

The pod's logs should show the Azure CLI starting with a federated token and the server listening on `0.0.0.0:8000`. That confirms workload identity works. The HTTP flags above come from the blog and are not in the current README, so check them against the version you deploy.

## Verifying and troubleshooting

Check the setup in this order.

1. Start the server from your client and confirm its tools are enabled. In VS Code that is MCP: List Servers, then Configure Tools.
2. Ask a harmless question, such as "List all my AKS clusters", as the Learn page suggests.
3. Check the boundaries. Ask for something outside your allowed namespaces, and for a change while in readonly mode. Both should be refused.
4. Turn on `--log-level debug` while you test, then return it to `info`.

Common problems:

- **Authorisation errors, or no resources returned.** Check your permissions and that you are in the right cluster and subscription context. Setting `AZURE_SUBSCRIPTION_ID` pins the subscription.
- **Wrong identity.** Authentication tries methods in a fixed order, so a stray service principal variable can override the identity you meant to use.
- **Tool calls fail with a "run az login" message in a pod.** Workload identity is misconfigured. Check the federated credential's issuer, subject and audience, and the service account's client ID annotation.

## Checklist before you rely on it

- [ ] You have chosen local stdio, or knowingly accepted the unsupported in-cluster shape.
- [ ] `--access-level` is `readonly`, and `--allow-namespaces` lists only what the agent needs.
- [ ] `--enabled-components` is trimmed to the tool groups you use.
- [ ] The server runs as an identity with read-only Azure and Kubernetes roles.
- [ ] No stored secrets: workload identity or managed identity where it isn't a person.
- [ ] You have tested that out-of-scope and write requests are refused.

## Sources

- [AKS-MCP project README (GitHub)](https://raw.githubusercontent.com/Azure/aks-mcp/HEAD/README.md)
- [Connect AKS to AI agents using the MCP server (Microsoft Learn)](https://learn.microsoft.com/azure/aks/aks-model-context-protocol-server)
- [Deploy the AKS MCP server in a cluster with workload identity (AKS blog)](https://blog.aks.azure.com/2025/10/22/deploy-mcp-server-aks-workload-identity)
- [AKS-MCP configuration parameters (Docker MCP catalogue)](https://hub.docker.com/mcp/server/aks/config)

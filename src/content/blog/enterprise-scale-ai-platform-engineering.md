---
title: "Enterprise-scale AI for platform engineering: build the controls before the agents"
description: "A five-layer architecture and five-stage rollout for bringing AI agents into a platform team, with autonomy earned from metrics rather than granted up front."
date: 2026-12-12
tags: ["ai", "platform-engineering", "mcp", "governance", "pulumi"]
---

Most teams start their AI-for-platform work by picking a model and an agent. I think that's backwards. Context and control decide quality and safety far more than the choice of model. So the rule I'd follow is simple: **build the controls before the agents.**

This post lays out the architecture as five layers, the rollout as five stages, and the decisions worth making early.

![Enterprise-scale AI for platform engineering: five architecture layers (context, tools, control, orchestration, assurance), a five-stage build order from foundations to bounded autonomy, and a table of early decisions.](/images/enterprise-ai-platform-engineering.png)

## The architecture: five layers

### 1. Context: what the agent knows

An agent is only as good as what it can see. Give it:

- Repos, modules, Pulumi components, ADRs and runbooks, through retrieval or skills.
- Live state from the inventory, IAM and org policy.
- A golden-path catalogue, so it knows the approved way to do things.

### 2. Tools: what the agent can do

Wrap intent-level actions in your own MCP server: request a sandbox, explain a plan, check a policy. Add vendor MCP servers where they help. Keep the tool list short, and give the agent **no raw `gcloud` or `az`**. If it can run arbitrary CLI commands, your controls are optional.

### 3. Control: what the agent may do (build this first)

This is the layer that makes the rest safe:

- One scoped identity per agent, read-only by default.
- Plan kept separate from apply.
- Policy-as-code enforced at the PR, at plan time and at runtime.
- Human approval for destructive or IAM changes.

This pairs well with short-lived credentials. If the agent's identity comes from OIDC rather than a stored key, there's nothing to leak. I covered that in [No more long-lived keys](/blog/no-more-long-lived-keys).

### 4. Orchestration: how work flows

Agents should use the normal path: PR, CI, plan, approve, apply. Never around it. Prefer narrow specialist agents with queues, retries and a clear human handoff over one agent that does everything.

### 5. Assurance: why you can trust it

- An audit trail of prompts, tool calls and approvers.
- Evals built from past PRs, re-run on every model change.
- Outcome metrics (change failure rate, time to merge), not activity counts like "PRs opened by agents".

## The build order: five stages

Autonomy widens one stage at a time, and only as the metrics earn it.

1. **Foundations.** Controls first: policy-as-code, module standards, scoped identities.
2. **Read-only.** PR review, plan explainers, drift triage, docs Q&A. This stage also builds your eval set.
3. **Propose.** Agents open PRs from golden paths. Humans review and merge.
4. **Self-service.** Developers and agents request infrastructure through your MCP front door.
5. **Bounded autonomy.** Auto-apply in sandboxes only. Production stays gated.

The order matters. Stage 2 is cheap and low-risk, and it produces the evals that tell you whether stage 3 is ready. Skipping ahead means you're granting trust you can't measure.

## Decisions to make early

| Decision | Suggested starting point |
|---|---|
| Build or buy | In-house context, MCP, policy and evals; a vendor agent does the reasoning |
| Model strategy | Model-agnostic: your tool and policy interfaces stay fixed |
| Data boundaries | Set what may leave your tenancy; keep secrets and state out |
| Ownership | A named product owner, an on-call rota and an accountable approver |

The model-agnostic choice follows from the layers above. If context, tools, control and assurance are yours, you can swap the model and re-run the evals.

## Open questions for the team

- How big is the platform team? It decides how much you can build in-house.
- How much autonomy is acceptable in production?
- Build, buy or hybrid: which way do you lean?

My own starting point would be a hybrid: build the control and assurance layers yourself, and rent the reasoning.

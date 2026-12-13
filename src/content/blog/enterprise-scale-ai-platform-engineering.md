---
title: "Enterprise-scale AI for platform engineering: build the controls before the agents"
description: "How I'd bring AI agents into a platform team: five layers of architecture, a five-stage rollout, and autonomy that has to be earned."
date: 2026-12-12
tags: ["ai", "platform-engineering", "mcp", "governance", "pulumi"]
---

Most teams start AI-for-platform work by picking a model and an agent. I think that's backwards. The model matters less than the context you give it and the controls around it. My rule is **build the controls before the agents.**

Below are the five layers, the five rollout stages, and a few decisions to make early.

![Enterprise-scale AI for platform engineering: five architecture layers (context, tools, control, orchestration, assurance), a five-stage build order from foundations to bounded autonomy, and a table of early decisions.](/images/enterprise-ai-platform-engineering.png)

## The architecture: five layers

### 1. Context: what the agent knows

An agent can only work with what it can see. Give it:

- Repos, modules, Pulumi components, ADRs and runbooks, through retrieval or skills.
- Live state from the inventory, IAM and org policy.
- A golden-path catalogue, so it knows the approved way to do things.

### 2. Tools: what the agent can do

Wrap intent-level actions in your own MCP server: request a sandbox, explain a plan, check a policy. Add vendor MCP servers where they help. Keep the tool list short, and give the agent **no raw `gcloud` or `az`**. If it can run arbitrary CLI commands, your controls are optional.

### 3. Control: what the agent may do (build this first)

Everything else depends on this layer:

- One scoped identity per agent, read-only by default.
- Plan kept separate from apply.
- Policy-as-code enforced at the PR, at plan time and at runtime.
- Human approval for destructive or IAM changes.

This pairs well with short-lived credentials. If the agent's identity comes from OIDC rather than a stored key, there's nothing to leak. I covered that in [No more long-lived keys](/blog/no-more-long-lived-keys).

### 4. Orchestration: how work flows

Agents should use the normal path (PR, CI, plan, approve, apply) and never go around it. Prefer narrow specialist agents with queues, retries and a clear human handoff over one agent that does everything.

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

The order matters. Stage 2 is cheap and low-risk, and it produces the evals that tell you whether stage 3 is ready. If you skip ahead, you're trusting the agent without any way to measure it.

## Decisions to make early

| Decision | Suggested starting point |
|---|---|
| Build or buy | In-house context, MCP, policy and evals; a vendor agent does the reasoning |
| Model strategy | Model-agnostic: your tool and policy interfaces stay fixed |
| Data boundaries | Set what may leave your tenancy; keep secrets and state out |
| Ownership | A named product owner, an on-call rota and an accountable approver |

Staying model-agnostic follows from the layers above. If context, tools, control and assurance are yours, you can swap the model and re-run the evals.

## Things I haven't settled

Team size changes a lot here, because it decides how much you can build in-house. I'm also not sure how much autonomy is acceptable in production. I lean towards very little for now.

I'd go hybrid: build the control and assurance layers yourself and rent the reasoning.

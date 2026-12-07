---
title: "Terraform vs Pulumi: what I learned migrating real infrastructure"
description: "A practitioner's view of choosing between Terraform and Pulumi, drawn from migrating infrastructure across GCP and Azure."
date: 2026-12-07
tags: ["terraform", "pulumi", "platform-engineering", "iac"]
---

I work across GCP and Azure, and for most of my career the answer to "how do we define this infrastructure?" has been Terraform. Over the last year I've been leading a migration of part of that estate to Pulumi, using TypeScript.

This isn't a verdict on which tool is better. It's what I'd tell a colleague who asked me which one to pick.

The short version: **Terraform is the better default when readability and a shared language matter most. Pulumi pays off when you are building a platform**, meaning you want to give other teams opinionated building blocks rather than raw cloud resources. The rest of this post explains why, and what the migration itself taught me.

## Where Terraform still wins

- **It is constrained on purpose.** HCL is declarative and deliberately limited. When you review a pull request, what is in the file is what will be built. Security, operations and auditors can all read it without being programmers.
- **The ecosystem is enormous.** Most engineers have used it, and the documentation, examples, modules and tooling are everywhere. Hiring and onboarding are easier because of it.
- **The plan is a strong review artefact.** Teams build good habits around reading a plan before anything changes.
- **Licensing is worth knowing about.** HashiCorp moved Terraform to a source-available licence in 2023, which led to the OpenTofu fork. If your organisation cares about open-source licensing, that belongs in your decision. Pulumi's core is open source under Apache 2.0, with an optional hosted service.

## Where Pulumi pulled ahead for me

**Abstraction.** Because Pulumi programs are written in a general-purpose language, you can use classes, functions and types. We built an internal library of wrapper classes around common GCP and Azure building blocks, such as resource groups, subscriptions and policy assignments. Teams get consistent naming, tagging and secure defaults without re-deciding them every time. You can do the same with Terraform modules, but I found that typed interfaces and editor feedback made the library easier to build and safer to consume.

**Fast feedback.** A type error shows up in your editor, not halfway through a plan. For a library that other people depend on, that matters a great deal.

**Normal control flow.** Loops, conditionals and data transformation are just code. No more contorting `count` and `for_each` to express something simple.

**Testing and packaging.** You can unit test infrastructure code with ordinary test frameworks and mocks, and distribute shared libraries as versioned packages.

## What the migration taught me

![A four-step flow: start with Terraform, import existing resources, build a thin typed library, then run Pulumi with TypeScript. A band beneath shows that guardrails live at the cloud layer and stay constant throughout.](/images/terraform-vs-pulumi-migration.svg)

**1. Don't translate line by line.** Conversion tools can give you a starting point, but a direct translation just recreates Terraform's structure in a more complicated form. Decide what the target design should look like first, then migrate towards it.

**2. Adopt existing resources; don't recreate them.** Import what already exists so nothing is destroyed and rebuilt. Expect to find drift you didn't know about. That is a benefit of the exercise, but it needs time and patience.

**3. Keep the abstraction layer thin.** It is tempting to build a framework. Each wrapper should earn its place by removing a decision teams shouldn't have to make (naming, tagging, defaults), not by hiding how the cloud provider actually works. Over-abstraction made debugging harder, because engineers could no longer map the code to the resource in the console.

**4. Plan for a long period of running both tools.** For a while, two tools will coexist. You need a clear boundary for which stacks live where, and a simple way to see migration progress.

**5. Keep guardrails at the cloud layer.** Organisation policies and policy-as-code controls should not depend on whether the code is HCL or TypeScript. If the guardrails live in the cloud platform, the choice of tool becomes much lower-stakes.

**6. Rebuild your review culture.** With HCL, reviewers mostly read a list of resources. With TypeScript, they also read logic. That means agreeing conventions up front, such as linting, formatting and a short list of patterns to avoid.

**7. Learn how outputs work early.** Pulumi's model of values that are only known after deployment (`Output<T>` and `apply`) is the source of many confusing errors for newcomers. A short internal guide saves a lot of frustration.

## Pitfalls to watch for

- **Flexibility cuts both ways.** A real programming language lets people write clever code. Set conventions early, and be careful with anything that changes a resource's logical name, because renaming can cause replacement in either tool.
- **Choose your state backend deliberately.** Pulumi supports a hosted service and self-managed storage. Secrets are encrypted in state, but you still need to decide who controls the backend and how access is managed.
- **Mind the learning curve.** Engineers who are not used to programming may find a TypeScript codebase harder to approach than HCL. Budget for training.

## How I'd decide

| If this describes you | Lean towards |
| --- | --- |
| Many teams with mixed skills, and readability and audit matter most | Terraform |
| You are building an internal platform with strong defaults | Pulumi |
| A large Terraform estate that is working well | Stay, and migrate only with a clear reason |
| Your team is already strong in TypeScript, Python or Go | Pulumi |
| You depend on the widest pool of community modules and available hires | Terraform |

## If I did it again

- Design the shared library before migrating any production stack.
- Start with the lowest-risk stacks, and learn on those.
- Write the review guide and conventions earlier than feels necessary.

## The point isn't the tool

The tool matters less than what you build on top of it. Whether it's Terraform modules or Pulumi components, the goal is the same: teams get a paved road with safe defaults, and the platform team keeps the guardrails consistent. That thinking is just as important for the AI platforms I'm focused on now, where identity, networking, cost and governance need to be right before teams start deploying.

If you are weighing the same decision, I'd be glad to hear how you're approaching it.

---
title: "Terraform to Pulumi migration"
description: "I'm leading the move from Terraform to Pulumi (TypeScript) across GCP and Azure, with a shared library of typed wrapper classes and secure defaults."
tags: ["pulumi", "terraform", "typescript", "gcp", "azure"]
date: 2026-12-07
featured: true
---

**Problem.** Our infrastructure was in Terraform across two clouds, and every stack made its own decisions on naming, tagging and security defaults.

**Approach.** Import existing resources instead of recreating them, build a thin library of typed wrapper classes, and keep the guardrails in the cloud itself so they don't depend on which tool we use.

**Outcome.**

- Migrating 30+ projects across GCP and Azure, importing existing resources instead of recreating them.
- Azure subscription provisioning cut from a week to a few hours, using a staged pull request workflow that gives teams a consistent, auditable starting point.
- Static CI credentials replaced with short-lived OIDC tokens on both clouds.
- Nearly 40 legacy Terraform projects and subscriptions decommissioned, which cut cloud spend and maintenance.

Read the lessons in [Terraform vs Pulumi: what I learned migrating real infrastructure](/blog/terraform-vs-pulumi).

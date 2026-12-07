---
title: "Terraform to Pulumi migration"
description: "Leading the move of cloud infrastructure from Terraform to Pulumi (TypeScript) across GCP and Azure, with a shared library of typed wrapper classes and secure defaults."
tags: ["pulumi", "terraform", "typescript", "gcp", "azure"]
date: 2026-12-07
featured: true
---

**Problem.** Infrastructure defined in Terraform across two clouds, with naming, tagging and security defaults re-decided in every stack.

**Approach.** Import existing resources rather than recreate them, build a thin library of typed wrapper classes, and keep guardrails at the cloud layer so they don't depend on the tool.

Read the lessons in [Terraform vs Pulumi: what I learned migrating real infrastructure](/blog/terraform-vs-pulumi).

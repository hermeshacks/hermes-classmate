# Hermes Classmate — Hermes Instructions

## Start Here

1. Read `AGENTS.md` completely before planning or editing.
2. Read `IDEA.md` and the relevant files under `docs/specs/`.
3. Inspect the repository state and existing configuration before choosing commands, dependencies, or architecture.

## Hermes Workflow

- Use live, official documentation for every external API, framework, SDK, and hosted service before implementing against it.
- For substantial changes, state a 2–3 bullet blueprint covering **what**, **why**, and **how**, then execute without pausing for routine confirmation.
- Track multi-step work explicitly and keep only one task in progress at a time.
- Prefer focused file tools for reading, searching, and patching; use the terminal for builds, tests, package managers, Git, and processes.
- Run independent discovery steps in parallel. Serialize only steps with real dependencies.
- If a command fails, inspect the complete error, identify the root cause, consult authoritative documentation when relevant, fix it, and rerun the failing verification.
- Do not claim success until the requested artifact has been exercised with real tool output.

## Project Guardrails

- This repository currently has no committed application stack. Do not invent commands, dependencies, data models, or deployment targets.
- Record consequential architecture choices in `docs/specs/` before or alongside implementation.
- Keep student data private by design. Never commit credentials, private student records, assessment responses, or generated reports containing personally identifiable information.
- Treat AI-generated evaluations as recommendations requiring deterministic validation and teacher oversight.
- Keep scoring logic explainable, versioned, and reproducible. Separate objective scoring from model-generated feedback.
- Preserve human control: teachers must be able to review, edit, approve, and override generated assessments and outcomes.

## Completion Standard

A change is complete only when:

- behavior matches the applicable specification;
- relevant tests, type checks, linting, and builds pass when those tools exist;
- security and privacy implications have been considered;
- documentation reflects changed commands, contracts, or architecture;
- `git diff` and `git status` have been reviewed for accidental or sensitive files.

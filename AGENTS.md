# AGENTS.md

## Project

**Hermes Classmate** is an adaptive student-evaluation engine. It should help teachers create personalized assessments, evaluate student performance, and use prior results to select future evaluations.

The product direction combines:

- Bloom’s taxonomy for cognitive difficulty and learning objectives;
- competency-based assessment for observable mastery;
- diagnostic assessment for identifying misconceptions and learning gaps;
- reinforcement from prior evaluation outcomes to adapt subsequent assessments.

`IDEA.md` is the current product seed. Detailed, accepted behavior belongs in `docs/specs/`.

## Instruction Priority

1. The user’s current request.
2. The closest repository instruction file applicable to the working directory.
3. Accepted specifications in `docs/specs/`.
4. Existing tests and executable behavior.
5. This file.

If these conflict, stop only when the conflict could cause destructive work, data exposure, or an incompatible public contract. Otherwise choose the safest reversible interpretation and document the assumption.

## Repository State

This repository is in the specification/bootstrap phase. At the time this file was created, it has no committed application code, package manifest, dependency lockfile, test runner, or deployment configuration.

Therefore agents must:

- inspect the live tree before every substantial task;
- never fabricate setup, build, test, lint, migration, or deployment commands;
- update this section and the command table once a stack is actually adopted;
- preserve existing uncommitted user work;
- avoid broad rewrites when a focused change is sufficient.

## Required Workflow

### 1. Discover

Before editing:

- read `IDEA.md` and relevant documents in `docs/specs/`;
- inspect manifests, lockfiles, configuration, tests, and recent Git history if present;
- identify the affected trust boundaries and data contracts;
- consult current official documentation for external dependencies and APIs.

### 2. Specify

For a feature or architectural change, ensure the relevant spec defines:

- actors and user outcome;
- inputs, outputs, invariants, and failure behavior;
- authorization and privacy constraints;
- acceptance criteria;
- evaluation or test strategy.

If no spec exists, create or extend one under `docs/specs/` as part of the change. Do not fill product-critical ambiguity with hidden assumptions.

### 3. Implement

- Prefer the smallest complete vertical slice.
- Keep domain logic independent from UI, transport, persistence, and model providers.
- Use explicit schemas at every external or model-generated boundary.
- Pin dependencies through the selected package manager and commit its lockfile.
- Keep secrets in environment variables or a managed secret store; provide only safe example values.
- Do not leave placeholders, disabled checks, commented-out implementations, or `TODO` markers in completed work.

### 4. Verify

Run all applicable repository-defined checks. A feature should include tests for:

- expected behavior;
- boundary and empty cases;
- invalid or adversarial input;
- authorization failures;
- model timeout, malformed output, and retry behavior when AI is involved;
- deterministic scoring and adaptation rules.

Review the final diff and repository status before reporting completion. Report exact commands and real outcomes; never invent results.

## Architecture Principles

### Domain boundaries

Keep these concerns separable even if the first implementation is a modular monolith:

1. **Curriculum and competency model** — subjects, objectives, competencies, levels, and prerequisites.
2. **Assessment authoring** — question generation, selection, validation, versioning, and teacher approval.
3. **Delivery and submissions** — test sessions, answers, timing, accessibility, and integrity metadata.
4. **Evaluation** — deterministic scoring, rubric application, confidence, evidence, and feedback.
5. **Learner model** — mastery estimates, misconceptions, history, and adaptation signals.
6. **Teacher workflow** — assignment, review, overrides, reporting, and audit history.
7. **AI provider integration** — prompts, structured responses, policy checks, retries, and observability.

Do not couple core domain entities directly to a specific database, web framework, model vendor, or queue.

### AI safety and reliability

- Treat model output as untrusted input.
- Require schema validation before model output enters domain logic or storage.
- Version prompts, rubrics, model identifiers, and generation parameters with generated artifacts.
- Use deterministic code for scores, mastery transitions, permissions, and policy enforcement whenever possible.
- Attach provenance and evidence to generated questions, feedback, and recommendations.
- Define retry limits, timeouts, fallbacks, and idempotency for model calls.
- Never silently convert an AI failure into a successful assessment result.
- Require teacher review for high-impact recommendations and generated content until validated otherwise.

### Student privacy and security

- Minimize collection and retention of student data.
- Use opaque identifiers in model prompts; exclude names and unrelated personal data.
- Enforce tenant and role boundaries server-side on every read and write.
- Encrypt sensitive data in transit and at rest using managed platform capabilities.
- Maintain auditable histories for assessment versions, scores, teacher overrides, and access.
- Do not log raw student responses, secrets, access tokens, or unnecessary identifiers.
- Use synthetic data in tests and examples.
- Consider applicable school and regional requirements, such as FERPA, COPPA, GDPR, or local equivalents, during product design; do not claim compliance without formal review.

### Assessment quality

Each assessment item should be representable with:

- competency and learning objective;
- Bloom level;
- difficulty and expected completion time;
- answer or rubric;
- evidence/source provenance where applicable;
- generation and review status;
- version and validation metadata.

Adaptation must be explainable. Given the same learner state and policy inputs, deterministic selection logic should be reproducible. If probabilistic exploration is used, record the policy version and random seed or equivalent trace data.

## Engineering Conventions

Until stack-specific standards are adopted:

- use clear domain-oriented names rather than framework terminology;
- keep functions and modules focused;
- prefer immutable inputs and explicit return types;
- validate data at trust boundaries, not deep inside unrelated code;
- use structured logs with correlation IDs and redacted fields;
- make retried operations idempotent;
- use UTC for persisted timestamps and include timezone information in interfaces;
- make database changes forward-compatible and reversible where practical;
- avoid breaking public contracts without a migration plan;
- add comments for rationale and invariants, not restatements of code.

## Commands

No project commands are defined yet. Once the stack is selected, replace this section with verified commands in this format:

| Purpose | Command |
|---|---|
| Install | _Not configured_ |
| Develop | _Not configured_ |
| Test | _Not configured_ |
| Type-check | _Not configured_ |
| Lint/format | _Not configured_ |
| Build | _Not configured_ |
| Database migration | _Not configured_ |

Do not substitute guessed commands for these entries.

## Definition of Done

- The requested behavior is implemented end to end.
- Acceptance criteria are covered by automated tests where practical.
- All configured checks pass.
- External and AI boundaries have validation and failure handling.
- Privacy, authorization, accessibility, and observability were considered.
- Specs and operational documentation match the implementation.
- No secrets, private student data, generated build output, or unrelated changes are included.
- The final report lists changed files, verification commands, outcomes, and any remaining risks.

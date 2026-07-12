# Hermes Classmate

Personalized CBSE Assessment Intelligence Platform — **Convex backend + React frontend**.
One vertical slice: CBSE · Grade 7 · Mathematics · *Simple Equations*; one teacher,
5 students, weekly formative quiz.

This repo is **both halves of a hybrid**:

- **`convex/`** — the deterministic system-of-record. Owns the data model, mastery /
  scoring / blueprint math, and the assessment pipeline. Nothing here that an LLM
  produces ever becomes a final mark.
- **A Hermes profile distribution** (`SOUL.md`, `config.yaml`, `distribution.yaml`,
  `skills/`, `cron/`, `mcp.json`) — the AI language layer. [Hermes Agent](https://hermes-agent.nousresearch.com)
  authors question wording, grades reasoning responses, and maintains each student's
  personalization `SKILL.md`. Convex calls it through the Hermes OpenAI-compatible
  gateway.

## The core loop

```
generateBaseline ──► identical test for ALL students ──► creates EMPTY profiles
        (first time only; no profile input — this is the diagnostic that seeds them)

submit ──► evaluateInstance
             ├─ objective items graded deterministically (core/scoring)
             ├─ reasoning items graded by Hermes (agents/evaluation)  ── taxonomy tagged
             ├─ mastery recomputed deterministically (core/mastery)   ── 0.7·prev + 0.3·curr
             └─ Hermes re-authors the student's skill.md              ── mirrored to Convex

generatePersonalized ──► per-student blueprint (core/blueprint) reads profile + skill.md
                          + teacher plan / teaching progress ──► distinct but comparable
                          instances (shared common anchor + personalized slots)
```

Every subsequent cycle feeds the updated profile back into `generatePersonalized`.

## Layout

```
convex/
  schema.ts            data model
  core/                DETERMINISTIC — taxonomy, mastery, scoring, blueprint, validation
  agents/              HERMES — generation, evaluation, skills (skill.md authoring)
  lib/hermes.ts        OpenAI-compatible client for the Hermes gateway
  curriculum.ts students.ts assessments.ts submissions.ts evaluation.ts
  http.ts              REST surface
  seed.ts              the demo class + 5 students + July plan
SOUL.md config.yaml distribution.yaml   Hermes agent persona + config + manifest
skills/                assessment skills (SKILL.md); students/ = runtime per-student cards
cron/                  Friday quiz-prep job
mcp.json               agent → Convex data bridge
```

## Run it

```bash
npm install
cp .env.example .env.local          # set Convex + Hermes gateway vars
npx convex dev                      # connects to Convex Cloud, generates convex/_generated, starts backend
npm run dev:frontend                # starts the React teacher + student app on :5173
npx convex run seed:run             # seed curriculum, class, 5 students, plan

# (optional AI layer) install + serve the Hermes agent
hermes profile install github.com/<you>/hermes-classmate --alias classmate
hermes gateway                      # OpenAI-compatible server on :8642
```

If the Hermes gateway is **not** running, generation falls back to deterministic
question templates and reasoning items are flagged for teacher review — the whole
pipeline still runs end to end.

## Frontend flows

The new React frontend adds:

- A school admin onboarding flow with billing handoff points for Dodo Payments
- A teacher dashboard for class progress, roster state, and recent assessment runs
- A student workspace with a schema-driven assessment player / input engine
- Direct Convex calls for seeding, baseline generation, personalized generation,
  submission, and evaluation

The frontend reads from Convex queries instead of maintaining a separate client-only
model. The key UI aggregation queries live in `convex/dashboard.ts`.

The visual system is intentionally calmer than the neo-brutalist reference: muted
surfaces, restrained blue accents, and fewer decorative elements so the app feels
closer to an operational workspace than a marketing page.

## Convex Cloud setup

This repo now expects a real Convex Cloud deployment for the frontend to connect.

1. Run `npx convex dev`
2. Log into Convex and attach or create the project when prompted
3. Let Convex generate `convex/_generated/*`
4. Copy the deployment URL into `.env.local` as `VITE_CONVEX_URL=...` if it was not added automatically
5. Run `npm run dev:frontend`

For production builds, Convex's deployment docs recommend building with the production
deployment URL available to the frontend. The current app is already wired to use
`import.meta.env.VITE_CONVEX_URL`.

## Clerk + Dodo setup

Add these environment variables to `.env.local` before using the new onboarding flow:

- `VITE_CLERK_PUBLISHABLE_KEY`
- `CLERK_JWT_ISSUER_DOMAIN`
- `DODO_PAYMENTS_API_KEY`
- `DODO_PAYMENTS_MODE=test|live`
- `VITE_DODO_MODE=test|live`
- `VITE_DODO_SCHOOL_PRODUCT_ID`

Role handling is now split across:

- `school_admin`: school onboarding and billing-oriented workspace
- `teacher`: instructional dashboard and assessment operations
- `student`: focused assessment room with minimal distraction

## API

| Method + path | Purpose |
|---|---|
| `POST /baseline/generate` `{classId}` | First test: identical for all, empty profiles |
| `POST /assessments/personalized` `{classId}` | Per-student personalized instances |
| `GET  /instance?instanceId=` | Deliverable quiz (no answer keys) |
| `POST /submit` `{instanceId, answers[]}` | Lock a submission |
| `POST /evaluate` `{instanceId}` | Grade → update profile → re-author skill.md |
| `GET  /profile?studentId=` | Learning profile (mastery, misconceptions) |
| `GET  /skill?studentId=` | The student's `skill.md` (served as markdown) |
| `GET  /concepts` | Curriculum |

`TAXONOMY=blooms|solo` selects the cognitive taxonomy used for grading + depth-weighting.

# Hermes Classmate

Personalized CBSE Assessment Intelligence Platform — **MVP, API-first (no frontend)**.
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
npx convex dev                      # generates convex/_generated, starts backend
npx convex run seed:run             # seed curriculum, class, 5 students, plan

# (optional AI layer) install + serve the Hermes agent
hermes profile install github.com/<you>/hermes-classmate --alias classmate
hermes gateway                      # OpenAI-compatible server on :8642
```

If the Hermes gateway is **not** running, generation falls back to deterministic
question templates and reasoning items are flagged for teacher review — the whole
pipeline still runs end to end.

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

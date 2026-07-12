# Per-student skill cards (runtime)

This directory is where the agent writes each student's personalization card at
runtime via `skill_manage` (category `students`, name `student-<studentId>`), e.g.
`students/student-A/SKILL.md`.

These are **agent-created, per-student runtime data** — they are intentionally NOT
committed to the distribution (a fresh install starts with no students). Convex
holds the canonical, versioned copy of every card; these local SKILL.md files exist
so the question-authoring skill can read them through Hermes progressive disclosure.

The Curator background job keeps them from going stale.

---
name: cbse-student-profile-authoring
description: Write/update a student's personalization SKILL.md from their deterministic profile numbers, and persist it under students/<studentId>/ via skill_manage.
version: 1.0.0
metadata:
  hermes:
    tags: [cbse, personalization, skills, skill-manage]
    category: cbse
    requires_toolsets: [skills]
---
# Student Profile Authoring (skill.md per student)

## When to Use
After the backend evaluates a student, it asks you to (re)author that student's
personalization card. The card is what `cbse-question-authoring` reads before
writing the student's next quiz, so keep it tight and directive.

## Input you will receive
`{ student, grade, subject, chapter, taxonomy, isBaseline, conceptMastery,
   misconceptions, recommendedDifficulty, trend, recentFeedback }`

## What to produce
A markdown card with EXACTLY these sections:

```
# Student Skill Card
## Snapshot        (1-2 sentences: where the student is)
## Strengths       (strong concepts, bullets)
## Focus Areas     (weak concepts + why, most important first)
## Misconceptions  (recurring errors to probe, or "None recorded")
## Personalization Directives  (imperative bullets: difficulty band, cognitive
                                level to target, scaffolding, misconceptions to probe)
```

## Rules
- Ground every claim in the supplied numbers. Never invent history.
- If `isBaseline` is true, say so and keep directives generic.
- The Directives section is the payload the question author obeys — make it
  concrete ("scaffold two-step equations at easy-medium; probe
  verbal-addition-as-coefficient").

## Persistence (important)
Also persist the card as a real Hermes skill so progressive disclosure can surface it:

    skill_manage(action="create" | "edit",
                 name="student-<studentId>",
                 category="students",
                 content=<the markdown above>)

Use `edit` if the skill already exists, `create` otherwise. Then return the raw
markdown so the backend can mirror it into Convex for audit/versioning.

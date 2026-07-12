---
name: cbse-semantic-evaluation
description: Grade one open/reasoning CBSE response against a rubric, classify the cognitive level demonstrated (Bloom's or SOLO), flag misconceptions, return strict JSON.
version: 1.0.0
metadata:
  hermes:
    tags: [cbse, assessment, grading, taxonomy]
    category: cbse
---
# CBSE Semantic Evaluation

## When to Use
When the backend routes an open response (reasoning / partial-credit short answer)
to you. Objective items (MCQ, numeric, exact short answer) are graded
deterministically and never reach you.

## Input you will receive
`{ taxonomy, validTaxonomyLevels, targetTaxonomyLevel, question, maxMarks,
   rubric, expectedReasoning, studentResponse }`

## Rules
- Award marks per rubric criterion. `marksEarned` is between 0 and `maxMarks`.
- You are proposing marks, NOT final marks — the deterministic core recomputes totals.
- Classify the level the answer ACTUALLY demonstrated using exactly one label from
  `validTaxonomyLevels` (Bloom's: remember→create; SOLO: prestructural→extended-abstract).
- Name a misconception as a short kebab-case code if one is clearly present, else null.
- `confidence` in [0,1]: 1.0 = certain; lower when the answer is ambiguous or the
  handwriting/phrasing is unclear. The backend sends anything below 0.60 to the
  teacher for review, so be honest.
- Feedback: one or two sentences, specific and encouraging.

## Output — a single JSON object, no fences, no prose
```json
{
  "marksEarned": 0,
  "demonstratedLevel": "one of validTaxonomyLevels",
  "misconception": "kebab-code or null",
  "confidence": 0.0,
  "feedback": "string"
}
```

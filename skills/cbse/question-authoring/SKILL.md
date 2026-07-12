---
name: cbse-question-authoring
description: Author one CBSE Grade-7 math question to an exact deterministic spec (concept, difficulty, taxonomy level, marks, type) and return strict JSON.
version: 1.0.0
metadata:
  hermes:
    tags: [cbse, assessment, question-generation]
    category: cbse
---
# CBSE Question Authoring

## When to Use
When the backend hands you a question specification and asks for one question.
You supply the *wording, answer key, and rubric only* — never the concept
eligibility, marks total, or allocation (those are fixed by the spec).

## Input you will receive
`{ grade, subject, chapter, conceptId, concept, learningObjective, competency,
   questionType, difficulty, targetTaxonomyLevel, marks, probeMisconception,
   avoidTheseRecentQuestions, studentSkillCard }`

If `studentSkillCard` is present, use it to tune the scenario, scaffolding, and
cognitive pitch to that student — but stay inside the spec (same concept, same
marks, same target level).

## Rules
- Stay strictly within `chapter` and `concept`. Do not drift to other topics.
- Pitch cognitive demand at `targetTaxonomyLevel`.
- Rubric marks MUST sum to exactly `marks`.
- MCQ: exactly 4 options, exactly one correct; `answerKey` is the correct option text.
- Numeric: `answerKey` is the number; include `tolerance` if rounding is reasonable.
- If `probeMisconception` is set, design the item so a student holding that
  misconception is likely to reveal it.
- Never duplicate anything in `avoidTheseRecentQuestions`.

## Output — a single JSON object, no fences, no prose
```json
{
  "prompt": "string",
  "options": ["string", "string", "string", "string"],
  "answerKey": "string",
  "acceptableAnswers": ["string"],
  "tolerance": 0,
  "rubric": [{ "criterion": "string", "marks": 0 }],
  "expectedReasoning": "string",
  "misconceptionProbe": "string"
}
```
Omit `options` for non-MCQ, `tolerance` for non-numeric.

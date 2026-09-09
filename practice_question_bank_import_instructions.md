# Practice Question Bank Import Instructions

This package contains `108` multiple-choice practice questions for Form 4 and Form 5 Additional Mathematics.

## Files

- `practice_question_bank_spm_addmath_mcq.json` — full JSON with metadata and questions.
- `practiceQuestionBank.js` — direct JavaScript export for React Native usage.

## Required data format

Each question uses:

```js
{
  id: "...",
  topicId: "form4-functions",
  topic: "Functions",
  form: "Form 4",
  chapter: "Chapter 1",
  subject: "Additional Mathematics",
  difficulty: "easy | medium | hard",
  skill: "concept | calculation | interpretation | ...",
  question_type: "multiple_choice",
  question: "...",
  options: [
    { id: "A", text: "..." },
    { id: "B", text: "..." },
    { id: "C", text: "..." },
    { id: "D", text: "..." }
  ],
  correctOptionId: "A | B | C | D",
  explanation: "..."
}
```

## Integration instructions for the coding agent

1. Replace the generic generated practice questions with this bank.
2. Do not use open-ended questions in the Practice module.
3. Grade answers using `selectedOptionId === question.correctOptionId`.
4. Display option text using `option.text`, not the whole option object.
5. Use helper functions to support old and new option formats:

```js
function getOptionId(option, index) {
  if (typeof option === "string") return String.fromCharCode(65 + index);
  return option.id ?? String.fromCharCode(65 + index);
}

function getOptionText(option) {
  if (typeof option === "string") return option;
  return option.text ?? option.label ?? "";
}
```

6. Render `question`, `options[].text`, and `explanation` using the same math rendering utility used by the AI Tutor / learning cards.
7. Do not show raw `theta`, `pi`, `x^2`, `\frac`, `\sqrt`, or `[object Object]` in the UI.
8. Topic practice should filter by `topicId` first, then fallback to `topic` if needed.
9. Daily Practice can sample across topics, but should not use more than one near-duplicate question from the same skill in the same session.

## Coverage rule

Each topic has different question skills, such as concept, formula recognition, substitution, interpretation, rule selection, calculation, and common mistake detection. Do not replace them with generic questions like "why is the diagram useful?".

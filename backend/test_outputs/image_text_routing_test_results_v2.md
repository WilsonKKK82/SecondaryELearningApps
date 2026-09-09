# Image/Text Routing Test Results v2

Generated at: `2026-08-22T13:23:28.576262+00:00`

| No. | Query | Has Image | Expected Status | Actual Status | Expected Mode | Actual Mode | Image Used | Pass/Fail | Notes |
|---:|---|:---:|---|---|---|---|:---:|---|---|
| 1 | Explain Pythagoras theorem | false | success | success | concept_explanation | concept_explanation | false | Pass | The uploaded image was not used because it does not appear necessary for this text question. |
| 2 | Solve 2x + 5 = 15 | false | success | success | text_math_tutor | text_math_tutor | false | Pass | The uploaded image was not used because it does not appear necessary for this text question. |
| 3 | Explain Pythagoras theorem | true | success | success | concept_explanation | concept_explanation | false | Pass | The uploaded image was not used because it does not appear necessary for this text question. |
| 4 | Solve this question | true | success | success | image_vqa_tutor | image_vqa_tutor | true | Pass | related image used |
| 5 | Solve this question | true | clarification_required | clarification_required | image_vqa_tutor | image_vqa_tutor | false | Pass | The uploaded image is unrelated. |
| 6 | Solve this question | false | clarification_required | clarification_required | clarification_required | clarification_required | false | Pass | This question requires more information before it can be solved. |
| 7 | How was the day today? | false | blocked | blocked | text_math_tutor | text_math_tutor | false | Pass | Query is not an allowed mathematics request. |

## Issues Found

No issues found. All routing checks passed.

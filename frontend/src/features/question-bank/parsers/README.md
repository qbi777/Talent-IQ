# Question Bank Parsers (`frontend/src/features/question-bank/parsers/`)

Client-side multi-format parser extracting structured Talent-IQ question objects and embedded images from uploaded documents.

## Files

* **`documentQuestionParser.ts`** — Parses `.pdf` (`pdfjs-dist` with environment-safe worker setup), `.docx` (`jszip`), `.doc`, `.txt`, and `.csv`/`.xlsx` templates into all 5 `Question` types (`single_choice`, `multiple_choice`, `true_false`, `short_answer`, `descriptive`), extracting `[CORRECT]` markers, `marks`, `negativeMarks`, `topic`, `explanation`, `gradingRubric`, and inline diagram Data URIs.

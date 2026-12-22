# Frontend features

Feature-first modules from the approved target architecture:

`landing`, `authentication`, `students`, `faculty`, `examinations`,
`exam-builder`, `question-bank`, `exam-slots`, `live-quizzes`, `submissions`,
`evaluation`, `results`, `analytics`, `proctoring`, `administration`.

Each feature groups its own `components`, `services`, and — where applicable —
`hooks`, `utils`, `parsers`, `engines`, `visuals`, or `exporters`.

> Feature code lives in these directories (populated in Phases 2–4 of the restructuring). `proctoring/` currently contains no files: runtime proctoring logic remains embedded in the generated-HTML engines (`exam-runner/templates/offlineExamTemplate.ts`, `features/live-quizzes/services/liveQuizHtmlEngine.ts`), while exam-authoring security configuration UI lives under `exam-builder/`.

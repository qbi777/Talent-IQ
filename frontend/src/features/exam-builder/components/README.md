# Exam Builder Components (`frontend/src/features/exam-builder/components/`)

Authoring UI for Master Papers, branched Session Slots, Live Quiz conversion, security locks, and distribution.

## Files

* **`ExamEditor.tsx`** — Full question bank editor (5 question types, `negativeMarks`, diagrams, Lock Question, Random Question Limit), **Add Slot** creator, **Convert to Live Quiz** modal (both with Passing %, Geo Lock, and Passcode Lock), **Sync Master**, `Save & Sync Data Base`, and Paper/Session deletion triggers.
* **`GeoSecurityCard.tsx`** — Stage 2 GPS geofence configurator (`100m–300m` radius presets, browser permission diagnostics, manual coordinate fallback).
* **`PasscodeSecurityCard.tsx`** — Stage 3 faculty passcode generator/configurator (never saved in generated student HTML).
* **`ShareExamModal.tsx`** — Downloads standalone HTML bundles and opens Gmail Compose with eligible roster emails prefilled in `BCC`.

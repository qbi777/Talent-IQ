# Exam Package Security (`exam-runner/src/security/`)

Cryptographic envelope builders shared by the HTML exam generators and tested by the integration suite.

## Files

* **`examPackageSecurity.ts`** — Implements:
  * **Stage 1 (`TIQ_DATA_V3|`):** Time-window SHA-256 CTR + 16-byte MAC + XOR whitening encryption (`open_anytime` supported when `timeLockEnabled` is `false`).
  * **Stage 2 (`AES-256-GCM`):** Server-verified campus GPS geofence envelope (zero plaintext coordinates stored in generated HTML).
  * **Stage 3 (`PBKDF2-SHA256` + `AES-256-GCM`):** Optional in-person faculty passcode encryption (`15,000` iterations).

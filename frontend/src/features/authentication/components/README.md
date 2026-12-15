# Authentication Components (`frontend/src/features/authentication/components/`)

Faculty and Super Admin sign-in UI.

## Files

* **`AdminLoginView.tsx`** — Authenticates faculty credentials live against the institutional Faculty Directory CSV (`Faculty ID`, `Email ID`, `Passcode`) or Super Admin PBKDF2-SHA256 hash (`100,000` rounds).

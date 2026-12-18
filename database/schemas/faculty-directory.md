# Faculty Directory schema

- **Spreadsheet:** institutional Faculty Directory sheet, read-only from the frontend
- **Source of truth:** `FacultySheetRow` interface and `FACULTY_SHEET_ID` / `FACULTY_SHEET_CSV_URL` in `frontend/src/features/authentication/services/authSession.ts` (lines 6–15)
- **Access path:** `https://docs.google.com/spreadsheets/d/<id>/gviz/tq?tqx=out:csv` fetched directly by the browser — the Apps Script backend is not involved

## Fields

| Field | CSV column (interface name) | Purpose |
| :--- | :--- | :--- |
| `facultyId` | Faculty ID | Login identifier |
| `facultyName` | Faculty Name | Display name used as the session user name |
| `email` | Email ID | Login email; also shown as the session user email |
| `passcode` | Passcode | Per-faculty passcode checked at login |
| `department` | Department | Department spreadsheet resolution key for the session |

## Authentication usage

1. The login form submits Faculty ID + Email + Passcode and a role choice.
2. Faculty role: the browser fetches the CSV above, finds the row by Faculty ID/email, and compares the passcode. A match establishes a `faculty` session.
3. Super Admin role: credentials are checked against salted PBKDF2-SHA256 verifier constants compiled into `authSession.ts` (no plaintext credential is read from the sheet for this role); a match establishes a `super_admin` session.
4. Sessions persist for **30 minutes** (`SESSION_TTL_MS`) across memory, `localStorage`, Cache Storage, `BroadcastChannel`, and `#tiq_auth=` URL-fragment handoffs — see `database/documentation/browser-storage.md`.

Student roster verification does **not** use this sheet; students are verified against the roster embedded in generated HTML / pre-populated result-tab rows.

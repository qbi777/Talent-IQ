/**
 * Student-identity validation shared by the Google Sheets sync layer.
 *
 * A submission is only valid when at least one student identity field
 * (name, email, or ID/register number) is present. Rows/payloads with all
 * three fields blank are phantom submissions (e.g. from stale queued or
 * auto-sync payloads) and must never be written to Google Sheets, counted
 * as attended, or ranked. Legitimate submissions that leave individual
 * questions unanswered still carry identity and remain valid.
 */
export interface StudentIdentityFields {
  name?: string | null;
  email?: string | null;
  id?: string | null;
}

export interface SheetRowIdentityFields {
  studentName?: string | null;
  studentMail?: string | null;
  studentId?: string | null;
}

export function hasValidStudentIdentity(
  identity: StudentIdentityFields | null | undefined
): boolean {
  if (!identity) return false;
  return Boolean(
    String(identity.name || '').trim() ||
      String(identity.email || '').trim() ||
      String(identity.id || '').trim()
  );
}

export function sheetRowHasStudentIdentity(
  row: SheetRowIdentityFields | null | undefined
): boolean {
  if (!row) return false;
  return hasValidStudentIdentity({
    name: row.studentName,
    email: row.studentMail,
    id: row.studentId,
  });
}

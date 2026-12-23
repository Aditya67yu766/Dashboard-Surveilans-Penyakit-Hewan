export const INVESTIGATION_SESSION_DRAFT_PREFIX = "investigasi-form-draft:";

export function clearInvestigationSessionDrafts(): void {
  const storage = window.sessionStorage;
  const keys: string[] = [];

  for (let index = 0; index < storage.length; index += 1) {
    const key = storage.key(index);
    if (key?.startsWith(INVESTIGATION_SESSION_DRAFT_PREFIX)) keys.push(key);
  }

  for (const key of keys) storage.removeItem(key);
}

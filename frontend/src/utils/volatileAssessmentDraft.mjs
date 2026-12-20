// Clinical drafts must not be serialized to Web Storage. This module is scoped
// to the current JavaScript runtime, not to durable browser storage.
const PREFIX = 'noacare_assessment_draft_';
export function draftKeyForUser(user) {
  const id = user?.id ?? user?.user_id;
  if (typeof id === 'number' && (!Number.isSafeInteger(id) || id <= 0)) return null;
  if (typeof id !== 'string' && typeof id !== 'number') return null;
  const text = String(id);
  if (!/^[1-9][0-9]{0,18}$/.test(text) || BigInt(text) > 9223372036854775807n) return null;
  return PREFIX + text;
}

export function createVolatileDraftStore() {
  let activeKey = null;
  let serialized = null;
  return Object.freeze({
    activate(user) { activeKey = draftKeyForUser(user); serialized = null; },
    clear() { activeKey = null; serialized = null; },
    getItem(key) { return activeKey !== null && key === activeKey ? serialized : null; },
    setItem(key, value) {
      if (activeKey === null || key !== activeKey || typeof value !== 'string') return false;
      serialized = value;
      return true;
    },
    removeItem(key) { if (activeKey !== null && key === activeKey) serialized = null; }
  });
}

const legacyPointers = new Set(['noacare_draft_owner','noacare_app_page',
  'noacare_assessment_step','noacare_assessment_patient_id','noacare_assessment_record_id']);

export function clearWorkspaceNavigation(browser) {
  for (const key of ['noacare_active_page','noacare_settings_tab']) {
    try { browser.sessionStorage.removeItem(key); } catch { /* Storage may be disabled. */ }
  }
}

// Never read or restore legacy clinical values. Preserve unrelated preferences.
// Try both stores independently; restricted storage may throw on property access.
export function purgeLegacyAssessmentDrafts(browser) {
  let complete = true;
  for (const name of ['sessionStorage', 'localStorage']) {
    try {
      const storage = browser[name];
      const keys = [];
      for (let i = 0; i < storage.length; i++) {
        const key = storage.key(i);
        if (typeof key === 'string' && (key.startsWith(PREFIX) || legacyPointers.has(key))) keys.push(key);
      }
      for (const key of keys) {
        try { storage.removeItem(key); } catch { complete = false; }
      }
    } catch { complete = false; }
  }
  return complete;
}
export const assessmentDraftMemory = createVolatileDraftStore();

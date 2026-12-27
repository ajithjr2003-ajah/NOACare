/**
 * Deterministic save-before-dashboard navigation decision helper.
 * Supports online server-backed save-before-exit as well as safe offline
 * or unregistered-draft handling without silently dropping clinical inputs.
 */

export const DASHBOARD_EXIT_ACTIONS = Object.freeze({
  WAIT_FOR_SAVE: 'WAIT_FOR_SAVE',
  NAVIGATE_CLEAN: 'NAVIGATE_CLEAN',
  SAVE_THEN_NAVIGATE: 'SAVE_THEN_NAVIGATE',
  CONFIRM_OFFLINE_OR_UNREGISTERED: 'CONFIRM_OFFLINE_OR_UNREGISTERED',
});

export function decideDashboardExit({
  saveInFlight = false,
  needsSave = false,
  canServerSave = false,
  online = true,
} = {}) {
  if (saveInFlight) {
    return {
      action: DASHBOARD_EXIT_ACTIONS.WAIT_FOR_SAVE,
      message: 'Wait for the current save to finish before returning to the dashboard.',
    };
  }
  if (!needsSave) {
    return {
      action: DASHBOARD_EXIT_ACTIONS.NAVIGATE_CLEAN,
      message: '',
    };
  }
  if (online && canServerSave) {
    return {
      action: DASHBOARD_EXIT_ACTIONS.SAVE_THEN_NAVIGATE,
      message: 'Saving current draft to the server before returning to the dashboard…',
    };
  }
  if (!online) {
    return {
      action: DASHBOARD_EXIT_ACTIONS.CONFIRM_OFFLINE_OR_UNREGISTERED,
      message: 'You are currently offline. Unsaved edits are kept only in this open page and cannot reach the server. Leave this assessment anyway?',
    };
  }
  return {
    action: DASHBOARD_EXIT_ACTIONS.CONFIRM_OFFLINE_OR_UNREGISTERED,
    message: 'Leave this assessment? Changes that have not reached the server may be lost.',
  };
}

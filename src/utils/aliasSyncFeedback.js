import i18n from '../i18n';

const publishMessages = {
  'save-animes': ['SYNC_ANIMES', 'pages.aliasSync.saveAnimes'],
  'save-inventory': ['SYNC_INVENTORY', 'pages.aliasSync.saveInventory'],
  'save-notifications': ['SYNC_NOTIFICATIONS', 'pages.aliasSync.saveNotifications'],
};

export function getAliasSyncError(result) {
  let code;
  let actionKey;
  if (result?.status === 'skipped') {
    const reason = result.reason === 'unconfigured'
      ? i18n.t('pages.aliasSync.reasonUnconfigured')
      : i18n.t('pages.aliasSync.reasonNotReady');
    return i18n.t('pages.aliasSync.skippedMsg', { reason });
  }
  if (result?.stage === 'scan') {
    code = 'SYNC_READ';
    actionKey = 'pages.aliasSync.scanAction';
  } else {
    [code, actionKey] = publishMessages[result?.operation] || ['SYNC_UNKNOWN', 'pages.aliasSync.unknownAction'];
  }
  const detail = result?.detail || result?.message;
  return i18n.t('pages.aliasSync.failedMsg', {
    code,
    action: i18n.t(actionKey),
    detail: detail ? i18n.t('pages.aliasSync.detailPrefix', { detail }) : '',
  });
}

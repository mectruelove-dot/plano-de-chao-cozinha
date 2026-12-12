export const PREFERENCE_SETTING_IDS = new Set([
  'theme',
  'appearance',
  'profile',
  'route-categories',
  'launch-config',
  'photo-captions',
  'report-template',
  'trash-retention'
]);

const PREFERENCES_APP = 'plano-chao-cozinha-preferences';

export function buildPreferencesExport(settings) {
  const preferences = (Array.isArray(settings) ? settings : [])
    .filter(setting => PREFERENCE_SETTING_IDS.has(setting?.id) && Object.hasOwn(setting, 'value'))
    .map(({ id, value }) => ({ id, value }));
  return { app: PREFERENCES_APP, schemaVersion: 1, exportedAt: new Date().toISOString(), preferences };
}

export function parsePreferencesExport(text) {
  let parsed;
  try { parsed = JSON.parse(text); }
  catch { throw new Error('O arquivo não parece ser um JSON válido de preferências.'); }
  if (parsed?.app !== PREFERENCES_APP || parsed.schemaVersion !== 1 || !Array.isArray(parsed.preferences)) {
    throw new Error('Este arquivo não é uma exportação compatível de preferências.');
  }
  const seen = new Set();
  for (const setting of parsed.preferences) {
    if (!setting || typeof setting.id !== 'string' || !PREFERENCE_SETTING_IDS.has(setting.id) || !Object.hasOwn(setting, 'value')) {
      throw new Error('O arquivo contém uma preferência não permitida ou incompleta.');
    }
    if (seen.has(setting.id)) throw new Error('O arquivo contém preferências repetidas.');
    seen.add(setting.id);
  }
  return parsed;
}

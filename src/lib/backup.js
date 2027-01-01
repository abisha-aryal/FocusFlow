export const BACKUP_FORMAT = 'focusflow-backup'
export const BACKUP_VERSION = 1
export const BACKUP_COLLECTIONS = ['assignments', 'subjects', 'topics', 'events', 'goals', 'todos', 'sessions']
const SENSITIVE_KEY = /password|secret|access.?token|refresh.?token|credential|api.?key|database.?url/i
const LEGACY_METADATA = new Set(['createdAt', 'exportedAt', 'format', 'version'])

function containsSensitiveField(value) {
  if (!value || typeof value !== 'object') return false
  return Object.entries(value).some(([key, child]) => SENSITIVE_KEY.test(key) || containsSensitiveField(child))
}

export function createBackup(collections, exportedAt = new Date().toISOString()) {
  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt,
    collections: Object.fromEntries(BACKUP_COLLECTIONS.map((name) => [name, collections[name] || []])),
  }
}

export function validateBackup(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new TypeError('Choose a FocusFlow JSON backup file.')
  }

  const backup = value.format === BACKUP_FORMAT && value.version === BACKUP_VERSION
    ? value
    : normalizeLegacyBackup(value)
  if (!backup.collections || typeof backup.collections !== 'object' || Array.isArray(backup.collections) ||
    Object.keys(backup).some((key) => !['format', 'version', 'exportedAt', 'collections'].includes(key)) ||
    Object.keys(backup.collections).some((key) => !BACKUP_COLLECTIONS.includes(key))) {
    throw new TypeError('Choose a FocusFlow JSON backup file.')
  }

  const available = BACKUP_COLLECTIONS.filter((name) => Object.hasOwn(backup.collections, name))
  if (!available.length) throw new TypeError('This backup does not contain any FocusFlow data.')

  for (const name of available) {
    const items = backup.collections[name]
    if (!Array.isArray(items) || items.some((item) =>
      !item || typeof item !== 'object' || Array.isArray(item) ||
      typeof item.id !== 'string' || !item.id.trim() || containsSensitiveField(item))) {
      throw new TypeError(`The ${name} data in this backup is not valid.`)
    }
  }
  return backup
}

function normalizeLegacyBackup(value) {
  const collections = BACKUP_COLLECTIONS.filter((name) => Object.hasOwn(value, name))
  const allowedKeys = new Set([...BACKUP_COLLECTIONS, ...LEGACY_METADATA])
  if (!collections.length || Object.keys(value).some((key) => !allowedKeys.has(key))) {
    throw new TypeError('Choose a FocusFlow JSON backup file.')
  }
  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    ...(typeof value.exportedAt === 'string' && { exportedAt: value.exportedAt }),
    collections: Object.fromEntries(collections.map((name) => [name, value[name]])),
  }
}

export function mergeBackup(current, backup) {
  const validated = validateBackup(backup)
  const result = {}
  let added = 0
  let kept = 0

  for (const name of BACKUP_COLLECTIONS) {
    const existing = Array.isArray(current[name]) ? current[name] : []
    const items = [...existing]
    const ids = new Set(existing.map((item) => item.id))
    for (const item of validated.collections[name] || []) {
      if (ids.has(item.id)) kept += 1
      else {
        ids.add(item.id)
        items.push(item)
        added += 1
      }
    }
    result[name] = items
  }
  return { collections: result, added, kept }
}

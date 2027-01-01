export const BACKUP_FORMAT = 'focusflow-backup'
export const BACKUP_VERSION = 1
export const BACKUP_COLLECTIONS = ['assignments', 'subjects', 'topics', 'events', 'goals', 'todos', 'sessions']
const SENSITIVE_KEY = /password|secret|access.?token|refresh.?token|credential|api.?key|database.?url/i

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
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
    value.format !== BACKUP_FORMAT || value.version !== BACKUP_VERSION ||
    !value.collections || typeof value.collections !== 'object' || Array.isArray(value.collections) ||
    Object.keys(value).some((key) => !['format', 'version', 'exportedAt', 'collections'].includes(key)) ||
    Object.keys(value.collections).some((key) => !BACKUP_COLLECTIONS.includes(key))) {
    throw new TypeError('Choose a FocusFlow JSON backup file.')
  }

  const available = BACKUP_COLLECTIONS.filter((name) => Object.hasOwn(value.collections, name))
  if (!available.length) throw new TypeError('This backup does not contain any FocusFlow data.')

  for (const name of available) {
    const items = value.collections[name]
    if (!Array.isArray(items) || items.some((item) =>
      !item || typeof item !== 'object' || Array.isArray(item) ||
      typeof item.id !== 'string' || !item.id.trim() || containsSensitiveField(item))) {
      throw new TypeError(`The ${name} data in this backup is not valid.`)
    }
  }
  return value
}

export function mergeBackup(current, backup) {
  const validated = validateBackup(backup)
  const result = {}
  let added = 0
  let kept = 0

  for (const name of BACKUP_COLLECTIONS) {
    const existing = Array.isArray(current[name]) ? current[name] : []
    const items = new Map(existing.map((item) => [item.id, item]))
    for (const item of validated.collections[name] || []) {
      if (items.has(item.id)) kept += 1
      else {
        items.set(item.id, item)
        added += 1
      }
    }
    result[name] = [...items.values()]
  }
  return { collections: result, added, kept }
}

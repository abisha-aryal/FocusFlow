import { useCallback, useSyncExternalStore } from 'react'

// these are shared between your devices; everything else stays on this device
export const SYNCED = ['subjects', 'topics', 'assignments', 'events', 'goals', 'todos', 'sessions', 'habits']

const cache = new Map()
const listeners = new Set()
let activeAccount = localStorage.getItem('focusflow:activeAccount') || ''
const emit = () => listeners.forEach((fn) => fn())

const ACCOUNT_SCOPED = new Set([
  ...SYNCED, 'outbox', 'cursor', 'syncVersion', 'timer', 'timerSubject', 'token', 'user', 'preferences',
])
const storageKey = (key) =>
  activeAccount && ACCOUNT_SCOPED.has(key)
    ? `focusflow:account:${activeAccount}:${key}`
    : 'focusflow:' + key

export const subscribe = (fn) => {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

export function read(key, fallback) {
  if (!cache.has(key)) {
    let value = fallback
    try {
      const saved = localStorage.getItem(storageKey(key))
      if (saved) value = JSON.parse(saved)
    } catch {
      // unreadable storage: use the fallback
    }
    cache.set(key, value)
  }
  return cache.get(key)
}

export function write(key, value) {
  cache.set(key, value)
  try {
    localStorage.setItem(storageKey(key), JSON.stringify(value))
  } catch {
    // storage full or blocked: keep it in memory
  }
  emit()
}

export function clear(key) {
  cache.delete(key)
  try {
    localStorage.removeItem(storageKey(key))
  } catch {
    // The value remains absent from the in-memory cache.
  }
  emit()
}

export function activateAccount(userId) {
  if (!userId || userId === activeAccount) return
  activeAccount = userId
  try {
    localStorage.setItem('focusflow:activeAccount', userId)
  } catch {
    // The active account remains scoped in memory for this page session.
  }
  cache.clear()
  emit()
}

// remember what changed, so it can be sent to the server (also after being offline)
function queueChanges(collection, before, after) {
  const old = new Map(before.map((i) => [i.id, i]))
  const outbox = { ...read('outbox', {}) }
  const latest = Object.values(outbox).reduce((max, change) => Math.max(max, change.at || 0), 0)
  const at = Math.max(Date.now(), latest + 1)
  for (const item of after) {
    if (old.get(item.id) !== item) outbox[`${collection}/${item.id}`] = { collection, id: item.id, data: item, at }
    old.delete(item.id)
  }
  for (const id of old.keys()) outbox[`${collection}/${id}`] = { collection, id, data: null, at }
  write('outbox', outbox)
}

export function useStored(key, fallback) {
  const value = useSyncExternalStore(subscribe, () => read(key, fallback))
  const setValue = useCallback(
    (next) => {
      const before = read(key, fallback)
      const after = typeof next === 'function' ? next(before) : next
      if (SYNCED.includes(key)) queueChanges(key, before, after)
      write(key, after)
    },
    [key],
  )
  return [value, setValue]
}

// another tab changed something
window.addEventListener('storage', (event) => {
  if (event.key === 'focusflow:activeAccount') activeAccount = event.newValue || ''
  cache.clear()
  emit()
})

export const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7)

import { useCallback, useSyncExternalStore } from 'react'

// these are shared between your devices; everything else stays on this device
export const SYNCED = ['assignments', 'subjects', 'topics', 'events', 'goals', 'todos', 'sessions']

const cache = new Map()
const listeners = new Set()
const emit = () => listeners.forEach((fn) => fn())

export const subscribe = (fn) => {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

export function read(key, fallback) {
  if (!cache.has(key)) {
    let value = fallback
    try {
      const saved = localStorage.getItem('focusflow:' + key)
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
    localStorage.setItem('focusflow:' + key, JSON.stringify(value))
  } catch {
    // storage full or blocked: keep it in memory
  }
  emit()
}

// remember what changed, so it can be sent to the server (also after being offline)
function queueChanges(collection, before, after) {
  const old = new Map(before.map((i) => [i.id, i]))
  const outbox = { ...read('outbox', {}) }
  const at = Date.now()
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
window.addEventListener('storage', () => {
  cache.clear()
  emit()
})

export const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7)

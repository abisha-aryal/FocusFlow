import { read, subscribe, SYNCED, write } from './storage'

export const API = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '')

const status = (text) => {
  if (read('syncStatus', '') !== text) write('syncStatus', text)
}

const post = (path, body, token) =>
  fetch(API + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
    body: JSON.stringify(body),
  })

export async function login(password) {
  const res = await post('/login', { password })
  const body = await res.json()
  if (!res.ok) throw new Error(body.error)
  // upload what this device already has; at = 1 means the server's copy wins if both exist
  const outbox = { ...read('outbox', {}) }
  for (const collection of SYNCED) {
    for (const item of read(collection, [])) {
      outbox[`${collection}/${item.id}`] ??= { collection, id: item.id, data: item, at: 1 }
    }
  }
  write('outbox', outbox)
  write('cursor', 0)
  write('token', body.token)
  await syncNow()
}

export const logout = () => {
  write('token', '')
  status('')
}

function apply(changes, sent) {
  const outbox = read('outbox', {})
  for (const collection of SYNCED) {
    // skip items you edited again while this request was on its way
    const mine = changes.filter((c) => {
      const key = `${collection}/${c.id}`
      return c.collection === collection && (!outbox[key] || outbox[key].at === sent[key]?.at)
    })
    if (!mine.length) continue
    const items = new Map(read(collection, []).map((i) => [i.id, i]))
    let changed = false
    for (const c of mine) {
      if (c.data === null) changed = items.delete(c.id) || changed
      else if (JSON.stringify(items.get(c.id)) !== JSON.stringify(c.data)) {
        items.set(c.id, c.data)
        changed = true
      }
    }
    if (changed) write(collection, [...items.values()])
  }
}

let busy = false

export async function syncNow() {
  const token = read('token', '')
  if (!API || !token || busy) return
  busy = true
  try {
    const sent = { ...read('outbox', {}) }
    const res = await post('/sync', { since: read('cursor', 0), changes: Object.values(sent) }, token)
    if (res.status === 401) {
      write('token', '')
      status('Please log in again')
      return
    }
    if (!res.ok) throw new Error()
    const body = await res.json()
    apply(body.changes, sent)
    const left = { ...read('outbox', {}) }
    for (const key in sent) if (left[key]?.at === sent[key].at) delete left[key]
    write('outbox', left)
    write('cursor', body.cursor)
    status('Synced at ' + new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }))
  } catch {
    status('Offline. Your changes are saved here and will sync later.')
  } finally {
    busy = false
  }
}

export function startSync() {
  let pending
  let last = read('outbox', {})
  const stop = subscribe(() => {
    const outbox = read('outbox', {})
    if (outbox === last) return
    last = outbox
    clearTimeout(pending)
    if (Object.keys(outbox).length) pending = setTimeout(syncNow, 1500)
  })
  const wake = () => document.visibilityState === 'visible' && syncNow()
  const id = setInterval(wake, 20000)
  window.addEventListener('online', wake)
  document.addEventListener('visibilitychange', wake)
  syncNow()
  return () => {
    stop()
    clearInterval(id)
    clearTimeout(pending)
    window.removeEventListener('online', wake)
    document.removeEventListener('visibilitychange', wake)
  }
}

// lets the server notify this device when the app is closed
export async function enablePush() {
  const token = read('token', '')
  if (!API || !token || !('PushManager' in window) || Notification.permission !== 'granted') return false
  try {
    const res = await fetch(API + '/push/key', { headers: { Authorization: `Bearer ${token}` } })
    const { key } = await res.json()
    const bytes = Uint8Array.from(atob(key.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))
    const worker = await navigator.serviceWorker.ready
    const sub = (await worker.pushManager.getSubscription()) ||
      (await worker.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes }))
    const saved = await post('/push/subscribe', { sub: sub.toJSON(), tz: -new Date().getTimezoneOffset() }, token)
    return saved.ok
  } catch {
    return false
  }
}

export function pushTimer(endsAt, mode) {
  const token = read('token', '')
  if (API && token) post('/push/timer', { endsAt, mode }, token).catch(() => {})
}

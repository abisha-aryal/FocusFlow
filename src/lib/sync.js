import { activateAccount, clear, read, subscribe, SYNCED, write } from './storage'
import { timezoneOffsetMinutes } from './timezone'

const configuredApi = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '')
const loopbackHosts = new Set(['localhost', '127.0.0.1', '[::1]'])
const API = (() => {
  if (!configuredApi) return ''
  const url = new URL(configuredApi, window.location.origin)
  if (loopbackHosts.has(window.location.hostname) && loopbackHosts.has(url.hostname)) {
    url.hostname = window.location.hostname
  }
  return url.toString().replace(/\/$/, '')
})()
export { API }

const status = (text) => {
  if (read('syncStatus', '') !== text) write('syncStatus', text)
}

const post = (path, body) =>
  fetch(API + path, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })

export async function login(email, password) {
  if (typeof email === 'string' && email.includes('@')) {
    const res = await post('/login', { email, password })
    const body = await res.json()
    if (!res.ok) throw new Error(body.error)
    activateAccount(body.user.id)
    write('user', body.user)
    clear('token')
    await syncNow()
    return body.user
  }
  // Backward-compatible local/server password login
  const res = await post('/login', { password })
  const body = await res.json()
  if (!res.ok) throw new Error(body.error)
  activateAccount(body.user.id)
  write('user', body.user)
  // Keep the new account's outbox separate from the previous local profile.
  const outbox = { ...read('outbox', {}) }
  for (const collection of SYNCED) {
    for (const item of read(collection, [])) {
      outbox[`${collection}/${item.id}`] ??= { collection, id: item.id, data: item, at: 1 }
    }
  }
  write('outbox', outbox)
  write('cursor', 0)
  clear('token')
  await syncNow()
  return body.user
}

export async function register({ name, email, password }) {
  const res = await post('/register', { name, email, password })
  const body = await res.json()
  if (!res.ok) throw new Error(body.error)
  activateAccount(body.user.id)
  write('user', body.user)
  clear('token')
  await syncNow()
  return body.user
}

export async function resetPassword(email) {
  const res = await post('/password-reset/request', { email })
  const body = await res.json()
  if (!res.ok) throw new Error(body.error)
  return body
}

export async function completePasswordReset(token, password) {
  const res = await post('/password-reset/confirm', { token, password })
  const body = await res.json()
  if (!res.ok) throw new Error(body.error || 'Could not reset the password.')
  return body
}

export async function fetchSession() {
  if (!API) return null
  const res = await fetch(API + '/session', { credentials: 'include' })
  if (res.status === 401) return null
  const body = await res.json()
  if (!res.ok) throw new Error(body.error || 'Could not verify the current session.')
  return body.user
}

export async function fetchPreferences() {
  if (!API || !read('user', null)) throw new Error('Log in to load your account preferences.')
  const res = await fetch(API + '/preferences', { credentials: 'include' })
  const body = await res.json()
  if (!res.ok) throw new Error(body.error || 'Could not load preferences.')
  return body
}

export async function savePreferences(value) {
  if (!API || !read('user', null)) throw new Error('Log in to save your account preferences.')
  const res = await fetch(API + '/preferences', {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(value),
  })
  const body = await res.json()
  if (!res.ok) throw new Error(body.error || 'Could not save preferences.')
  return body
}

export async function logout() {
  if (API) {
    const res = await post('/logout', {})
    if (!res.ok) throw new Error('Could not log out from this device.')
  }
  clear('token')
  write('user', null)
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
  const user = read('user', null)
  if (!API || !user || busy) return
  const accountId = user.id
  busy = true
  try {
    const sent = { ...read('outbox', {}) }
    const changes = Object.values(sent).filter((change) => SYNCED.includes(change.collection))
    const res = await post('/sync', { since: read('cursor', 0), changes })
    if (res.status === 401) {
      clear('token')
      write('user', null)
      status('Please log in again')
      return
    }
    if (!res.ok) throw new Error()
    const body = await res.json()
    if (read('user', null)?.id !== accountId) return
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
  if (!API || !read('user', null) || !('PushManager' in window) || Notification.permission !== 'granted') return false
  try {
    const res = await fetch(API + '/push/key', { credentials: 'include' })
    const { key } = await res.json()
    const bytes = Uint8Array.from(atob(key.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))
    const worker = await navigator.serviceWorker.ready
    const sub = (await worker.pushManager.getSubscription()) ||
      (await worker.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes }))
    const timezone = read('preferences', {}).timezone || 'Asia/Kathmandu'
    const saved = await post('/push/subscribe', {
      sub: sub.toJSON(),
      tz: timezoneOffsetMinutes(timezone, new Date()),
    })
    return saved.ok
  } catch {
    return false
  }
}

export function pushTimer(endsAt, mode) {
  if (read('preferences', {}).notifications?.focus === false) return
  if (API && read('user', null)) post('/push/timer', { endsAt, mode }).catch(() => {})
}

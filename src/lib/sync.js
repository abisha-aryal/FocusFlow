import { activateAccount, clear, read, subscribe, SYNCED, write } from './storage'
import { timezoneOffsetMinutes } from './timezone'
import { resolveApiUrl } from './api-url'

const API = resolveApiUrl(import.meta.env.VITE_API_URL, window.location.hostname, window.location.origin)
export { API }
const usesBearerAuth = API && new URL(API).origin !== window.location.origin

const status = (text) => {
  if (read('syncStatus', '') !== text) write('syncStatus', text)
}

async function request(path, options = {}) {
  const accountId = read('user', null)?.id
  const headers = new Headers(options.headers || {})
  const token = read('token', '')
  if (token) headers.set('Authorization', `Bearer ${token}`)
  if (usesBearerAuth && ['/login', '/register'].includes(path)) headers.set('X-Auth-Mode', 'bearer')
  const response = await fetch(API + path, { ...options, credentials: 'include', headers })
  const refreshed = response.headers.get('X-FocusFlow-Token')
  if (refreshed && accountId && read('user', null)?.id === accountId) write('token', refreshed)
  return response
}

const post = (path, body) => request(path, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
})

const saveSession = (user, token) => {
  activateAccount(user.id)
  write('user', user)
  if (token) write('token', token)
  else clear('token')
}

export async function login(email, password) {
  if (typeof email === 'string' && email.includes('@')) {
    const res = await post('/login', { email, password })
    const body = await res.json()
    if (!res.ok) throw new Error(body.error)
    saveSession(body.user, body.token)
    await syncNow()
    return body.user
  }
  // Backward-compatible local/server password login
  const res = await post('/login', { password })
  const body = await res.json()
  if (!res.ok) throw new Error(body.error)
  saveSession(body.user, body.token)
  // Keep the new account's outbox separate from the previous local profile.
  const outbox = { ...read('outbox', {}) }
  for (const collection of SYNCED) {
    for (const item of read(collection, [])) {
      outbox[`${collection}/${item.id}`] ??= { collection, id: item.id, data: item, at: 1 }
    }
  }
  write('outbox', outbox)
  write('cursor', 0)
  await syncNow()
  return body.user
}

export async function register({ name, email, password }) {
  const res = await post('/register', { name, email, password })
  const body = await res.json()
  if (!res.ok) throw new Error(body.error)
  saveSession(body.user, body.token)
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
  const res = await request('/session')
  if (res.status === 401) {
    clear('token')
    return null
  }
  const body = await res.json()
  if (!res.ok) throw new Error(body.error || 'Could not verify the current session.')
  return body.user
}

export async function fetchPreferences() {
  if (!API || !read('user', null)) throw new Error('Log in to load your account preferences.')
  const res = await request('/preferences')
  const body = await res.json()
  if (!res.ok) throw new Error(body.error || 'Could not load preferences.')
  return body
}

export async function savePreferences(value) {
  if (!API || !read('user', null)) throw new Error('Log in to save your account preferences.')
  const res = await request('/preferences', {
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
  let failure
  if (API) {
    try {
      const res = await post('/logout', {})
      if (!res.ok) failure = new Error('Could not log out from this device.')
    } catch (error) {
      failure = error
    }
  }
  clear('token')
  write('user', null)
  status(failure ? 'Logged out on this device. Unsynced changes will sync after you log in again.' : '')
  if (failure) throw failure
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

async function syncOnce() {
  const user = read('user', null)
  if (!API || !user) return
  const accountId = user.id
  try {
    const sent = { ...read('outbox', {}) }
    const changes = Object.values(sent).filter((change) => SYNCED.includes(change.collection))
    const res = await post('/sync', { since: read('cursor', 0), changes })
    if (res.status === 401) {
      if (read('user', null)?.id === accountId) {
        clear('token')
        write('user', null)
        status('Please log in again')
      }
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
    if (read('user', null)?.id === accountId) status('Offline, will sync later')
  }
}

let syncInFlight = null
let syncRequested = false

export function syncNow() {
  if (!API || !read('user', null)) return Promise.resolve()
  syncRequested = true
  if (syncInFlight) return syncInFlight
  syncInFlight = (async () => {
    try {
      while (syncRequested) {
        syncRequested = false
        await syncOnce()
      }
    } finally {
      syncInFlight = null
      if (syncRequested) await syncNow()
    }
  })()
  return syncInFlight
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
  window.addEventListener('focus', wake)
  document.addEventListener('visibilitychange', wake)
  syncNow()
  return () => {
    stop()
    clearInterval(id)
    clearTimeout(pending)
    window.removeEventListener('online', wake)
    window.removeEventListener('focus', wake)
    document.removeEventListener('visibilitychange', wake)
  }
}

// lets the server notify this device when the app is closed
export async function enablePush() {
  if (!API || !read('user', null) || !('PushManager' in window) || Notification.permission !== 'granted') return false
  try {
    const res = await request('/push/key')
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

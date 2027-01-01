import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import vm from 'node:vm'

async function loadHandlers({ cacheNames = [], fetchAsset } = {}) {
  const handlers = new Map()
  const deletedCaches = []
  const cachedAssets = []
  const state = { claimed: false, skippedWaiting: false, cacheName: null }
  const self = {
    location: { origin: 'https://focusflow.test' },
    registration: { scope: 'https://focusflow.test/' },
    clients: { claim: async () => { state.claimed = true } },
    addEventListener: (name, handler) => handlers.set(name, handler),
    skipWaiting: async () => { state.skippedWaiting = true },
  }
  const caches = {
    match: async () => undefined,
    keys: async () => cacheNames,
    delete: async (name) => { deletedCaches.push(name) },
    open: async (name) => {
      state.cacheName = name
      return { put: async (url) => cachedAssets.push(String(url)) }
    },
  }
  const source = await readFile(new URL('../../public/sw.js', import.meta.url), 'utf8')
  const fetch = fetchAsset || (async () => ({ ok: true, clone() { return this }, text: async () => '' }))
  vm.runInNewContext(source, { self, URL, caches, fetch })
  return { handlers, state, deletedCaches, cachedAssets }
}

test('does not intercept private API requests for caching', async () => {
  const { handlers } = await loadHandlers()
  for (const path of ['/session', '/preferences', '/sync', 'https://focusflow-qzsg.onrender.com/sync']) {
    let intercepted = false
    handlers.get('fetch')({
      request: {
        method: 'GET',
        url: path.startsWith('https://') ? path : `https://focusflow.test${path}`,
        mode: 'cors',
        destination: '',
      },
      respondWith: () => { intercepted = true },
    })
    assert.equal(intercepted, false, `${path} must not be cached`)
  }
})

test('handles app scripts through the static asset cache', async () => {
  const { handlers } = await loadHandlers()
  let intercepted = false
  handlers.get('fetch')({
    request: {
      method: 'GET',
      url: 'https://focusflow.test/assets/app.js',
      mode: 'cors',
      destination: 'script',
    },
    respondWith: () => { intercepted = true },
  })
  assert.equal(intercepted, true)
})

test('activates the new app worker immediately and removes older FocusFlow caches', async () => {
  const { handlers, state, deletedCaches } = await loadHandlers({
    cacheNames: ['focusflow-app-v2', 'focusflow-app-v3', 'unrelated-cache'],
  })
  let activation
  handlers.get('activate')({ waitUntil: (promise) => { activation = promise } })
  await activation

  assert.deepEqual(deletedCaches, ['focusflow-app-v2'])
  assert.equal(state.claimed, true)
})

test('installs the current app shell and static assets before taking over clients', async () => {
  const { handlers, state, cachedAssets } = await loadHandlers({
    fetchAsset: async () => ({
      ok: true,
      clone() { return this },
      text: async () => '<script src="./assets/app.js"></script><link href="./assets/app.css">',
    }),
  })
  let installation
  handlers.get('install')({ waitUntil: (promise) => { installation = promise } })
  await installation

  assert.equal(state.cacheName, 'focusflow-app-v3')
  assert.equal(state.skippedWaiting, true)
  assert.deepEqual(cachedAssets, [
    'https://focusflow.test/',
    'https://focusflow.test/assets/app.js',
    'https://focusflow.test/assets/app.css',
  ])
})

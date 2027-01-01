import test from 'node:test'
import assert from 'node:assert/strict'
import { checkForNewBuild } from './app-version.js'

const documentFor = (script, styles = []) => ({
  querySelector(selector) {
    return selector === 'script[type="module"][src]' && script
      ? { getAttribute: () => script }
      : null
  },
  querySelectorAll: () => styles.map((href) => ({ getAttribute: () => href })),
})

const parseHtml = (html) => {
  const [script, ...styles] = html.split('\n')
  return documentFor(script, styles)
}

test('reloads only when the installed app assets differ from the latest build', async () => {
  let reloads = 0
  const fetchLatestHtml = async () => ({
    ok: true,
    text: async () => '/assets/new.js\n/assets/new.css',
  })

  const changed = await checkForNewBuild({
    document: documentFor('/assets/old.js', ['/assets/old.css']),
    fetchLatestHtml,
    parseHtml,
    reload: () => { reloads += 1 },
  })
  const same = await checkForNewBuild({
    document: documentFor('/assets/new.js', ['/assets/new.css']),
    fetchLatestHtml,
    parseHtml,
    reload: () => { reloads += 1 },
  })

  assert.equal(changed, true)
  assert.equal(same, false)
  assert.equal(reloads, 1)
})

test('does not reload when there is no current build signature', async () => {
  const reloaded = await checkForNewBuild({
    document: documentFor(''),
    fetchLatestHtml: async () => { throw new Error('must not fetch') },
    parseHtml,
    reload: () => assert.fail('must not reload'),
  })

  assert.equal(reloaded, false)
})

test('reports an unavailable update check without reloading', async () => {
  let reloaded = false
  await assert.rejects(checkForNewBuild({
    document: documentFor('/assets/current.js'),
    fetchLatestHtml: async () => ({ ok: false, status: 503 }),
    parseHtml,
    reload: () => { reloaded = true },
  }), /503/)
  assert.equal(reloaded, false)
})

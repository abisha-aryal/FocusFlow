import test from 'node:test'
import assert from 'node:assert/strict'
import { resolveApiUrl } from './api-url.js'

test('defaults GitHub Pages to the FocusFlow Render API', () => {
  assert.equal(
    resolveApiUrl('', 'abisha-aryal.github.io', 'https://abisha-aryal.github.io'),
    'https://focusflow-qzsg.onrender.com',
  )
})

test('uses an explicit API URL override and leaves other local origins unconfigured', () => {
  assert.equal(
    resolveApiUrl('https://api.example.test/', 'abisha-aryal.github.io', 'https://abisha-aryal.github.io'),
    'https://api.example.test',
  )
  assert.equal(resolveApiUrl('', 'localhost', 'http://localhost:5173'), '')
})

test('keeps loopback API requests on the current local host', () => {
  assert.equal(
    resolveApiUrl('http://127.0.0.1:3300', 'localhost', 'http://localhost:5173'),
    'http://localhost:3300',
  )
})

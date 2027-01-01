import test from 'node:test'
import assert from 'node:assert/strict'
import { BACKUP_COLLECTIONS, createBackup, LEGACY_IMPORT_DECISION, mergeBackup, readLegacyBackup, validateBackup } from './backup.js'

test('creates backups without account credentials or browser settings', () => {
  const backup = createBackup({ todos: [{ id: 'todo-1', title: 'Review' }] }, '2027-01-01T00:00:00.000Z')
  assert.equal(backup.format, 'focusflow-backup')
  assert.deepEqual(backup.collections.todos, [{ id: 'todo-1', title: 'Review' }])
  assert.deepEqual(backup.collections.assignments, [])
  assert.equal('user' in backup, false)
  assert.equal('preferences' in backup, false)
})

test('imports only new record IDs and never overwrites existing records', () => {
  const current = {
    todos: [{ id: 'same', title: 'Existing value' }],
    subjects: [],
  }
  const backup = {
    format: 'focusflow-backup',
    version: 1,
    collections: {
      todos: [
        { id: 'same', title: 'Imported overwrite attempt' },
        { id: 'new', title: 'New record' },
        { id: 'new', title: 'Duplicate in file' },
      ],
      subjects: [{ id: 'subject-1', name: 'Physics' }],
    },
  }
  const result = mergeBackup(current, backup)
  assert.deepEqual(result.collections.todos, [
    { id: 'same', title: 'Existing value' },
    { id: 'new', title: 'New record' },
  ])
  assert.equal(result.added, 2)
  assert.equal(result.kept, 2)
})

test('merges flat legacy backups across all supported collections without changing existing rows', () => {
  const current = {
    todos: [
      { id: 'legacy-todos', title: 'Existing task' },
      { id: 'legacy-todos', title: 'Existing duplicate' },
    ],
  }
  const oldBackup = Object.fromEntries(
    BACKUP_COLLECTIONS.map((name) => [name, [{ id: `legacy-${name}`, title: `Imported ${name}` }]]),
  )

  const result = mergeBackup(current, oldBackup)

  assert.deepEqual(result.collections.todos.slice(0, 2), current.todos)
  assert.equal(result.added, BACKUP_COLLECTIONS.length - 1)
  assert.equal(result.kept, 1)
  for (const name of BACKUP_COLLECTIONS) {
    assert.equal(result.collections[name].some((item) => item.id === `legacy-${name}`), true)
  }
})

test('reads old localStorage collections without deleting the original keys or offering them twice', () => {
  const oldTodos = JSON.stringify([{ id: 'old-task', title: 'Keep me' }])
  const values = new Map([['focusflow:todos', oldTodos]])
  const storage = {
    getItem: (key) => values.get(key) ?? null,
  }
  const backup = readLegacyBackup(storage)

  assert.deepEqual(backup.collections.todos, [{ id: 'old-task', title: 'Keep me' }])
  assert.equal(values.get('focusflow:todos'), oldTodos)
  values.set(LEGACY_IMPORT_DECISION, 'accepted:account-1')
  assert.equal(readLegacyBackup(storage), null)
})

test('rejects unsupported or malformed backup data', () => {
  assert.throws(() => validateBackup({}), /FocusFlow JSON backup/)
  assert.throws(() => validateBackup({
    format: 'focusflow-backup', version: 1, collections: { todos: [{ title: 'No ID' }] },
  }), /todos data/)
  assert.throws(() => validateBackup({
    format: 'focusflow-backup', version: 1,
    collections: { todos: [{ id: 'todo-1', title: 'Task', apiKey: 'should-not-import' }] },
  }), /todos data/)
})

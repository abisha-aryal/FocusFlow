import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { PGlite } from '@electric-sql/pglite'
import { importLegacyItems } from './normalized-sync.js'

const migrationUrl = new URL('../prisma/migrations/20261231000000_init/migration.sql', import.meta.url)
const normalizedMigrationUrl = new URL('../prisma/migrations/20270101030000_normalized_sync/migration.sql', import.meta.url)
const alignmentMigrationUrl = new URL('../prisma/migrations/20270101040000_normalized_schema_alignment/migration.sql', import.meta.url)
const topicIndexMigrationUrl = new URL('../prisma/migrations/20270101050000_topics_subject_index/migration.sql', import.meta.url)

test('initial migration preserves legacy sync data and adds account ownership', async () => {
  const db = new PGlite()
  try {
    await db.exec(`
      CREATE SEQUENCE items_seq;
      CREATE TABLE items (
        collection text NOT NULL,
        id text NOT NULL,
        data jsonb,
        at bigint NOT NULL,
        seq bigint NOT NULL,
        PRIMARY KEY (collection, id)
      );
      INSERT INTO items (collection, id, data, at, seq)
      VALUES ('todos', 'legacy-task', '{"title":"Keep this task"}', 1, 1);
      CREATE TABLE settings (name text PRIMARY KEY, value jsonb NOT NULL);
      CREATE TABLE push_subs (endpoint text PRIMARY KEY, sub jsonb NOT NULL, tz integer NOT NULL);
      CREATE TABLE push_sent (key text PRIMARY KEY);
    `)
    const migration = await readFile(migrationUrl, 'utf8')
    await db.exec(migration)
    const normalizedMigration = await readFile(normalizedMigrationUrl, 'utf8')
    await db.exec(normalizedMigration)
    const alignmentMigration = await readFile(alignmentMigrationUrl, 'utf8')
    await db.exec(alignmentMigration)
    const topicIndexMigration = await readFile(topicIndexMigrationUrl, 'utf8')
    await db.exec(topicIndexMigration)

    const legacy = await db.query(
      'SELECT owner_id, data->>\'title\' AS title FROM items WHERE id = $1',
      ['legacy-task'],
    )
    assert.deepEqual(legacy.rows, [{ owner_id: 'legacy-focusflow', title: 'Keep this task' }])

    const tables = await db.query(
      `SELECT table_name FROM information_schema.tables
       WHERE table_schema = 'public' AND table_name IN
         ('users', 'subjects', 'chapters', 'topics', 'tasks', 'assignments',
          'calendar_events', 'focus_sessions', 'reminders', 'password_reset')`,
    )
    assert.equal(tables.rows.length, 10)

    const userConstraint = await db.query(
      `SELECT constraint_name FROM information_schema.table_constraints
       WHERE table_name = 'subjects' AND constraint_type = 'FOREIGN KEY'`,
    )
    assert.equal(userConstraint.rows.length, 1)

    const newTables = await db.query(
      `SELECT table_name FROM information_schema.tables
       WHERE table_schema = 'public' AND table_name IN
         ('study_items', 'habits', 'learning_goals', 'normalized_changes', 'legacy_imported_items')`,
    )
    assert.equal(newTables.rows.length, 5)
    const alignedTimestamp = await db.query(
      `SELECT datetime_precision FROM information_schema.columns
       WHERE table_name = 'study_items' AND column_name = 'created_at'`,
    )
    assert.deepEqual(alignedTimestamp.rows, [{ datetime_precision: 3 }])
    const alignedForeignKey = await db.query(
      `SELECT confupdtype FROM pg_constraint WHERE conname = 'study_items_topic_id_fkey'`,
    )
    assert.deepEqual(alignedForeignKey.rows, [{ confupdtype: 'c' }])
    const topicIndex = await db.query(
      `SELECT indexname FROM pg_indexes
       WHERE tablename = 'topics' AND indexname = 'topics_user_id_subject_id_idx'`,
    )
    assert.equal(topicIndex.rows.length, 1)
    const legacyItemStillPresent = await db.query(
      "SELECT data->>'title' AS title FROM items WHERE id = 'legacy-task'",
    )
    assert.deepEqual(legacyItemStillPresent.rows, [{ title: 'Keep this task' }])

    const legacyRows = [
      ['topics', 'legacy-chapter', { id: 'legacy-chapter', kind: 'chapter', subjectId: 'legacy-subject', title: 'Chapter' }, 2],
      ['topics', 'legacy-topic', { id: 'legacy-topic', kind: 'topic', subjectId: 'legacy-subject', parentId: 'legacy-chapter', title: 'Topic' }, 1],
      ['topics', 'legacy-subtopic', { id: 'legacy-subtopic', kind: 'subtopic', subjectId: 'legacy-subject', parentId: 'legacy-topic', title: 'Subtopic' }, 4],
      ['topics', 'legacy-checklist', { id: 'legacy-checklist', kind: 'checklist item', subjectId: 'legacy-subject', parentId: 'legacy-subtopic', title: 'Checklist', done: true }, 3],
      ['subjects', 'legacy-subject', { id: 'legacy-subject', name: 'Imported subject' }, 5],
    ]
    for (const [collection, id, data, seq] of legacyRows) {
      await db.query(
        `INSERT INTO items (collection, id, data, at, seq, owner_id)
         VALUES ($1, $2, $3::jsonb, $4, $5, 'legacy-focusflow')`,
        [collection, id, JSON.stringify(data), 200 + seq, seq],
      )
    }
    assert.equal(await importLegacyItems(db), 6)
    assert.equal(await importLegacyItems(db), 0)
    const imported = await db.query(
      `SELECT title FROM tasks WHERE id = 'legacy-task' AND user_id = 'legacy-focusflow'`,
    )
    assert.deepEqual(imported.rows, [{ title: 'Keep this task' }])
    const nested = await db.query(
      `SELECT kind, parent_id, topic_id FROM study_items
       WHERE user_id = 'legacy-focusflow' ORDER BY id`,
    )
    assert.equal(nested.rows.length, 2)
    assert.equal(nested.rows.find((row) => row.kind === 'checklist item').parent_id, 'legacy-subtopic')
    const importedTopic = await db.query(
      `SELECT chapter_id, subject_id FROM topics WHERE id = 'legacy-topic'`,
    )
    assert.deepEqual(importedTopic.rows, [{ chapter_id: 'legacy-chapter', subject_id: 'legacy-subject' }])
  } finally {
    await db.close()
  }
})

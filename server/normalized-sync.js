const DATE_KEY = /^\d{4}-\d{2}-\d{2}$/
const isoDate = (value) => {
  if (value instanceof Date) return value.toISOString().slice(0, 10)
  if (typeof value === 'string') return value.slice(0, 10)
  return null
}
const dateValue = (value) => {
  if (typeof value !== 'string' || !DATE_KEY.test(value)) return null
  const date = new Date(`${value}T00:00:00.000Z`)
  return Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value ? null : date
}
const jsonValue = (value, fallback = {}) => {
  if (typeof value === 'string') {
    try { return JSON.parse(value) } catch { return fallback }
  }
  return value ?? fallback
}
const extra = (item, excluded) =>
  Object.fromEntries(Object.entries(item).filter(([key]) => !excluded.includes(key)))
const rowMetadata = (row) => jsonValue(row.metadata)

function appItem(collection, row) {
  const metadata = rowMetadata(row)
  switch (collection) {
    case 'subjects':
      return { ...metadata, id: row.id, name: row.name, ...(row.color ? { color: row.color } : {}) }
    case 'assignments':
      return {
        ...metadata, id: row.id, title: row.title, due: isoDate(row.deadline),
        ...(row.subject_id ? { subjectId: row.subject_id } : {}),
        priority: row.priority, status: row.status,
      }
    case 'todos':
      return {
        ...metadata, id: row.id, title: row.title, description: row.description || '',
        date: isoDate(row.date), time: row.start_time || '', end: row.end_time || '',
        priority: row.priority, status: row.status, done: row.done,
        ...(row.parent_id ? { parentId: row.parent_id } : {}),
      }
    case 'events':
      return {
        ...metadata, id: row.id, title: row.title, description: row.description || '', date: isoDate(row.start_at),
        time: metadata.time || '', category: row.category, done: metadata.done === true,
      }
    case 'goals':
      return {
        ...metadata, id: row.id, title: row.title, description: row.description || '',
        target: row.target ? isoDate(row.target) : '', progress: row.progress,
      }
    case 'sessions':
      return {
        ...metadata, id: row.id, date: isoDate(row.session_date), seconds: row.seconds,
        ...(row.subject_id ? { subjectId: row.subject_id } : {}),
        ...(row.task_id ? { taskId: row.task_id } : {}),
      }
    case 'habits':
      return {
        ...metadata, id: row.id, title: row.title, description: row.description || '',
        targetDays: row.target_days, completedDates: jsonValue(row.completed_dates, []),
      }
    case 'topics':
      if (row._kind === 'chapter') {
        return { ...metadata, id: row.id, subjectId: row.subject_id, kind: 'chapter', title: row.title }
      }
      if (row._kind === 'topic') {
        const legacy = metadata.legacyFlatTopic === true
        delete metadata.legacyFlatTopic
        if (legacy) {
          return {
            ...metadata, id: row.id, ...(row.subject_id ? { subjectId: row.subject_id } : {}),
            topic: row.title, notes: row.notes || '', progress: row.progress,
          }
        }
        return {
          ...metadata, id: row.id, ...(row.subject_id ? { subjectId: row.subject_id } : {}),
          ...(row.chapter_id ? { parentId: row.chapter_id } : {}),
          kind: metadata.kind || 'topic', title: row.title, notes: row.notes || '', done: metadata.done === true,
        }
      }
      return {
        ...metadata, id: row.id, subjectId: row.subject_id, parentId: row.parent_id || row.topic_id,
        kind: row.kind, title: row.title, done: row.done,
      }
    default:
      throw new Error(`Unsupported sync collection: ${collection}`)
  }
}

async function upsert(db, table, query, values) {
  const result = await db.query(query, values)
  if (result.rowCount === 0) {
    const error = new Error(`Record already exists outside this account's ownership: ${table}.`)
    error.status = 409
    throw error
  }
}

async function ownedSubject(db, userId, id) {
  if (!id) return null
  const result = await db.query('SELECT id FROM subjects WHERE id = $1 AND user_id = $2', [id, userId])
  if (!result.rows.length) throw new Error('The subject does not exist for this account.')
  return result.rows[0].id
}

async function saveReminder(db, userId, collection, item, date, time) {
  const id = `${collection}:${item.id}`
  const remindAt = item.remind === 'Yes' && date
    ? new Date(`${date}T${time || '09:00'}:00.000Z`)
    : null
  if (!remindAt || Number.isNaN(remindAt.getTime())) {
    await db.query('DELETE FROM reminders WHERE id = $1 AND user_id = $2', [id, userId])
    return
  }
  await db.query(
    `INSERT INTO reminders (id, user_id, entity_type, entity_id, remind_at)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (id) DO UPDATE SET entity_type = EXCLUDED.entity_type,
       entity_id = EXCLUDED.entity_id, remind_at = EXCLUDED.remind_at, sent_at = NULL
     WHERE reminders.user_id = EXCLUDED.user_id`,
    [id, userId, collection, item.id, remindAt],
  )
}

async function saveTopic(db, userId, item) {
  const kind = item.kind || 'topic'
  if (kind === 'chapter') {
    if (!item.subjectId) throw new Error('A chapter must belong to a subject.')
    await ownedSubject(db, userId, item.subjectId)
    await upsert(db, 'chapters', `INSERT INTO chapters (id, user_id, subject_id, title, metadata)
      VALUES ($1, $2, $3, $4, $5::jsonb)
      ON CONFLICT (id) DO UPDATE SET subject_id = EXCLUDED.subject_id, title = EXCLUDED.title,
        metadata = EXCLUDED.metadata, updated_at = now()
      WHERE chapters.user_id = EXCLUDED.user_id`,
    [item.id, userId, item.subjectId, item.title || item.topic || 'Untitled', JSON.stringify(extra(item, ['id', 'subjectId', 'kind', 'title', 'topic']))])
    return
  }

  if (kind === 'topic' && (item.parentId || item.topic)) {
    let subjectId = item.subjectId ? await ownedSubject(db, userId, item.subjectId) : null
    const parentId = item.parentId || null
    if (parentId) {
      const parent = await db.query('SELECT id, subject_id FROM chapters WHERE id = $1 AND user_id = $2', [parentId, userId])
      if (!parent.rows.length) throw new Error('The topic chapter does not exist for this account.')
      if (subjectId && subjectId !== parent.rows[0].subject_id) throw new Error('The topic and chapter must belong to the same subject.')
      subjectId = subjectId || parent.rows[0].subject_id
    }
    const metadata = extra(item, ['id', 'subjectId', 'parentId', 'kind', 'title', 'topic', 'notes', 'progress'])
    if (!item.kind && item.topic) metadata.legacyFlatTopic = true
    await upsert(db, 'topics', `INSERT INTO topics (id, user_id, subject_id, chapter_id, title, notes, progress, metadata)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb)
      ON CONFLICT (id) DO UPDATE SET subject_id = EXCLUDED.subject_id, chapter_id = EXCLUDED.chapter_id,
        title = EXCLUDED.title, notes = EXCLUDED.notes, progress = EXCLUDED.progress,
        metadata = EXCLUDED.metadata, updated_at = now()
      WHERE topics.user_id = EXCLUDED.user_id`,
    [item.id, userId, subjectId, parentId, item.title || item.topic || 'Untitled', item.notes || null,
      Number.isInteger(item.progress) ? item.progress : 0,
      JSON.stringify(metadata)])
    return
  }

  const parentId = item.parentId || null
  let topicId = null
  let nestedParentId = null
  let subjectId = item.subjectId ? await ownedSubject(db, userId, item.subjectId) : null
  if (parentId) {
    const topic = await db.query('SELECT id, subject_id FROM topics WHERE id = $1 AND user_id = $2', [parentId, userId])
    if (topic.rows.length) {
      topicId = topic.rows[0].id
      if (subjectId && subjectId !== topic.rows[0].subject_id) throw new Error('The study item and topic must belong to the same subject.')
      subjectId = subjectId || topic.rows[0].subject_id
    } else {
      const parent = await db.query('SELECT id, topic_id, parent_id, subject_id FROM study_items WHERE id = $1 AND user_id = $2', [parentId, userId])
      if (!parent.rows.length) throw new Error('The parent study item does not exist for this account.')
      topicId = parent.rows[0].topic_id
      nestedParentId = parent.rows[0].id
      if (subjectId && subjectId !== parent.rows[0].subject_id) throw new Error('Nested study items must belong to the same subject.')
      subjectId = subjectId || parent.rows[0].subject_id
    }
  }
  if (!topicId) throw new Error('A nested study item must belong to a topic.')
  await upsert(db, 'study_items', `INSERT INTO study_items (id, user_id, subject_id, topic_id, parent_id, kind, title, done, metadata)
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb)
    ON CONFLICT (id) DO UPDATE SET subject_id = EXCLUDED.subject_id, topic_id = EXCLUDED.topic_id,
      parent_id = EXCLUDED.parent_id, kind = EXCLUDED.kind, title = EXCLUDED.title,
      done = EXCLUDED.done, metadata = EXCLUDED.metadata, updated_at = now()
    WHERE study_items.user_id = EXCLUDED.user_id`,
  [item.id, userId, subjectId, topicId, nestedParentId, kind, item.title || item.topic || 'Untitled',
    item.done === true, JSON.stringify(extra(item, ['id', 'subjectId', 'parentId', 'kind', 'title', 'topic', 'done']))])
}

async function saveOne(db, userId, collection, item) {
  if (!item || typeof item !== 'object' || Array.isArray(item)) throw new Error('Sync item must be an object.')
  const id = item.id
  if (typeof id !== 'string' || !id) throw new Error('Sync item id is required.')

  switch (collection) {
    case 'subjects':
      await upsert(db, 'subjects', `INSERT INTO subjects (id, user_id, name, color, metadata)
        VALUES ($1, $2, $3, $4, $5::jsonb)
        ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, color = EXCLUDED.color,
          metadata = EXCLUDED.metadata, updated_at = now()
        WHERE subjects.user_id = EXCLUDED.user_id`,
      [id, userId, item.name || 'Untitled', item.color || null,
        JSON.stringify(extra(item, ['id', 'name', 'color']))])
      return
    case 'topics':
      await saveTopic(db, userId, item)
      return
    case 'todos': {
      const date = item.date ? dateValue(item.date) : null
      if (item.date && !date) throw new Error('Task date must use YYYY-MM-DD format.')
      if (item.parentId) {
        const parent = await db.query('SELECT id FROM tasks WHERE id = $1 AND user_id = $2', [item.parentId, userId])
        if (!parent.rows.length) throw new Error('The parent task does not exist for this account.')
      }
      await upsert(db, 'tasks', `INSERT INTO tasks
        (id, user_id, title, description, date, start_time, end_time, priority, status, done, parent_id, metadata)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12::jsonb)
        ON CONFLICT (id) DO UPDATE SET title = EXCLUDED.title, description = EXCLUDED.description,
          date = EXCLUDED.date, start_time = EXCLUDED.start_time, end_time = EXCLUDED.end_time,
          priority = EXCLUDED.priority, status = EXCLUDED.status, done = EXCLUDED.done,
          parent_id = EXCLUDED.parent_id, metadata = EXCLUDED.metadata, updated_at = now()
        WHERE tasks.user_id = EXCLUDED.user_id`,
      [id, userId, item.title || 'Untitled', item.description || null, date, item.time || null,
        item.end || null, item.priority || 'Medium', item.status || 'Pending', item.done === true,
        item.parentId || null, JSON.stringify(extra(item, ['id', 'title', 'description', 'date', 'time', 'end', 'priority', 'status', 'done', 'parentId']))])
      await saveReminder(db, userId, collection, item, item.date, item.time)
      return
    }
    case 'assignments': {
      const date = dateValue(item.due)
      if (!date) throw new Error('Assignment deadline must use YYYY-MM-DD format.')
      let subjectId = null
      if (item.subjectId) subjectId = await ownedSubject(db, userId, item.subjectId)
      else if (typeof item.subject === 'string' && item.subject.trim()) {
        const subject = await db.query('SELECT id FROM subjects WHERE user_id = $1 AND name = $2 LIMIT 1', [userId, item.subject.trim()])
        subjectId = subject.rows[0]?.id || null
      }
      await upsert(db, 'assignments', `INSERT INTO assignments
        (id, user_id, subject_id, title, description, deadline, priority, status, metadata)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb)
        ON CONFLICT (id) DO UPDATE SET title = EXCLUDED.title, description = EXCLUDED.description,
          subject_id = EXCLUDED.subject_id,
          deadline = EXCLUDED.deadline, priority = EXCLUDED.priority, status = EXCLUDED.status,
          metadata = EXCLUDED.metadata, updated_at = now()
        WHERE assignments.user_id = EXCLUDED.user_id`,
      [id, userId, subjectId, item.title || 'Untitled', item.description || null, date,
        item.priority || 'Medium', item.status || 'Pending',
        JSON.stringify(extra(item, ['id', 'title', 'description', 'due', 'priority', 'status']))])
      await saveReminder(db, userId, collection, item, item.due, item.time)
      return
    }
    case 'events': {
      const date = dateValue(item.date)
      if (!date) throw new Error('Calendar event date must use YYYY-MM-DD format.')
      await upsert(db, 'calendar_events', `INSERT INTO calendar_events
        (id, user_id, title, description, start_at, end_at, category, metadata)
        VALUES ($1, $2, $3, $4, $5, NULL, $6, $7::jsonb)
        ON CONFLICT (id) DO UPDATE SET title = EXCLUDED.title, description = EXCLUDED.description,
          start_at = EXCLUDED.start_at, category = EXCLUDED.category,
          metadata = EXCLUDED.metadata, updated_at = now()
        WHERE calendar_events.user_id = EXCLUDED.user_id`,
      [id, userId, item.title || 'Untitled', item.description || null, date,
        item.category || 'Event',
        JSON.stringify(extra(item, ['id', 'title', 'description', 'date', 'category']))])
      await saveReminder(db, userId, collection, item, item.date, item.time)
      return
    }
    case 'goals': {
      const target = item.target ? dateValue(item.target) : null
      if (item.target && !target) throw new Error('Learning goal date must use YYYY-MM-DD format.')
      await upsert(db, 'learning_goals', `INSERT INTO learning_goals
        (id, user_id, title, description, target, progress, metadata)
        VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb)
        ON CONFLICT (id) DO UPDATE SET title = EXCLUDED.title, description = EXCLUDED.description,
          target = EXCLUDED.target, progress = EXCLUDED.progress, metadata = EXCLUDED.metadata,
          updated_at = now()
        WHERE learning_goals.user_id = EXCLUDED.user_id`,
      [id, userId, item.title || 'Untitled', item.description || null, target,
        Number.isFinite(Number(item.progress)) ? Number(item.progress) : 0,
        JSON.stringify(extra(item, ['id', 'title', 'description', 'target', 'progress']))])
      await saveReminder(db, userId, collection, item, item.target, item.time)
      return
    }
    case 'sessions': {
      const date = dateValue(item.date)
      const seconds = Number(item.seconds)
      if (!date || !Number.isInteger(seconds) || seconds < 0) throw new Error('Focus session date or duration is invalid.')
      let subjectId = item.subjectId ? await ownedSubject(db, userId, item.subjectId) : null
      if (!subjectId && typeof item.subject === 'string' && item.subject.trim()) {
        const subject = await db.query('SELECT id FROM subjects WHERE user_id = $1 AND name = $2 LIMIT 1', [userId, item.subject.trim()])
        subjectId = subject.rows[0]?.id || null
      }
      if (item.taskId) {
        const task = await db.query('SELECT id FROM tasks WHERE id = $1 AND user_id = $2', [item.taskId, userId])
        if (!task.rows.length) throw new Error('The focus task does not exist for this account.')
      }
      const start = new Date(date)
      const end = new Date(start.getTime() + seconds * 1000)
      await upsert(db, 'focus_sessions', `INSERT INTO focus_sessions
        (id, user_id, subject_id, task_id, seconds, started_at, ended_at, session_date, metadata)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb)
        ON CONFLICT (id) DO UPDATE SET subject_id = EXCLUDED.subject_id, task_id = EXCLUDED.task_id,
          seconds = EXCLUDED.seconds, started_at = EXCLUDED.started_at,
          ended_at = EXCLUDED.ended_at, session_date = EXCLUDED.session_date,
          metadata = EXCLUDED.metadata
        WHERE focus_sessions.user_id = EXCLUDED.user_id`,
      [id, userId, subjectId, item.taskId || null, seconds, start, end, date,
        JSON.stringify(extra(item, ['id', 'date', 'seconds', 'subjectId', 'taskId']))])
      return
    }
    case 'habits':
      await upsert(db, 'habits', `INSERT INTO habits (id, user_id, title, description, target_days, completed_dates, metadata)
        VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7::jsonb)
        ON CONFLICT (id) DO UPDATE SET title = EXCLUDED.title, description = EXCLUDED.description,
          target_days = EXCLUDED.target_days, completed_dates = EXCLUDED.completed_dates,
          metadata = EXCLUDED.metadata, updated_at = now()
        WHERE habits.user_id = EXCLUDED.user_id`,
      [id, userId, item.title || 'Untitled', item.description || null,
        Math.min(7, Math.max(1, Number(item.targetDays) || 7)),
        JSON.stringify(Array.isArray(item.completedDates) ? item.completedDates : []),
        JSON.stringify(extra(item, ['id', 'title', 'description', 'targetDays', 'completedDates']))])
      return
    default:
      throw new Error(`Unsupported sync collection: ${collection}`)
  }
}

async function deleteOne(db, userId, collection, id) {
  const tables = {
    subjects: 'subjects',
    todos: 'tasks',
    assignments: 'assignments',
    events: 'calendar_events',
    goals: 'learning_goals',
    sessions: 'focus_sessions',
    habits: 'habits',
  }
  if (collection === 'topics') {
    const rows = await db.query('SELECT id FROM chapters WHERE id = $1 AND user_id = $2', [id, userId])
    if (rows.rows.length) {
      await db.query('DELETE FROM chapters WHERE id = $1 AND user_id = $2', [id, userId])
    } else {
      const topic = await db.query('SELECT id FROM topics WHERE id = $1 AND user_id = $2', [id, userId])
      if (topic.rows.length) await db.query('DELETE FROM topics WHERE id = $1 AND user_id = $2', [id, userId])
      else await db.query('DELETE FROM study_items WHERE id = $1 AND user_id = $2', [id, userId])
    }
  } else {
    const table = tables[collection]
    if (!table) throw new Error(`Unsupported sync collection: ${collection}`)
    await db.query(`DELETE FROM ${table} WHERE id = $1 AND user_id = $2`, [id, userId])
  }
  await db.query('DELETE FROM reminders WHERE user_id = $1 AND entity_type = $2 AND entity_id = $3', [userId, collection, id])
}

async function loadOne(db, userId, collection, id) {
  const queries = {
    subjects: ['SELECT * FROM subjects WHERE id = $1 AND user_id = $2', [id, userId]],
    assignments: ['SELECT * FROM assignments WHERE id = $1 AND user_id = $2', [id, userId]],
    todos: ['SELECT * FROM tasks WHERE id = $1 AND user_id = $2', [id, userId]],
    events: ['SELECT * FROM calendar_events WHERE id = $1 AND user_id = $2', [id, userId]],
    goals: ['SELECT * FROM learning_goals WHERE id = $1 AND user_id = $2', [id, userId]],
    sessions: ['SELECT * FROM focus_sessions WHERE id = $1 AND user_id = $2', [id, userId]],
    habits: ['SELECT * FROM habits WHERE id = $1 AND user_id = $2', [id, userId]],
  }
  if (collection === 'topics') {
    const chapter = await db.query('SELECT *, \'chapter\' AS _kind FROM chapters WHERE id = $1 AND user_id = $2', [id, userId])
    if (chapter.rows[0]) return appItem(collection, chapter.rows[0])
    const topic = await db.query(`SELECT *, 'topic' AS _kind FROM topics WHERE id = $1 AND user_id = $2`, [id, userId])
    if (topic.rows[0]) return appItem(collection, topic.rows[0])
    const nested = await db.query('SELECT * FROM study_items WHERE id = $1 AND user_id = $2', [id, userId])
    return nested.rows[0] ? appItem(collection, nested.rows[0]) : null
  }
  const entry = queries[collection]
  if (!entry) throw new Error(`Unsupported sync collection: ${collection}`)
  const rows = await db.query(entry[0], entry[1])
  return rows.rows[0] ? appItem(collection, rows.rows[0]) : null
}

export const NORMALIZED_SCHEMA = [
  `CREATE TABLE IF NOT EXISTS subjects (
    id text PRIMARY KEY, user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name text NOT NULL, color text,
    created_at timestamp(3) NOT NULL DEFAULT now(), updated_at timestamp(3) NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS chapters (
    id text PRIMARY KEY, user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    subject_id text NOT NULL REFERENCES subjects(id) ON DELETE CASCADE, title text NOT NULL,
    created_at timestamp(3) NOT NULL DEFAULT now(), updated_at timestamp(3) NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS topics (
    id text PRIMARY KEY, user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    chapter_id text REFERENCES chapters(id) ON DELETE CASCADE,
    title text NOT NULL, notes text, progress integer NOT NULL DEFAULT 0,
    created_at timestamp(3) NOT NULL DEFAULT now(), updated_at timestamp(3) NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS tasks (
    id text PRIMARY KEY, user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title text NOT NULL, description text, date date, start_time text, end_time text,
    priority text NOT NULL DEFAULT 'Medium', status text NOT NULL DEFAULT 'Pending',
    done boolean NOT NULL DEFAULT false, parent_id text REFERENCES tasks(id) ON DELETE CASCADE,
    created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS assignments (
    id text PRIMARY KEY, user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    subject_id text REFERENCES subjects(id) ON DELETE SET NULL, title text NOT NULL,
    description text, deadline date NOT NULL, priority text NOT NULL DEFAULT 'Medium',
    status text NOT NULL DEFAULT 'Pending', created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS calendar_events (
    id text PRIMARY KEY, user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title text NOT NULL, description text, start_at date NOT NULL, end_at date,
    category text NOT NULL DEFAULT 'Event', created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS focus_sessions (
    id text PRIMARY KEY, user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    subject_id text REFERENCES subjects(id) ON DELETE SET NULL,
    task_id text REFERENCES tasks(id) ON DELETE SET NULL, seconds integer NOT NULL,
    started_at timestamptz NOT NULL, ended_at timestamptz NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS normalized_changes (
    seq bigserial PRIMARY KEY,
    owner_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    collection text NOT NULL,
    item_id text NOT NULL,
    at bigint NOT NULL,
    deleted boolean NOT NULL DEFAULT false
  )`,
  'CREATE INDEX IF NOT EXISTS normalized_changes_owner_seq_idx ON normalized_changes (owner_id, seq)',
  'CREATE INDEX IF NOT EXISTS normalized_changes_item_idx ON normalized_changes (owner_id, collection, item_id, seq DESC)',
  `CREATE TABLE IF NOT EXISTS habits (
    id text PRIMARY KEY, user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title text NOT NULL, description text, target_days integer NOT NULL DEFAULT 7,
    completed_dates jsonb NOT NULL DEFAULT '[]'::jsonb, metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
    created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
  )`,
  'CREATE INDEX IF NOT EXISTS habits_user_id_idx ON habits (user_id)',
  `CREATE TABLE IF NOT EXISTS learning_goals (
    id text PRIMARY KEY, user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title text NOT NULL, description text, target date, progress integer NOT NULL DEFAULT 0,
    metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
    created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
  )`,
  'CREATE INDEX IF NOT EXISTS learning_goals_user_id_target_idx ON learning_goals (user_id, target)',
  `CREATE TABLE IF NOT EXISTS study_items (
    id text PRIMARY KEY, user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    subject_id text REFERENCES subjects(id) ON DELETE CASCADE,
    topic_id text NOT NULL REFERENCES topics(id) ON DELETE CASCADE,
    parent_id text REFERENCES study_items(id) ON DELETE CASCADE,
    kind text NOT NULL DEFAULT 'checklist item', title text NOT NULL, done boolean NOT NULL DEFAULT false,
    metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
    created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
  )`,
  'CREATE INDEX IF NOT EXISTS study_items_user_id_topic_id_idx ON study_items (user_id, topic_id)',
  'CREATE INDEX IF NOT EXISTS study_items_parent_id_idx ON study_items (parent_id)',
  'ALTER TABLE chapters ADD COLUMN IF NOT EXISTS metadata jsonb NOT NULL DEFAULT \'{}\'::jsonb',
  'ALTER TABLE subjects ADD COLUMN IF NOT EXISTS metadata jsonb NOT NULL DEFAULT \'{}\'::jsonb',
  'ALTER TABLE topics ADD COLUMN IF NOT EXISTS subject_id text REFERENCES subjects(id) ON DELETE CASCADE',
  'ALTER TABLE topics ALTER COLUMN chapter_id DROP NOT NULL',
  'ALTER TABLE topics ADD COLUMN IF NOT EXISTS metadata jsonb NOT NULL DEFAULT \'{}\'::jsonb',
  'ALTER TABLE tasks ADD COLUMN IF NOT EXISTS metadata jsonb NOT NULL DEFAULT \'{}\'::jsonb',
  'ALTER TABLE assignments ADD COLUMN IF NOT EXISTS metadata jsonb NOT NULL DEFAULT \'{}\'::jsonb',
  'ALTER TABLE calendar_events ADD COLUMN IF NOT EXISTS metadata jsonb NOT NULL DEFAULT \'{}\'::jsonb',
  'ALTER TABLE focus_sessions ADD COLUMN IF NOT EXISTS session_date date',
  'ALTER TABLE focus_sessions ADD COLUMN IF NOT EXISTS metadata jsonb NOT NULL DEFAULT \'{}\'::jsonb',
  'UPDATE focus_sessions SET session_date = started_at::date WHERE session_date IS NULL',
  'ALTER TABLE focus_sessions ALTER COLUMN session_date SET NOT NULL',
  'ALTER TABLE reminders ADD COLUMN IF NOT EXISTS id text',
  'UPDATE reminders SET id = entity_type || \':\' || entity_id || \':\' || ctid::text WHERE id IS NULL',
  'ALTER TABLE reminders ALTER COLUMN id SET NOT NULL',
  'CREATE UNIQUE INDEX IF NOT EXISTS reminders_id_key ON reminders(id)',
  'ALTER TABLE reminders ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now()',
  `CREATE TABLE IF NOT EXISTS legacy_imported_items (
    owner_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    collection text NOT NULL, item_id text NOT NULL, legacy_seq bigint NOT NULL,
    imported_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (owner_id, collection, item_id)
  )`,
]

export async function syncNormalized(db, since, changes, ownerId) {
  for (const change of changes) {
    const existing = await db.query(
      `SELECT at FROM normalized_changes
       WHERE owner_id = $1 AND collection = $2 AND item_id = $3
       ORDER BY seq DESC LIMIT 1`,
      [ownerId, change.collection, change.id],
    )
    if (existing.rows.length && Number(existing.rows[0].at) > change.at) continue
    if (change.data === null) await deleteOne(db, ownerId, change.collection, change.id)
    else await saveOne(db, ownerId, change.collection, change.data)
    await db.query(
      `INSERT INTO normalized_changes (owner_id, collection, item_id, at, deleted)
       VALUES ($1, $2, $3, $4, $5)`,
      [ownerId, change.collection, change.id, change.at, change.data === null],
    )
  }
  const journal = await db.query(
    `SELECT seq, collection, item_id, at, deleted FROM normalized_changes
     WHERE seq > $1 AND owner_id = $2 ORDER BY seq`,
    [since, ownerId],
  )
  const changesOut = []
  for (const entry of journal.rows) {
    const data = entry.deleted ? null : await loadOne(db, ownerId, entry.collection, entry.item_id)
    changesOut.push({
      collection: entry.collection,
      id: entry.item_id,
      data,
      at: Number(entry.at),
    })
  }
  return {
    cursor: journal.rows.length ? Number(journal.rows.at(-1).seq) : since,
    changes: changesOut,
  }
}

export async function importLegacyItems(db) {
  const legacy = await db.query(
    `SELECT owner_id, collection, id, data, at, seq
     FROM items WHERE owner_id IS NOT NULL ORDER BY owner_id, seq`,
  )
  const collectionOrder = {
    subjects: 0, topics: 1, todos: 2, assignments: 3, events: 4, goals: 5, sessions: 6, habits: 7,
  }
  const parents = new Map()
  for (const row of legacy.rows) {
    const item = jsonValue(row.data, null)
    if (item?.id && row.collection === 'topics') parents.set(item.id, item)
  }
  const depth = (item) => {
    let level = 0
    let parentId = item?.parentId
    const visited = new Set()
    while (parentId && parents.has(parentId) && !visited.has(parentId)) {
      visited.add(parentId)
      level++
      parentId = parents.get(parentId)?.parentId
    }
    return level
  }
  legacy.rows.sort((a, b) =>
    a.owner_id.localeCompare(b.owner_id) ||
    (collectionOrder[a.collection] ?? 99) - (collectionOrder[b.collection] ?? 99) ||
    (a.collection === 'topics' ? depth(jsonValue(a.data)) - depth(jsonValue(b.data)) : 0) ||
    Number(a.seq) - Number(b.seq))
  let imported = 0
  for (const row of legacy.rows) {
    const existing = await db.query(
      'SELECT 1 FROM legacy_imported_items WHERE owner_id = $1 AND collection = $2 AND item_id = $3',
      [row.owner_id, row.collection, row.id],
    )
    if (existing.rows.length) continue
    const client = typeof db.connect === 'function' ? await db.connect() : db
    try {
      if (client !== db) await client.query('BEGIN')
      const check = await client.query(
        'SELECT 1 FROM legacy_imported_items WHERE owner_id = $1 AND collection = $2 AND item_id = $3',
        [row.owner_id, row.collection, row.id],
      )
      if (check.rows.length) {
        if (client !== db) await client.query('ROLLBACK')
        continue
      }
      const item = jsonValue(row.data, null)
      if (item && !item.id) item.id = row.id
      const cursor = await client.query('SELECT COALESCE(MAX(seq), 0) AS cursor FROM normalized_changes WHERE owner_id = $1', [row.owner_id])
      const result = await syncNormalized(client, Number(cursor.rows[0].cursor), [{
        collection: row.collection, id: row.id, at: Math.min(Number(row.at), Date.now()), data: item,
      }], row.owner_id)
      await client.query(
        `INSERT INTO legacy_imported_items (owner_id, collection, item_id, legacy_seq)
         VALUES ($1, $2, $3, $4)`,
        [row.owner_id, row.collection, row.id, row.seq],
      )
      if (client !== db) await client.query('COMMIT')
      imported += result.changes.length
    } catch (error) {
      if (client !== db) await client.query('ROLLBACK')
      throw error
    } finally {
      if (client !== db) client.release()
    }
  }
  return imported
}

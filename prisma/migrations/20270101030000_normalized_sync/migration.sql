ALTER TABLE subjects
  ADD COLUMN IF NOT EXISTS metadata JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE chapters
  ADD COLUMN IF NOT EXISTS metadata JSONB NOT NULL DEFAULT '{}'::jsonb;

ALTER TABLE topics
  ADD COLUMN IF NOT EXISTS subject_id TEXT REFERENCES subjects(id) ON DELETE CASCADE;
ALTER TABLE topics
  ALTER COLUMN chapter_id DROP NOT NULL;
ALTER TABLE topics
  ADD COLUMN IF NOT EXISTS metadata JSONB NOT NULL DEFAULT '{}'::jsonb;

ALTER TABLE tasks
  ADD COLUMN IF NOT EXISTS metadata JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE assignments
  ADD COLUMN IF NOT EXISTS metadata JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE calendar_events
  ADD COLUMN IF NOT EXISTS metadata JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE focus_sessions
  ADD COLUMN IF NOT EXISTS metadata JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE focus_sessions
  ADD COLUMN IF NOT EXISTS session_date DATE;
UPDATE focus_sessions SET session_date = started_at::date WHERE session_date IS NULL;
ALTER TABLE focus_sessions
  ALTER COLUMN session_date SET NOT NULL;

ALTER TABLE reminders ADD COLUMN IF NOT EXISTS id TEXT;
UPDATE reminders SET id = entity_type || ':' || entity_id || ':' || ctid::text WHERE id IS NULL;
ALTER TABLE reminders ALTER COLUMN id SET NOT NULL;
ALTER TABLE reminders
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

CREATE TABLE IF NOT EXISTS normalized_changes (
  seq BIGINT PRIMARY KEY DEFAULT nextval('items_seq'),
  owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  collection TEXT NOT NULL,
  item_id TEXT NOT NULL,
  at BIGINT NOT NULL,
  deleted BOOLEAN NOT NULL DEFAULT false
);
CREATE INDEX IF NOT EXISTS normalized_changes_owner_seq_idx ON normalized_changes(owner_id, seq);
CREATE INDEX IF NOT EXISTS normalized_changes_item_idx ON normalized_changes(owner_id, collection, item_id, seq DESC);

CREATE TABLE IF NOT EXISTS habits (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT,
  target_days INTEGER NOT NULL DEFAULT 7,
  completed_dates JSONB NOT NULL DEFAULT '[]'::jsonb,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS habits_user_id_idx ON habits(user_id);

CREATE TABLE IF NOT EXISTS learning_goals (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT,
  target DATE,
  progress INTEGER NOT NULL DEFAULT 0,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS learning_goals_user_id_target_idx ON learning_goals(user_id, target);

CREATE TABLE IF NOT EXISTS study_items (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  subject_id TEXT REFERENCES subjects(id) ON DELETE CASCADE,
  topic_id TEXT NOT NULL REFERENCES topics(id) ON DELETE CASCADE,
  parent_id TEXT REFERENCES study_items(id) ON DELETE CASCADE,
  kind TEXT NOT NULL DEFAULT 'checklist item',
  title TEXT NOT NULL,
  done BOOLEAN NOT NULL DEFAULT false,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS study_items_user_topic_idx ON study_items(user_id, topic_id);
CREATE INDEX IF NOT EXISTS study_items_parent_idx ON study_items(parent_id);

CREATE TABLE IF NOT EXISTS legacy_imported_items (
  owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  collection TEXT NOT NULL,
  item_id TEXT NOT NULL,
  legacy_seq BIGINT NOT NULL,
  imported_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (owner_id, collection, item_id)
);

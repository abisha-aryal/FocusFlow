ALTER TABLE habits
  ALTER COLUMN created_at TYPE TIMESTAMP(3) USING created_at AT TIME ZONE 'UTC',
  ALTER COLUMN updated_at TYPE TIMESTAMP(3) USING updated_at AT TIME ZONE 'UTC';
ALTER TABLE habits
  DROP CONSTRAINT IF EXISTS habits_user_id_fkey;
ALTER TABLE habits
  ADD CONSTRAINT habits_user_id_fkey
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE learning_goals
  ALTER COLUMN created_at TYPE TIMESTAMP(3) USING created_at AT TIME ZONE 'UTC',
  ALTER COLUMN updated_at TYPE TIMESTAMP(3) USING updated_at AT TIME ZONE 'UTC';
ALTER TABLE learning_goals
  DROP CONSTRAINT IF EXISTS learning_goals_user_id_fkey;
ALTER TABLE learning_goals
  ADD CONSTRAINT learning_goals_user_id_fkey
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE study_items
  ALTER COLUMN created_at TYPE TIMESTAMP(3) USING created_at AT TIME ZONE 'UTC',
  ALTER COLUMN updated_at TYPE TIMESTAMP(3) USING updated_at AT TIME ZONE 'UTC';
ALTER TABLE study_items
  DROP CONSTRAINT IF EXISTS study_items_user_id_fkey,
  DROP CONSTRAINT IF EXISTS study_items_subject_id_fkey,
  DROP CONSTRAINT IF EXISTS study_items_topic_id_fkey,
  DROP CONSTRAINT IF EXISTS study_items_parent_id_fkey;
ALTER TABLE study_items
  ADD CONSTRAINT study_items_user_id_fkey
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT study_items_subject_id_fkey
    FOREIGN KEY (subject_id) REFERENCES subjects(id) ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT study_items_topic_id_fkey
    FOREIGN KEY (topic_id) REFERENCES topics(id) ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT study_items_parent_id_fkey
    FOREIGN KEY (parent_id) REFERENCES study_items(id) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER INDEX IF EXISTS study_items_user_topic_idx RENAME TO study_items_user_id_topic_id_idx;
ALTER INDEX IF EXISTS study_items_parent_idx RENAME TO study_items_parent_id_idx;

ALTER TABLE topics
  DROP CONSTRAINT IF EXISTS topics_subject_id_fkey;
ALTER TABLE topics
  ADD CONSTRAINT topics_subject_id_fkey
  FOREIGN KEY (subject_id) REFERENCES subjects(id) ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE reminders
  ALTER COLUMN updated_at TYPE TIMESTAMP(3) USING updated_at AT TIME ZONE 'UTC';

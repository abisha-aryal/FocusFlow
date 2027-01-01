CREATE INDEX IF NOT EXISTS "topics_user_id_subject_id_idx"
  ON "topics"("user_id", "subject_id");

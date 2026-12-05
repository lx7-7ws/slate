-- 每个成员自己管这个会话的免打扰
ALTER TABLE conversation_members ADD COLUMN muted BOOLEAN DEFAULT FALSE;

-- 每个成员自己把会话置顶
ALTER TABLE conversation_members ADD COLUMN pinned BOOLEAN DEFAULT FALSE;

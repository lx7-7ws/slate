-- 引用回复：记下被引用的是哪条、以及当时的截取快照（被撤回也还看得见引的是什么）
ALTER TABLE messages ADD COLUMN quote_id BIGINT;
ALTER TABLE messages ADD COLUMN quote_text VARCHAR(200);
ALTER TABLE messages ADD COLUMN quote_from VARCHAR(64);

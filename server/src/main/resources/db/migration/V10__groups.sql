-- 群聊（厅）：需要有"谁建的"以及成员的进群时间
ALTER TABLE conversations ADD COLUMN owner_id BIGINT;

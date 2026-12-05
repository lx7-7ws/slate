-- 群里 @ 了谁：存 ",id1,id2," 方便 LIKE 命中
ALTER TABLE messages ADD COLUMN mentions VARCHAR(500);

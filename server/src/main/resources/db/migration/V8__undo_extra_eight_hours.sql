-- V7 把已经是本地时间的行也加了 8 小时，这里把"跑到未来"的行减回去
UPDATE messages SET created_at = DATEADD('HOUR', -8, created_at) WHERE created_at > CURRENT_TIMESTAMP;
UPDATE conversations SET created_at = DATEADD('HOUR', -8, created_at) WHERE created_at > CURRENT_TIMESTAMP;
UPDATE conversations SET updated_at = DATEADD('HOUR', -8, updated_at) WHERE updated_at > CURRENT_TIMESTAMP;
UPDATE conversation_members SET joined_at = DATEADD('HOUR', -8, joined_at) WHERE joined_at > CURRENT_TIMESTAMP;
UPDATE moments SET created_at = DATEADD('HOUR', -8, created_at) WHERE created_at > CURRENT_TIMESTAMP;
UPDATE moment_comments SET created_at = DATEADD('HOUR', -8, created_at) WHERE created_at > CURRENT_TIMESTAMP;
UPDATE moment_likes SET created_at = DATEADD('HOUR', -8, created_at) WHERE created_at > CURRENT_TIMESTAMP;

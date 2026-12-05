-- 线上服务器是 UTC，之前的消息时间存早了 8 小时，这里一次性补回来
UPDATE messages     SET created_at = DATEADD('HOUR', 8, created_at);
UPDATE conversations SET created_at = DATEADD('HOUR', 8, created_at), updated_at = DATEADD('HOUR', 8, updated_at);
UPDATE conversation_members SET joined_at = DATEADD('HOUR', 8, joined_at);
UPDATE moments      SET created_at = DATEADD('HOUR', 8, created_at);
UPDATE moment_comments SET created_at = DATEADD('HOUR', 8, created_at);
UPDATE moment_likes SET created_at = DATEADD('HOUR', 8, created_at);

-- 个人设置：已读回执 / 谁能搜到我 / 免打扰时段
CREATE TABLE user_settings (
    user_id       BIGINT      NOT NULL,
    read_receipt  TINYINT     NOT NULL DEFAULT 1,   -- 1 对方能看到我已读 0 看不到
    searchable    TINYINT     NOT NULL DEFAULT 1,   -- 0 谁都不能搜到 1 所有人 2 仅好友
    quiet_enabled TINYINT     NOT NULL DEFAULT 0,   -- 免打扰开关
    quiet_start   VARCHAR(5)  NOT NULL DEFAULT '23:00',
    quiet_end     VARCHAR(5)  NOT NULL DEFAULT '08:00',
    updated_at    TIMESTAMP   NOT NULL,
    CONSTRAINT pk_user_settings PRIMARY KEY (user_id)
);

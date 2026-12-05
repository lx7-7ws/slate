-- 折角：一条消息对某个用户的私人标记，只有本人可见
CREATE TABLE message_flags (
    id         BIGINT      NOT NULL,
    message_id BIGINT      NOT NULL,
    user_id    BIGINT      NOT NULL,
    kind       VARCHAR(16) NOT NULL,
    created_at TIMESTAMP   NOT NULL,
    CONSTRAINT pk_message_flags PRIMARY KEY (id),
    CONSTRAINT uk_message_flag UNIQUE (message_id, user_id, kind)
);

CREATE INDEX idx_message_flags_user ON message_flags (user_id);

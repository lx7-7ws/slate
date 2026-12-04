-- 浏览器推送订阅：一个用户可多端订阅
CREATE TABLE push_subscriptions (
    id         BIGINT       NOT NULL,
    user_id    BIGINT       NOT NULL,
    endpoint   VARCHAR(700) NOT NULL,
    p256dh     VARCHAR(255) NOT NULL,
    auth       VARCHAR(255) NOT NULL,
    created_at TIMESTAMP    NOT NULL,
    CONSTRAINT pk_push_subscriptions PRIMARY KEY (id),
    CONSTRAINT uk_push_endpoint UNIQUE (endpoint)
);

CREATE INDEX idx_push_subscriptions_user ON push_subscriptions (user_id);

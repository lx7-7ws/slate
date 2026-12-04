-- ============================================================
-- V1: 基础表结构
-- 兼容 H2(MODE=MySQL) 与 MySQL 8，主键由应用层雪花算法生成，不用自增
-- ============================================================

-- 用户
CREATE TABLE users (
    id            BIGINT       NOT NULL,
    username      VARCHAR(64)  NOT NULL,
    password_hash VARCHAR(100) NOT NULL,
    nickname      VARCHAR(64)  NOT NULL,
    avatar        VARCHAR(255),
    bio           VARCHAR(255),
    status        TINYINT      NOT NULL DEFAULT 1,   -- 1 正常 2 禁用
    created_at    TIMESTAMP    NOT NULL,
    updated_at    TIMESTAMP    NOT NULL,
    CONSTRAINT pk_users PRIMARY KEY (id),
    CONSTRAINT uk_users_username UNIQUE (username)
);

-- 好友申请
CREATE TABLE friend_requests (
    id           BIGINT       NOT NULL,
    from_user_id BIGINT       NOT NULL,
    to_user_id   BIGINT       NOT NULL,
    message      VARCHAR(255),
    status       TINYINT      NOT NULL DEFAULT 0,    -- 0 待处理 1 通过 2 拒绝
    created_at   TIMESTAMP    NOT NULL,
    handled_at   TIMESTAMP,
    CONSTRAINT pk_friend_requests PRIMARY KEY (id)
);
CREATE INDEX idx_fr_to ON friend_requests (to_user_id, status);
CREATE INDEX idx_fr_from ON friend_requests (from_user_id);

-- 好友关系：双向各存一条，便于「我的列表」单向查询与单边删除
CREATE TABLE friends (
    id         BIGINT      NOT NULL,
    user_id    BIGINT      NOT NULL,
    friend_id  BIGINT      NOT NULL,
    remark     VARCHAR(64),
    status     TINYINT     NOT NULL DEFAULT 1,       -- 1 正常 2 已删除
    created_at TIMESTAMP   NOT NULL,
    CONSTRAINT pk_friends PRIMARY KEY (id),
    CONSTRAINT uk_friends_pair UNIQUE (user_id, friend_id)
);
CREATE INDEX idx_friends_user ON friends (user_id, status);

-- 会话（单聊/群聊共用）
CREATE TABLE conversations (
    id         BIGINT      NOT NULL,
    conv_type  TINYINT     NOT NULL,                 -- 1 单聊 2 群聊
    name       VARCHAR(64),
    last_seq   BIGINT      NOT NULL DEFAULT 0,       -- 会话内消息序号游标
    created_at TIMESTAMP   NOT NULL,
    updated_at TIMESTAMP   NOT NULL,
    CONSTRAINT pk_conversations PRIMARY KEY (id)
);

-- 会话成员：last_read_seq 即已读位点，未读数 = maxSeq - lastReadSeq
CREATE TABLE conversation_members (
    id              BIGINT    NOT NULL,
    conversation_id BIGINT    NOT NULL,
    user_id         BIGINT    NOT NULL,
    last_read_seq   BIGINT    NOT NULL DEFAULT 0,
    joined_at       TIMESTAMP NOT NULL,
    CONSTRAINT pk_conversation_members PRIMARY KEY (id),
    CONSTRAINT uk_cm_pair UNIQUE (conversation_id, user_id)
);
CREATE INDEX idx_cm_user ON conversation_members (user_id);

-- 消息
CREATE TABLE messages (
    id              BIGINT    NOT NULL,
    conversation_id BIGINT    NOT NULL,
    sender_id       BIGINT    NOT NULL,
    msg_type        TINYINT   NOT NULL,              -- 1 文本 2 图片 3 系统
    content         TEXT,
    seq             BIGINT    NOT NULL,              -- 会话内单调递增
    status          TINYINT   NOT NULL DEFAULT 1,    -- 1 正常 2 已撤回
    created_at      TIMESTAMP NOT NULL,
    CONSTRAINT pk_messages PRIMARY KEY (id),
    CONSTRAINT uk_msg_seq UNIQUE (conversation_id, seq)
);
CREATE INDEX idx_msg_conv_seq ON messages (conversation_id, seq);

-- 朋友圈动态
CREATE TABLE moments (
    id                BIGINT      NOT NULL,
    user_id           BIGINT      NOT NULL,
    content           TEXT,
    images            TEXT,                          -- JSON 数组字符串
    visibility        TINYINT     NOT NULL DEFAULT 1,-- 1 公开 2 仅好友 3 私密
    exclude_user_ids  VARCHAR(500),                  -- 不给谁看，逗号分隔
    created_at        TIMESTAMP   NOT NULL,
    CONSTRAINT pk_moments PRIMARY KEY (id)
);
CREATE INDEX idx_moments_user ON moments (user_id, created_at);

-- 点赞
CREATE TABLE moment_likes (
    id         BIGINT    NOT NULL,
    moment_id  BIGINT    NOT NULL,
    user_id    BIGINT    NOT NULL,
    created_at TIMESTAMP NOT NULL,
    CONSTRAINT pk_moment_likes PRIMARY KEY (id),
    CONSTRAINT uk_like_pair UNIQUE (moment_id, user_id)
);
CREATE INDEX idx_like_moment ON moment_likes (moment_id);

-- 评论
CREATE TABLE moment_comments (
    id         BIGINT    NOT NULL,
    moment_id  BIGINT    NOT NULL,
    user_id    BIGINT    NOT NULL,
    content    VARCHAR(500) NOT NULL,
    reply_to   BIGINT,
    created_at TIMESTAMP NOT NULL,
    CONSTRAINT pk_moment_comments PRIMARY KEY (id)
);
CREATE INDEX idx_comment_moment ON moment_comments (moment_id, created_at);

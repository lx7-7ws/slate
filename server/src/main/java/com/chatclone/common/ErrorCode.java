package com.chatclone.common;

import lombok.Getter;

@Getter
public enum ErrorCode {

    PARAM_ERROR(400, "参数不合法"),
    UNAUTHORIZED(401, "未登录或登录已过期"),
    FORBIDDEN(403, "没有权限执行该操作"),
    NOT_FOUND(404, "资源不存在"),
    CONFLICT(409, "数据冲突"),
    TOO_MANY_REQUESTS(429, "操作太频繁，请稍后再试"),
    SERVER_ERROR(500, "服务器开小差了");

    private final int code;
    private final String message;

    ErrorCode(int code, String message) {
        this.code = code;
        this.message = message;
    }
}

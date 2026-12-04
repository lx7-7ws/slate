package com.chatclone.auth;

/**
 * 当前请求用户，由拦截器写入、请求结束时清理。
 */
public final class UserContext {

    private static final ThreadLocal<Long> HOLDER = new ThreadLocal<>();

    private UserContext() {
    }

    public static void set(Long userId) {
        HOLDER.set(userId);
    }

    public static Long get() {
        return HOLDER.get();
    }

    public static Long require() {
        Long id = HOLDER.get();
        if (id == null) {
            throw new IllegalStateException("no user in context");
        }
        return id;
    }

    public static void clear() {
        HOLDER.remove();
    }
}

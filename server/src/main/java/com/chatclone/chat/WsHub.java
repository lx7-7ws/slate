package com.chatclone.chat;

import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.TextMessage;
import org.springframework.web.socket.WebSocketSession;

import java.io.IOException;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

/**
 * 在线连接注册表：一个用户可多端同时在线，推送时扇出到所有连接。
 */
@Component
@RequiredArgsConstructor
public class WsHub {

    private static final Logger log = LoggerFactory.getLogger(WsHub.class);

    private final ConcurrentHashMap<Long, Set<WebSocketSession>> sessions = new ConcurrentHashMap<>();
    // 页面是否真的在屏幕上：App 被挂起时 WS 往往还连着，但人早就不看你了
    private final ConcurrentHashMap<Long, Long> visibleUntil = new ConcurrentHashMap<>();
    // 只记「本次连接报过可见性」的用户：老版本客户端不报，就退回原本的在线判断
    private final java.util.Set<Long> reportsVisible = ConcurrentHashMap.newKeySet();
    private static final long VISIBLE_WINDOW_MS = 25_000L;
    private final ObjectMapper objectMapper;

    public void register(Long userId, WebSocketSession session) {
        sessions.computeIfAbsent(userId, k -> ConcurrentHashMap.newKeySet()).add(session);
    }

    public void unregister(Long userId, WebSocketSession session) {
        Set<WebSocketSession> set = sessions.get(userId);
        if (set == null) {
            return;
        }
        set.remove(session);
        if (set.isEmpty()) {
            sessions.remove(userId);
            reportsVisible.remove(userId);
            visibleUntil.remove(userId);
        }
    }

    /** 客户端上报：页面切到后台/锁屏时 visible=false */
    public void setVisible(Long userId, boolean visible) {
        reportsVisible.add(userId);
        if (visible) {
            visibleUntil.put(userId, System.currentTimeMillis() + VISIBLE_WINDOW_MS);
        } else {
            visibleUntil.remove(userId);
        }
    }

    /** 前台心跳：页面可见时客户端每 10 秒续一次 */
    public void touchVisible(Long userId) {
        if (!reportsVisible.contains(userId)) {
            return; // 老客户端：没报过可见性，就按在线算，别乱发通知
        }
        visibleUntil.put(userId, System.currentTimeMillis() + VISIBLE_WINDOW_MS);
    }

    /** 真的在屏幕前：连接还在，且最近有人看着 */
    public boolean isActive(Long userId) {
        if (!isOnline(userId)) {
            return false;
        }
        if (!reportsVisible.contains(userId)) {
            return true; // 没报过可见性：维持原来的「连上就算在」
        }
        Long until = visibleUntil.get(userId);
        return until != null && until > System.currentTimeMillis();
    }

    public boolean isOnline(Long userId) {
        Set<WebSocketSession> set = sessions.get(userId);
        return set != null && !set.isEmpty();
    }

    public void push(Long userId, String event, Object data) {
        Set<WebSocketSession> set = sessions.get(userId);
        if (set == null || set.isEmpty()) {
            return;
        }
        String payload;
        try {
            payload = objectMapper.writeValueAsString(Map.of("event", event, "data", data));
        } catch (Exception e) {
            log.warn("serialize ws payload failed", e);
            return;
        }
        for (WebSocketSession session : set) {
            if (!session.isOpen()) {
                set.remove(session);
                continue;
            }
            try {
                synchronized (session) {
                    session.sendMessage(new TextMessage(payload));
                }
            } catch (IOException e) {
                log.warn("ws send failed, userId={}", userId, e);
                set.remove(session);
            }
        }
    }
}

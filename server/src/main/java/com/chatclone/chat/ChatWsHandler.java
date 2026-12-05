package com.chatclone.chat;

import com.chatclone.push.PushService;
import com.chatclone.user.UserEntity;
import com.chatclone.user.UserRepository;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;

import java.util.LinkedHashMap;
import java.util.Map;
import lombok.RequiredArgsConstructor;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.CloseStatus;
import org.springframework.web.socket.TextMessage;
import org.springframework.web.socket.WebSocketSession;
import org.springframework.web.socket.handler.TextWebSocketHandler;

/**
 * 聊天长连接：只承载推送与心跳，发送消息仍走 REST，保证落库与序号分配在事务内完成。
 */
@Component
@RequiredArgsConstructor
public class ChatWsHandler extends TextWebSocketHandler {

    private static final Logger log = LoggerFactory.getLogger(ChatWsHandler.class);
    private static final String ATTR_USER = "userId";

    private final WsHub wsHub;
    private final RoomHub roomHub;
    private final ObjectMapper objectMapper;
    private final ConversationMemberRepository memberRepository;
    private final PushService pushService;
    private final UserRepository userRepository;

    @Override
    public void afterConnectionEstablished(WebSocketSession session) throws Exception {
        Long userId = (Long) session.getAttributes().get(ATTR_USER);
        if (userId == null) {
            session.close(CloseStatus.NOT_ACCEPTABLE);
            return;
        }
        wsHub.register(userId, session);
        log.info("ws connected, userId={}, session={}", userId, session.getId());
    }

    @Override
    protected void handleTextMessage(WebSocketSession session, TextMessage message) throws Exception {
        JsonNode node = objectMapper.readTree(message.getPayload());
        String type = node.path("type").asText("");
        // 临时房间：只在内存里转发，谁走了就不留东西
        if (type.startsWith("room_")) {
            Long userId = (Long) session.getAttributes().get(ATTR_USER);
            if (userId == null) return;
            String name = userRepository.findById(userId)
                    .map(u -> u.getNickname() == null || u.getNickname().isBlank()
                            ? u.getUsername() : u.getNickname())
                    .orElse("有人");
            if ("room_create".equals(type)) {
                String code = roomHub.create(userId, name);
                roomHub.noticeMembers(code);
                pushRoom(session, code, name);
                return;
            }
            if ("room_join".equals(type)) {
                String code = node.path("code").asText("");
                String err = roomHub.join(code, userId, name);
                if (err != null) {
                    pushRoomError(session, err);
                    return;
                }
                roomHub.noticeMembers(code);
                pushRoom(session, code, name);
                return;
            }
            if ("room_leave".equals(type)) {
                String code = roomHub.roomOf(userId);
                roomHub.leave(userId);
                if (code != null) roomHub.noticeMembers(code);
                pushRoomLeft(session);
                return;
            }
            if ("room_say".equals(type)) {
                String code = roomHub.roomOf(userId);
                String text = node.path("text").asText("");
                if (code == null || text.isBlank()) return;
                String trimmed = text.length() > 500 ? text.substring(0, 500) : text;
                roomHub.say(code, userId, trimmed);
                return;
            }
            return;
        }
        if ("typing".equals(type)) {
            Long userId = (Long) session.getAttributes().get(ATTR_USER);
            Long convId = node.path("conversationId").asLong(0);
            if (userId == null || convId == 0) return;
            if (!memberRepository.existsByConversationIdAndUserId(convId, userId)) return;
            for (ConversationMemberEntity m : memberRepository.findByConversationId(convId)) {
                if (!m.getUserId().equals(userId)) {
                    wsHub.push(m.getUserId(), "typing", java.util.Map.of(
                            "conversationId", convId,
                            "from", userId));
                }
            }
            return;
        }
        // 语音通话信令：原样中转到对端，不落库
        if ("call".equals(type)) {
            Long userId = (Long) session.getAttributes().get(ATTR_USER);
            long toUserId = node.path("toUserId").asLong(0);
            String action = node.path("action").asText("");
            if (userId == null || toUserId == 0 || toUserId == userId || action.isEmpty()) return;
            java.util.Map<String, Object> data = new java.util.HashMap<>();
            data.put("action", action);
            data.put("fromUserId", userId);
            data.put("conversationId", node.path("conversationId").asLong(0));
            data.put("callId", node.path("callId").asText(""));
            if (node.has("payload")) {
                data.put("payload", objectMapper.convertValue(node.get("payload"), java.util.Map.class));
            }
            boolean active = wsHub.isActive(toUserId);
            // 来电一律发系统推送：人不在屏幕前时，这是唯一能让手机响一声的办法
            if ("offer".equals(action) && !active) {
                String name = userRepository.findById(userId)
                        .map(u -> u.getNickname() == null || u.getNickname().isBlank()
                                ? u.getUsername() : u.getNickname())
                        .orElse("有人");
                pushService.notifyUser(toUserId, "来电 · " + name, "点开 Slate 接听",
                        "/?chat=" + node.path("conversationId").asLong(0), true);
            }
            if (!wsHub.isOnline(toUserId)) {
                data.put("action", "fail");
                wsHub.push(userId, "call", data);
                return;
            }
            // 连接还在就把信令照送过去：可见性标记可能不准，但不能因此让电话打不通
            wsHub.push(toUserId, "call", data);
            return;
        }
        // 页面可见性：App 一进后台/锁屏，立即停止"在线"标记，这样消息才会走系统推送
        if ("visible".equals(type)) {
            Long userId = (Long) session.getAttributes().get(ATTR_USER);
            if (userId == null) return;
            wsHub.setVisible(userId, node.path("visible").asBoolean(false));
            return;
        }
        if ("ping".equals(type)) {
            Long userId = (Long) session.getAttributes().get(ATTR_USER);
            if (userId != null) wsHub.touchVisible(userId);
            synchronized (session) {
                session.sendMessage(new TextMessage("{\"event\":\"pong\"}"));
            }
        }
    }

    private void pushRoom(WebSocketSession session, String code, String name) throws Exception {
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("kind", "joined");
        data.put("code", code);
        data.put("me", name);
        data.put("names", roomHub.members(code));
        synchronized (session) {
            session.sendMessage(new TextMessage(objectMapper.writeValueAsString(Map.of("event", "room", "data", data))));
        }
    }

    private void pushRoomLeft(WebSocketSession session) throws Exception {
        synchronized (session) {
            session.sendMessage(new TextMessage("{\"event\":\"room\",\"data\":{\"kind\":\"left\"}}"));
        }
    }

    private void pushRoomError(WebSocketSession session, String msg) throws Exception {
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("kind", "error");
        data.put("message", msg);
        synchronized (session) {
            session.sendMessage(new TextMessage(objectMapper.writeValueAsString(Map.of("event", "room", "data", data))));
        }
    }

    @Override
    public void afterConnectionClosed(WebSocketSession session, CloseStatus status) {
        Long userId = (Long) session.getAttributes().get(ATTR_USER);
        if (userId != null) {
            String code = roomHub.roomOf(userId);
            if (code != null) {
                roomHub.leave(userId);
                roomHub.noticeMembers(code);
            }
            wsHub.unregister(userId, session);
        }
        log.info("ws closed, userId={}, status={}", userId, status);
    }
}

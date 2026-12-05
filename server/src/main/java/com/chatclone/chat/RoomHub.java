package com.chatclone.chat;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.security.SecureRandom;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * 临时房间：只活在内存里。
 * 不落库、不写日志正文；最后一个人离开，整间房连同说过的话一起消失。
 */
@Component
@RequiredArgsConstructor
public class RoomHub {

    private static final int MAX_MEMBERS = 20;
    private static final SecureRandom RANDOM = new SecureRandom();

    private final WsHub wsHub;

    private static final class Room {
        final Map<Long, String> members = new LinkedHashMap<>();
        final long createdAt = System.currentTimeMillis();
    }

    private final Map<String, Room> rooms = new ConcurrentHashMap<>();
    /** 谁在哪间房，断线时要靠它把人摘掉 */
    private final Map<Long, String> where = new ConcurrentHashMap<>();

    /** 新开一间，返回房码；码只用四位数字，撞了就换一个 */
    public String create(Long userId, String name) {
        String code;
        do {
            code = String.format("%04d", RANDOM.nextInt(10000));
        } while (rooms.containsKey(code));
        Room room = new Room();
        rooms.put(code, room);
        room.members.put(userId, name);
        where.put(userId, code);
        return code;
    }

    /** 进房；返回 null 表示房不存在或已满 */
    public String join(String code, Long userId, String name) {
        Room room = rooms.get(code);
        if (room == null) {
            return "这次会话已经没了";
        }
        if (room.members.size() >= MAX_MEMBERS && !room.members.containsKey(userId)) {
            return "这次会话满了";
        }
        String old = where.get(userId);
        if (old != null && !old.equals(code)) {
            leave(userId);
        }
        room.members.put(userId, name);
        where.put(userId, code);
        return null;
    }

    /** 离开：最后一个人走，房就散，内容一起没 */
    public void leave(Long userId) {
        String code = where.remove(userId);
        if (code == null) {
            return;
        }
        Room room = rooms.get(code);
        if (room == null) {
            return;
        }
        room.members.remove(userId);
        if (room.members.isEmpty()) {
            rooms.remove(code);
        }
    }

    public List<String> members(String code) {
        Room room = rooms.get(code);
        if (room == null) {
            return List.of();
        }
        return new ArrayList<>(room.members.values());
    }

    /** 把这间房的话送到除发送者以外的所有人；返回仍在房里的人数 */
    public int say(String code, Long fromUserId, String text) {
        Room room = rooms.get(code);
        if (room == null) {
            return 0;
        }
        String name = room.members.get(fromUserId);
        if (name == null) {
            return 0;
        }
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("kind", "msg");
        data.put("from", name);
        data.put("text", text);
        data.put("at", System.currentTimeMillis());
        for (Long uid : room.members.keySet()) {
            if (!uid.equals(fromUserId)) {
                wsHub.push(uid, "room", data);
            }
        }
        return room.members.size();
    }

    /** 有人进出时，通知房里其他人更新人数 */
    public void noticeMembers(String code) {
        Room room = rooms.get(code);
        if (room == null) {
            return;
        }
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("kind", "members");
        data.put("count", room.members.size());
        data.put("names", new ArrayList<>(room.members.values()));
        for (Long uid : room.members.keySet()) {
            wsHub.push(uid, "room", data);
        }
    }

    public String roomOf(Long userId) {
        return where.get(userId);
    }
}

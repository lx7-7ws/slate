package com.chatclone.common;

import com.chatclone.auth.UserContext;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.sql.Timestamp;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * 数据导出：
 *  GET /api/export/mine   仅本人的数据（自己带走那一份）
 *  GET /api/admin/backup  整库 dump，仅限 app.backup.users 里的账号
 */
@RestController
@RequiredArgsConstructor
public class BackupController {

    private final JdbcTemplate jdbc;

    @Value("${app.backup.users:slate_tester,demo_lily}")
    private String adminUsers;

    private static final List<String> TABLES = Arrays.asList(
            "users", "friends", "friend_requests", "conversations",
            "conversation_members", "messages", "message_flags",
            "moments", "moment_likes", "moment_comments", "push_subscriptions"
    );

    // ---------- 1. 导出我的数据 ----------
    @GetMapping("/api/export/mine")
    public ApiResponse<Map<String, Object>> mine() {
        long uid = UserContext.require();
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("app", "Slate");
        out.put("scope", "仅本人数据");
        out.put("exportedAt", LocalDateTime.now().toString());

        List<Map<String, Object>> users = jdbc.queryForList(
                "SELECT id, username, nickname, bio, avatar, created_at FROM users WHERE id = ?", uid);
        out.put("user", users.isEmpty() ? null : users.get(0));

        out.put("friends", jdbc.queryForList(
                "SELECT friend_id, remark, status, created_at FROM friends WHERE user_id = ?", uid));

        out.put("moments", jdbc.queryForList(
                "SELECT id, content, images, visibility, exclude_user_ids, created_at FROM moments WHERE user_id = ? ORDER BY created_at", uid));

        List<Map<String, Object>> convs = jdbc.queryForList(
                "SELECT c.id, c.conv_type, c.name, c.created_at FROM conversations c " +
                "JOIN conversation_members m ON m.conversation_id = c.id WHERE m.user_id = ?", uid);

        List<Map<String, Object>> convOut = new ArrayList<>();
        for (Map<String, Object> c : convs) {
            long cid = ((Number) c.get("id")).longValue();
            Map<String, Object> one = new LinkedHashMap<>(c);

            one.put("members", jdbc.queryForList(
                    "SELECT m.user_id, u.username, u.nickname, m.last_read_seq FROM conversation_members m " +
                    "LEFT JOIN users u ON u.id = m.user_id WHERE m.conversation_id = ?", cid));

            List<Map<String, Object>> msgs = jdbc.queryForList(
                    "SELECT id, sender_id, msg_type, content, seq, status, created_at FROM messages " +
                    "WHERE conversation_id = ? ORDER BY seq", cid);
            for (Map<String, Object> m : msgs) {
                long mid = ((Number) m.get("id")).longValue();
                m.put("flagged", !jdbc.queryForList(
                        "SELECT id FROM message_flags WHERE message_id = ? AND user_id = ? AND kind = 'dogear'",
                        mid, uid).isEmpty());
            }
            one.put("messages", msgs);
            convOut.add(one);
        }
        out.put("conversations", convOut);
        return ApiResponse.ok(out);
    }

    // ---------- 2. 整库备份（后台接口，界面里不暴露） ----------
    @GetMapping("/api/admin/backup")
    public ApiResponse<Map<String, Object>> backup() {
        long uid = UserContext.require();
        List<Map<String, Object>> me = jdbc.queryForList("SELECT username FROM users WHERE id = ?", uid);
        String username = me.isEmpty() ? "" : String.valueOf(me.get(0).get("username"));
        boolean allowed = Arrays.stream(adminUsers.split(","))
                .map(String::trim).anyMatch(u -> u.equalsIgnoreCase(username));
        if (!allowed) throw new BizException(ErrorCode.FORBIDDEN, "这个账号没有备份权限");

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("app", "Slate");
        out.put("scope", "整库备份");
        out.put("exportedAt", LocalDateTime.now().toString());
        out.put("format", "tagged-rows（每行含 __table 字段，恢复时逐表 INSERT）");

        List<Map<String, Object>> rows = new ArrayList<>();
        for (String t : TABLES) {
            try {
                for (Map<String, Object> r : jdbc.queryForList("SELECT * FROM " + t)) {
                    Map<String, Object> tagged = new LinkedHashMap<>();
                    tagged.put("__table", t);
                    r.forEach((k, v) -> tagged.put(k, v instanceof Timestamp ? v.toString() : v));
                    rows.add(tagged);
                }
            } catch (Exception e) {
                Map<String, Object> war = new LinkedHashMap<>();
                war.put("__table", t);
                war.put("__error", e.getClass().getSimpleName());
                rows.add(war);
            }
        }
        out.put("rowCount", rows.size());
        out.put("rows", rows);
        return ApiResponse.ok(out);
    }
}

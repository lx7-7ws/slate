package com.chatclone.common;

import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import java.sql.Timestamp;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** 整库 dump（tagged-rows：每行带 __table，恢复时逐表 INSERT） */
@Component
@RequiredArgsConstructor
public class DbDump {

    private final JdbcTemplate jdbc;

    public static final List<String> TABLES = Arrays.asList(
            "users", "friends", "friend_requests", "conversations",
            "conversation_members", "messages", "message_flags",
            "moments", "moment_likes", "moment_comments", "push_subscriptions"
    );

    public Map<String, Object> dump() {
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("app", "Slate");
        out.put("scope", "整库备份");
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
        return out;
    }
}

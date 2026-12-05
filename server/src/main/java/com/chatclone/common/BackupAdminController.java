package com.chatclone.common;

import com.chatclone.auth.UserContext;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * 自动备份的界面接口：
 *   GET  /api/backup/status  最近一次备份的时间/大小/结果
 *   POST /api/backup/run     立刻备份一次
 */
@RestController
@RequiredArgsConstructor
public class BackupAdminController {

    private final JdbcTemplate jdbc;
    private final AutoBackupService backup;

    @Value("${app.backup.users:slate_tester,demo_lily}")
    private String adminUsers;

    private void requireAllowed() {
        long uid = UserContext.require();
        List<Map<String, Object>> me = jdbc.queryForList("SELECT username FROM users WHERE id = ?", uid);
        String username = me.isEmpty() ? "" : String.valueOf(me.get(0).get("username"));
        boolean allowed = Arrays.stream(adminUsers.split(","))
                .map(String::trim).anyMatch(u -> u.equalsIgnoreCase(username));
        if (!allowed) throw new BizException(ErrorCode.FORBIDDEN, "这个账号没有备份权限");
    }

    @GetMapping("/api/backup/status")
    public ApiResponse<Map<String, Object>> status() {
        requireAllowed();
        Map<String, Object> out = new LinkedHashMap<>(backup.status());
        out.put("repoUrl", backup.repoUrl());
        String token = backup.ghToken();
        out.put("tokenConfigured", token != null && !token.isBlank());
        out.put("tokenHint", token == null || token.isBlank() ? "" : "…" + token.substring(Math.max(0, token.length() - 4)));
        return ApiResponse.ok(out);
    }

    /** 设置 GitHub token（存进库，不用改 Railway 环境变量） */
    @PostMapping("/api/backup/token")
    public ApiResponse<Map<String, Object>> setToken(@org.springframework.web.bind.annotation.RequestBody Map<String, Object> body) {
        requireAllowed();
        String token = String.valueOf(body.getOrDefault("token", "")).trim();
        if (token.isEmpty()) throw new BizException(ErrorCode.PARAM_ERROR, "token 不能为空");
        backup.saveToken(token);
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("saved", true);
        out.put("tokenHint", "…" + token.substring(Math.max(0, token.length() - 4)));
        return ApiResponse.ok(out);
    }

    @PostMapping("/api/backup/run")
    public ApiResponse<Map<String, Object>> run() {
        requireAllowed();
        Map<String, Object> out = new LinkedHashMap<>(backup.run("手动"));
        out.put("repoUrl", backup.repoUrl());
        return ApiResponse.ok(out);
    }
}

package com.chatclone.common;

import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.nio.file.DirectoryStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.time.Duration;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * 自动备份：每天凌晨 3 点把整库 dump 存到卷上，再推到 GitHub 私有仓库。
 * 只保留本地 7 份、远端 14 份，够回滚就行。
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class AutoBackupService {

    private final DbDump dbDump;
    private final ObjectMapper mapper;
    private final org.springframework.jdbc.core.JdbcTemplate jdbc;

    @Value("${app.backup.dir:./data/backups}")
    private String dir;

    @Value("${app.backup.gh-token:${BACKUP_GH_TOKEN:}}")
    private String tokenCfg;

    @Value("${app.backup.gh-repo:${BACKUP_GH_REPO:lx7-7ws/slate}}")
    private String ghRepo;

    @Value("${app.backup.gh-dir:${BACKUP_GH_DIR:backups}}")
    private String ghDir;

    private static final DateTimeFormatter STAMP = DateTimeFormatter.ofPattern("yyyyMMdd-HHmm");
    private static final DateTimeFormatter HUMAN = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm");

    private static final HttpClient HTTP = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(10))
            .build();

    /** GitHub token：优先用库里存的（设置里填过），没填就用环境变量 */
    public String ghToken() {
        try {
            List<Map<String, Object>> rows = jdbc.queryForList("SELECT v FROM app_secret WHERE k = 'gh_token'");
            if (!rows.isEmpty()) {
                Object v = rows.get(0).get("v");
                if (v != null && !String.valueOf(v).isBlank()) return String.valueOf(v).trim();
            }
        } catch (Exception ignored) {
        }
        return tokenCfg == null ? "" : tokenCfg.trim();
    }

    /** 把 token 存进库（设置页/接口调用） */
    public void saveToken(String token) {
        jdbc.update("MERGE INTO app_secret (k, v) KEY(k) VALUES (?, ?)", "gh_token",
                token == null ? "" : token.trim());
    }

    // ---------- 定时 ----------
    @Scheduled(cron = "0 0 3 * * *")
    public void scheduled() {
        run("定时");
    }

    /** 启动时如果超过 24 小时没备份成功，补一次 */
    @org.springframework.context.event.EventListener(org.springframework.boot.context.event.ApplicationReadyEvent.class)
    public void catchUp() {
        Map<String, Object> st = status();
        String last = String.valueOf(st.getOrDefault("lastAt", ""));
        try {
            if (last.isBlank()) {
                run("启动补跑");
            } else {
                LocalDateTime t = LocalDateTime.parse(last);
                if (t.plusHours(24).isBefore(LocalDateTime.now())) run("启动补跑");
            }
        } catch (Exception ignored) {
        }
    }

    // ---------- 执行 ----------
    public synchronized Map<String, Object> run(String reason) {
        Map<String, Object> st = new LinkedHashMap<>();
        st.put("reason", reason);
        try {
            Path root = Paths.get(dir);
            Files.createDirectories(root);
            Map<String, Object> dump = dbDump.dump();
            dump.put("exportedAt", LocalDateTime.now().toString());
            byte[] json = mapper.writerWithDefaultPrettyPrinter().writeValueAsBytes(dump);

            String name = "slate-" + LocalDateTime.now().format(STAMP) + ".json";
            Path file = root.resolve(name);
            Files.write(file, json);

            st.put("file", name);
            st.put("sizeBytes", json.length);
            st.put("rowCount", dump.get("rowCount"));

            String pushError = null;
            if (ghToken() != null && !ghToken().isBlank()) {
                try {
                    pushToGithub(name, json);
                    st.put("remote", "ok");
                } catch (Exception e) {
                    pushError = e.getClass().getSimpleName() + ": " + e.getMessage();
                    st.put("remote", "failed");
                    log.warn("推到 GitHub 失败: {}", pushError);
                }
            } else {
                st.put("remote", "还没设置 GitHub token");
            }

            st.put("ok", pushError == null);
            st.put("error", pushError);
            st.put("lastAt", LocalDateTime.now().format(HUMAN));

            pruneLocal(root, 7);
            saveStatus(st);
            log.info("备份完成 {} 行 {} 字节 远端={}", st.get("rowCount"), json.length, st.get("remote"));
            return st;
        } catch (Exception e) {
            st.put("ok", false);
            st.put("error", e.getClass().getSimpleName() + ": " + e.getMessage());
            st.put("lastAt", LocalDateTime.now().format(HUMAN));
            saveStatus(st);
            log.error("备份失败", e);
            return st;
        }
    }

    public Map<String, Object> status() {
        try {
            Path f = Paths.get(dir, "status.json");
            if (Files.isRegularFile(f)) {
                @SuppressWarnings("unchecked")
                Map<String, Object> m = mapper.readValue(Files.readAllBytes(f), Map.class);
                return m;
            }
        } catch (Exception ignored) {
        }
        Map<String, Object> empty = new LinkedHashMap<>();
        empty.put("lastAt", "");
        empty.put("ok", null);
        return empty;
    }

    public String repoUrl() {
        return "https://github.com/" + ghRepo + "/tree/main/" + ghDir;
    }

    // ---------- GitHub 推送 ----------
    private void pushToGithub(String fileName, byte[] content) throws IOException, InterruptedException {
        String path = ghDir + "/" + fileName;
        String api = "https://api.github.com/repos/" + ghRepo + "/contents/" + path;

        // 同名文件已存在时带 sha 覆盖
        String sha = null;
        HttpRequest get = HttpRequest.newBuilder(URI.create(api))
                .header("Authorization", "Bearer " + ghToken())
                .header("Accept", "application/vnd.github+json")
                .header("User-Agent", "slate-backup")
                .GET().build();
        HttpResponse<String> res = HTTP.send(get, HttpResponse.BodyHandlers.ofString());
        if (res.statusCode() == 200) {
            com.fasterxml.jackson.databind.JsonNode node = mapper.readTree(res.body()).get("sha");
            if (node != null) sha = node.asText();
        }

        Map<String, Object> body = new LinkedHashMap<>();
        body.put("message", "backup: " + fileName);
        body.put("content", Base64.getEncoder().encodeToString(content));
        if (sha != null) body.put("sha", sha);

        String payload = mapper.writeValueAsString(body);
        HttpRequest put = HttpRequest.newBuilder(URI.create(api))
                .header("Authorization", "Bearer " + ghToken())
                .header("Accept", "application/vnd.github+json")
                .header("User-Agent", "slate-backup")
                .header("Content-Type", "application/json")
                .PUT(HttpRequest.BodyPublishers.ofString(payload, StandardCharsets.UTF_8))
                .build();
        HttpResponse<String> pr = HTTP.send(put, HttpResponse.BodyHandlers.ofString());
        if (pr.statusCode() / 100 != 2) {
            throw new IOException("GitHub " + pr.statusCode() + " " + trim(pr.body()));
        }

        pruneRemote(fileName);
    }

    /** 远端只留最近 14 份 */
    private void pruneRemote(String keepLatest) {
        try {
            String dirApi = "https://api.github.com/repos/" + ghRepo + "/contents/" + ghDir;
            HttpRequest get = HttpRequest.newBuilder(URI.create(dirApi))
                    .header("Authorization", "Bearer " + ghToken())
                    .header("Accept", "application/vnd.github+json")
                    .header("User-Agent", "slate-backup")
                    .GET().build();
            HttpResponse<String> res = HTTP.send(get, HttpResponse.BodyHandlers.ofString());
            if (res.statusCode() != 200) return;
            List<String> names = new ArrayList<>();
            com.fasterxml.jackson.databind.JsonNode arr = mapper.readTree(res.body());
            if (arr != null && arr.isArray()) {
                for (com.fasterxml.jackson.databind.JsonNode n : arr) {
                    String nm = n.get("name") == null ? "" : n.get("name").asText();
                    if (nm.startsWith("slate-") && nm.endsWith(".json")) names.add(nm);
                }
            }
            names.sort(java.util.Comparator.naturalOrder());
            int extra = names.size() - 14;
            for (int i = 0; i < extra; i++) {
                if (names.get(i).equals(keepLatest)) continue;
                deleteRemote(names.get(i));
            }
        } catch (Exception e) {
            log.warn("清理远端旧备份失败: {}", e.getMessage());
        }
    }

    private void deleteRemote(String name) throws IOException, InterruptedException {
        String api = "https://api.github.com/repos/" + ghRepo + "/contents/" + ghDir + "/" + name;
        HttpRequest get = HttpRequest.newBuilder(URI.create(api))
                .header("Authorization", "Bearer " + ghToken())
                .header("Accept", "application/vnd.github+json")
                .header("User-Agent", "slate-backup")
                .GET().build();
        HttpResponse<String> res = HTTP.send(get, HttpResponse.BodyHandlers.ofString());
        if (res.statusCode() != 200) return;
        String sha = mapper.readTree(res.body()).get("sha").asText();
        String payload = mapper.writeValueAsString(Map.of(
                "message", "prune: " + name, "sha", sha));
        HttpRequest del = HttpRequest.newBuilder(URI.create(api))
                .header("Authorization", "Bearer " + ghToken())
                .header("Accept", "application/vnd.github+json")
                .header("User-Agent", "slate-backup")
                .header("Content-Type", "application/json")
                .method("DELETE", HttpRequest.BodyPublishers.ofString(payload, StandardCharsets.UTF_8))
                .build();
        HTTP.send(del, HttpResponse.BodyHandlers.ofString());
    }

    // ---------- 本地清理 ----------
    private void pruneLocal(Path root, int keep) {
        try (DirectoryStream<Path> ds = Files.newDirectoryStream(root, "slate-*.json")) {
            List<Path> files = new ArrayList<>();
            ds.forEach(files::add);
            files.sort(java.util.Comparator.comparing(Path::getFileName));
            int extra = files.size() - keep;
            for (int i = 0; i < extra; i++) Files.deleteIfExists(files.get(i));
        } catch (Exception e) {
            log.warn("清理本地旧备份失败: {}", e.getMessage());
        }
    }

    private void saveStatus(Map<String, Object> st) {
        try {
            Path root = Paths.get(dir);
            Files.createDirectories(root);
            Files.write(root.resolve("status.json"),
                    mapper.writerWithDefaultPrettyPrinter().writeValueAsBytes(st));
        } catch (Exception e) {
            log.warn("写备份状态失败: {}", e.getMessage());
        }
    }

    private static String trim(String s) {
        return s == null ? "" : (s.length() > 200 ? s.substring(0, 200) : s);
    }
}

package com.chatclone.common;

import com.chatclone.auth.JwtUtil;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.FileSystemResource;
import org.springframework.core.io.Resource;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Pattern;

/**
 * 图片上传：本地磁盘落地，返回 /files 静态地址。
 * 生产环境把 StorageService 换成 MinIO/S3 即可，接口不变。
 */
@RestController
public class FileController {

    private static final Set<String> IMAGE_EXTS = Set.of("jpg", "jpeg", "png", "gif", "webp");
    private static final Set<String> AUDIO_EXTS = Set.of("m4a", "mp4", "webm", "ogg", "mp3", "aac", "opus");
    private static final long MAX_SIZE = 10L * 1024 * 1024;

    private static final Pattern SAFE_NAME = Pattern.compile("[A-Za-z0-9._-]{1,120}");

    @Value("${app.storage.root}")
    private String root;

    private final JwtUtil jwtUtil;

    public FileController(JwtUtil jwtUtil) {
        this.jwtUtil = jwtUtil;
    }

    @PostMapping("/api/upload")
    public ApiResponse<Map<String, String>> upload(@RequestParam("file") MultipartFile file) throws IOException {
        if (file == null || file.isEmpty()) {
            throw new BizException(ErrorCode.PARAM_ERROR, "文件为空");
        }
        if (file.getSize() > MAX_SIZE) {
            throw new BizException(ErrorCode.PARAM_ERROR, "文件不能超过 10MB");
        }
        String original = file.getOriginalFilename() == null ? "" : file.getOriginalFilename();
        String ext = original.contains(".")
                ? original.substring(original.lastIndexOf('.') + 1).toLowerCase()
                : "";
        if (!IMAGE_EXTS.contains(ext) && !AUDIO_EXTS.contains(ext)) {
            throw new BizException(ErrorCode.PARAM_ERROR, "只支持常见的图片和语音格式");
        }
        Path dir = Paths.get(root);
        Files.createDirectories(dir);
        String name = UUID.randomUUID().toString().replace("-", "") + "." + ext;
        file.transferTo(dir.resolve(name).toAbsolutePath());
        return ApiResponse.ok(Map.of("url", "/files/" + name));
    }

    /**
     * 读取图片：必须带有效的登录凭证（?token= 或 Authorization 头），否则 401。
     * 前端渲染 <img> 时无法加请求头，所以通过 query 传 token。
     */
    @GetMapping("/files/{name:.+}")
    public ResponseEntity<Resource> read(@PathVariable String name,
                                         @RequestParam(value = "token", required = false) String token,
                                         @RequestHeader(value = "Authorization", required = false) String auth) {
        String raw = token;
        if ((raw == null || raw.isBlank()) && auth != null && auth.startsWith("Bearer ")) {
            raw = auth.substring(7);
        }
        if (raw == null || jwtUtil.parseUserId(raw) == null) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();
        }
        if (!SAFE_NAME.matcher(name).matches()) {
            return ResponseEntity.notFound().build();
        }
        Path base = Paths.get(root).toAbsolutePath().normalize();
        Path file = base.resolve(name).normalize();
        if (!file.startsWith(base) || !Files.isRegularFile(file)) {
            return ResponseEntity.notFound().build();
        }
        String type;
        try {
            type = Files.probeContentType(file);
        } catch (IOException e) {
            type = null;
        }
        MediaType mediaType = MediaType.APPLICATION_OCTET_STREAM;
        if (type != null) {
            try {
                mediaType = MediaType.parseMediaType(type);
            } catch (Exception ignored) {
                // 保持默认
            }
        }
        return ResponseEntity.ok()
                .contentType(mediaType)
                .cacheControl(CacheControl.maxAge(7, java.util.concurrent.TimeUnit.DAYS).cachePrivate())
                .body(new FileSystemResource(file));
    }
}

package com.chatclone.common;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.web.bind.annotation.PostMapping;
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

/**
 * 图片上传：本地磁盘落地，返回 /files 静态地址。
 * 生产环境把 StorageService 换成 MinIO/S3 即可，接口不变。
 */
@RestController
public class FileController {

    private static final Set<String> ALLOWED = Set.of("jpg", "jpeg", "png", "gif", "webp");
    private static final long MAX_SIZE = 10L * 1024 * 1024;

    @Value("${app.storage.root}")
    private String root;

    @PostMapping("/api/upload")
    public ApiResponse<Map<String, String>> upload(@RequestParam("file") MultipartFile file) throws IOException {
        if (file == null || file.isEmpty()) {
            throw new BizException(ErrorCode.PARAM_ERROR, "文件为空");
        }
        if (file.getSize() > MAX_SIZE) {
            throw new BizException(ErrorCode.PARAM_ERROR, "图片不能超过 10MB");
        }
        String original = file.getOriginalFilename() == null ? "" : file.getOriginalFilename();
        String ext = original.contains(".")
                ? original.substring(original.lastIndexOf('.') + 1).toLowerCase()
                : "";
        if (!ALLOWED.contains(ext)) {
            throw new BizException(ErrorCode.PARAM_ERROR, "只支持 jpg/png/gif/webp 图片");
        }
        Path dir = Paths.get(root);
        Files.createDirectories(dir);
        String name = UUID.randomUUID().toString().replace("-", "") + "." + ext;
        file.transferTo(dir.resolve(name).toAbsolutePath());
        return ApiResponse.ok(Map.of("url", "/files/" + name));
    }
}

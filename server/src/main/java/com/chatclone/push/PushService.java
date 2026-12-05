package com.chatclone.push;

import com.chatclone.common.IdGen;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.annotation.PostConstruct;
import lombok.RequiredArgsConstructor;
import nl.martijndwars.webpush.Notification;
import nl.martijndwars.webpush.Subscription;
import org.bouncycastle.jce.provider.BouncyCastleProvider;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Service;

import java.math.BigInteger;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.security.KeyPair;
import java.security.Security;
import java.security.KeyPairGenerator;
import java.security.interfaces.ECPrivateKey;
import java.security.interfaces.ECPublicKey;
import java.security.spec.ECGenParameterSpec;
import java.time.LocalDateTime;
import java.util.Base64;
import java.util.List;

/**
 * Web Push：VAPID 密钥首次启动自动生成并落在数据卷里，之后复用。
 * 通知只在对方不在线时发，避免正在聊的人被弹一屏。
 */
@Service
@RequiredArgsConstructor
public class PushService {

    private static final Logger log = LoggerFactory.getLogger(PushService.class);

    static {
        if (Security.getProvider("BC") == null) {
            Security.addProvider(new BouncyCastleProvider());
        }
    }

    private final PushSubscriptionRepository repository;
    private final ObjectMapper objectMapper;
    private final com.chatclone.user.UserSettingsService settingsService;

    @Value("${app.storage.root}")
    private String storageRoot;

    @Value("${app.push.subject:mailto:slate@example.com}")
    private String subject;

    private nl.martijndwars.webpush.PushService sender;
    private String publicKey;

    @PostConstruct
    public void init() {
        try {
            Path dir = Paths.get(storageRoot).toAbsolutePath().getParent();
            Files.createDirectories(dir);
            Path file = dir.resolve("vapid.json");

            String pub;
            String priv;
            if (Files.exists(file)) {
                JsonNode node = objectMapper.readTree(Files.readString(file, StandardCharsets.UTF_8));
                pub = node.path("publicKey").asText();
                priv = node.path("privateKey").asText();
            } else {
                String[] keys = generate();
                pub = keys[0];
                priv = keys[1];
                String json = objectMapper.writeValueAsString(
                        java.util.Map.of("publicKey", pub, "privateKey", priv));
                Files.writeString(file, json, StandardCharsets.UTF_8);
            }
            this.publicKey = pub;
            this.sender = new nl.martijndwars.webpush.PushService(pub, priv, subject);
            log.info("web push ready, publicKey length={}", pub.length());
        } catch (Exception e) {
            log.warn("init web push failed: {}", e.getMessage());
        }
    }

    public String publicKey() {
        return publicKey;
    }

    private static String[] generate() throws Exception {
        KeyPairGenerator generator = KeyPairGenerator.getInstance("EC");
        generator.initialize(new ECGenParameterSpec("secp256r1"));
        KeyPair pair = generator.generateKeyPair();

        ECPublicKey pub = (ECPublicKey) pair.getPublic();
        byte[] x = toFixed(pub.getW().getAffineX(), 32);
        byte[] y = toFixed(pub.getW().getAffineY(), 32);
        byte[] point = new byte[65];
        point[0] = 0x04;
        System.arraycopy(x, 0, point, 1, 32);
        System.arraycopy(y, 0, point, 33, 32);

        BigInteger s = ((ECPrivateKey) pair.getPrivate()).getS();
        byte[] d = toFixed(s, 32);

        Base64.Encoder enc = Base64.getUrlEncoder().withoutPadding();
        return new String[]{enc.encodeToString(point), enc.encodeToString(d)};
    }

    private static byte[] toFixed(BigInteger value, int size) {
        byte[] raw = value.toByteArray();
        byte[] out = new byte[size];
        if (raw.length > size) {
            System.arraycopy(raw, raw.length - size, out, 0, size);
        } else {
            System.arraycopy(raw, 0, out, size - raw.length, raw.length);
        }
        return out;
    }

    public void subscribe(Long userId, String endpoint, String p256dh, String auth) {
        if (endpoint == null || p256dh == null || auth == null) {
            return;
        }
        List<PushSubscriptionEntity> existing = repository.findByEndpoint(endpoint);
        for (PushSubscriptionEntity item : existing) {
            // 同一台设备重新登记：密钥可能变过（浏览器重装/换 VAPID），直接更新，不留老密钥
            if (item.getUserId().equals(userId)) {
                item.setP256dh(p256dh);
                item.setAuth(auth);
                repository.save(item);
                return;
            }
            repository.delete(item); // 换了账号，老订阅作废
        }
        repository.save(PushSubscriptionEntity.builder()
                .id(IdGen.next())
                .userId(userId)
                .endpoint(endpoint)
                .p256dh(p256dh)
                .auth(auth)
                .createdAt(LocalDateTime.now())
                .build());
    }

    public void unsubscribe(Long userId, String endpoint) {
        if (endpoint == null) {
            return;
        }
        repository.findByUserId(userId).stream()
                .filter(s -> s.getEndpoint().equals(endpoint))
                .forEach(repository::delete);
    }

    /** 某个用户所有设备上弹一条通知；失效的订阅顺手清掉 */
    public void notifyUser(Long userId, String title, String body, String url) {
        notifyUser(userId, title, body, url, false);
    }

    /**
     * urgent=true 用于来电：免打扰时段也照弹，否则对方以为自己手机坏了。
     */
    @Async
    public void notifyUser(Long userId, String title, String body, String url, boolean urgent) {
        if (sender == null) {
            return;
        }
        if (!urgent && settingsService.inQuietHours(userId)) {
            return; // 免打扰时段：消息照收，不弹
        }
        List<PushSubscriptionEntity> subs = repository.findByUserId(userId);
        for (PushSubscriptionEntity sub : subs) {
            try {
                java.util.Map<String, Object> data = new java.util.LinkedHashMap<>();
                data.put("title", title);
                data.put("body", body);
                data.put("url", url);
                data.put("kind", urgent ? "call" : "message");
                String payload = objectMapper.writeValueAsString(data);
                Subscription subscription = new Subscription(sub.getEndpoint(), new Subscription.Keys(sub.getP256dh(), sub.getAuth()));
                sender.send(new Notification(subscription, payload));
            } catch (Exception e) {
                String msg = String.valueOf(e.getMessage());
                boolean dead = msg.contains("410") || msg.contains("404")
                        || msg.contains("encoding") || msg.contains("Invalid") || msg.contains("key");
                if (dead) {
                    // 订阅真的死了：过期、被系统回收、密钥坏了。删掉，客户端下次打开会重新登记
                    repository.delete(sub);
                    log.warn("push subscription dead, removed userId={}: {}", userId, msg);
                } else {
                    // 网络抖动、推送服务临时 5xx：保留订阅，下次还能发
                    log.warn("push failed (kept) userId={}: {}", userId, msg);
                }
            }
        }
    }
}

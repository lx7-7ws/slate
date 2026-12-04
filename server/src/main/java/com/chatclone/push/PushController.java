package com.chatclone.push;

import com.chatclone.auth.UserContext;
import com.chatclone.common.ApiResponse;
import lombok.Data;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

@RestController
@RequestMapping("/api/push")
@RequiredArgsConstructor
public class PushController {

    private final PushService pushService;

    @Data
    public static class SubscribeReq {
        private String endpoint;
        private Keys keys;
    }

    @Data
    public static class Keys {
        private String p256dh;
        private String auth;
    }

    @Data
    public static class UnsubscribeReq {
        private String endpoint;
    }

    @GetMapping("/public-key")
    public ApiResponse<Map<String, String>> publicKey() {
        String key = pushService.publicKey();
        return ApiResponse.ok(key == null ? Map.of() : Map.of("key", key));
    }

    @PostMapping("/subscribe")
    public ApiResponse<Void> subscribe(@RequestBody SubscribeReq req) {
        String p256dh = req.getKeys() == null ? null : req.getKeys().getP256dh();
        String auth = req.getKeys() == null ? null : req.getKeys().getAuth();
        pushService.subscribe(UserContext.require(), req.getEndpoint(), p256dh, auth);
        return ApiResponse.ok();
    }

    @PostMapping("/unsubscribe")
    public ApiResponse<Void> unsubscribe(@RequestBody UnsubscribeReq req) {
        pushService.unsubscribe(UserContext.require(), req.getEndpoint());
        return ApiResponse.ok();
    }
}

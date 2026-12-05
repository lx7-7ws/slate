package com.chatclone.chat;

import com.chatclone.auth.UserContext;
import com.chatclone.chat.dto.ConversationVO;
import com.chatclone.chat.dto.MessageVO;
import com.chatclone.chat.dto.SearchHitVO;
import com.chatclone.chat.dto.SendMessageReq;
import com.chatclone.common.ApiResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import lombok.Data;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/chat")
@RequiredArgsConstructor
public class ChatController {

    private final ChatService chatService;

    @Data
    public static class OpenReq {
        @NotNull(message = "请选择好友")
        private Long peerId;
    }

    @Data
    public static class ReadReq {
        private Long seq;
    }

    @PostMapping("/open")
    public ApiResponse<ConversationVO> open(@Valid @RequestBody OpenReq req) {
        return ApiResponse.ok(chatService.openSingle(UserContext.require(), req.getPeerId()));
    }

    @GetMapping("/conversations")
    public ApiResponse<List<ConversationVO>> conversations() {
        return ApiResponse.ok(chatService.listConversations(UserContext.require()));
    }

    @GetMapping("/conversations/{id}/messages")
    public ApiResponse<List<MessageVO>> messages(@PathVariable("id") Long id,
                                                 @RequestParam(value = "beforeSeq", required = false) Long beforeSeq,
                                                 @RequestParam(value = "afterSeq", required = false) Long afterSeq,
                                                 @RequestParam(value = "limit", required = false) Integer limit) {
        return ApiResponse.ok(chatService.history(UserContext.require(), id, beforeSeq, afterSeq, limit));
    }

    @GetMapping("/search")
    public ApiResponse<List<SearchHitVO>> search(@RequestParam(value = "q", required = false) String q,
                                                 @RequestParam(value = "conversationId", required = false) Long conversationId,
                                                 @RequestParam(value = "from", required = false) String from,
                                                 @RequestParam(value = "to", required = false) String to,
                                                 @RequestParam(value = "offset", required = false, defaultValue = "0") int offset,
                                                 @RequestParam(value = "flagged", required = false, defaultValue = "0") int flagged) {
        java.time.LocalDateTime start = parseTime(from);
        java.time.LocalDateTime end = parseTime(to);
        return ApiResponse.ok(chatService.search(UserContext.require(), q, conversationId, start, end, offset, flagged == 1));
    }

    /** 前端传毫秒时间戳，按服务器时区换算 */
    private static java.time.LocalDateTime parseTime(String raw) {
        if (raw == null || raw.isBlank()) {
            return null;
        }
        try {
            long ms = Long.parseLong(raw.trim());
            return java.time.LocalDateTime.ofInstant(
                    java.time.Instant.ofEpochMilli(ms), java.time.ZoneId.systemDefault());
        } catch (NumberFormatException e) {
            return null;
        }
    }

    /** 折角 / 展平（私人标记，对方不可见） */
    @PostMapping("/conversations/{id}/messages/{messageId}/flag")
    public ApiResponse<Boolean> flag(@PathVariable("id") Long id,
                                     @PathVariable("messageId") Long messageId) {
        return ApiResponse.ok(chatService.toggleFlag(UserContext.require(), id, messageId));
    }

    /** 删除：只从自己这边拿掉 */
    @DeleteMapping("/conversations/{id}/messages/{messageId}")
    public ApiResponse<Void> deleteForMe(@PathVariable("id") Long id,
                                         @PathVariable("messageId") Long messageId) {
        chatService.deleteForMe(UserContext.require(), id, messageId);
        return ApiResponse.ok(null);
    }

    @PostMapping("/conversations/{id}/messages/{messageId}/recall")
    public ApiResponse<MessageVO> recall(@PathVariable("id") Long id, @PathVariable("messageId") Long messageId) {
        return ApiResponse.ok(chatService.recall(UserContext.require(), id, messageId));
    }

    @PostMapping("/conversations/{id}/messages")
    public ApiResponse<MessageVO> send(@PathVariable("id") Long id,
                                       @Valid @RequestBody SendMessageReq req) {
        return ApiResponse.ok(chatService.send(UserContext.require(), id, req));
    }

    @lombok.Data
    public static class MuteReq {
        private Boolean muted;
    }

    @PostMapping("/conversations/{id}/pin")
    public ApiResponse<Boolean> pin(@PathVariable("id") Long id, @RequestBody MuteReq req) {
        return ApiResponse.ok(chatService.setPinned(UserContext.require(), id,
                req != null && Boolean.TRUE.equals(req.getMuted())));
    }

    @PostMapping("/conversations/{id}/call-log")
    public ApiResponse<Void> callLog(@PathVariable("id") Long id, @RequestBody(required = false) java.util.Map<String, Object> body) {
        int sec = body == null ? 0 : ((Number) body.getOrDefault("seconds", 0)).intValue();
        chatService.logCall(UserContext.require(), id, sec);
        return ApiResponse.ok();
    }

    @DeleteMapping("/conversations/{id}/messages/all")
    public ApiResponse<Void> clear(@PathVariable("id") Long id) {
        chatService.clearMessages(UserContext.require(), id);
        return ApiResponse.ok();
    }

    @PostMapping("/conversations/{id}/mute")
    public ApiResponse<Boolean> mute(@PathVariable("id") Long id, @RequestBody MuteReq req) {
        return ApiResponse.ok(chatService.setMuted(UserContext.require(), id,
                req != null && Boolean.TRUE.equals(req.getMuted())));
    }

    @PostMapping("/conversations/{id}/read")
    public ApiResponse<Void> read(@PathVariable("id") Long id, @RequestBody(required = false) ReadReq req) {
        chatService.markRead(UserContext.require(), id, req == null ? null : req.getSeq());
        return ApiResponse.ok();
    }
}

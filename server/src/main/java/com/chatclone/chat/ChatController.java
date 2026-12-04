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
    public ApiResponse<List<SearchHitVO>> search(@RequestParam("q") String q,
                                                 @RequestParam(value = "conversationId", required = false) Long conversationId) {
        return ApiResponse.ok(chatService.search(UserContext.require(), q, conversationId));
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

    @PostMapping("/conversations/{id}/read")
    public ApiResponse<Void> read(@PathVariable("id") Long id, @RequestBody(required = false) ReadReq req) {
        chatService.markRead(UserContext.require(), id, req == null ? null : req.getSeq());
        return ApiResponse.ok();
    }
}

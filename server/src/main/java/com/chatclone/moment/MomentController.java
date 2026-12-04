package com.chatclone.moment;

import com.chatclone.auth.UserContext;
import com.chatclone.common.ApiResponse;
import com.chatclone.moment.dto.MomentVO;
import com.chatclone.moment.dto.PublishMomentReq;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import lombok.Data;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/moment")
@RequiredArgsConstructor
public class MomentController {

    private final MomentService momentService;

    @Data
    public static class CommentReq {
        @NotBlank(message = "评论不能为空")
        private String content;
        private Long replyTo;
    }

    @PostMapping("/publish")
    public ApiResponse<MomentVO> publish(@Valid @RequestBody PublishMomentReq req) {
        return ApiResponse.ok(momentService.publish(UserContext.require(), req));
    }

    @GetMapping("/feed")
    public ApiResponse<List<MomentVO>> feed() {
        return ApiResponse.ok(momentService.feed(UserContext.require()));
    }

    @PostMapping("/{id}/like")
    public ApiResponse<Map<String, Object>> like(@PathVariable("id") Long id) {
        return ApiResponse.ok(momentService.toggleLike(UserContext.require(), id));
    }

    @PostMapping("/{id}/comment")
    public ApiResponse<MomentVO.CommentVO> comment(@PathVariable("id") Long id,
                                                   @Valid @RequestBody CommentReq req) {
        return ApiResponse.ok(momentService.comment(UserContext.require(), id,
                req.getContent(), req.getReplyTo()));
    }

    @DeleteMapping("/{id}")
    public ApiResponse<Void> delete(@PathVariable("id") Long id) {
        momentService.delete(UserContext.require(), id);
        return ApiResponse.ok();
    }
}

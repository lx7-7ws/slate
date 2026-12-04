package com.chatclone.moment.dto;

import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;
import java.util.List;

@Data
@NoArgsConstructor
@AllArgsConstructor
public class MomentVO {

    private Long id;
    private Author author;
    private String content;
    private List<String> images;
    private Integer visibility;
    private LocalDateTime createdAt;
    private long likes;
    private boolean liked;
    private List<CommentVO> comments;

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    public static class Author {
        private Long id;
        private String nickname;
        private String avatar;
    }

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    public static class CommentVO {
        private Long id;
        private Author user;
        private String content;
        private Long replyTo;
        private LocalDateTime createdAt;
    }
}

package com.chatclone.friend.dto;

import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;

@Data
@NoArgsConstructor
@AllArgsConstructor
public class FriendRequestVO {

    private Long id;
    private UserBrief fromUser;
    private UserBrief toUser;
    private String message;
    private Integer status;
    private LocalDateTime createdAt;

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    public static class UserBrief {
        private Long id;
        private String username;
        private String nickname;
        private String avatar;
    }
}

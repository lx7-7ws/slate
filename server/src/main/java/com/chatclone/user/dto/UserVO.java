package com.chatclone.user.dto;

import lombok.Data;

import java.time.LocalDateTime;

@Data
public class UserVO {

    private Long id;
    private String username;
    private String nickname;
    private String avatar;
    private String bio;
    private String securityQuestion;
    private LocalDateTime createdAt;
    private boolean friend;
}

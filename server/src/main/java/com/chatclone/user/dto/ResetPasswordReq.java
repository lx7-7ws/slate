package com.chatclone.user.dto;

import lombok.Data;

@Data
public class ResetPasswordReq {
    private String username;
    private String answer;
    private String newPassword;
}

package com.chatclone.user.dto;

import lombok.Data;

@Data
public class VerifyAnswerReq {
    private String username;
    private String answer;
}

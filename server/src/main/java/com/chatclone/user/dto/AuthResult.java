package com.chatclone.user.dto;

import lombok.AllArgsConstructor;
import lombok.Data;

@Data
@AllArgsConstructor
public class AuthResult {

    private String token;
    private UserVO user;
}

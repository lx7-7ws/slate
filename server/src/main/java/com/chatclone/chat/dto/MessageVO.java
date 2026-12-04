package com.chatclone.chat.dto;

import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;

@Data
@NoArgsConstructor
@AllArgsConstructor
public class MessageVO {

    private Long id;
    private Long conversationId;
    private Long senderId;
    private Integer msgType;
    private String content;
    private Long seq;
    private LocalDateTime createdAt;
}

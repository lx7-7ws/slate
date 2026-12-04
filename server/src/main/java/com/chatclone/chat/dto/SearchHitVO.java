package com.chatclone.chat.dto;

import lombok.Builder;
import lombok.Data;

import java.time.LocalDateTime;

/** 聊天记录搜索的一条命中 */
@Data
@Builder
public class SearchHitVO {

    private Long conversationId;
    private String conversationName;
    private String conversationAvatar;
    private Long messageId;
    private Long seq;
    private String content;
    private LocalDateTime createdAt;
    private String senderName;
}

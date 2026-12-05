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
    /** 你是否给这条消息折了角（只有自己可见） */
    private Boolean flagged;
    /** 发送者昵称：群里要显示"谁说的" */
    private String senderName;
    private String senderAvatar;
    /** 引用的哪条消息 */
    private Long quoteId;
    /** 被引用那条的文字快照 */
    private String quoteText;
    /** 被引用那条是谁说的 */
    private String quoteFrom;
}

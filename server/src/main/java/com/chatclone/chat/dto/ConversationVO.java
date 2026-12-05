package com.chatclone.chat.dto;

import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;

@Data
@NoArgsConstructor
@AllArgsConstructor
public class ConversationVO {

    private Long conversationId;
    private Integer convType;
    /** 展示名：单聊取对方备注或昵称 */
    private String name;
    private String avatar;
    /** 单聊时对方 ID，前端用于打开会话 */
    private Long peerId;
    private String lastMessage;
    private Integer lastMessageType;
    private LocalDateTime lastMessageAt;
    private Long unread;
    /** 群里的人数；单聊为空 */
    private Integer memberCount;
    /** 置顶 */
    private Boolean pinned;
    /** 免打扰 */
    private Boolean muted;
    /** 未读消息里有人 @ 我 */
    private Boolean atMe;
}

package com.chatclone.chat;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Lob;
import jakarta.persistence.Table;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.LocalDateTime;

@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
@Entity
@Table(name = "messages")
public class MessageEntity {

    @Id
    private Long id;

    @Column(name = "conversation_id", nullable = false)
    private Long conversationId;

    @Column(name = "sender_id", nullable = false)
    private Long senderId;

    /** 1 文本 2 图片 3 系统 */
    @Column(name = "msg_type", nullable = false)
    private Integer msgType;

    @Lob
    @Column(name = "content")
    private String content;

    /** 群里被 @ 的人，存 ",id1,id2," */
    @Column(name = "mentions", length = 500)
    private String mentions;

    /** 引用了哪条消息 */
    @Column(name = "quote_id")
    private Long quoteId;

    /** 被引用那条当时的文字快照，太长截断 */
    @Column(name = "quote_text", length = 200)
    private String quoteText;

    /** 被引用那条是谁说的（昵称快照） */
    @Column(name = "quote_from", length = 64)
    private String quoteFrom;

    @Column(name = "seq", nullable = false)
    private Long seq;

    /** 1 正常 2 已撤回 */
    @Column(name = "status", nullable = false)
    private Integer status;

    @Column(name = "created_at", nullable = false)
    private LocalDateTime createdAt;
}

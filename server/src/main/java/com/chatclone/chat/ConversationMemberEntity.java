package com.chatclone.chat;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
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
@Table(name = "conversation_members")
public class ConversationMemberEntity {

    @Id
    private Long id;

    @Column(name = "conversation_id", nullable = false)
    private Long conversationId;

    @Column(name = "user_id", nullable = false)
    private Long userId;

    /** 已读位点，未读数 = 会话 lastSeq - lastReadSeq */
    @Column(name = "last_read_seq", nullable = false)
    private Long lastReadSeq;

    /** 置顶 */
    @Column(name = "pinned")
    private Boolean pinned;

    /** 免打扰：不推离线通知 */
    @Column(name = "muted")
    private Boolean muted;

    @Column(name = "joined_at", nullable = false)
    private LocalDateTime joinedAt;
}

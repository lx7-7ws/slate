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
@Table(name = "conversations")
public class ConversationEntity {

    @Id
    private Long id;

    /** 1 单聊 2 群聊 */
    @Column(name = "conv_type", nullable = false)
    private Integer convType;

    @Column(name = "name", length = 64)
    private String name;

    /** 会话内消息序号游标，分配 seq 时加锁读写 */
    @Column(name = "last_seq", nullable = false)
    private Long lastSeq;

    /** 厅头像地址；单聊/未设置为空 */
    @Column(name = "avatar", length = 500)
    private String avatar;

    /** 群主（厅主）；单聊为空 */
    @Column(name = "owner_id")
    private Long ownerId;

    @Column(name = "created_at", nullable = false)
    private LocalDateTime createdAt;

    @Column(name = "updated_at", nullable = false)
    private LocalDateTime updatedAt;
}

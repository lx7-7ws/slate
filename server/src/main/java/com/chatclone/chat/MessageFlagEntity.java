package com.chatclone.chat;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;

/** 私人标记：目前只有「折角」，只对本人可见 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
@Entity
@Table(name = "message_flags")
public class MessageFlagEntity {

    @Id
    private Long id;

    private Long messageId;

    private Long userId;

    private String kind;

    private LocalDateTime createdAt;
}

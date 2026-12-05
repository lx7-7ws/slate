package com.chatclone.user;

import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDateTime;

@Entity
@Table(name = "user_settings")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class UserSettingsEntity {

    @Id
    @Column(name = "user_id")
    private Long userId;

    @Column(name = "read_receipt")
    private Integer readReceipt;

    @Column(name = "searchable")
    private Integer searchable;

    @Column(name = "quiet_enabled")
    private Integer quietEnabled;

    @Column(name = "quiet_start")
    private String quietStart;

    @Column(name = "quiet_end")
    private String quietEnd;

    @Column(name = "updated_at")
    private LocalDateTime updatedAt;

    public static UserSettingsEntity defaults(Long userId) {
        return UserSettingsEntity.builder()
                .userId(userId)
                .readReceipt(1)
                .searchable(1)
                .quietEnabled(0)
                .quietStart("23:00")
                .quietEnd("08:00")
                .updatedAt(LocalDateTime.now())
                .build();
    }
}

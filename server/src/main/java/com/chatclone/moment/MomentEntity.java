package com.chatclone.moment;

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
@Table(name = "moments")
public class MomentEntity {

    @Id
    private Long id;

    @Column(name = "user_id", nullable = false)
    private Long userId;

    @Lob
    @Column(name = "content")
    private String content;

    /** JSON 数组字符串 */
    @Lob
    @Column(name = "images")
    private String images;

    /** 1 公开 2 仅好友 3 私密 */
    @Column(name = "visibility", nullable = false)
    private Integer visibility;

    /** 不给谁看，逗号分隔的用户 ID */
    @Column(name = "exclude_user_ids", length = 500)
    private String excludeUserIds;

    @Column(name = "created_at", nullable = false)
    private LocalDateTime createdAt;
}

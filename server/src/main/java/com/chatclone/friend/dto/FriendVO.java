package com.chatclone.friend.dto;

import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;

@Data
@NoArgsConstructor
@AllArgsConstructor
public class FriendVO {

    private Long friendId;
    private String username;
    private String nickname;
    private String avatar;
    private String remark;
    private LocalDateTime createdAt;

    /** 展示名：有备注用备注，没有用昵称 */
    public String getDisplayName() {
        return remark == null || remark.isBlank() ? nickname : remark;
    }
}

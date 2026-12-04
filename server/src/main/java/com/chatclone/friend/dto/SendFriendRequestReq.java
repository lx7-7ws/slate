package com.chatclone.friend.dto;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.Data;

@Data
public class SendFriendRequestReq {

    @NotNull(message = "请选择要添加的用户")
    private Long toUserId;

    @Size(max = 100, message = "验证语最多 100 个字")
    private String message;
}

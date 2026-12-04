package com.chatclone.friend.dto;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.Data;

@Data
public class UpdateRemarkReq {

    @NotNull(message = "好友 ID 不能为空")
    private Long friendId;

    @Size(max = 20, message = "备注最多 20 个字")
    private String remark;
}

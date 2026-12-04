package com.chatclone.user.dto;

import jakarta.validation.constraints.Size;
import lombok.Data;

@Data
public class UpdateProfileReq {

    @Size(max = 20, message = "昵称最多 20 个字")
    private String nickname;

    @Size(max = 255, message = "头像地址过长")
    private String avatar;

    @Size(max = 100, message = "签名最多 100 个字")
    private String bio;
}

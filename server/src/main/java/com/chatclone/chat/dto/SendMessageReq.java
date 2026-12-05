package com.chatclone.chat.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import lombok.Data;

@Data
public class SendMessageReq {

    /** 1 文本 2 图片 4 语音 */
    @Min(1)
    @Max(4)
    private Integer msgType = 1;

    @NotBlank(message = "消息内容不能为空")
    private String content;

    /** 引用回复：被引用那条消息的 id */
    private Long quoteId;

    /** 客户端生成的幂等键，重复提交时返回同一条消息 */
    private String clientId;
}

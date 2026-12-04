package com.chatclone.moment.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import lombok.Data;

import java.util.List;

@Data
public class PublishMomentReq {

    private String content;

    private List<String> images;

    /** 1 公开 2 仅好友 3 私密，默认仅好友 */
    @Min(1)
    @Max(3)
    private Integer visibility = 2;

    /** 不给谁看 */
    private List<Long> excludeUserIds;
}

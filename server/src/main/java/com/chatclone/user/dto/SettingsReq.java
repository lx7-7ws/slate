package com.chatclone.user.dto;

import lombok.Data;

@Data
public class SettingsReq {
    private Boolean readReceipt;
    private Integer searchable;
    private Boolean quietEnabled;
    private String quietStart;
    private String quietEnd;
}

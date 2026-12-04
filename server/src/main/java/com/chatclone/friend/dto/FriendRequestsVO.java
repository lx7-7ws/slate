package com.chatclone.friend.dto;

import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.List;

@Data
@NoArgsConstructor
@AllArgsConstructor
public class FriendRequestsVO {

    /** 别人发给我的待处理申请 */
    private List<FriendRequestVO> received;
    /** 我发出去的申请（含已处理，便于看结果） */
    private List<FriendRequestVO> sent;
}

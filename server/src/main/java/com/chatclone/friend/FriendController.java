package com.chatclone.friend;

import com.chatclone.auth.UserContext;
import com.chatclone.common.ApiResponse;
import com.chatclone.friend.dto.FriendRequestsVO;
import com.chatclone.friend.dto.FriendVO;
import com.chatclone.friend.dto.HandleFriendRequestReq;
import com.chatclone.friend.dto.SendFriendRequestReq;
import com.chatclone.friend.dto.UpdateRemarkReq;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/friend")
@RequiredArgsConstructor
public class FriendController {

    private final FriendService friendService;

    @PostMapping("/request")
    public ApiResponse<String> sendRequest(@Valid @RequestBody SendFriendRequestReq req) {
        return ApiResponse.ok(friendService.sendRequest(UserContext.require(), req));
    }

    @GetMapping("/requests")
    public ApiResponse<FriendRequestsVO> requests() {
        return ApiResponse.ok(friendService.listRequests(UserContext.require()));
    }

    @PostMapping("/request/{id}/handle")
    public ApiResponse<FriendVO> handle(@PathVariable("id") Long id,
                                        @RequestBody HandleFriendRequestReq req) {
        return ApiResponse.ok(friendService.handle(UserContext.require(), id, req.isAccept()));
    }

    @GetMapping("/list")
    public ApiResponse<List<FriendVO>> list() {
        return ApiResponse.ok(friendService.listFriends(UserContext.require()));
    }

    @PutMapping("/remark")
    public ApiResponse<Void> remark(@Valid @RequestBody UpdateRemarkReq req) {
        friendService.updateRemark(UserContext.require(), req.getFriendId(), req.getRemark());
        return ApiResponse.ok();
    }

    @DeleteMapping("/{friendId}")
    public ApiResponse<Void> delete(@PathVariable("friendId") Long friendId) {
        friendService.deleteFriend(UserContext.require(), friendId);
        return ApiResponse.ok();
    }
}

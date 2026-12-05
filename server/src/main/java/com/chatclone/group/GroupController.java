package com.chatclone.group;

import com.chatclone.auth.UserContext;
import com.chatclone.common.ApiResponse;
import lombok.Data;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/group")
@RequiredArgsConstructor
public class GroupController {

    private final GroupService groupService;

    @Data
    public static class CreateReq {
        private String name;
        private List<Long> memberIds;
    }

    @Data
    public static class MembersReq {
        private List<Long> userIds;
    }

    @Data
    public static class NameReq {
        private String name;
    }

    @PostMapping("/create")
    public ApiResponse<Map<String, Object>> create(@RequestBody CreateReq req) {
        return ApiResponse.ok(groupService.create(UserContext.require(), req.getName(), req.getMemberIds()));
    }

    @GetMapping("/{id}")
    public ApiResponse<Map<String, Object>> info(@PathVariable("id") Long id) {
        return ApiResponse.ok(groupService.info(UserContext.require(), id));
    }

    @PostMapping("/{id}/name")
    public ApiResponse<Map<String, Object>> rename(@PathVariable("id") Long id, @RequestBody NameReq req) {
        return ApiResponse.ok(groupService.rename(UserContext.require(), id, req.getName()));
    }

    @PostMapping("/{id}/avatar")
    public ApiResponse<Map<String, Object>> avatar(@PathVariable("id") Long id,
                                                   @RequestBody Map<String, String> body) {
        return ApiResponse.ok(groupService.setAvatar(UserContext.require(), id, body.get("avatar")));
    }

    @PostMapping("/{id}/members")
    public ApiResponse<Map<String, Object>> addMembers(@PathVariable("id") Long id, @RequestBody MembersReq req) {
        return ApiResponse.ok(groupService.addMembers(UserContext.require(), id, req.getUserIds()));
    }

    @DeleteMapping("/{id}/members/{userId}")
    public ApiResponse<Map<String, Object>> removeMember(@PathVariable("id") Long id,
                                                         @PathVariable("userId") Long userId) {
        return ApiResponse.ok(groupService.removeMember(UserContext.require(), id, userId));
    }

    @PostMapping("/{id}/leave")
    public ApiResponse<Map<String, Object>> leave(@PathVariable("id") Long id) {
        return ApiResponse.ok(groupService.leave(UserContext.require(), id));
    }
}

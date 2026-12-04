package com.chatclone.user;

import com.chatclone.auth.UserContext;
import com.chatclone.common.ApiResponse;
import com.chatclone.common.BizException;
import com.chatclone.common.ErrorCode;
import com.chatclone.friend.FriendEntity;
import com.chatclone.friend.FriendRepository;
import com.chatclone.moment.MomentEntity;
import com.chatclone.moment.MomentRepository;
import com.chatclone.user.dto.UserVO;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;

/**
 * 个人卡：头像 / 名字 / @用户名 / 加入时间 / 一句话 / 最近说的一句话
 */
@RestController
@RequestMapping("/api/profile")
@RequiredArgsConstructor
public class ProfileController {

    private final UserService userService;
    private final MomentRepository momentRepository;
    private final FriendRepository friendRepository;

    @GetMapping("/me")
    public ApiResponse<Map<String, Object>> me() {
        return ApiResponse.ok(build(UserContext.require(), UserContext.require()));
    }

    @GetMapping("/{userId}")
    public ApiResponse<Map<String, Object>> of(@PathVariable("userId") Long userId) {
        Long viewer = UserContext.require();
        if (!viewer.equals(userId)) {
            boolean friend = friendRepository.existsByUserIdAndFriendIdAndStatus(viewer, userId, 1);
            if (!friend) {
                throw new BizException(ErrorCode.FORBIDDEN, "还不是好友，看不到对方的卡");
            }
        }
        return ApiResponse.ok(build(viewer, userId));
    }

    private Map<String, Object> build(Long viewerId, Long userId) {
        UserEntity user = userService.getEntity(userId);
        UserVO vo = userService.toVO(user, viewerId);
        String latest = latestMomentText(userId);
        String remark = null;
        if (!viewerId.equals(userId)) {
            FriendEntity f = friendRepository.findByUserIdAndFriendId(viewerId, userId).orElse(null);
            remark = f == null ? null : f.getRemark();
        }
        return Map.of(
                "user", vo,
                "remark", remark == null ? "" : remark,
                "latestMoment", latest == null ? "" : latest
        );
    }

    private String latestMomentText(Long userId) {
        List<MomentEntity> list = momentRepository.findByUserIdInOrderByCreatedAtDesc(List.of(userId));
        for (MomentEntity m : list) {
            int vis = m.getVisibility() == null ? 1 : m.getVisibility();
            if (vis == 3) {
                continue; // 私密的不外露
            }
            String text = m.getContent() == null ? "" : m.getContent().trim();
            if (!text.isEmpty()) {
                return text.length() > 40 ? text.substring(0, 40) : text;
            }
            return "发了一张图";
        }
        return null;
    }
}

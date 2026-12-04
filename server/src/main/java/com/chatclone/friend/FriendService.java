package com.chatclone.friend;

import com.chatclone.chat.WsHub;
import com.chatclone.common.BizException;
import com.chatclone.common.ErrorCode;
import com.chatclone.common.IdGen;
import com.chatclone.friend.dto.FriendRequestVO;
import com.chatclone.friend.dto.FriendRequestsVO;
import com.chatclone.friend.dto.FriendVO;
import com.chatclone.friend.dto.SendFriendRequestReq;
import com.chatclone.user.UserEntity;
import com.chatclone.user.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class FriendService {

    private static final int FRIEND_NORMAL = 1;
    private static final int FRIEND_DELETED = 2;
    private static final int REQ_PENDING = 0;
    private static final int REQ_ACCEPTED = 1;
    private static final int REQ_REJECTED = 2;

    private final FriendRepository friendRepository;
    private final FriendRequestRepository requestRepository;
    private final UserRepository userRepository;
    private final WsHub wsHub;

    /**
     * 发起好友申请。若对方恰好也给我发过未处理的申请，则直接互相成为好友（对齐微信逻辑）。
     */
    @Transactional
    public String sendRequest(Long fromId, SendFriendRequestReq req) {
        Long toId = req.getToUserId();
        if (fromId.equals(toId)) {
            throw new BizException(ErrorCode.PARAM_ERROR, "不能添加自己为好友");
        }
        UserEntity target = userRepository.findById(toId)
                .orElseThrow(() -> new BizException(ErrorCode.NOT_FOUND, "用户不存在"));
        if (isFriend(fromId, toId)) {
            throw new BizException(ErrorCode.CONFLICT, "你们已经是好友了");
        }

        var reverse = requestRepository
                .findFirstByFromUserIdAndToUserIdAndStatusOrderByCreatedAtDesc(toId, fromId, REQ_PENDING);
        if (reverse.isPresent()) {
            FriendRequestEntity r = reverse.get();
            r.setStatus(REQ_ACCEPTED);
            r.setHandledAt(LocalDateTime.now());
            requestRepository.save(r);
            bindBoth(fromId, toId);
            wsHub.push(toId, "friendAccepted", Map.of("friendId", fromId));
            wsHub.push(fromId, "friendAccepted", Map.of("friendId", toId));
            return "对方也向你发过申请，已直接互为好友";
        }

        if (requestRepository.existsByFromUserIdAndToUserIdAndStatus(fromId, toId, REQ_PENDING)) {
            throw new BizException(ErrorCode.CONFLICT, "申请已发送，请等待对方通过");
        }

        requestRepository.save(FriendRequestEntity.builder()
                .id(IdGen.next())
                .fromUserId(fromId)
                .toUserId(toId)
                .message(req.getMessage())
                .status(REQ_PENDING)
                .createdAt(LocalDateTime.now())
                .build());

        UserEntity self = userRepository.findById(fromId).orElse(null);
        wsHub.push(toId, "friendRequest", Map.of(
                "fromUserId", fromId,
                "nickname", self == null || self.getNickname() == null ? "" : self.getNickname(),
                "message", req.getMessage() == null ? "" : req.getMessage()));
        return "好友申请已发送";
    }

    @Transactional
    public FriendVO handle(Long userId, Long requestId, boolean accept) {
        FriendRequestEntity request = requestRepository.findByIdAndToUserId(requestId, userId)
                .orElseThrow(() -> new BizException(ErrorCode.NOT_FOUND, "申请不存在"));
        if (request.getStatus() != null && request.getStatus() != REQ_PENDING) {
            throw new BizException(ErrorCode.CONFLICT, "该申请已经处理过了");
        }
        request.setStatus(accept ? REQ_ACCEPTED : REQ_REJECTED);
        request.setHandledAt(LocalDateTime.now());
        requestRepository.save(request);

        if (!accept) {
            return null;
        }
        bindBoth(userId, request.getFromUserId());
        wsHub.push(request.getFromUserId(), "friendAccepted", Map.of("friendId", userId));
        UserEntity friendUser = userRepository.findById(request.getFromUserId())
                .orElseThrow(() -> new BizException(ErrorCode.NOT_FOUND, "用户不存在"));
        FriendEntity relation = friendRepository
                .findByUserIdAndFriendId(userId, friendUser.getId())
                .orElseThrow(() -> new BizException(ErrorCode.SERVER_ERROR));
        return toVO(relation, friendUser);
    }

    public FriendRequestsVO listRequests(Long userId) {
        List<FriendRequestEntity> received =
                requestRepository.findByToUserIdAndStatusOrderByCreatedAtDesc(userId, REQ_PENDING);
        List<FriendRequestEntity> sent =
                requestRepository.findByFromUserIdOrderByCreatedAtDesc(userId);

        List<Long> userIds = new ArrayList<>();
        received.forEach(r -> userIds.add(r.getFromUserId()));
        sent.forEach(r -> userIds.add(r.getToUserId()));
        Map<Long, UserEntity> users = loadUsers(userIds);

        List<FriendRequestVO> receivedVO = received.stream()
                .map(r -> toRequestVO(r, users.get(r.getFromUserId()), users.get(r.getToUserId())))
                .toList();
        List<FriendRequestVO> sentVO = sent.stream()
                .map(r -> toRequestVO(r, users.get(r.getFromUserId()), users.get(r.getToUserId())))
                .toList();
        return new FriendRequestsVO(receivedVO, sentVO);
    }

    public List<FriendVO> listFriends(Long userId) {
        List<FriendEntity> rows = friendRepository.findByUserIdAndStatus(userId, FRIEND_NORMAL);
        if (rows.isEmpty()) {
            return List.of();
        }
        Map<Long, UserEntity> users = loadUsers(rows.stream().map(FriendEntity::getFriendId).toList());
        return rows.stream()
                .map(r -> {
                    UserEntity u = users.get(r.getFriendId());
                    return u == null ? null : toVO(r, u);
                })
                .filter(Objects::nonNull)
                .sorted((a, b) -> a.getDisplayName().compareToIgnoreCase(b.getDisplayName()))
                .toList();
    }

    @Transactional
    public void updateRemark(Long userId, Long friendId, String remark) {
        FriendEntity relation = friendRepository.findByUserIdAndFriendId(userId, friendId)
                .filter(f -> f.getStatus() != null && f.getStatus() == FRIEND_NORMAL)
                .orElseThrow(() -> new BizException(ErrorCode.NOT_FOUND, "对方不是你的好友"));
        relation.setRemark(remark == null ? null : remark.trim());
        friendRepository.save(relation);
    }

    /**
     * 单边删除：自己的列表移除，对方列表仍保留（与微信一致），对方再发消息时由聊天层校验拦截。
     */
    @Transactional
    public void deleteFriend(Long userId, Long friendId) {
        FriendEntity relation = friendRepository.findByUserIdAndFriendId(userId, friendId)
                .filter(f -> f.getStatus() != null && f.getStatus() == FRIEND_NORMAL)
                .orElseThrow(() -> new BizException(ErrorCode.NOT_FOUND, "对方不是你的好友"));
        relation.setStatus(FRIEND_DELETED);
        friendRepository.save(relation);
    }

    public boolean isFriend(Long a, Long b) {
        return friendRepository.existsByUserIdAndFriendIdAndStatus(a, b, FRIEND_NORMAL);
    }

    private void bindBoth(Long a, Long b) {
        upsertRelation(a, b);
        upsertRelation(b, a);
    }

    private void upsertRelation(Long userId, Long friendId) {
        FriendEntity relation = friendRepository.findByUserIdAndFriendId(userId, friendId).orElse(null);
        if (relation == null) {
            friendRepository.save(FriendEntity.builder()
                    .id(IdGen.next())
                    .userId(userId)
                    .friendId(friendId)
                    .status(FRIEND_NORMAL)
                    .createdAt(LocalDateTime.now())
                    .build());
        } else if (relation.getStatus() == null || relation.getStatus() != FRIEND_NORMAL) {
            relation.setStatus(FRIEND_NORMAL);
            relation.setCreatedAt(LocalDateTime.now());
            friendRepository.save(relation);
        }
    }

    private Map<Long, UserEntity> loadUsers(List<Long> ids) {
        if (ids.isEmpty()) {
            return Map.of();
        }
        return userRepository.findAllById(ids).stream()
                .collect(Collectors.toMap(UserEntity::getId, Function.identity(), (x, y) -> x));
    }

    private FriendVO toVO(FriendEntity relation, UserEntity user) {
        return new FriendVO(relation.getFriendId(), user.getUsername(), user.getNickname(),
                user.getAvatar(), relation.getRemark(), relation.getCreatedAt());
    }

    private FriendRequestVO toRequestVO(FriendRequestEntity request, UserEntity from, UserEntity to) {
        FriendRequestVO.UserBrief fromBrief = from == null ? null
                : new FriendRequestVO.UserBrief(from.getId(), from.getUsername(), from.getNickname(), from.getAvatar());
        FriendRequestVO.UserBrief toBrief = to == null ? null
                : new FriendRequestVO.UserBrief(to.getId(), to.getUsername(), to.getNickname(), to.getAvatar());
        return new FriendRequestVO(request.getId(), fromBrief, toBrief, request.getMessage(),
                request.getStatus(), request.getCreatedAt());
    }
}

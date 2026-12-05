package com.chatclone.group;

import com.chatclone.chat.ConversationEntity;
import com.chatclone.chat.ConversationMemberEntity;
import com.chatclone.chat.ConversationMemberRepository;
import com.chatclone.chat.ConversationRepository;
import com.chatclone.common.BizException;
import com.chatclone.common.ErrorCode;
import com.chatclone.common.IdGen;
import com.chatclone.friend.FriendService;
import com.chatclone.user.UserEntity;
import com.chatclone.user.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** 厅（群聊）：建厅、看成员、拉人、踢人、退厅 */
@Service
@RequiredArgsConstructor
public class GroupService {

    private static final int GROUP = 2;

    private final ConversationRepository conversationRepository;
    private final ConversationMemberRepository memberRepository;
    private final UserRepository userRepository;
    private final FriendService friendService;

    @Transactional
    public Map<String, Object> create(Long userId, String name, List<Long> memberIds) {
        List<Long> ids = new ArrayList<>();
        if (memberIds != null) {
            for (Long id : memberIds) {
                if (id == null || id.equals(userId) || ids.contains(id)) continue;
                if (!friendService.isFriend(userId, id)) {
                    throw new BizException(ErrorCode.PARAM_ERROR, "只能拉好友进厅");
                }
                ids.add(id);
            }
        }
        if (ids.isEmpty()) {
            throw new BizException(ErrorCode.PARAM_ERROR, "至少选一个人");
        }
        String finalName = name == null ? "" : name.trim();
        if (finalName.length() > 32) finalName = finalName.substring(0, 32);
        if (finalName.isEmpty()) finalName = defaultName(ids);

        LocalDateTime now = LocalDateTime.now();
        Long conversationId = IdGen.next();
        conversationRepository.save(ConversationEntity.builder()
                .id(conversationId)
                .convType(GROUP)
                .name(finalName)
                .ownerId(userId)
                .lastSeq(0L)
                .createdAt(now)
                .updatedAt(now)
                .build());

        addMemberRow(conversationId, userId, now);
        for (Long id : ids) addMemberRow(conversationId, id, now);
        return info(userId, conversationId);
    }

    private String defaultName(List<Long> ids) {
        List<String> names = new ArrayList<>();
        for (Long id : ids) {
            userRepository.findById(id).ifPresent(u ->
                    names.add(u.getNickname() == null ? u.getUsername() : u.getNickname()));
            if (names.size() >= 3) break;
        }
        return String.join("、", names);
    }

    private void addMemberRow(Long conversationId, Long userId, LocalDateTime now) {
        if (memberRepository.findByConversationIdAndUserId(conversationId, userId).isPresent()) return;
        memberRepository.save(ConversationMemberEntity.builder()
                .id(IdGen.next())
                .conversationId(conversationId)
                .userId(userId)
                .lastReadSeq(0L)
                .joinedAt(now)
                .build());
    }

    public Map<String, Object> info(Long userId, Long conversationId) {
        ConversationEntity conv = requireGroup(conversationId);
        if (memberRepository.findByConversationIdAndUserId(conversationId, userId).isEmpty()) {
            throw new BizException(ErrorCode.FORBIDDEN, "你不在这个厅里");
        }
        List<ConversationMemberEntity> members = memberRepository.findByConversationId(conversationId);
        List<Map<String, Object>> rows = new ArrayList<>();
        for (ConversationMemberEntity m : members) {
            UserEntity u = userRepository.findById(m.getUserId()).orElse(null);
            if (u == null) continue;
            Map<String, Object> row = new LinkedHashMap<>();
            row.put("userId", u.getId());
            row.put("nickname", u.getNickname() == null ? u.getUsername() : u.getNickname());
            row.put("username", u.getUsername());
            row.put("avatar", u.getAvatar());
            row.put("owner", u.getId().equals(conv.getOwnerId()));
            row.put("joinedAt", m.getJoinedAt());
            rows.add(row);
        }
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("conversationId", conv.getId());
        out.put("name", conv.getName());
        out.put("avatar", conv.getAvatar());
        out.put("ownerId", conv.getOwnerId());
        out.put("memberCount", rows.size());
        out.put("members", rows);
        return out;
    }

    public Map<String, Object> rename(Long userId, Long conversationId, String name) {
        ConversationEntity conv = requireGroup(conversationId);
        if (!userId.equals(conv.getOwnerId())) {
            throw new BizException(ErrorCode.FORBIDDEN, "只有厅主能改名字");
        }
        String n = name == null ? "" : name.trim();
        if (n.isEmpty()) throw new BizException(ErrorCode.PARAM_ERROR, "名字不能为空");
        if (n.length() > 32) n = n.substring(0, 32);
        conv.setName(n);
        conv.setUpdatedAt(LocalDateTime.now());
        conversationRepository.save(conv);
        return info(userId, conversationId);
    }

    public Map<String, Object> setAvatar(Long userId, Long conversationId, String url) {
        ConversationEntity conv = requireGroup(conversationId);
        if (!userId.equals(conv.getOwnerId())) {
            throw new BizException(ErrorCode.FORBIDDEN, "只有厅主能换头像");
        }
        conv.setAvatar(url == null || url.isBlank() ? null : url);
        conv.setUpdatedAt(LocalDateTime.now());
        conversationRepository.save(conv);
        return info(userId, conversationId);
    }

    @Transactional
    public Map<String, Object> addMembers(Long userId, Long conversationId, List<Long> userIds) {
        ConversationEntity conv = requireGroup(conversationId);
        if (memberRepository.findByConversationIdAndUserId(conversationId, userId).isEmpty()) {
            throw new BizException(ErrorCode.FORBIDDEN, "你不在这个厅里");
        }
        LocalDateTime now = LocalDateTime.now();
        int added = 0;
        if (userIds != null) {
            for (Long id : userIds) {
                if (id == null) continue;
                if (!friendService.isFriend(userId, id)) continue;
                if (memberRepository.findByConversationIdAndUserId(conversationId, id).isPresent()) continue;
                addMemberRow(conversationId, id, now);
                added++;
            }
        }
        conv.setUpdatedAt(now);
        conversationRepository.save(conv);
        Map<String, Object> out = info(userId, conversationId);
        out.put("added", added);
        return out;
    }

    /** 踢人：只有厅主能踢 */
    @Transactional
    public Map<String, Object> removeMember(Long userId, Long conversationId, Long targetId) {
        ConversationEntity conv = requireGroup(conversationId);
        if (!userId.equals(conv.getOwnerId())) {
            throw new BizException(ErrorCode.FORBIDDEN, "只有厅主能移出成员");
        }
        if (targetId == null || targetId.equals(userId)) {
            throw new BizException(ErrorCode.PARAM_ERROR, "不能移出自己，请用退出");
        }
        memberRepository.findByConversationIdAndUserId(conversationId, targetId)
                .ifPresent(memberRepository::delete);
        return info(userId, conversationId);
    }

    /** 退厅：厅主退出就把厅主传给最早进厅的人；厅空了就散 */
    @Transactional
    public Map<String, Object> leave(Long userId, Long conversationId) {
        ConversationEntity conv = requireGroup(conversationId);
        ConversationMemberEntity mine = memberRepository
                .findByConversationIdAndUserId(conversationId, userId)
                .orElseThrow(() -> new BizException(ErrorCode.FORBIDDEN, "你不在这个厅里"));
        memberRepository.delete(mine);
        List<ConversationMemberEntity> rest = memberRepository.findByConversationId(conversationId);
        if (rest.isEmpty()) {
            conversationRepository.delete(conv);
            Map<String, Object> out = new LinkedHashMap<>();
            out.put("dissolved", true);
            return out;
        }
        if (userId.equals(conv.getOwnerId())) {
            ConversationMemberEntity next = rest.stream()
                    .min(java.util.Comparator.comparing(ConversationMemberEntity::getJoinedAt))
                    .orElse(rest.get(0));
            conv.setOwnerId(next.getUserId());
            conversationRepository.save(conv);
        }
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("dissolved", false);
        out.put("ownerId", conv.getOwnerId());
        return out;
    }

    private ConversationEntity requireGroup(Long conversationId) {
        ConversationEntity conv = conversationRepository.findById(conversationId)
                .orElseThrow(() -> new BizException(ErrorCode.NOT_FOUND, "厅不存在"));
        if (conv.getConvType() == null || conv.getConvType() != GROUP) {
            throw new BizException(ErrorCode.PARAM_ERROR, "这不是一个厅");
        }
        return conv;
    }
}

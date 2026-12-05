package com.chatclone.chat;

import com.chatclone.chat.dto.ConversationVO;
import com.chatclone.chat.dto.MessageVO;
import com.chatclone.chat.dto.SearchHitVO;
import com.chatclone.chat.dto.SendMessageReq;
import com.chatclone.common.BizException;
import com.chatclone.common.ErrorCode;
import com.chatclone.common.IdGen;
import com.chatclone.friend.FriendEntity;
import com.chatclone.friend.FriendRepository;
import com.chatclone.friend.FriendService;
import com.chatclone.push.PushService;
import com.chatclone.user.UserEntity;
import com.chatclone.user.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class ChatService {

    private static final int SINGLE = 1;
    private static final int DEFAULT_PAGE = 30;

    private final com.chatclone.user.UserSettingsService settingsService;
    private final ConversationRepository conversationRepository;
    private final ConversationMemberRepository memberRepository;
    private final MessageRepository messageRepository;
    private final MessageFlagRepository messageFlagRepository;
    private final FriendRepository friendRepository;
    private final FriendService friendService;
    private final UserRepository userRepository;
    private final WsHub wsHub;
    private final PushService pushService;

    /**
     * 打开单聊：不存在就创建。创建时会话行与两条成员记录一起写入。
     */
    @Transactional
    public ConversationVO openSingle(Long userId, Long peerId) {
        if (userId.equals(peerId)) {
            throw new BizException(ErrorCode.PARAM_ERROR, "不能和自己聊天");
        }
        if (!friendService.isFriend(userId, peerId)) {
            throw new BizException(ErrorCode.FORBIDDEN, "对方不是你的好友");
        }
        Long conversationId = conversationRepository.findSingleConversationId(userId, peerId);
        if (conversationId == null) {
            conversationId = createSingleConversation(userId, peerId);
        }
        ConversationMemberEntity member = requireMember(conversationId, userId);
        return toVO(conversationRepository.findById(conversationId).orElseThrow(), member, userId);
    }

    public List<ConversationVO> listConversations(Long userId) {
        List<ConversationMemberEntity> members = memberRepository.findByUserId(userId);
        if (members.isEmpty()) {
            return List.of();
        }
        List<Long> convIds = members.stream().map(ConversationMemberEntity::getConversationId).toList();
        List<ConversationEntity> conversations = conversationRepository.findAllById(convIds);
        Map<Long, ConversationEntity> convMap = conversations.stream()
                .collect(Collectors.toMap(ConversationEntity::getId, Function.identity(), (a, b) -> a));

        List<ConversationVO> result = new ArrayList<>();
        for (ConversationMemberEntity member : members) {
            ConversationEntity conv = convMap.get(member.getConversationId());
            if (conv == null) {
                continue;
            }
            result.add(toVO(conv, member, userId));
        }
        // 置顶的排前面，其余按最后消息时间倒序
        result.sort(Comparator
                .comparing((ConversationVO v) -> Boolean.TRUE.equals(v.getPinned()) ? 0 : 1)
                .thenComparing((ConversationVO v) -> v.getLastMessageAt() == null
                        ? LocalDateTime.MIN : v.getLastMessageAt(), Comparator.reverseOrder()));
        return result;
    }

    /**
     * 聊天记录搜索：只搜文本消息，可跨会话或限定某个会话，可加时间范围。
     * 关键词最多 40 字；关键词和时间至少给一个；一次最多 40 条。
     */
    public List<SearchHitVO> search(Long userId, String keyword, Long conversationId,
                                    java.time.LocalDateTime from, java.time.LocalDateTime to) {
        return search(userId, keyword, conversationId, from, to, 0, false);
    }

    public List<SearchHitVO> search(Long userId, String keyword, Long conversationId,
                                    java.time.LocalDateTime from, java.time.LocalDateTime to, int offset) {
        return search(userId, keyword, conversationId, from, to, offset, false);
    }

    public List<SearchHitVO> search(Long userId, String keyword, Long conversationId,
                                    java.time.LocalDateTime from, java.time.LocalDateTime to, int offset,
                                    boolean flaggedOnly) {
        String q = keyword == null ? "" : keyword.trim();
        if (q.length() > 40) {
            q = q.substring(0, 40);
        }
        if (!flaggedOnly && q.isEmpty() && (from == null || to == null)) {
            return List.of();
        }
        java.util.HashMap<Long, ConversationVO> convMap = new java.util.HashMap<>();
        for (ConversationVO vo : listConversations(userId)) {
            convMap.put(vo.getConversationId(), vo);
        }
        List<Long> targets;
        if (conversationId != null) {
            requireMember(conversationId, userId);
            targets = List.of(conversationId);
        } else {
            targets = new ArrayList<>(convMap.keySet());
        }
        if (targets.isEmpty()) {
            return List.of();
        }
        if (flaggedOnly) {
            return searchFlagged(userId, q, targets, from, to, offset, convMap);
        }
        PageRequest page = PageRequest.of(Math.max(offset, 0) / 40, 40);
        List<MessageEntity> rows;
        if (!q.isEmpty() && from != null && to != null) {
            rows = messageRepository
                    .findByConversationIdInAndMsgTypeAndContentContainingAndCreatedAtBetweenOrderBySeqDesc(
                            targets, 1, q, from, to, page);
        } else if (!q.isEmpty()) {
            rows = messageRepository
                    .findByConversationIdInAndMsgTypeAndContentContainingOrderBySeqDesc(targets, 1, q, page);
        } else if (from != null && to != null) {
            rows = messageRepository
                    .findByConversationIdInAndMsgTypeAndCreatedAtBetweenOrderBySeqDesc(targets, 1, from, to, page);
        } else {
            return List.of();
        }
        Map<Long, String> senderNames = new java.util.HashMap<>();
        List<SearchHitVO> hits = new ArrayList<>();
        for (MessageEntity m : rows) {
            String sender = senderNames.computeIfAbsent(m.getSenderId(), id ->
                    userRepository.findById(id)
                            .map(u -> u.getNickname() == null ? u.getUsername() : u.getNickname())
                            .orElse("有人"));
            ConversationVO conv = convMap.get(m.getConversationId());
            hits.add(SearchHitVO.builder()
                    .conversationId(m.getConversationId())
                    .conversationName(conv == null ? "会话" : conv.getName())
                    .conversationAvatar(conv == null ? null : conv.getAvatar())
                    .messageId(m.getId())
                    .seq(m.getSeq())
                    .content(m.getContent())
                    .createdAt(m.getCreatedAt())
                    .senderName(sender)
                    .build());
        }
        return hits;
    }

    /** 只看自己折过角的消息：先取折角记录，再回表按会话/时间/关键词过滤 */
    private List<SearchHitVO> searchFlagged(Long userId, String q, List<Long> targets,
                                            java.time.LocalDateTime from, java.time.LocalDateTime to,
                                            int offset, java.util.HashMap<Long, ConversationVO> convMap) {
        List<Long> ids = messageFlagRepository.findByUserIdAndKind(userId, "dogear").stream()
                .map(MessageFlagEntity::getMessageId)
                .toList();
        if (ids.isEmpty()) {
            return List.of();
        }
        List<MessageEntity> rows = new ArrayList<>();
        for (MessageEntity m : messageRepository.findAllById(ids)) {
            if (!targets.contains(m.getConversationId())) continue;
            if (m.getStatus() != null && m.getStatus() == 2) continue;
            if (!q.isEmpty() && (m.getContent() == null || !m.getContent().contains(q))) continue;
            if (from != null && m.getCreatedAt().isBefore(from)) continue;
            if (to != null && m.getCreatedAt().isAfter(to)) continue;
            rows.add(m);
        }
        rows.sort(Comparator.comparing(MessageEntity::getCreatedAt).reversed());
        int start = Math.min(Math.max(offset, 0), rows.size());
        int end = Math.min(start + 40, rows.size());
        List<SearchHitVO> hits = new ArrayList<>();
        for (MessageEntity m : rows.subList(start, end)) {
            String content = m.getContent();
            if (m.getMsgType() != null && m.getMsgType() == 2) content = "[图片]";
            if (m.getMsgType() != null && m.getMsgType() == 4) content = "[语音]";
            String sender = userRepository.findById(m.getSenderId())
                    .map(u -> u.getNickname() == null ? u.getUsername() : u.getNickname())
                    .orElse("有人");
            ConversationVO conv = convMap.get(m.getConversationId());
            hits.add(SearchHitVO.builder()
                    .conversationId(m.getConversationId())
                    .conversationName(conv == null ? "会话" : conv.getName())
                    .conversationAvatar(conv == null ? null : conv.getAvatar())
                    .messageId(m.getId())
                    .seq(m.getSeq())
                    .content(content)
                    .createdAt(m.getCreatedAt())
                    .senderName(sender)
                    .build());
        }
        return hits;
    }

    public List<MessageVO> history(Long userId, Long conversationId, Long beforeSeq, Long afterSeq, Integer limit) {
        requireMember(conversationId, userId);
        int size = limit == null || limit <= 0 ? DEFAULT_PAGE : Math.min(limit, 100);
        if (afterSeq != null && afterSeq > 0) {
            // 断线补齐：取 afterSeq 之后的增量，正序返回
            List<MessageEntity> rows = messageRepository
                    .findByConversationIdAndSeqGreaterThanOrderBySeqAsc(conversationId, afterSeq, PageRequest.of(0, size));
            return markFlags(userId, fillSenders(rows.stream().map(this::toMessageVO).toList()));
        }
        long before = beforeSeq == null || beforeSeq <= 0 ? Long.MAX_VALUE : beforeSeq;
        List<MessageEntity> rows = messageRepository
                .findByConversationIdAndSeqLessThanOrderBySeqDesc(conversationId, before, PageRequest.of(0, size));
        return markFlags(userId, fillSenders(rows.stream()
                .sorted(Comparator.comparing(MessageEntity::getSeq))
                .map(this::toMessageVO)
                .toList()));
    }

    /**
     * 发消息：锁会话行 -> 分配 seq -> 落库 -> 推进自己已读位点 -> 推送在线端。
     * seq 在会话内严格递增，客户端据此排序去重。
     */
    @Transactional
    public MessageVO send(Long userId, Long conversationId, SendMessageReq req) {
        requireMember(conversationId, userId);
        ConversationEntity conv = conversationRepository.lockById(conversationId)
                .orElseThrow(() -> new BizException(ErrorCode.NOT_FOUND, "会话不存在"));
        if (conv.getConvType() == SINGLE) {
            Long peerId = peerOf(conversationId, userId);
            if (peerId != null && !friendService.isFriend(userId, peerId)) {
                throw new BizException(ErrorCode.FORBIDDEN, "对方已把你删除，无法发送消息");
            }
        }

        long seq = conv.getLastSeq() + 1;
        conv.setLastSeq(seq);
        conv.setUpdatedAt(LocalDateTime.now());
        conversationRepository.save(conv);

        MessageEntity message = MessageEntity.builder()
                .id(IdGen.next())
                .conversationId(conversationId)
                .senderId(userId)
                .msgType(req.getMsgType() == null ? 1 : req.getMsgType())
                .content(req.getContent())
                .seq(seq)
                .status(1)
                .createdAt(LocalDateTime.now())
                .build();
        String mentions = resolveMentions(conversationId, message.getContent());
        message.setMentions(mentions);
        // 引用回复：把被引用那条的文字和说的人记成快照，对方撤回后也还看得出引的是什么
        if (req.getQuoteId() != null) {
            MessageEntity quoted = messageRepository.findById(req.getQuoteId())
                    .filter(m -> m.getConversationId().equals(conversationId))
                    .orElse(null);
            if (quoted != null) {
                message.setQuoteId(quoted.getId());
                message.setQuoteText(quoteSnapshot(quoted));
                message.setQuoteFrom(userRepository.findById(quoted.getSenderId())
                        .map(u -> u.getNickname() == null ? u.getUsername() : u.getNickname())
                        .orElse("有人"));
            }
        }
        messageRepository.save(message);

        // 自己发的消息默认已读，避免给自己计未读
        memberRepository.findByConversationIdAndUserId(conversationId, userId).ifPresent(m -> {
            if (m.getLastReadSeq() < seq) {
                m.setLastReadSeq(seq);
                memberRepository.save(m);
            }
        });

        MessageVO vo = fillSenders(new java.util.ArrayList<>(java.util.List.of(toMessageVO(message)))).get(0);
        String senderName = userRepository.findById(userId)
                .map(u -> u.getNickname() == null ? u.getUsername() : u.getNickname())
                .orElse("有人");
        int type = message.getMsgType() == null ? 1 : message.getMsgType();
        String preview = type == 2 ? "[图片]" : type == 4 ? "[语音]" : previewOf(message.getContent());
        for (Long memberId : memberIdsOf(conversationId)) {
            if (!memberId.equals(userId)) {
                wsHub.push(memberId, "message", vo);
                boolean mentioned = mentions != null && mentions.contains("," + memberId + ",");
                boolean muted = memberRepository.findByConversationIdAndUserId(conversationId, memberId)
                        .map(m -> Boolean.TRUE.equals(m.getMuted())).orElse(false);
                if (!wsHub.isActive(memberId) && (!muted || mentioned)) {
                    pushService.notifyUser(memberId, senderName, mentioned ? "@你 " + preview : preview,
                            "/?chat=" + conversationId);
                }
            }
        }
        return vo;
    }

    /** 把消息里 @ 到的成员找出来（按昵称匹配），存成 ",id,id," */
    private String resolveMentions(Long conversationId, String content) {
        if (content == null || !content.contains("@")) return null;
        java.util.List<Long> ids = new java.util.ArrayList<>();
        for (Long memberId : memberIdsOf(conversationId)) {
            UserEntity u = userRepository.findById(memberId).orElse(null);
            if (u == null) continue;
            String nick = u.getNickname() == null ? u.getUsername() : u.getNickname();
            if (!nick.isBlank() && content.contains("@" + nick)) ids.add(memberId);
        }
        if (ids.isEmpty()) return null;
        StringBuilder sb = new StringBuilder(",");
        for (Long id : ids) sb.append(id).append(",");
        return sb.toString();
    }

    /** 引用时显示的一行：图片/语音用占位，文字截 40 字 */
    private static String quoteSnapshot(MessageEntity m) {
        int type = m.getMsgType() == null ? 1 : m.getMsgType();
        if (type == 2) return "[图片]";
        if (type == 4) return "[语音]";
        if (type == 3) return "[已撤回]";
        String text = m.getContent() == null ? "" : m.getContent().trim();
        if (text.startsWith("/files/")) return "[图片]";
        text = text.replaceAll("\\s+", " ");
        if (text.length() > 40) text = text.substring(0, 40) + "…";
        return text;
    }

    private static String previewOf(String content) {
        String text = content == null ? "" : content.trim();
        if (text.startsWith("/files/")) {
            return "[图片]";
        }
        return text.length() > 60 ? text.substring(0, 60) + "…" : text;
    }

    /**
     * 撤回消息：仅本人、且发出不超过 2 分钟。
     * 不物理删除：msgType 置 3（撤回占位）、content 清空，历史里保留“谁撤回了”的位置。
     */
    @Transactional
    public MessageVO recall(Long userId, Long conversationId, Long messageId) {
        requireMember(conversationId, userId);
        MessageEntity message = messageRepository.findById(messageId)
                .filter(m -> m.getConversationId().equals(conversationId))
                .orElseThrow(() -> new BizException(ErrorCode.NOT_FOUND, "消息不存在"));
        if (!message.getSenderId().equals(userId)) {
            throw new BizException(ErrorCode.FORBIDDEN, "只能撤回自己的消息");
        }
        if (message.getStatus() != null && message.getStatus() == 2) {
            return toMessageVO(message);
        }
        if (message.getCreatedAt() != null && message.getCreatedAt().plusMinutes(2).isBefore(LocalDateTime.now())) {
            throw new BizException(ErrorCode.FORBIDDEN, "超过 2 分钟的消息不能撤回");
        }
        message.setStatus(2);
        message.setMsgType(3);
        message.setContent(null);
        messageRepository.save(message);

        MessageVO vo = toMessageVO(message);
        for (Long memberId : memberIdsOf(conversationId)) {
            if (!memberId.equals(userId)) {
                wsHub.push(memberId, "recall", vo);
            }
        }
        return vo;
    }

    public void markRead(Long userId, Long conversationId, Long seq) {
        ConversationMemberEntity member = requireMember(conversationId, userId);
        long target = seq == null ? conversationRepository.findById(conversationId)
                .map(ConversationEntity::getLastSeq).orElse(0L) : seq;
        if (target > member.getLastReadSeq()) {
            member.setLastReadSeq(target);
            memberRepository.save(member);
            if (!settingsService.readReceiptOn(userId)) {
                return; // 关了已读回执：位点照记，只是不告诉对方读到哪了
            }
            for (Long memberId : memberIdsOf(conversationId)) {
                if (!memberId.equals(userId)) {
                    wsHub.push(memberId, "read", Map.of(
                            "conversationId", conversationId,
                            "readerId", userId,
                            "lastReadSeq", target));
                }
            }
        }
    }

    private Long createSingleConversation(Long a, Long b) {
        LocalDateTime now = LocalDateTime.now();
        ConversationEntity conv = ConversationEntity.builder()
                .id(IdGen.next())
                .convType(SINGLE)
                .lastSeq(0L)
                .createdAt(now)
                .updatedAt(now)
                .build();
        conversationRepository.save(conv);

        for (Long uid : List.of(a, b)) {
            memberRepository.save(ConversationMemberEntity.builder()
                    .id(IdGen.next())
                    .conversationId(conv.getId())
                    .userId(uid)
                    .lastReadSeq(0L)
                    .joinedAt(now)
                    .build());
        }
        return conv.getId();
    }

    private ConversationMemberEntity requireMember(Long conversationId, Long userId) {
        return memberRepository.findByConversationIdAndUserId(conversationId, userId)
                .orElseThrow(() -> new BizException(ErrorCode.FORBIDDEN, "你不在该会话中"));
    }

    private List<Long> memberIdsOf(Long conversationId) {
        return memberRepository.findByConversationId(conversationId).stream()
                .map(ConversationMemberEntity::getUserId)
                .toList();
    }

    /** 一通电话结束后记一条通话记录（显示成灰字，只记在发起方这边一次） */
    @Transactional
    public void logCall(Long userId, Long conversationId, int seconds) {
        requireMember(conversationId, userId);
        ConversationEntity conv = conversationRepository.lockById(conversationId)
                .orElseThrow(() -> new BizException(ErrorCode.NOT_FOUND, "会话不存在"));
        long seq = conv.getLastSeq() + 1;
        conv.setLastSeq(seq);
        conv.setUpdatedAt(LocalDateTime.now());
        conversationRepository.save(conv);
        String text = seconds > 0
                ? "通话时长 " + String.format("%02d:%02d", seconds / 60, seconds % 60)
                : "已取消";
        messageRepository.save(MessageEntity.builder()
                .id(IdGen.next())
                .conversationId(conversationId)
                .senderId(userId)
                .msgType(5)
                .content(text)
                .seq(seq)
                .status(1)
                .createdAt(LocalDateTime.now())
                .build());
        memberRepository.findByConversationIdAndUserId(conversationId, userId).ifPresent(m -> {
            if (m.getLastReadSeq() < seq) {
                m.setLastReadSeq(seq);
                memberRepository.save(m);
            }
        });
    }

    /** 开关置顶 */
    @Transactional
    public boolean setPinned(Long userId, Long conversationId, boolean pinned) {
        ConversationMemberEntity m = requireMember(conversationId, userId);
        m.setPinned(pinned);
        memberRepository.save(m);
        return pinned;
    }

    /** 清空这个会话的全部消息（双方都看不到） */
    @Transactional
    public void clearMessages(Long userId, Long conversationId) {
        requireMember(conversationId, userId);
        messageRepository.deleteAll(messageRepository.findByConversationIdOrderBySeqAsc(conversationId));
    }

    /** 开关免打扰 */
    @Transactional
    public boolean setMuted(Long userId, Long conversationId, boolean muted) {
        ConversationMemberEntity m = requireMember(conversationId, userId);
        m.setMuted(muted);
        memberRepository.save(m);
        return muted;
    }

    private Long peerOf(Long conversationId, Long userId) {
        return memberRepository.findByConversationId(conversationId).stream()
                .map(ConversationMemberEntity::getUserId)
                .filter(id -> !id.equals(userId))
                .findFirst()
                .orElse(null);
    }

    private ConversationVO toVO(ConversationEntity conv, ConversationMemberEntity member, Long viewerId) {
        Long peerId = peerOf(conv.getId(), viewerId);
        String name = conv.getName();
        String avatar = null;
        if (conv.getConvType() == SINGLE && peerId != null) {
            UserEntity peer = userRepository.findById(peerId).orElse(null);
            if (peer != null) {
                FriendEntity relation = friendRepository.findByUserIdAndFriendId(viewerId, peerId).orElse(null);
                name = relation != null && relation.getRemark() != null && !relation.getRemark().isBlank()
                        ? relation.getRemark() : peer.getNickname();
                avatar = peer.getAvatar();
            }
        }
        MessageEntity last = messageRepository
                .findFirstByConversationIdOrderBySeqDesc(conv.getId()).orElse(null);
        long unread = Math.max(0L, conv.getLastSeq() - member.getLastReadSeq());
        Integer memberCount = conv.getConvType() != null && conv.getConvType() == 2
                ? memberRepository.findByConversationId(conv.getId()).size() : null;
        if (conv.getConvType() != null && conv.getConvType() == 2) {
            avatar = conv.getAvatar();
            if (name == null || name.isBlank()) name = "厅";
        }

        boolean atMe = false;
        if (unread > 0) {
            long hits = messageRepository.countMentionsAfter(conv.getId(), member.getLastReadSeq(),
                    "%," + viewerId + ",%");
            atMe = hits > 0;
        }

        return new ConversationVO(
                conv.getId(),
                conv.getConvType(),
                name,
                avatar,
                peerId,
                last == null ? null : brief(last),
                last == null ? null : last.getMsgType(),
                last == null ? null : last.getCreatedAt(),
                unread,
                memberCount,
                Boolean.TRUE.equals(member.getPinned()),
                Boolean.TRUE.equals(member.getMuted()),
                atMe);
    }

    private String brief(MessageEntity message) {
        if (message.getStatus() != null && message.getStatus() == 2) {
            return "消息已撤回";
        }
        if (message.getMsgType() == 2) {
            return "[图片]";
        }
        String content = message.getContent() == null ? "" : message.getContent();
        return content.length() > 40 ? content.substring(0, 40) + "…" : content;
    }

    /** 批量标注当前用户折过角的那些消息 */
    private List<MessageVO> markFlags(Long userId, List<MessageVO> vos) {
        if (vos.isEmpty()) return vos;
        List<Long> ids = vos.stream().map(MessageVO::getId).filter(java.util.Objects::nonNull).toList();
        if (ids.isEmpty()) return vos;
        java.util.Set<Long> flagged = messageFlagRepository
                .findByUserIdAndMessageIdInAndKind(userId, ids, "dogear").stream()
                .map(MessageFlagEntity::getMessageId)
                .collect(Collectors.toSet());
        java.util.Set<Long> deleted = messageFlagRepository
                .findByUserIdAndMessageIdInAndKind(userId, ids, "deleted").stream()
                .map(MessageFlagEntity::getMessageId)
                .collect(Collectors.toSet());
        vos.forEach(vo -> vo.setFlagged(flagged.contains(vo.getId())));
        if (deleted.isEmpty()) return vos;
        return vos.stream().filter(vo -> !deleted.contains(vo.getId())).toList();
    }

    /** 删除：只从自己这一侧拿掉，对方那边照旧保留 */
    @Transactional
    public void deleteForMe(Long userId, Long conversationId, Long messageId) {
        requireMember(conversationId, userId);
        MessageEntity message = messageRepository.findById(messageId)
                .orElseThrow(() -> new BizException(ErrorCode.NOT_FOUND, "消息不存在"));
        if (!message.getConversationId().equals(conversationId)) {
            throw new BizException(ErrorCode.PARAM_ERROR, "这条消息不在当前会话里");
        }
        if (messageFlagRepository.findByMessageIdAndUserIdAndKind(messageId, userId, "deleted").isPresent()) {
            return;
        }
        messageFlagRepository.save(MessageFlagEntity.builder()
                .id(IdGen.next())
                .messageId(messageId)
                .userId(userId)
                .kind("deleted")
                .createdAt(LocalDateTime.now())
                .build());
    }

    /** 折角 / 展平：只记在自己这一侧，对方看不见 */
    @Transactional
    public boolean toggleFlag(Long userId, Long conversationId, Long messageId) {
        requireMember(conversationId, userId);
        MessageEntity message = messageRepository.findById(messageId)
                .orElseThrow(() -> new BizException(ErrorCode.NOT_FOUND, "消息不存在"));
        if (!message.getConversationId().equals(conversationId)) {
            throw new BizException(ErrorCode.PARAM_ERROR, "这条消息不在当前会话里");
        }
        var existing = messageFlagRepository.findByMessageIdAndUserIdAndKind(messageId, userId, "dogear");
        if (existing.isPresent()) {
            messageFlagRepository.delete(existing.get());
            return false;
        }
        messageFlagRepository.save(MessageFlagEntity.builder()
                .id(IdGen.next())
                .messageId(messageId)
                .userId(userId)
                .kind("dogear")
                .createdAt(LocalDateTime.now())
                .build());
        return true;
    }

    /** 批量补上发送者昵称/头像（群里气泡旁边要显示是谁） */
    private List<MessageVO> fillSenders(List<MessageVO> vos) {
        java.util.Set<Long> ids = vos.stream().map(MessageVO::getSenderId)
                .filter(java.util.Objects::nonNull).collect(java.util.stream.Collectors.toSet());
        if (ids.isEmpty()) return vos;
        java.util.Map<Long, UserEntity> map = new java.util.HashMap<>();
        userRepository.findAllById(ids).forEach(u -> map.put(u.getId(), u));
        for (MessageVO v : vos) {
            UserEntity u = map.get(v.getSenderId());
            if (u != null) {
                v.setSenderName(u.getNickname() == null ? u.getUsername() : u.getNickname());
                v.setSenderAvatar(u.getAvatar());
            }
        }
        return vos;
    }

    private MessageVO toMessageVO(MessageEntity m) {
        return new MessageVO(m.getId(), m.getConversationId(), m.getSenderId(), m.getMsgType(),
                m.getStatus() != null && m.getStatus() == 2 ? null : m.getContent(), m.getSeq(), m.getCreatedAt(), false,
                null, null, m.getQuoteId(), m.getQuoteText(), m.getQuoteFrom());
    }
}

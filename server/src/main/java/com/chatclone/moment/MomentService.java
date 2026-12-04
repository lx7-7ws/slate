package com.chatclone.moment;

import com.chatclone.common.BizException;
import com.chatclone.common.ErrorCode;
import com.chatclone.common.IdGen;
import com.chatclone.friend.FriendEntity;
import com.chatclone.friend.FriendRepository;
import com.chatclone.moment.dto.MomentVO;
import com.chatclone.moment.dto.PublishMomentReq;
import com.chatclone.user.UserEntity;
import com.chatclone.user.UserRepository;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class MomentService {

    private static final int PRIVATE = 3;
    private static final int FEED_LIMIT = 50;
    private static final int COMMENT_LIMIT = 5;

    private final MomentRepository momentRepository;
    private final MomentLikeRepository likeRepository;
    private final MomentCommentRepository commentRepository;
    private final FriendRepository friendRepository;
    private final UserRepository userRepository;
    private final ObjectMapper objectMapper;

    @Transactional
    public MomentVO publish(Long userId, PublishMomentReq req) {
        String content = req.getContent() == null ? "" : req.getContent().trim();
        List<String> images = req.getImages() == null ? List.of() : req.getImages();
        if (content.isEmpty() && images.isEmpty()) {
            throw new BizException(ErrorCode.PARAM_ERROR, "说点什么或配张图再发布");
        }
        if (content.length() > 2000) {
            throw new BizException(ErrorCode.PARAM_ERROR, "内容最多 2000 字");
        }
        MomentEntity moment = MomentEntity.builder()
                .id(IdGen.next())
                .userId(userId)
                .content(content)
                .images(toJson(images))
                .visibility(req.getVisibility() == null ? 2 : req.getVisibility())
                .excludeUserIds(req.getExcludeUserIds() == null ? null
                        : req.getExcludeUserIds().stream().map(String::valueOf).collect(Collectors.joining(",")))
                .createdAt(LocalDateTime.now())
                .build();
        momentRepository.save(moment);
        return toVO(moment, userId, null);
    }

    public List<MomentVO> feed(Long userId) {
        List<Long> authors = new ArrayList<>();
        authors.add(userId);
        friendRepository.findByUserIdAndStatus(userId, 1).stream()
                .map(FriendEntity::getFriendId)
                .forEach(authors::add);

        List<MomentEntity> rows = momentRepository.findByUserIdInOrderByCreatedAtDesc(authors);
        List<MomentEntity> visible = rows.stream()
                .filter(m -> isVisibleTo(m, userId))
                .limit(FEED_LIMIT)
                .toList();

        Map<Long, UserEntity> users = loadUsers(visible.stream().map(MomentEntity::getUserId).toList());
        return visible.stream().map(m -> toVO(m, userId, users)).toList();
    }

    @Transactional
    public Map<String, Object> toggleLike(Long userId, Long momentId) {
        MomentEntity moment = momentRepository.findById(momentId)
                .orElseThrow(() -> new BizException(ErrorCode.NOT_FOUND, "动态不存在"));
        if (!isVisibleTo(moment, userId)) {
            throw new BizException(ErrorCode.FORBIDDEN, "无权操作这条动态");
        }
        boolean liked;
        if (likeRepository.existsByMomentIdAndUserId(momentId, userId)) {
            likeRepository.deleteByMomentIdAndUserId(momentId, userId);
            liked = false;
        } else {
            likeRepository.save(MomentLikeEntity.builder()
                    .id(IdGen.next()).momentId(momentId).userId(userId)
                    .createdAt(LocalDateTime.now()).build());
            liked = true;
        }
        return Map.of("liked", liked, "likes", likeRepository.countByMomentId(momentId));
    }

    @Transactional
    public MomentVO.CommentVO comment(Long userId, Long momentId, String content, Long replyTo) {
        MomentEntity moment = momentRepository.findById(momentId)
                .orElseThrow(() -> new BizException(ErrorCode.NOT_FOUND, "动态不存在"));
        if (!isVisibleTo(moment, userId)) {
            throw new BizException(ErrorCode.FORBIDDEN, "无权评论这条动态");
        }
        String text = content == null ? "" : content.trim();
        if (text.isEmpty()) {
            throw new BizException(ErrorCode.PARAM_ERROR, "评论不能为空");
        }
        if (text.length() > 500) {
            throw new BizException(ErrorCode.PARAM_ERROR, "评论最多 500 字");
        }
        MomentCommentEntity entity = MomentCommentEntity.builder()
                .id(IdGen.next()).momentId(momentId).userId(userId).content(text)
                .replyTo(replyTo).createdAt(LocalDateTime.now()).build();
        commentRepository.save(entity);
        UserEntity author = userRepository.findById(userId).orElse(null);
        return new MomentVO.CommentVO(entity.getId(), toAuthor(author), entity.getContent(),
                entity.getReplyTo(), entity.getCreatedAt());
    }

    @Transactional
    public void delete(Long userId, Long momentId) {
        MomentEntity moment = momentRepository.findById(momentId)
                .orElseThrow(() -> new BizException(ErrorCode.NOT_FOUND, "动态不存在"));
        if (!Objects.equals(moment.getUserId(), userId)) {
            throw new BizException(ErrorCode.FORBIDDEN, "只能删除自己的动态");
        }
        commentRepository.deleteByMomentId(momentId);
        likeRepository.deleteByMomentId(momentId);
        momentRepository.delete(moment);
    }

    /**
     * 可见性判断：私密只自己可见；「不给谁看」名单里的人不可见。
     */
    private boolean isVisibleTo(MomentEntity moment, Long viewerId) {
        if (Objects.equals(moment.getUserId(), viewerId)) {
            return true;
        }
        if (moment.getVisibility() != null && moment.getVisibility() == PRIVATE) {
            return false;
        }
        String exclude = moment.getExcludeUserIds();
        if (exclude != null && !exclude.isBlank()) {
            for (String id : exclude.split(",")) {
                if (String.valueOf(viewerId).equals(id.trim())) {
                    return false;
                }
            }
        }
        return true;
    }

    private MomentVO toVO(MomentEntity moment, Long viewerId, Map<Long, UserEntity> cache) {
        UserEntity author = cache != null && cache.containsKey(moment.getUserId())
                ? cache.get(moment.getUserId())
                : userRepository.findById(moment.getUserId()).orElse(null);

        List<MomentCommentEntity> comments = commentRepository
                .findByMomentIdOrderByCreatedAtAsc(moment.getId());
        List<MomentVO.CommentVO> commentVOs = comments.stream()
                .skip(Math.max(0, comments.size() - COMMENT_LIMIT))
                .map(c -> new MomentVO.CommentVO(c.getId(),
                        toAuthor(userRepository.findById(c.getUserId()).orElse(null)),
                        c.getContent(), c.getReplyTo(), c.getCreatedAt()))
                .toList();

        return new MomentVO(
                moment.getId(),
                toAuthor(author),
                moment.getContent(),
                fromJson(moment.getImages()),
                moment.getVisibility(),
                moment.getCreatedAt(),
                likeRepository.countByMomentId(moment.getId()),
                likeRepository.existsByMomentIdAndUserId(moment.getId(), viewerId),
                commentVOs);
    }

    private MomentVO.Author toAuthor(UserEntity user) {
        return user == null ? null : new MomentVO.Author(user.getId(), user.getNickname(), user.getAvatar());
    }

    private Map<Long, UserEntity> loadUsers(List<Long> ids) {
        if (ids.isEmpty()) {
            return Collections.emptyMap();
        }
        return userRepository.findAllById(ids).stream()
                .collect(Collectors.toMap(UserEntity::getId, Function.identity(), (a, b) -> a));
    }

    private String toJson(List<String> images) {
        try {
            return objectMapper.writeValueAsString(images);
        } catch (Exception e) {
            return "[]";
        }
    }

    private List<String> fromJson(String json) {
        if (json == null || json.isBlank()) {
            return List.of();
        }
        try {
            return objectMapper.readValue(json, new TypeReference<List<String>>() {
            });
        } catch (Exception e) {
            return List.of();
        }
    }
}

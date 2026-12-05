package com.chatclone.chat;

import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface MessageRepository extends JpaRepository<MessageEntity, Long> {

    /** 拉取 beforeSeq 之前的消息，倒序取一页 */
    List<MessageEntity> findByConversationIdAndSeqLessThanOrderBySeqDesc(Long conversationId, Long beforeSeq, Pageable pageable);

    /** 断线补齐：拉取 afterSeq 之后的增量 */
    List<MessageEntity> findByConversationIdAndSeqGreaterThanOrderBySeqAsc(Long conversationId, Long afterSeq, Pageable pageable);

    /** 未读里有几条 @ 了我 */
    @org.springframework.data.jpa.repository.Query(
            "select count(m) from MessageEntity m where m.conversationId = :cid and m.seq > :seq "
                    + "and m.mentions like :pattern")
    long countMentionsAfter(@org.springframework.data.repository.query.Param("cid") Long conversationId,
                            @org.springframework.data.repository.query.Param("seq") Long seq,
                            @org.springframework.data.repository.query.Param("pattern") String pattern);

    Optional<MessageEntity> findFirstByConversationIdOrderBySeqDesc(Long conversationId);

    List<MessageEntity> findByConversationIdOrderBySeqAsc(Long conversationId);

    /** 聊天记录搜索：只在文本消息里找，按时间倒序 */
    List<MessageEntity> findByConversationIdInAndMsgTypeAndContentContainingOrderBySeqDesc(
            Collection<Long> conversationIds, Integer msgType, String keyword, Pageable pageable);

    /** 关键词 + 时间段 */
    List<MessageEntity> findByConversationIdInAndMsgTypeAndContentContainingAndCreatedAtBetweenOrderBySeqDesc(
            Collection<Long> conversationIds, Integer msgType, String keyword,
            java.time.LocalDateTime from, java.time.LocalDateTime to, Pageable pageable);

    /** 只按时间段（不填关键词） */
    List<MessageEntity> findByConversationIdInAndMsgTypeAndCreatedAtBetweenOrderBySeqDesc(
            Collection<Long> conversationIds, Integer msgType,
            java.time.LocalDateTime from, java.time.LocalDateTime to, Pageable pageable);

    /** 只按关键词之外的全量文本（不常用，兜底） */
    List<MessageEntity> findByConversationIdInAndMsgTypeOrderBySeqDesc(
            Collection<Long> conversationIds, Integer msgType, Pageable pageable);
}

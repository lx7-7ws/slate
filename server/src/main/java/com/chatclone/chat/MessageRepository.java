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

    Optional<MessageEntity> findFirstByConversationIdOrderBySeqDesc(Long conversationId);

    List<MessageEntity> findByConversationIdOrderBySeqAsc(Long conversationId);

    /** 聊天记录搜索：只在文本消息里找，按时间倒序 */
    List<MessageEntity> findByConversationIdInAndMsgTypeAndContentContainingOrderBySeqDesc(
            Collection<Long> conversationIds, Integer msgType, String keyword, Pageable pageable);
}

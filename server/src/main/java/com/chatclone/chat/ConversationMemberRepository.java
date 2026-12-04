package com.chatclone.chat;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface ConversationMemberRepository extends JpaRepository<ConversationMemberEntity, Long> {

    Optional<ConversationMemberEntity> findByConversationIdAndUserId(Long conversationId, Long userId);

    List<ConversationMemberEntity> findByUserId(Long userId);

    List<ConversationMemberEntity> findByConversationId(Long conversationId);

    boolean existsByConversationIdAndUserId(Long conversationId, Long userId);
}

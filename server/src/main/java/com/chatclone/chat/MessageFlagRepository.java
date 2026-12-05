package com.chatclone.chat;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface MessageFlagRepository extends JpaRepository<MessageFlagEntity, Long> {

    Optional<MessageFlagEntity> findByMessageIdAndUserIdAndKind(Long messageId, Long userId, String kind);

    List<MessageFlagEntity> findByUserIdAndMessageIdInAndKind(Long userId, Collection<Long> messageIds, String kind);

    List<MessageFlagEntity> findByUserIdAndKind(Long userId, String kind);
}

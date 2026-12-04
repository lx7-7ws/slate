package com.chatclone.chat;

import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface ConversationRepository extends JpaRepository<ConversationEntity, Long> {

    /**
     * 找两人之间的单聊会话：会话必须有这两个成员且类型为 1。
     */
    @Query(value = """
            select cm1.conversation_id
            from conversation_members cm1
            join conversation_members cm2 on cm1.conversation_id = cm2.conversation_id
            join conversations c on c.id = cm1.conversation_id
            where c.conv_type = 1 and cm1.user_id = :a and cm2.user_id = :b
            limit 1
            """, nativeQuery = true)
    Long findSingleConversationId(@Param("a") Long a, @Param("b") Long b);

    /**
     * 悲观锁读会话行，用于串行分配 seq，避免并发下序号重复。
     */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select c from ConversationEntity c where c.id = :id")
    Optional<ConversationEntity> lockById(@Param("id") Long id);
}

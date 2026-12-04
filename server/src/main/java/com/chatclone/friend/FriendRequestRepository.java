package com.chatclone.friend;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface FriendRequestRepository extends JpaRepository<FriendRequestEntity, Long> {

    List<FriendRequestEntity> findByToUserIdAndStatusOrderByCreatedAtDesc(Long toUserId, Integer status);

    List<FriendRequestEntity> findByFromUserIdOrderByCreatedAtDesc(Long fromUserId);

    boolean existsByFromUserIdAndToUserIdAndStatus(Long fromUserId, Long toUserId, Integer status);

    Optional<FriendRequestEntity> findFirstByFromUserIdAndToUserIdAndStatusOrderByCreatedAtDesc(
            Long fromUserId, Long toUserId, Integer status);

    Optional<FriendRequestEntity> findByIdAndToUserId(Long id, Long toUserId);
}

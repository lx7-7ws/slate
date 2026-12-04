package com.chatclone.friend;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface FriendRepository extends JpaRepository<FriendEntity, Long> {

    Optional<FriendEntity> findByUserIdAndFriendId(Long userId, Long friendId);

    boolean existsByUserIdAndFriendIdAndStatus(Long userId, Long friendId, Integer status);

    List<FriendEntity> findByUserIdAndStatus(Long userId, Integer status);
}

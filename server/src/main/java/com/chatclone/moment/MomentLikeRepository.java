package com.chatclone.moment;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface MomentLikeRepository extends JpaRepository<MomentLikeEntity, Long> {

    boolean existsByMomentIdAndUserId(Long momentId, Long userId);

    long countByMomentId(Long momentId);

    List<MomentLikeEntity> findByMomentIdInAndUserId(List<Long> momentIds, Long userId);

    void deleteByMomentIdAndUserId(Long momentId, Long userId);

    void deleteByMomentId(Long momentId);
}

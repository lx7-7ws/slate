package com.chatclone.moment;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface MomentCommentRepository extends JpaRepository<MomentCommentEntity, Long> {

    List<MomentCommentEntity> findByMomentIdOrderByCreatedAtAsc(Long momentId);

    void deleteByMomentId(Long momentId);
}

package com.chatclone.moment;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface MomentRepository extends JpaRepository<MomentEntity, Long> {

    List<MomentEntity> findByUserIdInOrderByCreatedAtDesc(List<Long> userIds);
}

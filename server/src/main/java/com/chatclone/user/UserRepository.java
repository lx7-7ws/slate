package com.chatclone.user;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface UserRepository extends JpaRepository<UserEntity, Long> {

    Optional<UserEntity> findByUsername(String username);

    boolean existsByUsername(String username);

    @Query("""
            select u from UserEntity u
            where u.id <> :selfId
              and u.status = 1
              and (lower(u.username) like lower(concat('%', :kw, '%'))
                   or lower(u.nickname) like lower(concat('%', :kw, '%')))
            order by u.id desc
            """)
    List<UserEntity> search(@Param("kw") String keyword, @Param("selfId") Long selfId);
}

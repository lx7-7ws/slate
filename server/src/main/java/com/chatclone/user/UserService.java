package com.chatclone.user;

import com.chatclone.auth.JwtUtil;
import com.chatclone.common.BizException;
import com.chatclone.common.ErrorCode;
import com.chatclone.common.IdGen;
import com.chatclone.friend.FriendRepository;
import com.chatclone.user.dto.AuthResult;
import com.chatclone.user.dto.LoginReq;
import com.chatclone.user.dto.RegisterReq;
import com.chatclone.user.dto.UpdateProfileReq;
import com.chatclone.user.dto.UserVO;
import lombok.RequiredArgsConstructor;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;

@Service
@RequiredArgsConstructor
public class UserService {

    private static final PasswordEncoder ENCODER = new BCryptPasswordEncoder();
    private static final int SEARCH_LIMIT = 20;

    private final UserRepository userRepository;
    private final FriendRepository friendRepository;
    private final JwtUtil jwtUtil;

    @Transactional
    public AuthResult register(RegisterReq req) {
        if (userRepository.existsByUsername(req.getUsername())) {
            throw new BizException(ErrorCode.CONFLICT, "用户名已被占用");
        }
        LocalDateTime now = LocalDateTime.now();
        UserEntity user = UserEntity.builder()
                .id(IdGen.next())
                .username(req.getUsername())
                .passwordHash(ENCODER.encode(req.getPassword()))
                .nickname(req.getNickname())
                .status(1)
                .createdAt(now)
                .updatedAt(now)
                .build();
        userRepository.save(user);
        return new AuthResult(jwtUtil.generate(user.getId()), toVO(user, null));
    }

    public AuthResult login(LoginReq req) {
        UserEntity user = userRepository.findByUsername(req.getUsername())
                .orElseThrow(() -> new BizException(ErrorCode.UNAUTHORIZED, "用户名或密码不正确"));
        if (user.getStatus() == null || user.getStatus() != 1
                || !ENCODER.matches(req.getPassword(), user.getPasswordHash())) {
            throw new BizException(ErrorCode.UNAUTHORIZED, "用户名或密码不正确");
        }
        return new AuthResult(jwtUtil.generate(user.getId()), toVO(user, null));
    }

    public UserEntity getEntity(Long id) {
        return userRepository.findById(id)
                .orElseThrow(() -> new BizException(ErrorCode.NOT_FOUND, "用户不存在"));
    }

    public UserVO me(Long userId) {
        return toVO(getEntity(userId), null);
    }

    @Transactional
    public UserVO updateProfile(Long userId, UpdateProfileReq req) {
        UserEntity user = getEntity(userId);
        if (req.getNickname() != null && !req.getNickname().isBlank()) {
            user.setNickname(req.getNickname().trim());
        }
        if (req.getAvatar() != null) {
            user.setAvatar(req.getAvatar());
        }
        if (req.getBio() != null) {
            user.setBio(req.getBio());
        }
        user.setUpdatedAt(LocalDateTime.now());
        userRepository.save(user);
        return toVO(user, null);
    }

    public List<UserVO> search(Long selfId, String keyword) {
        String kw = keyword == null ? "" : keyword.trim();
        if (kw.isEmpty()) {
            return List.of();
        }
        return userRepository.search(kw, selfId).stream()
                .limit(SEARCH_LIMIT)
                .map(u -> toVO(u, selfId))
                .toList();
    }

    public UserVO toVO(UserEntity user, Long viewerId) {
        UserVO vo = new UserVO();
        vo.setId(user.getId());
        vo.setUsername(user.getUsername());
        vo.setNickname(user.getNickname());
        vo.setAvatar(user.getAvatar());
        vo.setBio(user.getBio());
        vo.setCreatedAt(user.getCreatedAt());
        if (viewerId != null) {
            vo.setFriend(friendRepository.existsByUserIdAndFriendIdAndStatus(viewerId, user.getId(), 1));
        }
        return vo;
    }
}

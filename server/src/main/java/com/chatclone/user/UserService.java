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

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

@Service
@RequiredArgsConstructor
public class UserService {

    private static final PasswordEncoder ENCODER = new BCryptPasswordEncoder();
    private static final int SEARCH_LIMIT = 20;

    private final UserRepository userRepository;
    private final FriendRepository friendRepository;
    private final JwtUtil jwtUtil;
    private final UserSettingsService settingsService;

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
        return toVO(getEntity(userId), userId);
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
        return toVO(user, userId);
    }

    // ==== 密保问题：忘记密码时的自助重置 ====

    private static String answerHash(String answer) {
        String norm = answer == null ? "" : answer.replaceAll("\\s+", "").toLowerCase();
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            byte[] digest = md.digest(norm.getBytes(StandardCharsets.UTF_8));
            StringBuilder sb = new StringBuilder();
            for (byte b : digest) {
                sb.append(String.format("%02x", b));
            }
            return sb.toString();
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    @Transactional
    public UserVO setSecurity(Long userId, String question, String answer) {
        if (question == null || question.isBlank()) {
            throw new BizException(ErrorCode.PARAM_ERROR, "问题不能为空");
        }
        if (answer == null || answer.isBlank()) {
            throw new BizException(ErrorCode.PARAM_ERROR, "答案不能为空");
        }
        UserEntity user = getEntity(userId);
        user.setSecurityQuestion(question.trim());
        user.setSecurityAnswerHash(answerHash(answer));
        user.setUpdatedAt(LocalDateTime.now());
        userRepository.save(user);
        return toVO(user, userId);
    }

    // 答案连错 5 次，锁 10 分钟，防止被当查询接口刷
    private static final Map<String, long[]> ANSWER_FAILS = new ConcurrentHashMap<>();
    private static final int MAX_ANSWER_FAILS = 5;
    private static final long ANSWER_LOCK_MS = 10 * 60 * 1000L;

    private static void checkLock(String username) {
        long[] state = ANSWER_FAILS.get(username);
        if (state == null) {
            return;
        }
        if (state[0] >= MAX_ANSWER_FAILS && System.currentTimeMillis() - state[1] < ANSWER_LOCK_MS) {
            throw new BizException(ErrorCode.TOO_MANY_REQUESTS, "错太多次了，10 分钟后再试");
        }
    }

    private static void recordFail(String username) {
        long[] state = ANSWER_FAILS.computeIfAbsent(username, k -> new long[]{0, 0});
        state[0] = state[0] + 1;
        state[1] = System.currentTimeMillis();
    }

    private static void clearFail(String username) {
        ANSWER_FAILS.remove(username);
    }

    /** 只校验答案对不对（前端据此提示"答案正确"），不改密码 */
    public void verifyAnswer(String username, String answer) {
        String name = username == null ? "" : username.trim();
        checkLock(name);
        UserEntity user = userRepository.findByUsername(name)
                .orElseThrow(() -> new BizException(ErrorCode.NOT_FOUND, "用户名不存在"));
        if (user.getSecurityQuestion() == null || user.getSecurityAnswerHash() == null) {
            throw new BizException(ErrorCode.PARAM_ERROR, "这个账号没有设置密保问题");
        }
        if (!answerHash(answer).equals(user.getSecurityAnswerHash())) {
            recordFail(name);
            throw new BizException(ErrorCode.PARAM_ERROR, "答案不正确");
        }
        clearFail(name);
    }

    /** 返回某个用户名对应的密保问题；未设置时返回 null */
    public String securityQuestion(String username) {
        UserEntity user = userRepository.findByUsername(username == null ? "" : username.trim())
                .orElseThrow(() -> new BizException(ErrorCode.NOT_FOUND, "用户名不存在"));
        return user.getSecurityQuestion();
    }

    @Transactional
    public void resetByAnswer(String username, String answer, String newPassword) {
        if (newPassword == null || newPassword.length() < 6) {
            throw new BizException(ErrorCode.PARAM_ERROR, "新密码至少 6 位");
        }
        UserEntity user = userRepository.findByUsername(username == null ? "" : username.trim())
                .orElseThrow(() -> new BizException(ErrorCode.NOT_FOUND, "用户名不存在"));
        if (user.getSecurityQuestion() == null || user.getSecurityAnswerHash() == null) {
            throw new BizException(ErrorCode.PARAM_ERROR, "这个账号没有设置密保问题");
        }
        checkLock(user.getUsername());
        if (!answerHash(answer).equals(user.getSecurityAnswerHash())) {
            recordFail(user.getUsername());
            throw new BizException(ErrorCode.PARAM_ERROR, "答案不正确");
        }
        clearFail(user.getUsername());
        user.setPasswordHash(ENCODER.encode(newPassword));
        user.setUpdatedAt(LocalDateTime.now());
        userRepository.save(user);
    }

    public List<UserVO> search(Long selfId, String keyword) {
        String kw = keyword == null ? "" : keyword.trim();
        if (kw.isEmpty()) {
            return List.of();
        }
        return userRepository.search(kw, selfId).stream()
                .filter(u -> visibleTo(u, selfId))
                .limit(SEARCH_LIMIT)
                .map(u -> toVO(u, selfId))
                .toList();
    }

    /** 对方是否愿意被搜到：0 谁都不行，1 所有人，2 仅好友 */
    private boolean visibleTo(UserEntity target, Long selfId) {
        Integer mode = settingsService.get(target.getId()).getSearchable();
        if (mode == null || mode == 1) return true;
        if (mode == 0) return false;
        return friendRepository.existsByUserIdAndFriendIdAndStatus(target.getId(), selfId, 1);
    }

    @Transactional
    public void changePassword(Long userId, String oldPassword, String newPassword) {
        UserEntity user = userRepository.findById(userId)
                .orElseThrow(() -> new BizException(ErrorCode.NOT_FOUND, "用户不存在"));
        if (!ENCODER.matches(oldPassword, user.getPasswordHash())) {
            throw new BizException(ErrorCode.PARAM_ERROR, "原密码不对");
        }
        if (newPassword == null || newPassword.length() < 6) {
            throw new BizException(ErrorCode.PARAM_ERROR, "新密码至少 6 位");
        }
        user.setPasswordHash(ENCODER.encode(newPassword));
        user.setUpdatedAt(LocalDateTime.now());
        userRepository.save(user);
    }

    public UserVO toVO(UserEntity user, Long viewerId) {
        UserVO vo = new UserVO();
        vo.setId(user.getId());
        vo.setUsername(user.getUsername());
        vo.setNickname(user.getNickname());
        vo.setAvatar(user.getAvatar());
        vo.setBio(user.getBio());
        // 密保问题只给本人看，别人搜到用户时不应带上
        if (viewerId != null && viewerId.equals(user.getId())) {
            vo.setSecurityQuestion(user.getSecurityQuestion());
        }
        vo.setCreatedAt(user.getCreatedAt());
        if (viewerId != null) {
            vo.setFriend(friendRepository.existsByUserIdAndFriendIdAndStatus(viewerId, user.getId(), 1));
        }
        return vo;
    }
}

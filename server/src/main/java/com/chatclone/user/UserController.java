package com.chatclone.user;

import com.chatclone.auth.UserContext;
import com.chatclone.common.ApiResponse;
import com.chatclone.user.dto.AuthResult;
import com.chatclone.user.dto.LoginReq;
import com.chatclone.user.dto.RegisterReq;
import com.chatclone.user.dto.ResetPasswordReq;
import com.chatclone.user.dto.SettingsReq;
import com.chatclone.user.dto.ChangePasswordReq;
import com.chatclone.user.dto.SecurityReq;
import com.chatclone.user.dto.UpdateProfileReq;
import com.chatclone.user.dto.UserVO;
import com.chatclone.user.dto.VerifyAnswerReq;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping
@RequiredArgsConstructor
public class UserController {

    private final UserService userService;
    private final UserSettingsService settingsService;

    @GetMapping("/api/user/settings")
    public ApiResponse<java.util.Map<String, Object>> settings() {
        return ApiResponse.ok(settingsService.view(UserContext.require()));
    }

    @PutMapping("/api/user/settings")
    public ApiResponse<java.util.Map<String, Object>> updateSettings(@RequestBody SettingsReq req) {
        Long uid = UserContext.require();
        settingsService.update(uid, req.getReadReceipt(), req.getSearchable(),
                req.getQuietEnabled(), req.getQuietStart(), req.getQuietEnd());
        return ApiResponse.ok(settingsService.view(uid));
    }

    @PostMapping("/api/user/password")
    public ApiResponse<Void> changePassword(@Valid @RequestBody ChangePasswordReq req) {
        userService.changePassword(UserContext.require(), req.getOldPassword(), req.getNewPassword());
        return ApiResponse.ok(null);
    }

    @PostMapping("/api/auth/register")
    public ApiResponse<AuthResult> register(@Valid @RequestBody RegisterReq req) {
        return ApiResponse.ok(userService.register(req));
    }

    @PostMapping("/api/auth/login")
    public ApiResponse<AuthResult> login(@Valid @RequestBody LoginReq req) {
        return ApiResponse.ok(userService.login(req));
    }

    /** 忘记密码第一步：查该用户名设置了什么密保问题 */
    @GetMapping("/api/auth/security-question")
    public ApiResponse<String> securityQuestion(@RequestParam("username") String username) {
        return ApiResponse.ok(userService.securityQuestion(username));
    }

    /** 忘记密码第二步：只判断答案对不对，不改密码 */
    @PostMapping("/api/auth/verify-answer")
    public ApiResponse<Void> verifyAnswer(@RequestBody VerifyAnswerReq req) {
        userService.verifyAnswer(req.getUsername(), req.getAnswer());
        return ApiResponse.ok(null);
    }

    /** 忘记密码第三步：答案正确就重设密码 */
    @PostMapping("/api/auth/reset-password")
    public ApiResponse<Void> resetPassword(@RequestBody ResetPasswordReq req) {
        userService.resetByAnswer(req.getUsername(), req.getAnswer(), req.getNewPassword());
        return ApiResponse.ok(null);
    }

    /** 登录后自己设置 / 修改密保问题 */
    @PutMapping("/api/user/security")
    public ApiResponse<UserVO> setSecurity(@RequestBody SecurityReq req) {
        return ApiResponse.ok(userService.setSecurity(UserContext.require(), req.getQuestion(), req.getAnswer()));
    }

    @GetMapping("/api/user/me")
    public ApiResponse<UserVO> me() {
        return ApiResponse.ok(userService.me(UserContext.require()));
    }

    @PutMapping("/api/user/me")
    public ApiResponse<UserVO> update(@Valid @RequestBody UpdateProfileReq req) {
        return ApiResponse.ok(userService.updateProfile(UserContext.require(), req));
    }

    @GetMapping("/api/user/search")
    public ApiResponse<List<UserVO>> search(@RequestParam("keyword") String keyword) {
        return ApiResponse.ok(userService.search(UserContext.require(), keyword));
    }
}

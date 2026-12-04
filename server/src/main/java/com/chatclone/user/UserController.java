package com.chatclone.user;

import com.chatclone.auth.UserContext;
import com.chatclone.common.ApiResponse;
import com.chatclone.user.dto.AuthResult;
import com.chatclone.user.dto.LoginReq;
import com.chatclone.user.dto.RegisterReq;
import com.chatclone.user.dto.UpdateProfileReq;
import com.chatclone.user.dto.UserVO;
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

    @PostMapping("/api/auth/register")
    public ApiResponse<AuthResult> register(@Valid @RequestBody RegisterReq req) {
        return ApiResponse.ok(userService.register(req));
    }

    @PostMapping("/api/auth/login")
    public ApiResponse<AuthResult> login(@Valid @RequestBody LoginReq req) {
        return ApiResponse.ok(userService.login(req));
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

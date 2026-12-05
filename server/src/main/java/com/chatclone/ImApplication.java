package com.chatclone;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.scheduling.annotation.EnableAsync;
import org.springframework.scheduling.annotation.EnableScheduling;

import java.util.TimeZone;

@EnableScheduling
@SpringBootApplication
@EnableAsync
public class ImApplication {

    public static void main(String[] args) {
        // 时区写死在代码里：容器是 UTC，靠环境变量偶尔会失效，导致消息时间差 8 小时
        TimeZone.setDefault(TimeZone.getTimeZone("Asia/Shanghai"));
        System.setProperty("user.timezone", "Asia/Shanghai");
        SpringApplication.run(ImApplication.class, args);
    }
}

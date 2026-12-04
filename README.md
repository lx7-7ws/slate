# Slate — 极简即时通讯

一张干净的聊天白板：好友关系 + 实时聊天 + 朋友圈的完整后端项目，前后端分离，可一条命令起全套环境。

> 原名 ChatClone，后改名为 Slate。代码里的包名 `com.chatclone` 与 jar 文件名保留未动（内部标识，不影响对外展示）。

![登录页](docs/shot-01-login.png)
![通讯录](docs/shot-02-contacts.png)
![聊天](docs/shot-04-realtime.png)

## 技术栈

| 层 | 选型 |
|---|---|
| 后端 | Spring Boot 3.2 / JDK 17 / Spring Data JPA |
| 实时 | 原生 WebSocket（握手鉴权 + 连接注册表 + 多端扇出） |
| 数据库 | MySQL 8（生产）/ H2（开发，MODE=MySQL，零安装） |
| 迁移 | Flyway，版本化 SQL，禁止手工建表 |
| 鉴权 | JWT（HS512）+ BCrypt |
| 前端 | React 18 + Vite，纯手写极简样式，无 UI 库 |
| 部署 | Docker Compose（MySQL + 后端 + nginx 前端） |

## 已实现功能

**账号与好友**
- 注册 / 登录 / JWT 鉴权拦截
- 用户搜索（用户名、昵称模糊匹配）、查看资料、改昵称签名
- 好友申请：发送、验证语、重复申请拦截、互相申请自动通过
- 通过 / 拒绝、好友列表、备注名、单边删除

**聊天**
- 单聊会话自动创建、会话列表（最后消息 + 时间 + 未读数）
- 消息发送（文本）、会话内严格递增 `seq`、并发发消息用悲观锁分配序号
- 历史消息分页（按 `beforeSeq` 往回拉）
- 未读数 = 会话 `lastSeq` - 本人 `lastReadSeq`，进会话自动已读
- 已读回执推送
- WebSocket 实时推送、心跳保活、断线 3 秒重连
- 多端在线（同一账号多处连接扇出）
- 非好友 / 已删除好友发消息拦截
- 图片上传接口（本地存储，返回 `/files/xxx`）

**朋友圈**
- 发布动态：文字 + 图片（图片存 `/files/xxx`），内容与图片不能同时为空，正文 ≤ 2000 字
- 时间线只取「自己 + 好友」，按时间倒序，上限 50 条
- 三档可见性：公开 / 仅好友 / 仅自己；额外支持屏蔽名单 `excludeUserIds`
- 点赞为 toggle（重复点赞即取消），评论 ≤ 500 字，返回最近 5 条内嵌
- 删除仅作者本人可执行，级联清理评论与点赞

**消息形态**
- 图片消息：`POST /api/upload` 上传后发 `msgType=2`，气泡直接渲染，前端带「＋」入口
- 消息撤回：仅本人、2 分钟内；不物理删除，改为 `msgType=3` 占位，双方都能看到「撤回了一条消息」
- 撤回通过 WebSocket 推 `recall` 事件，另一端的消息实时变成占位，不用刷新
- 断线补齐：重连后按 `afterSeq` 拉增量并按 `seq` 去重合并，漏掉的消息不会缺

**可安装为手机 App（PWA）**
- `manifest.webmanifest` + 多尺寸图标（192/512/maskable）：浏览器判定"可安装"，装到桌面后全屏、无地址栏
- `sw.js` + 注册逻辑：Service Worker 满足安装条件，并给断网导航兜底
- iOS：Safari「添加到主屏幕」；安卓：PWABuilder 一键生成 APK 直发安装
- 详细步骤见 [`docs/mobile-install.md`](docs/mobile-install.md)

**待做（下一批）**
- 群聊
- Redis 在线状态与 token 黑名单、MinIO 存储、消息队列

## 快速开始

### 方式一：零依赖本地跑（H2）

```bash
# 后端，需要 JDK 17 与 Maven
cd server
mvn spring-boot:run
# 服务起在 http://localhost:18082

# 前端，需要 Node 18+
cd web
npm install
npm run dev
# 打开 http://localhost:5173
```

首次启动 Flyway 自动建表，数据落在 `server/data/imdb`。

### 方式二：Docker Compose 全套

```bash
docker compose up -d --build
# 打开 http://localhost:8088
```

包含 MySQL 8、后端、nginx 托管的前端（已配 `/api`、`/files`、`/ws` 反向代理）。

### 演示数据与冒烟测试

```bash
bash server/scripts/seed-demo.sh      # 3 个用户、2 个好友、1 条待处理申请
bash server/scripts/smoke-test.sh     # 好友全链路断言
```

演示账号：`demo_lily / 123456`（昵称林小满）、`zhouye`、`chenyu`、`sunian`。

## 核心设计

**好友关系存两条有向记录。** `friends(user_id, friend_id)` 每个方向一条，查询「我的好友」是单表单条件；删除好友只置当前方向的 `status=2`，实现微信式单边删除——对方列表仍有你，但发消息会被权限校验拦住。

**消息序号在会话内单调递增。** 发消息时先 `SELECT ... FOR UPDATE` 锁住会话行，读 `lastSeq` 加一写回，再落消息。并发下不会出现重号，客户端据此排序和去重，也是后续「断线补齐」的依据。

**未读与已读用位点表示。** 每个成员存 `lastReadSeq`，未读数是一次减法；已读回执只推进位点并向对方推送，不产生额外行。

**雪花 ID 必须序列化成字符串。** 19 位 Long 超过 JS `Number.MAX_SAFE_INTEGER`，直接返回 number 会在前端丢精度（本项目踩过这个坑：会话 ID 变成另一个数，接口报「你不在该会话中」）。`JacksonConfig` 统一把 Long 转字符串。

**WebSocket 只做推送，发送仍走 REST。** 落库、序号分配、事务边界都在 HTTP 接口内完成，长连接只负责把结果推给在线端，避免把可靠消息写进不可靠的 socket 会话里。

## 目录结构

```text
wechat-clone/
├── server/
│   ├── src/main/java/com/chatclone/
│   │   ├── auth/        JWT、拦截器、CORS、静态资源
│   │   ├── common/      统一响应、异常、雪花 ID、Jackson、上传
│   │   ├── user/        用户实体与接口
│   │   ├── friend/      好友申请与关系
│   │   ├── chat/        会话、消息、WebSocket
│   │   └── moment/      朋友圈（实体 / 仓储 / DTO / Service / Controller）
│   ├── src/main/resources/db/migration/V1__init_schema.sql
│   └── scripts/         seed-demo.sh、smoke-test.sh
├── web/                 React + Vite 极简前端
├── docs/                截图与接口文档
└── docker-compose.yml
```

## 接口一览

见 [docs/api.md](docs/api.md)。

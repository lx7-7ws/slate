# 接口文档

统一响应结构：

```json
{ "code": 0, "message": "ok", "data": { } }
```

`code` 非 0 即为业务错误：400 参数、401 未登录、403 无权限、404 不存在、409 冲突、429 频繁、500 服务端。除 `/api/auth/**` 外均需请求头 `Authorization: Bearer <token>`。

所有 ID 与 Long 字段以字符串返回，避免 JS 精度丢失。

## 账号

| 方法 | 路径 | 说明 | 入参 |
|---|---|---|---|
| POST | `/api/auth/register` | 注册并返回 token | `username` `password` `nickname` |
| POST | `/api/auth/login` | 登录 | `username` `password` |
| GET | `/api/user/me` | 当前用户 | — |
| PUT | `/api/user/me` | 改资料 | `nickname` `avatar` `bio`，均可选 |
| GET | `/api/user/search?keyword=` | 搜索用户 | 关键词 |

## 好友

| 方法 | 路径 | 说明 | 入参 |
|---|---|---|---|
| POST | `/api/friend/request` | 发起申请 | `toUserId` `message` |
| GET | `/api/friend/requests` | 收到的待处理 + 已发出的 | — |
| POST | `/api/friend/request/{id}/handle` | 处理申请 | `accept: bool` |
| GET | `/api/friend/list` | 好友列表 | — |
| PUT | `/api/friend/remark` | 设置备注 | `friendId` `remark` |
| DELETE | `/api/friend/{friendId}` | 单边删除好友 | — |

## 聊天

| 方法 | 路径 | 说明 | 入参 |
|---|---|---|---|
| POST | `/api/chat/open` | 打开单聊（不存在则创建） | `peerId` |
| GET | `/api/chat/conversations` | 会话列表 | — |
| GET | `/api/chat/conversations/{id}/messages` | 历史消息 | `beforeSeq` `limit`（可选，默认 30） |
| POST | `/api/chat/conversations/{id}/messages` | 发送消息 | `msgType` `content` `clientId` |
| POST | `/api/chat/conversations/{id}/read` | 标记已读 | `seq`（可选，默认最新） |
| POST | `/api/upload` | 上传图片（multipart） | `file` |

## WebSocket

连接：`ws://host/ws/chat?token=<JWT>`

- 客户端心跳：发送 `{"type":"ping"}`，服务端回 `{"event":"pong"}`
- 新消息推送：`{"event":"message","data":{ id, conversationId, senderId, msgType, content, seq, createdAt }}`
- 已读回执：`{"event":"read","data":{ conversationId, readerId, lastReadSeq }}`

断线后客户端重连，用最后收到的 `seq` 作为 `beforeSeq` 拉取缺口消息即可补齐。

## 数据结构

`ConversationVO`

```json
{
  "conversationId": "404126611802165248",
  "convType": 1,
  "name": "老周",
  "avatar": null,
  "peerId": "404125707594108928",
  "lastMessage": "八点行不行？我订个位置",
  "lastMessageType": 1,
  "lastMessageAt": "2026-12-04 10:29:31",
  "unread": 1
}
```

`MessageVO`

```json
{
  "id": "404126622025293824",
  "conversationId": "404126611802165248",
  "senderId": "404125634680328192",
  "msgType": 1,
  "content": "好，就八点见",
  "seq": "6",
  "createdAt": "2026-12-04 10:30:12"
}
```

## 朋友圈

需要登录。所有接口前缀 `/api/moment`。

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| POST | `/publish` | 发布动态，`{content, images, visibility, excludeUserIds}`；`visibility` 1 公开 / 2 仅好友 / 3 仅自己 |
| GET | `/feed` | 拉取时间线（自己 + 好友，倒序，上限 50 条） |
| POST | `/{id}/like` | 点赞开关，返回 `{liked, likes}` |
| POST | `/{id}/comment` | 评论，`{content}` ≤ 500 字 |
| DELETE | `/{id}` | 删除动态，仅作者本人，级联删评论与点赞 |

可见性规则：`visibility=3` 仅作者可见；命中 `excludeUserIds` 的用户看不到该条。

### 消息形态

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| POST | `/api/upload` | `multipart/form-data`，字段名 `file`，<10MB，jpg/png/gif/webp，返回 `{url:"/files/xxx"}` |
| POST | `/api/chat/conversations/{id}/messages/{messageId}/recall` | 撤回，仅本人且发出 ≤2 分钟；不物理删除，`msgType` 置 3、`content` 清空 |

`msgType` 约定：1 文本、2 图片（`content` 是 `/files/...` 地址）、3 撤回占位。
撤回会通过 WebSocket 推 `recall` 事件给会话内其他成员，客户端把对应 `id` 或 `seq` 的消息替换为占位。

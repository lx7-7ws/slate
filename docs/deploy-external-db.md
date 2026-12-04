# 接外部数据库：让 Render 重启也不再清库

免费层的麻烦只有一个：**实例重启 = 容器换新 = 里面的 H2 数据库没了**。
把数据库搬到容器外面（外部 MySQL），容器就变成"无状态"的，重启多少次账号、好友、消息都还在。

> 前提：你的数据库连接本来就走环境变量，代码侧不用改。接库只是"把 `DB_URL` 换成外部地址"。

---

## 一、拿一个免费 MySQL：TiDB Cloud Starter

选它的理由：MySQL 协议兼容、免费 5 GiB 存储、**注册不需要信用卡**、单个组织可建 5 个免费实例。

1. 打开 <https://tidbcloud.com> 注册（邮箱 / Google / GitHub 都行）
2. `Create Cluster` → 选 **MySQL compatible** → 计划选 **Starter**（免费）
3. 区域选 **Singapore**（离 Render 新加坡节点最近，延迟低）
4. 建好后点 `Connect`，生成密码，记下四个值：
   - Host（形如 `gateway01.ap-southeast-1.prod.aws.tidbcloud.com`）
   - Port：`4000`
   - User（形如 `2xxxxxxx.root`）
   - Password
5. 在它的 **SQL Editor** 里执行一次：
   ```sql
   CREATE DATABASE slate;
   ```

## 二、拼出连接串

```
jdbc:mysql://<Host>:4000/slate?sslMode=REQUIRED&characterEncoding=UTF-8&serverTimezone=Asia/Shanghai&allowPublicKeyRetrieval=true
```

四个参数都是踩过坑才加的：

| 参数 | 为什么必须有 |
|---|---|
| `sslMode=REQUIRED` | 云库默认强制 TLS，不加会握手失败 |
| `characterEncoding=UTF-8` | **不能写 `utf8mb4`**，JDBC 会报 `Unsupported character encoding 'utf8mb4'`（这是本机实测炸出来的） |
| `serverTimezone=Asia/Shanghai` | 不写的话 `created_at` 会差 8 小时 |
| `allowPublicKeyRetrieval=true` | 少数环境下的认证兜底 |

## 三、填到 Render

Dashboard → 你的服务 → **Environment** → `Add Environment Variable`，加四个：

| Key | Value |
|---|---|
| `DB_URL` | 上面拼好的整串 |
| `DB_USER` | TiDB 的 User |
| `DB_PASSWORD` | TiDB 的 Password |
| `DB_DRIVER` | `com.mysql.cj.jdbc.Driver` |

保存后 Render 会自动重启一次（这次重启无所谓，因为库里还没数据）。
第一次启动时 Flyway 会自动建 9 张表：`users`、`friend_requests`、`friends`、`conversations`、`conversation_members`、`messages`、`moments`、`moment_likes`、`moment_comments`，外加 `flyway_schema_history`。

## 四、自检（三步，两分钟）

1. **建表成功**：看 Render 日志里出现
   `Successfully applied 1 migration to schema 'slate', now at version v1`
2. **注册能写进库**：打开站点注册一个账号，再到 TiDB 的 SQL Editor 执行
   `select username, nickname from slate.users;` 能看到这一行
3. **重启不丢（关键一步）**：Render 上手动点 `Restart`，等它起来后再登录同一账号——
   能登进去，就说明数据真的在容器外面了

## 五、常见报错对照

| 日志里看到 | 原因 | 怎么办 |
|---|---|---|
| `Unsupported character encoding 'utf8mb4'` | URL 里写了 `characterEncoding=utf8mb4` | 改成 `UTF-8` |
| `Name 'pk_users' ignored for PRIMARY key`（1280） | MySQL 不支持命名主键约束，只是 warning | 忽略，表已正常建好 |
| `SSL Connection required` / handshake 失败 | 少 `sslMode=REQUIRED` | 补上 |
| `Access denied for user` | 用户名/密码错，或没建库 | 核对 TiDB Connect 页面的值，先 `CREATE DATABASE` |
| 时间差 8 小时 | 少 `serverTimezone` | 补 `Asia/Shanghai` |
| `Too many connections` | 连接池打满 | 项目默认 Hikari 10，免费层够用；真超了把 `maximum-pool-size` 调到 5 |

## 六、这套已经实测过

本机起了一个真实 MySQL 协议的服务（MariaDB 10.11，端口 3307），把 `DB_URL` 指过去跑了一遍完整链路：

- Flyway 建表：9 张业务表 + 历史表全部创建成功（只有主键命名的 warning）
- 好友：注册 → 搜索 → 申请 → 通过 → 备注 → 单边删除，全通
- 聊天：`open` 建会话 → 连发 3 条，`seq` 严格 1/2/3 → 对方未读 3 → 已读归零
- 撤回：本人撤回变 `msgType=3` 占位，对方历史里看到灰字；越权撤回返回 `403 只能撤回自己的消息`
- 朋友圈：发布 → feed → 点赞（likes=1）→ 评论，全部落库正常
- **重启不丢（最关键的一条）**：把整个后端进程杀掉重起（等同容器重启），再用重启前注册的账号登录——
  `code=0` 登录成功，会话列表里 `lastMessage=消息已撤回` 还在，历史 3 条消息（含 `msgType=3` 撤回占位）完整保留

也就是说：**换库这件事只剩下"填连接串"一步，代码不用改。**

## 七、还有一件事要知道：图片仍会丢

数据库搬到外面后，**账号 / 好友 / 消息 / 动态都不会丢，但用户上传的图片还在容器里**（`UPLOAD_ROOT=/data/upload`）。
重启后历史消息里的图片会变成裂图。

三个选择：

1. 先不管：文字聊天为主，演示够用
2. 给 Render 挂一块付费磁盘（约 1 美元/月），把 `/data` 挂上去，图片也保住
3. 换成对象存储（七牛 / 阿里云 OSS / Cloudflare R2），改 `UploadService` 里的存储实现——工作量比前面都大，适合后面再做

## 八、备选平台对比

| 方案 | 免费额度 | 踩点 |
|---|---|---|
| **TiDB Cloud Starter**（推荐） | 5 GiB 存储，无卡，每组织 5 个实例 | 免费额度按请求单元计，个人演示用不完 |
| Aiven 免费 MySQL | 1 GB 存储 | **已在 2026-11 停止新建**，2026-12-21 全部关停，别选了 |
| Aiven 免费 PostgreSQL | 1 GB | 要换驱动和方言（`org.postgresql.Driver` + 改 URL 协议），改动比 MySQL 大 |
| Neon / Supabase | 免费层 | 同为 PostgreSQL，同上 |
| 学生机自建 MySQL | 十元/月 | 最稳、数据完全自己管，就是要会 `docker run mysql` |

> 若走 PostgreSQL，除了改 `DB_DRIVER` 和 `DB_URL`，还要注意 V1 迁移里的 `TINYINT`、`TIMESTAMP` 写法要换成 PG 的 `SMALLINT`、`TIMESTAMPTZ`，工作量约半小时。

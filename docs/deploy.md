# 部署与「真实登录」的三种落地方式

这套系统要让人真的注册、真的登录，前提是**有一个能对外提供服务的进程**，而不是一堆静态文件。
下面按「要花多少钱 / 要花多少时间」从轻到重排列。

---

## 方案 A：自己电脑跑，局域网内真实使用（0 元，5 分钟）

真实度：注册、登录、加好友、发消息、朋友圈全部真实，数据落本机 H2 文件库。

```bash
# Linux / macOS
bash start.sh

# Windows（PowerShell）
powershell -ExecutionPolicy Bypass -File .\start.ps1
```

启动后终端会打印两个地址：

- `http://localhost:5173` —— 你自己用
- `http://192.168.x.x:5173` —— 同一 WiFi 下的手机、同学可以直接打开

手机连同一个 WiFi，输入第二个地址，就能自己注册账号、搜你的用户名加好友、发消息。
前端已经把 `host` 设为 `0.0.0.0`，所以不需要额外开放什么。

注意：
- 电脑关机 / 换 WiFi（IP 变了）就失效
- Windows 防火墙第一次会弹窗，选「允许」
- 密码最低 6 位，用户名 3–20 位，只允许字母数字下划线

---

## 方案 B：一台云服务器，真正公网可访问（约 100 元/年，30 分钟）

这是简历项目最该有的形态：别人拿到一个网址就能注册登录。

### B1. 买机器

任意云厂商的「轻量应用服务器 / 学生机」，**2 核 2G 起**，系统选 Ubuntu 22.04。
记得在安全组放行 **80 / 443**（不要直接放行 18082）。

### B2. 上传并启动

```bash
# 本地打包（已提供现成包 slate-project.zip）
scp slate-project.zip root@<你的服务器IP>:/root/

# 服务器上
cd /root && unzip -o slate-project.zip && cd wechat-clone
# 先把 docker-compose.yml 里的 JWT_SECRET 改成随机长串
docker compose up -d --build
```

三个容器起来后，服务在服务器本机的 `8088` 端口（nginx 托管前端 + 反代 `/api` `/files` `/ws`）。

### B3. 加域名与 HTTPS（**必须做**，否则聊天连不上）

浏览器在 https 页面里只允许 `wss://`，所以线上必须有证书。用 Caddy 最省事，自动申请和续期：

```bash
apt update && apt install -y caddy
cat >/etc/caddy/Caddyfile <<'EOF'
your-domain.com {
    reverse_proxy 127.0.0.1:8088
}
EOF
systemctl reload caddy
```

Caddy 会自动把 WebSocket 的 Upgrade 头透传，不用手写 nginx 那套配置。
如果你坚持用 nginx，`web/nginx.conf` 里 `/ws/` 那段 `proxy_http_version 1.1` + `Upgrade` + `Connection "upgrade"` 三个头一个都不能少，并且要在外层再套一层 TLS。

### B4. 上线自检

```bash
curl -X POST https://your-domain.com/api/auth/register \
  -H 'Content-Type: application/json' \
  -d '{"username":"smoketest","password":"123456","nickname":"冒烟"}'
```

返回 `{"code":0,...}` 就说明注册链路通了；再用浏览器打开首页，自己注册一个账号，
搜另一个账号加好友、发一条消息，看是不是不刷新就能收到。

---

## 方案 C：公网隧道（免服务器，但本机不适用）

`cloudflared tunnel --url http://localhost:5173` 这类工具能把本机端口映射成公网域名，
自带 HTTPS，理论上最省事。但在这台云主机上实测**打不通**：

```
quick tunnel provisioning failed with status 429: Tunnelstore request failed
```

出口网络对 `trycloudflare.com` 的控制面接口限流，`loca.lt` / `localtunnel` /
`serveo.net` / `localhost.run` / `bore.pub` 这些域名也全部不可达。
你**自己的电脑**（家宽出口）通常没有这个限制，可以自己试：

```bash
# 装 cloudflared 后
cloudflared tunnel --url http://localhost:5173
```

它会打印一个 `https://xxx.trycloudflare.com` 的地址，把这个地址发给别人即可。
代价是：地址是临时的，你的电脑不能关，重启就换域名。适合临时演示给面试官看，
正式作品还是走方案 B。

---

## 方案 D：免费 PaaS 托管（0 元，20 分钟，公网永久地址）

这是「不想买服务器、也不想让自己电脑一直开着」时最实际的路。
项目已经做好了**单镜像单端口**版本：前端打包进 jar，一个进程同时提供页面、API、WebSocket 和上传文件。
不需要 MySQL、不需要 nginx、不需要反向代理。

已经实测过（在本机以 7860 端口起 jar）：

```
GET  /                      -> 200，直接返回前端页面
POST /api/auth/register     -> {"code":0,...} 注册成功
```

前端调用的是相对路径 `/api`，WebSocket 用 `location.host`，所以换个域名照样能用。

### HuggingFace Spaces（免费、持久化最好）

端口正好是 7860，和我们一致，几乎零改动。

1. 在 huggingface.co 新建 Space，SDK 选 **Docker**
2. 用 `server/Dockerfile.allinone` 作为构建文件（重命名为 `Dockerfile`，放到仓库根，构建上下文改成 `server/`）
3. 把 `server/src/main/resources/static/` 一起提交（前端产物在里面，不提交就没页面）
4. Space 设置里不用改端口；`/data` 目录**天然持久**，Dockerfile 已经默认把库和上传文件都指向 `/data`
5. 起来后地址是 `https://<用户名>-<space名>.hf.space`，拿到就能注册登录

### Render / Railway / Zeabur（免费层也行）

1. 把项目推到 GitHub，新建服务，选 Docker
2. 构建文件指向 `server/Dockerfile.allinone`
3. 平台如果注入的是 `PORT` 而不是 `SERVER_PORT`，启动命令改成：
   `sh -c "SERVER_PORT=$PORT java -jar app.jar"`
4. 免费层注意两点：**实例会休眠**（首次访问要等十几秒唤醒）、**没有持久磁盘时重启数据清空**（要留住账号就挂一个 disk，把 `/data` 挂上去）

### 这条路的问题，提前说清

- 免费额度有限：内存 512M–1G，聊天室够用，但并发高了会卡
- 数据在云端免费层，重置实例可能丢；正式使用还是挂持久磁盘
- 国内访问 `hf.space` / `render.com` 速度一般，面试现场演示前自己先点开一次预热

---

## 三种方式对比

| | 谁能访问 | 数据在哪 | 成本 | 适合 |
| --- | --- | --- | --- | --- |
| A 本机 + 局域网 | 你 + 同 WiFi 的人 | 本机 H2 文件 | 0 | 自己开发、宿舍演示 |
| B 云服务器 | 任何拿到网址的人 | 服务器上的 MySQL | ~100 元/年 | 简历投递、面试展示 |
| C 隧道 | 任何拿到网址的人 | 本机 H2 文件 | 0 | 临时演示，地址会变 |
| D 免费 PaaS | 任何拿到网址的人 | 云端容器内（可挂持久盘） | 0 | 长期演示、投简历 |

---

## 上线前必须改的三处

1. `JWT_SECRET` —— 默认值写在配置里，谁都能伪造 token
2. MySQL 密码 —— `docker-compose.yml` 里默认是 `chatclone`
3. 上传目录 `UPLOAD_ROOT` —— 确认挂了 volume，不然容器重启图片全丢

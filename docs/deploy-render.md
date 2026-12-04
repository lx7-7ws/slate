# Render 免费部署（10 分钟，不用信用卡）

目标：拿到一个 `https://slate-xxx.onrender.com` 的地址，别人点开就能注册、登录、聊天。

## 免费层的真实条件（先看清楚，别踩空）

- **512MB 内存 / 共享 CPU**，够跑这套单进程应用，但堆必须是收着用的（已配好 `-Xmx300m`）
- **15 分钟没流量就休眠**，再被访问要等 30–60 秒冷启动，这是免费层代价
- **容器文件系统不持久**：实例重启后数据库清空。**这一步已经能根治**——接一个外部 MySQL（TiDB Cloud 免费 5 GiB、不用卡），把账号数据放到容器外面，重启就不再丢，见 `docs/deploy-external-db.md`
- **不要信用卡**，但需要 GitHub 账号

> 只想先跑通、验收功能 → 直接用默认 H2 就够；准备发给同学长期用 → 先花 5 分钟按 `deploy-external-db.md` 接库，再发链接。

## 步骤

### 1. 把代码推到一个 GitHub 仓库

```bash
cd wechat-clone
git init
git add .
git commit -m "ChatClone: 好友 + 聊天 + 朋友圈"
git branch -M main
git remote add origin https://github.com/<你的用户名>/slate.git
git push -u origin main
```

仓库里已经有：
- `render.yaml`（部署蓝图，Render 会自动读）
- `server/Dockerfile.allinone`（单镜像单端口，前端已内嵌）
- `server/src/main/resources/static/`（前端产物，**必须一起提交**，否则打开是白页）

### 2. 在 Render 建服务

1. 注册 render.com（GitHub 登录即可）
2. 右上 **New → Blueprint**
3. 选刚推的仓库，Render 读到 `render.yaml` 会显示 `slate` 服务
4. 点 **Apply / Deploy**，等构建（首次 5–10 分钟，Maven 要拉依赖）

### 3. 验证上线

构建完成后，Render 给一个 `https://slate-xxxx.onrender.com`。先做两件事：

```bash
# 1) 页面能开
curl -s https://slate-xxxx.onrender.com/ | head -c 100

# 2) 注册真能写库
curl -X POST https://slate-xxxx.onrender.com/api/auth/register \
  -H 'Content-Type: application/json' \
  -d '{"username":"smoketest","password":"123456","nickname":"冒烟"}'
```

**注意**：地址是纯 https，前端 WebSocket 会自动用 `wss://`，不用额外配置。

### 4. 别人怎么用

把地址发给同学：他自己注册一个账号 → 搜你的用户名 → 发好友申请 → 你点接受 → 就能聊。
注意两点：**免费层休眠后第一次打开要等一分钟**；**重启会清库，你的账号可能没了**（演示前先点一次“预热”）。

## 构建失败怎么办

- **Maven 拉依赖超时**：改用预构建 jar。把 `server/target/chatclone-server-1.0.0.jar` 一起提交，改用下面这个 Dockerfile（构建 30 秒）：

```dockerfile
FROM eclipse-temurin:17-jre
WORKDIR /app
COPY chatclone-server-1.0.0.jar app.jar
ENV TZ=Asia/Shanghai
ENTRYPOINT ["sh","-c","java -Dserver.port=${PORT:-7860} -Xmx300m -XX:MaxMetaspaceSize=120m -XX:+UseSerialGC -jar app.jar"]
```

- **启动 OOM（内存不足）**：把 `-Xmx300m` 降到 `-Xmx220m`，或改用 HuggingFace Spaces（免费 16GB，宽裕得多）
- **健康检查失败**：确认 `healthCheckPath: /` 能返回 200；Spring Boot 启动约 20 秒，Render 有 60 秒宽限

## 备选平台（都不如 Render 省事，但值得知道）

| 平台 | 免费额度 | 门槛 | 结论 |
| --- | --- | --- | --- |
| HuggingFace Spaces | Docker + 16GB / 2vCPU（端口固定 7860） | 无需卡，但新账号 Docker 可能被标成付费 | 内存最宽裕，值得试 |
| Koyeb | 512MB / 0.1 vCPU，1 小时休眠 | **2026 年 2 月起强制绑卡（$29 预授权）** | 不推荐 |
| Railway | 一次性 $5，30 天后 $1/月额度 | 无需卡 | 只算试用，会到期 |
| Oracle Cloud Always Free | 4 核 ARM / 24GB，永久在线 | 需信用卡验证，要自己装环境 | 最划算但要动手 |
| 阿里云/腾讯云学生机 | 2 核 2G，约 100 元/年 | 实名 + 付费 | 最稳，正式作品用它 |

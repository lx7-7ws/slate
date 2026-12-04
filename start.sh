#!/usr/bin/env bash
# ChatClone 本地一键启动：后端 18082 + 前端 5173，并打印局域网访问地址
set -e

ROOT="$(cd "$(dirname "$0")" && pwd)"

need() {
  if ! command -v "$1" >/dev/null 2>&1; then
    echo "缺少 $1，请先安装：$2"
    exit 1
  fi
}
need java "JDK 17（https://adoptium.net）"
need mvn  "Maven 3.9（https://maven.apache.org）"
need npm  "Node 18+（https://nodejs.org）"

JAVA_MAJOR=$(java -version 2>&1 | head -1 | sed -E 's/.*"([0-9]+).*/\1/')
if [ "$JAVA_MAJOR" -lt 17 ]; then
  echo "当前 JDK 版本是 $JAVA_MAJOR，需要 17 及以上"
  exit 1
fi

echo "==> 启动后端（端口 18082）"
cd "$ROOT/server"
SERVER_PORT=18082 mvn -B -q -DskipTests spring-boot:run > "$ROOT/.server.log" 2>&1 &
SERVER_PID=$!

echo "==> 启动前端（端口 5173）"
cd "$ROOT/web"
[ -d node_modules ] || npm install --silent
npm run dev > "$ROOT/.web.log" 2>&1 &
WEB_PID=$!

cleanup() {
  echo
  echo "==> 停止服务"
  kill "$SERVER_PID" "$WEB_PID" 2>/dev/null || true
}
trap cleanup EXIT INT TERM

echo "==> 等待后端起来（约 25 秒）"
for i in $(seq 1 60); do
  if curl -s --max-time 2 -o /dev/null http://localhost:18082/api/auth/login -X POST \
      -H 'Content-Type: application/json' -d '{}'; then
    break
  fi
  sleep 1.5
done

LAN_IP=$(hostname -I 2>/dev/null | awk '{print $1}')
echo
echo "------------------------------------------------------"
echo " 本机访问：http://localhost:5173"
[ -n "$LAN_IP" ] && echo " 同一局域网访问：http://$LAN_IP:5173"
echo " 演示账号：demo_lily / zhouye / chenyu（密码 123456）"
echo " 日志：.server.log / .web.log"
echo " Ctrl+C 停止"
echo "------------------------------------------------------"
wait

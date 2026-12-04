#!/usr/bin/env bash
# 以后每次改完功能，执行这个就行：提交 + 推送，Render 会自动重新部署
# 前提：已经用 push-to-github.sh 推过一次（远端已配好）
set -e

echo "== 检查远端 =="
if ! git remote get-url origin >/dev/null 2>&1; then
  echo "还没配远端，请先运行 push-to-github.sh"
  exit 1
fi
git remote get-url origin

echo ""
echo "== 提交本地改动 =="
git add .
if git commit -m "update: $(date '+%Y-%m-%d %H:%M')" >/dev/null 2>&1; then
  echo "已提交"
else
  echo "（没有新改动，直接推送已有提交）"
fi

echo ""
echo "== 推送 =="
git push

echo ""
echo "== 完成 =="
echo "Render 会在 1-3 分钟内自动重新部署，同学刷新页面/重开 App 就是新版。"
echo "账号和消息不会丢（前提是已接外部数据库；否则每次部署都会清库）"

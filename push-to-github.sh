#!/usr/bin/env bash
# 一条命令把 ChatClone 推到你的 GitHub 仓库
# 用法：在 wechat-clone 目录下执行 bash push-to-github.sh
set -e

echo "== 先把代码提交到本地仓库 =="
git init >/dev/null 2>&1 || true
git add .
if ! git commit -m "chatclone: 好友 + 聊天 + 朋友圈" >/dev/null 2>&1; then
  echo "（没有新改动，跳过提交）"
fi
git branch -M main

echo ""
echo "现在去 github.com 点右上角 + → New repository，名字填 chatclone，"
echo "什么都不要勾（不要 README、不要 .gitignore），点 Create。"
echo "然后把页面上的仓库地址复制过来，粘在下面："
echo ""
read -r -p "仓库地址（https://github.com/你的用户名/chatclone.git）: " URL

if [ -z "$URL" ]; then
  echo "没填地址，已退出。什么都不影响，本地仓库已经建好了。"
  exit 1
fi

git remote remove origin >/dev/null 2>&1 || true
git remote add origin "$URL"
git push -u origin main

echo ""
echo "== 完成 =="
echo "下一步：打开 render.com → New → Blueprint → 选这个仓库 → Apply"

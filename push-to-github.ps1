# 一条命令把 ChatClone 推到你的 GitHub 仓库（Windows）
# 用法：在 wechat-clone 目录下右键「在终端中打开」，执行 .\push-to-github.ps1
# 如果提示脚本被禁用，先跑一次：Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass

$ErrorActionPreference = "Stop"

Write-Host "== 先把代码提交到本地仓库 =="
git init 2>$null | Out-Null
git add .
git commit -m "chatclone: 好友 + 聊天 + 朋友圈" 2>$null | Out-Null
git branch -M main

Write-Host ""
Write-Host "现在去 github.com 点右上角 + -> New repository，名字填 chatclone，"
Write-Host "什么都不要勾（不要 README、不要 .gitignore），点 Create。"
Write-Host "然后把页面上的仓库地址复制过来，粘在下面："
Write-Host ""
$url = Read-Host "仓库地址（https://github.com/你的用户名/chatclone.git）"

if ([string]::IsNullOrWhiteSpace($url)) {
    Write-Host "没填地址，已退出。什么都不影响，本地仓库已经建好了。"
    exit 1
}

git remote remove origin 2>$null | Out-Null
git remote add origin $url
git push -u origin main

Write-Host ""
Write-Host "== 完成 =="
Write-Host "下一步：打开 render.com -> New -> Blueprint -> 选这个仓库 -> Apply"

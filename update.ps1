# 以后每次改完功能，双击这个就行：提交 + 推送，Render 会自动重新部署
# 前提：已经用 push-to-github.ps1 推过一次（远端已经配好）
# 用法：在 wechat-clone 目录下右键「在终端中打开」，执行 .\update.ps1
# 若提示脚本被禁用：Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass

$ErrorActionPreference = "Stop"

Write-Host "== 检查远端 =="
$remote = git remote get-url origin 2>$null
if (-not $remote) {
    Write-Host "还没配远端，请先运行 push-to-github.ps1"
    exit 1
}
Write-Host "远端：$remote"

Write-Host ""
Write-Host "== 提交本地改动 =="
git add .
$stamp = Get-Date -Format "yyyy-MM-dd HH:mm"
git commit -m "update: $stamp" 2>$null | Out-Null
if ($LASTEXITCODE -ne 0) {
    Write-Host "（没有新改动，直接推送已有提交）"
}

Write-Host ""
Write-Host "== 推送 =="
git push

Write-Host ""
Write-Host "== 完成 =="
Write-Host "Render 会在 1-3 分钟内自动重新部署，同学刷新页面/重开 App 就是新版。"
Write-Host "账号和消息不会丢（前提是已经接了外部数据库；否则每次部署都会清库）"

$ErrorActionPreference = "Continue"
Set-Location -Path $PSScriptRoot
Write-Host "准备推送最新代码到 GitHub（会覆盖远端 main 分支）..." -ForegroundColor Cyan
git push -u origin main --force
if ($LASTEXITCODE -eq 0) {
  Write-Host ""
  Write-Host "推送成功！" -ForegroundColor Green
  Write-Host "下一步：Railway 里 slate 卡片右上角 ⋮ -> Redeploy"
} else {
  Write-Host ""
  Write-Host "推送失败，上面红字就是原因，拍下来发给豆包" -ForegroundColor Red
}
Read-Host "按回车关闭"

# ChatClone 本地一键启动（Windows PowerShell 5.1+）
# 需要：JDK 17、Maven 3.9、Node 18+
$ErrorActionPreference = "Stop"
Set-Location -LiteralPath $PSScriptRoot

foreach ($cmd in @("java", "mvn", "npm")) {
  if (-not (Get-Command $cmd -ErrorAction SilentlyContinue)) {
    Write-Host "缺少 $cmd，请先安装（JDK17 / Maven / Node18+）" -ForegroundColor Red
    exit 1
  }
}

Write-Host "==> 启动后端（端口 18082）"
Start-Process -FilePath "powershell" -ArgumentList @(
  "-NoProfile", "-Command",
  "`$env:SERVER_PORT=18082; Set-Location -LiteralPath '$PSScriptRoot\server'; mvn -B -DskipTests spring-boot:run *> `$env:TEMP\chatclone-server.log"
) -WindowStyle Hidden

Write-Host "==> 启动前端（端口 5173）"
if (-not (Test-Path "$PSScriptRoot\web\node_modules")) {
  Push-Location -LiteralPath "$PSScriptRoot\web"
  npm install --silent
  Pop-Location
}
Start-Process -FilePath "powershell" -ArgumentList @(
  "-NoProfile", "-Command",
  "Set-Location -LiteralPath '$PSScriptRoot\web'; npm run dev *> `$env:TEMP\chatclone-web.log"
) -WindowStyle Hidden

Write-Host "==> 等待后端起来（约 25 秒）..."
Start-Sleep -Seconds 25

$ip = (Get-NetIPAddress -AddressFamily IPv4 |
  Where-Object { $_.IPAddress -notlike "127.*" -and $_.PrefixOrigin -ne "WellKnown" } |
  Select-Object -First 1).IPAddress

Write-Host ""
Write-Host "------------------------------------------------------"
Write-Host " 本机访问： http://localhost:5173"
if ($ip) { Write-Host " 同局域网： http://$ip`:5173" }
Write-Host " 演示账号： demo_lily / zhouye / chenyu（密码 123456）"
Write-Host " 日志： %TEMP%\chatclone-server.log / chatclone-web.log"
Write-Host "------------------------------------------------------"
Write-Host "关闭窗口不会停服务；要停就结束对应的 java.exe 与 node.exe"

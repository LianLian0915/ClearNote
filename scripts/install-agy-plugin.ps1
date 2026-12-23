$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
node "$Root\scripts\build.mjs"
node "$Root\scripts\validate-plugin.mjs"

$AgyCmd = Get-Command agy -ErrorAction SilentlyContinue
if ($AgyCmd) {
    Write-Host "Installing ClearNote via agy plugin install..."
    agy plugin validate --strict "$Root\plugin"
    agy plugin install "$Root\plugin"
    Write-Host "ClearNote 已成功安装到 Antigravity！"
} else {
    $Dest = Join-Path $HOME ".gemini\config\plugins\clearnote-todo"
    Write-Host "未检测到 agy CLI，正在手动复制到 $Dest ..."
    New-Item -ItemType Directory -Force -Path (Split-Path -Parent $Dest) | Out-Null
    if (Test-Path $Dest) { Remove-Item -Recurse -Force $Dest }
    Copy-Item -Recurse -Path "$Root\plugin" -Destination $Dest
    Write-Host "已安装到 $Dest，重启或刷新 Antigravity 后即可在 Plugins > Installed 中查看。"
}

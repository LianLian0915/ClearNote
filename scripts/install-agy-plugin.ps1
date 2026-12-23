$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
node "$Root\scripts\build.mjs"
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
node "$Root\scripts\validate-plugin.mjs"
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

$AgyCmd = Get-Command agy -ErrorAction SilentlyContinue
if ($AgyCmd) {
    Write-Host "Installing ClearNote via agy plugin install..."
    agy plugin validate --strict "$Root\plugin"
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
    agy plugin install "$Root\plugin"
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
    Write-Host "ClearNote installed successfully into Antigravity."
} else {
    $Dest = Join-Path $HOME ".gemini\config\plugins\clearnote-todo"
    Write-Host "agy CLI not found; copying plugin files to $Dest ..."
    New-Item -ItemType Directory -Force -Path $Dest | Out-Null
    Copy-Item -Recurse -Force -Path "$Root\plugin\*" -Destination $Dest
    Write-Host "Installed to $Dest. Restart or refresh Antigravity to load the updated plugin."
}

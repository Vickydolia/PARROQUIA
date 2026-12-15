$ErrorActionPreference = "Stop"
$electronDirectory = Split-Path -Parent $MyInvocation.MyCommand.Path

Push-Location $electronDirectory
try {
    Write-Host "Instalando Electron y electron-builder..."
    & npm ci
    if ($LASTEXITCODE -ne 0) {
        throw "Falló npm ci (código $LASTEXITCODE)."
    }

    Write-Host "Creando instalador Windows desde la URL remota..."
    & npm run dist:unsigned
    if ($LASTEXITCODE -ne 0) {
        throw "Falló electron-builder (código $LASTEXITCODE)."
    }

    $installer = Get-ChildItem -LiteralPath (Join-Path $electronDirectory "release") -Filter "*Setup*.exe" -File |
        Sort-Object LastWriteTime -Descending |
        Select-Object -First 1
    if (-not $installer) {
        throw "No se encontró el instalador generado."
    }

    & (Join-Path $electronDirectory "sign-installer.ps1") -InstallerPath $installer.FullName
}
finally {
    Pop-Location
}

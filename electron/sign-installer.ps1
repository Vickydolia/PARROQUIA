param(
    [Parameter(Mandatory = $true)]
    [string]$InstallerPath
)

$ErrorActionPreference = "Stop"
$resolvedInstaller = (Resolve-Path -LiteralPath $InstallerPath).Path
$certificate = $null

try {
    $certificate = New-SelfSignedCertificate `
        -Type CodeSigningCert `
        -Subject "CN=Sistema Parroquial (Firma local)" `
        -CertStoreLocation "Cert:\CurrentUser\My" `
        -NotAfter (Get-Date).AddYears(2)

    $signature = Set-AuthenticodeSignature `
        -FilePath $resolvedInstaller `
        -Certificate $certificate `
        -HashAlgorithm SHA256

    $verification = Get-AuthenticodeSignature -FilePath $resolvedInstaller
    if (-not $verification.SignerCertificate -or $verification.Status -eq "NotSigned") {
        throw "Windows no pudo verificar que el instalador tenga una firma Authenticode."
    }

    Write-Host "Instalador firmado: $resolvedInstaller"
    Write-Host "Certificado: $($verification.SignerCertificate.Subject)"
    Write-Host "Estado de confianza de Windows: $($verification.Status)"
    Write-Warning "Es un certificado autofirmado. Windows puede mostrar una advertencia de editor no confiable."
}
finally {
    if ($certificate) {
        Remove-Item -LiteralPath "Cert:\CurrentUser\My\$($certificate.Thumbprint)" -Force -ErrorAction SilentlyContinue
    }
}

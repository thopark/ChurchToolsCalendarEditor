$ErrorActionPreference = 'Stop'
$toolDirectory = Split-Path -Parent $MyInvocation.MyCommand.Path
$configPath = Join-Path $toolDirectory '.churchtools-session.json'
$baseUrl = (Read-Host 'ChurchTools-Basis-URL (ohne /api)').Trim().TrimEnd('/')
$secureToken = Read-Host 'ChurchTools-Login-Token' -AsSecureString
$tokenPointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secureToken)
try {
    $token = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($tokenPointer)
    [IO.File]::WriteAllText($configPath, (ConvertTo-Json @{ baseUrl = $baseUrl; token = $token }))
    Push-Location (Split-Path -Parent $toolDirectory)
    try { node (Join-Path $toolDirectory 'churchtools-api-smoke.mjs') } finally { Pop-Location }
} finally {
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($tokenPointer)
    $token = $null
    Remove-Item -LiteralPath $configPath -Force -ErrorAction SilentlyContinue
}

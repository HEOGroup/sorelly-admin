# Lote de leitura de comprovantes (05/12/2026): pede a chave de forma segura (não aparece na tela), roda tudo e apaga a chave no fim.
$ErrorActionPreference = "Continue"
Set-Location "C:\Projetos\pix-familia-1205"
Write-Host "Leitura de comprovantes da Sorelly (só lê e recomenda; não confirma nada)" -ForegroundColor Cyan
$s = Read-Host "Cole a chave ANTHROPIC_API_KEY e aperte Enter (ela não aparece na tela)" -AsSecureString
$env:ANTHROPIC_API_KEY = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($s))
try { node scripts/rodar-lote-comprovantes.mjs } finally { Remove-Item Env:ANTHROPIC_API_KEY -ErrorAction SilentlyContinue; Remove-Variable s -ErrorAction SilentlyContinue }
Write-Host ""; Read-Host "Aperte Enter para fechar"

# Chamado pela tarefa agendada do Windows de 10 em 10 minutos (instalar-robo-comprovantes.ps1). Não precisa de conversa aberta nem do Next ligado.
# O robô só age se estiver LIGADO e houver um horário vencido (duas vezes por dia). Ambiente da 3110: SIMULACAO_ACERTOS=1 (nada vai ao banco oficial).
$pasta = Split-Path -Parent $PSScriptRoot
Set-Location $pasta
$env:SIMULACAO_ACERTOS = "1"
& cmd.exe /c "node --import ./scripts/lib/alias-src.mjs --env-file-if-exists=.env.local scripts/robo-comprovantes.mjs --tick >nul 2>&1"

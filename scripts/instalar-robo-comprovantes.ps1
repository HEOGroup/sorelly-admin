# Registra (ou remove com -Remover) a tarefa do Windows "Sorelly Robo Comprovantes": roda a cada 10 minutos, sem janela, só com o usuário logado.
# A tarefa não faz nada enquanto o robô estiver desligado (rc_cfg.ligado = false). Ligar: node ... scripts/robo-comprovantes.mjs --config '{"ligado":true}'
param([switch]$Remover)
$nome = "Sorelly Robo Comprovantes"
if ($Remover) { Unregister-ScheduledTask -TaskName $nome -Confirm:$false -ErrorAction SilentlyContinue; "Tarefa removida."; return }
$tick = Join-Path $PSScriptRoot "robo-comprovantes-tick.ps1"
$acao = New-ScheduledTaskAction -Execute "powershell.exe" -Argument ("-NoProfile -NonInteractive -WindowStyle Hidden -ExecutionPolicy Bypass -File `"" + $tick + "`"")
$gatilho = New-ScheduledTaskTrigger -Once -At (Get-Date).Date.AddMinutes(1) -RepetitionInterval (New-TimeSpan -Minutes 10)
$config = New-ScheduledTaskSettingsSet -StartWhenAvailable -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Minutes 20) -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries
Register-ScheduledTask -TaskName $nome -Action $acao -Trigger $gatilho -Settings $config -Description "Robô de conferência de comprovantes do Direcionar (3110). Só age se estiver ligado e no horário configurado." -Force | Out-Null
Get-ScheduledTask -TaskName $nome | Select-Object TaskName, State | Format-List

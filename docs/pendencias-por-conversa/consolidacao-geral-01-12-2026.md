# Consolidação geral de 01/12/2026

Pedido do Marcus: preservar e consolidar tudo o que foi feito em 01/12/2026 antes de reiniciar as conversas.
Este arquivo é o ponto de partida das conversas novas. Fonte: histórico do Git, pastas de trabalho e testes rodados na versão integrada.

## 1. Estado oficial

| Item | Estado |
|---|---|
| Versão | 0.21.336 |
| Master | commit desta consolidação (anterior: `774dcc7f`) |
| Vercel | sucesso em `7eebc5a7` e `774dcc7f` |
| Pasta oficial `C:\Sorelly\sorelly-oficial` | atualizada para a master às 12:23 |
| Porta 3000 | ERRADA às 12:22: servida pela pasta antiga `C:\Sorelly\sorelly-admin`, ligada por uma conversa às 11:57, sem a atualização automática. O Marcus precisa fechar esse servidor e abrir o atalho "Ligar servidor Sorelly". |
| CI do GitHub | falha o dia todo só no passo "Fotos de referência" (Visão geral, Faturamento, Contas a pagar). Lint e build passam. |

## 2. Pontos de recuperação

Antes de integrar, cada pasta de trabalho ganhou um ponto de recuperação no Git local (nada foi enviado ao GitHub, nada foi apagado).

- Nome: `refs/recuperacao/2026-12-01/<pasta>/head` (commit em que a pasta estava) e `.../local` (alterações não commitadas, com arquivos novos).
- 38 pastas registradas, 19 com alterações locais guardadas.
- Ficaram de fora dos pontos: `.env*`, `*.local.*` e `*.log`.
- Há dois repositórios locais: `C:\Sorelly\sorelly-admin\.git` e `C:\Users\marcu\Downloads\sorelly-admin\sorelly-admin\.git`. Cada um guarda os pontos das suas pastas.
- Ver: `git for-each-ref refs/recuperacao`. Recuperar um arquivo: `git show <ref>:caminho/do/arquivo`.

## 3. Resumo por setor

### Representantes & Kits › Consolidado
- Concluído e publicado (`7eebc5a7`, v0.21.334): filtros no topo (Mês, Representante, Buscar, Dia, Agrupar, Etapa); três modos (Geral, Geral + Rep., uma representante); seletor azul próprio; fonte 10 px e linhas de 22 px; Etapa atual e Tipo com a cor só na palavra; filtro Etapa vale para o resumo; filtro da coluna Etapa usa as etapas escritas.
- Regras aprovadas: bipagem, cadastro de revendedoras, produção de peças novas e encomendas abrem em Geral e Por dia, pelo grupo da conta; agendamento mantém a divisão por representante. Pix e condicional de uma revendedora não entram no acerto de outra (o registro é recusado). Condicional vale pelo código oficial da cliente no DevMaster, nunca só pelo nome.
- Novembro: 98 de 118 atendimentos carimbados como encerrados no DevMaster; 20 divergentes pendentes.
- Pendências: decisão do Marcus sobre limpar o Pix e as condicionais da Isabelly no acerto da Alessandra; 16 kits sem código de cliente; 3 divergências de outra cliente; sincronização diária não agendada; "Mês" abre no mês do calendário (o Marcus citou "ciclo de acerto vigente", sem regra definida); padrão por setor não foi testado com conta dos quatro setores; modo individual termina 100 px acima do fim da tela; mês vazio deixa faixa preta embaixo.
- Arquivos: `pages/ConsolidadoRepresentantes.js`, `domain/conciliacao-devmaster.js`, `server/conciliacao-devmaster.js`, `domain/pagamento-rep.js`, `app/api/consolidado/*`.

### Representantes & Kits › Listagens e Condicionais
- Concluído e publicado (`774dcc7f`, v0.21.335): Condicionais entrou em Listagens, no visual do Consolidado; a aba Condicionais saiu do menu e os endereços antigos redirecionam; listagens com data anterior a 01/12/2026 não aparecem na fila (`INICIO_OPERACAO` em `domain/listagem-regras.js`).
- Não feito: apagar ou finalizar as listagens de novembro nos dados (85 listagens, 210 kits pendentes). Nada foi apagado. Hoje elas só estão ocultas.
- Pendências: prova de que a marcação persiste depois de recarregar no servidor real (só testado em simulação e em teste isolado); três pontos de decisão do fluxo em `docs/negocio/FLUXO-LISTAGEM-A-RETIRADA.md`.
- Arquivos: `pages/Painel.js`, `components/fila-planilha.js`, `components/ficha-condicional.js`, `components/visual-consolidado.js`.

### Produção
- Publicado ao longo do dia (v0.21.309, 312, 316, 320, 324, 329, 332): três telas (Produção, Estoque, Fechamento); Fechamento por pessoa em oito blocos, quatro por linha, em tabelas padronizadas.
- Conferido na master: o menu tem só as três telas. O teste `scripts/testar-producao-telas-render.mjs` ganhou essa trava (17 ok) nesta consolidação.
- Contexto fora do alcance desta conversa: pendências e próxima atividade estão na conversa PRODUÇÃO.

### Financeiro › Direcionar
- Publicado ao longo do dia (v0.21.310, 313 a 315, 321 a 323, 326, 330): seletor de Conta em três abas, Sugestões com saldo devedor e contas negativas, pedido direcionado preservado no reenvio, Getnet da Pontual, seletor compacto.
- A pasta `C:\Sorelly\sorelly-pub-direcionar` tem alterações locais da madrugada: conferidas, já estão na master (restam 2 linhas em `autorizacoes.js`, 2 em `setores.js` e 8 em `seletor-conta-abas.js`, superadas por versões mais novas).
- Falha conhecida e antiga: `testar-direcionar-lanca-pix-familia` (1 falha) e `testar-pix-fornecedor` (1 falha). Já falhavam antes das publicações desta conversa.
- Contexto fora do alcance: conversa DIRECIONAR.

### Kits novos
- Publicado (v0.21.319, 325, 327, 331): kit entregue sai do em aberto, prazo de Liberado em 2 dias, cartão compacto, filtro de etapa antigo ignorado.
- Contexto fora do alcance: conversas KITS NOVOS e KITS NOVOS APP REP.

### Admin das representantes
- Publicado (v0.21.323, 328, 333): contas das representantes pelo nome curto, vendido pelo ciclo, data do acerto do cartão vinda do app.
- Contexto fora do alcance: conversas KITS NOVOS APP REP e APP REVENDEDORA.

### Faturamento
- Publicado (v0.21.318): Carregar e a realizar sincronizados com o servidor.
- Contexto fora do alcance: conversa FATURAMENTO.

### Tecnologia
- Publicado (v0.21.317): pasta oficial da porta 3000 e atualização automática a cada 2 minutos.

## 4. Preservado e não publicado

| Pasta | O que é | Estado |
|---|---|---|
| `C:\Sorelly\wt-fluxo` | trabalho de 30/11 (encaminhar agendamento; 7 arquivos) | não está na master; sem validação conhecida |
| `C:\Sorelly\sorelly-acertos` | pasta antiga, 88 arquivos alterados, de várias conversas | não publicar a partir dela |
| `C:\Sorelly\sorelly-admin` | backup antigo, 184 arquivos alterados | não publicar a partir dela |
| pastas `pub-*` de novembro e `Downloads\sorelly-*` | sobras de publicações antigas | guardadas nos pontos de recuperação |

## 5. Testes na versão integrada

82 scripts `scripts/testar-*.mjs` rodados na master: 68 passam, 14 falham. Os 14 falham igual no commit `5258a7f2`, anterior às publicações desta conversa, então não são regressão de hoje:
`ajustes-compras`, `contas-ao-vivo`, `direcionar-lanca-pix-familia`, `fluxo-5-revendedoras`, `fluxo-deysiane` (precisa do banco), `fornecedores-15-dias`, `indicacoes`, `pix-fornecedor`, `producao-fechamento`, `producao-trava`, `trava-producao` (módulo não encontrado), `recebimento-antecipado-servidor`, `retirada`, `trava-padrao`.

## 6. Próxima atividade

1. Marcus: religar a porta 3000 pela pasta oficial.
2. Decidir o destino das listagens de novembro (apagar, finalizar ou manter ocultas).
3. Corrigir ou reaprovar as fotos de referência do CI.
4. Triar os 14 testes que falham.

## 7. Atualização das 13h (conversa PRODUÇÃO)

| Item | Estado |
|---|---|
| Versão | 0.21.337, commit `768501de` (Vercel: sucesso) |
| Porta 3000 | CORRIGIDA: roda pela pasta oficial, no commit `768501de`. O servidor errado foi encerrado. |
| Botão de iniciar do Claude | funciona: executa `C:Sorellysorelly-oficialiniciar-servidor-unico.cmd` (`.claude/launch.json`, commit `1264f060`). Backup dos arquivos antigos: `C:Sorellyackup-launch-json-02-12-2026`. |
| Produção | v0.21.337: Fechamento por pessoa com linha-resumo e oito blocos compactos (o layout permanece compacto). A IMPLEMENTAR: encaminhamento automático ao Financeiro (não é decisão pendente). As quatro peças da Lígia permanecem SEMCODIGO. Pendências em `docs/setores/producao/pendencias.md`. |
| Pontos de recuperação | conferidos: todos os arquivos de código alterados ou novos das pastas estão em `refs/recuperacao/2026-12-01/<pasta>/local`, sem mudança depois do ponto. Restaurar: `git show <ref>:caminho`. Ficaram fora do ponto só o `.claude/launch.json` (versão antiga guardada em `C:Sorellyackup-launch-json-02-12-2026`) e `.claude/settings.json`, `.agents/` e `.codex/` (cópia em `C:Sorellyackup-extras-01-12-2026`). |
| Não publicado, isolado por risco financeiro | `C:Sorellywt-fluxo` (Direcionar e Consolidado de 30/11, base antiga, sem validação); `C:Sorellysorelly-acertos` (88 arquivos de várias conversas); `C:Sorellysorelly-admin` (184 arquivos). Tudo guardado em `refs/recuperacao/2026-12-01`. |

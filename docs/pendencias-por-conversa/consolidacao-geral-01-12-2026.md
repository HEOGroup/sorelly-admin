# Consolidação geral de 01/12/2026

Pedido do Marcus: preservar e consolidar tudo o que foi feito em 01/12/2026 antes de reiniciar as conversas.
Este arquivo é o ponto de partida das conversas novas. Fonte: histórico do Git, pastas de trabalho e testes rodados na versão integrada.

## 0. Fechamento da noite (01/12/2026, 22:30) — VALE ESTA SEÇÃO

### 0.C Os 27 kits atualizados (0.21.358, 02/12 perto da meia-noite)
- **Ordem do Marcus:** "Atualizar os 27".
- **Antes de mexer:** a lista foi refeita com a base completa (desde 01/12/2025): os mesmos 27 kits e os mesmos valores.
- **Feito (`58a1e378`):** pelo próprio sistema (ação `KIT_COND_NUMS`), uma vez por kit. Valor anterior em `cond.valorAntes`.
- **Conferido na 3000 (perfil Marcus ADMIN, módulo `lst` lido depois):** 27 kits com `recalc4Em`, todos com o valor da lista; 20 sobem, 7 descem, saldo +R$ 25.000,00; nenhum kit fora da lista. 122 kits já estão na base de 4 acertos. Kaylane: Valor do kit R$ 12.000,00 (antes R$ 10.000,00).
- **Correção seguinte:** o Andamento do kit passa a mostrar "antes R$ …" também no valor automático (ver `git log`).

### 0.B Valor do kit pela regra da ficha (0.21.357, noite de 01/12 para 02/12) — vale sobre a 0.A
- **Decisão do Marcus:** "Sim, 4 acertos". O valor automático do kit segue a mesma regra da ficha.
- **Corrigido (`d51fa9af`):** uma só conta (`calculoMediaKit`) e uma só base (rota `/api/media-kit`) para a ficha, o valor automático e a tela Montar. A venda do app que já está no último acerto não entra de novo. A base de acertos começa em 01/12/2025 (virada do ano, janela de 12 meses). Histórico incompleto é diferente de "sem acertos". A ficha deixou de usar a rota do admin das representantes, que recusava conta de funcionária. Listagens: revendedora em cima e kit embaixo, no mesmo bloco com borda branca. Teste: 26 de 26. Segundo commit (borda de baixo do bloco e este registro): ver `git log`.
- **Ficha = automático:** mesma função e mesma entrada. Teste "valor automático = valor da ficha" (caso Kaylane: média R$ 1.649,00, 4 registros). Vale para os próximos kits. Valor já gravado não muda.
- **Impacto nos kits já gravados (só leitura, nada alterado):** 134 kits de acerto ainda não montados; 118 com valor automático antigo (todos batem com a tabela padrão). Pela regra nova, 27 mudariam: 20 sobem e 7 descem, saldo de +R$ 25.000,00. 1 fica acima do limite de análise. A lista com nomes fica nas notas das sessões (`side-session-notes/local_9fc37f46.../impacto-valor-kit-4-acertos-01-12.md`, fora do Git). Decisão do Marcus: atualizar ou não.
- **Base da virada do ano:** às 23h50 a base ainda começava em 02/01/2026 (`hist.completo = false`). A recarga desde 01/12/2025 roda na próxima carga automática (até 20 minutos). Até lá, revendedora com menos de 4 acertos mostra "Histórico: incompleto" e o valor automático fica para a supervisão.
- **Conferido na 3000 (pasta oficial em `d51fa9af`, perfil Marcus ADMIN, só leitura):** Listagens com 152 blocos (revendedora 26 px, kit 22 px, células com 8 px, botão Montar 48 × 18 px). Ficha da Kaylane: 4 acertos listados (30/07 fora da média), app R$ 1.834,00 na média, média R$ 1.649,00 (4 registros), Valor do kit gravado R$ 10.000,00 (regra antiga, preservado; pela regra nova seria R$ 12.000,00). Agenda da representante (Apps › Dayanne › Revendedoras): Kaylane "Agendado 02/12 · 10:00", igual à ficha e à linha de Listagens.
- **Não conferido:** perfil de funcionária (sem senha de teste; não digito senha). Mudança que ajuda: a ficha agora lê `/api/media-kit`, aberta à equipe. Próximo passo: o Marcus ou uma funcionária abre a ficha de uma revendedora com conta de supervisão.
- **Fotos do CI (run 46797080727):** a verificação "tabela não vazia" passou. Contas a pagar agora mostra 1 conta de exemplo (paga, gerada pelo código, sem obrigação real) em "Junto + Todas". Ainda é pouco representativa. Próximo passo técnico: dados de exemplo próprios do CI, com contas em aberto e pagas. Depois, aprovação do Marcus em Actions › "Fotos de referência".
- **Pedido da foto:** a tabela de Listagens não tem foto. Pergunta ao Marcus: qual foto ele quer maior.

### 0.A Revisão de 02/12/2026 (vale sobre o resto da seção 0)
- **Corrigido (0.21.356):** a ficha da revendedora (Listagens) calcula a média do kit por ACERTOS, regra definitiva do Marcus de 01/12 às 20h47. A 0.21.354 tinha subido por meses depois do "volte versão anterior" das 21h03. Detalhes e arquivos: `docs/DECISOES.md`, entrada 0.21.356. Teste: `scripts/testar-media-kit.mjs` (13 de 13). A versão por acertos guardada pela LISTAGEM fica em `side-session-notes/local_da6c68a3.../ficha-acertos-reserva` (nas notas das sessões, fora do Git). Dela NÃO voltaram, porque o pedido de 02/12 não pediu: tabela única de condicionais com "Retirada por", linha do tempo de 7 passos, remoção do Andamento e gravação automática do valor ao abrir a ficha.
- **Decisão do Marcus:** o valor gravado sozinho no kit (`sugerido(k.vendas)`, "Usar sugerido") usa os 3 últimos acertos. A ficha usa 4. Mudar para 4 altera o valor automático de todo kit de acerto.
- **Não localizado:** o pedido de "aumentar espaço e foto e fechar revendedora e kit no mesmo bloco" não aparece nas conversas do Claude Code (busca nas conversas e nos arquivos de histórico). Falta o texto ou o print do Marcus.
- **Fotos de referência (CI 46787193754):** as três falham primeiro pelo tamanho. A foto aprovada (03/11) é a página inteira, com 1280 px de largura e menu lateral. Desde o commit `9641df1a` (22/11), o teste fotografa só o `main`, com 1048 px. Além disso, as três telas mudaram de desenho depois de 03/11: Contas a pagar e Faturamento viraram tabelas azuis (`TabelaPlanilha`), e a Visão geral tem blocos novos. Correção de conteúdo antes de aprovar: em Contas a pagar a foto nova mostra a tabela vazia ("Nenhuma conta neste filtro"), então uma referência vazia não protege nada. Aprovar só depois de o teste abrir um filtro com contas. Faturamento e Visão geral estão completos.
- **Porta 3000:** religada às 22:35 de 01/12 pelo `C:\Sorelly\sorelly-oficial\iniciar-servidor-unico.cmd`, com a atualização a cada 2 minutos ativa. Ela serviu `e7367668` e depois `f0b08522`.
- **Conferido na 3000 (perfil Marcus, ADMIN; só leitura, nada gravado):**
  - Listagens: 173 linhas de 22 px e 11 colunas, sem Pref., Média, Bipagem e Ações.
  - Ficha da Kaylane Neri Choalb de Assis: 3 acertos (31/08, 30/09 e 30/10), mais a venda do app de R$ 1.834,00, dão média de R$ 1.649,00 (4 registros). O horário 02/12 · 10:00 é igual ao da tabela.
  - Consolidado (`/representantes-kits/consolidado-representantes`): abre, com linhas de 22 px.
  - Produção › Fechamento: visão Geral com os quatro blocos e o consolidado por pessoa.
- **Não conferido:** a tela da agenda da representante. Ela lê o mesmo campo `horaAtend` (`mobile/representante.js:123`), mas não foi aberta. O padrão por setor também não foi conferido com conta de funcionária.
- **Commits de 02/12:** `e7367668` (média por acertos) e `f0b08522` (tira da ficha a linha Vendas do Andamento, que mostrava a média antiga). CI 46790938671 e 46791774824: falham só em "Fotos de referência". Vercel: sucesso nos dois.

### Estado oficial
| Item | Estado |
|---|---|
| Versão | 0.21.355 (este registro). Último código: 0.21.354 (`7c586b44`, Listagens). |
| Master | commit deste registro, sobre `7c586b44`. |
| CI e Vercel | o push de `7c586b44` deu erro 500 no GitHub e não disparou CI nem Vercel; o push deste registro dispara os dois para o mesmo código. CI falha só em "Fotos de referência" desde antes de 0.21.334 (Visão geral, Faturamento, Contas a pagar): precisa o Marcus aprovar fotos novas em GitHub › Actions › "Fotos de referência". Lint e build passam. |
| Pasta oficial | `C:\Sorelly\sorelly-oficial` no commit mais novo da master (atualizada pelo `scripts/atualizar-oficial.mjs`). |
| Porta 3000 | DESLIGADA às 22:20 (nenhum processo escutando). Nenhuma conversa liga servidor: o Marcus abre o atalho "Ligar servidor Sorelly" (liga a pasta oficial e a atualização a cada 2 minutos). |

### Publicado depois das 12:30 (todos na master)
| Frente | Commits / versões |
|---|---|
| Listagens e ficha da revendedora | `b324df8e` (0.21.347), `7c586b44` (0.21.354: ficha no visual da Ficha do atendimento do Consolidado, tabela sem Pref., Média, Bipagem e Ações, horário = `horaAtend` da agenda) |
| Produção › Fechamento | `3d8d93a5` (0.21.348), `b6607a24` (0.21.352), `d46f4b2c` (0.21.353: domiciliar vai sozinha ao Financeiro ao fechar o ciclo) |
| Direcionar | 0.21.339 a 0.21.343, `d926046c` (0.21.346), `eb3adc2d` (0.21.349), `4c413c46` (0.21.350), `740d6258` (0.21.351) |
| Admin das representantes | 0.21.338, `cf35f10f` (0.21.341) |
| Representantes & Kits › Preferências antigo | `dafbd394` (0.21.344) |
| RH (Amandas) | `114063a7` (0.21.345) |

### Pontos de recuperação da noite
`refs/recuperacao/2026-12-01-noite/<pasta>/head` e `/local` no repositório `C:\Sorelly\sorelly-admin\.git`: `listagens-348`, `sorelly-direc-e`, `app-rep`, `pub-ficha`. Os da manhã continuam em `refs/recuperacao/2026-12-01/`.

### Pendências por situação
| Situação | Item | Onde está | Bloqueio | Menor próximo passo |
|---|---|---|---|---|
| Implementado, sem validação | Direcionar: "Representantes a pagar" (prestadores que são representantes, parcela aberta em Negociações), `prestadoresRepsPf` | `C:\Sorelly\sorelly-direc-e` (3 arquivos, 13:20) e ponto `2026-12-01-noite/sorelly-direc-e` | dinheiro; sem registro em versões nem decisões; sem teste com número real | conversa DIRECIONAR confirmar com o Marcus se o pedido vale e conferir com número real |
| Implementado, sem validação | Encaminhar agendamento (30/11) | `C:\Sorelly\wt-fluxo` | sem validação conhecida | conferir se o pedido ainda vale |
| Pedido não implementado | Encomendas › Premiação do mês: seletor de mês (a tela virou para dezembro e o resultado de novembro sumiu) | conversa MARKETING (proposta, nada editado) | espera o OK do Marcus | autorizar e fazer em worktree da master |
| Pedido em análise | Multa da Dayane Cristina Ramos Segalla no acerto (representante Fabila) | conversa KITS NOVO APP REP (nada editado) | espera print e respostas do Marcus | Marcus mandar o print da linha da multa |
| Dado operacional | Chave Pix da Amanda de Oliveira (R$ 299,70 de 08/12) | conversa PRODUÇÃO | cadastro pelo Marcus | cadastrar a chave |
| Decisão | Listagens de novembro: apagar, finalizar ou manter ocultas (85 listagens, 210 kits) | seção 3 abaixo | decisão do Marcus | decidir |
| Validação | Ficha da revendedora com revendedora real (o kit de teste não tem horários gravados) e Consolidado por setor com conta de funcionária | — | porta 3000 desligada | ligar a 3000 e abrir as telas |
| Ambiente | Fotos de referência do CI | GitHub Actions | aprovação do Marcus | Actions › "Fotos de referência" › Run workflow |

### Conversas
- Podem ser encerradas (código na master ou só leitura; pendências copiadas aqui): REPRESENTANTES (consolidação), LISTAGEM, PRODUÇÃO, FATURAMENTO, APP REVENDEDORA, FINANCEIRO, RH.
- Manter abertas até responder: DIRECIONAR (item `sorelly-direc-e`), KITS NOVO APP REP (multa da Dayane) e MARKETING (Premiação do mês).
- Decisões do Marcus que ficaram nas conversas encerráveis (sem código):
  - FATURAMENTO: total de contas de novembro (R$ 1.423.260,21 na tela ou R$ 1.516.160,84 no DevMaster); fatura Itaú Black de 25/11 paga?; o robô das 10h grava o total de contas do mês todo dia?; campo do "1919" do dia 30.
  - FINANCEIRO: Pix para Marcus, Greice e Higor entram como "Pix Marcus Hess PF"?; arrumar PXR e PXH no DevMaster?; 1.810 contas a pagar sem numerário; ligar os três Pix de novembro da 68 Gang (R$ 3.000,00) a uma dívida.
  - RH: escala 42h de 16/12 vale?; NR-1 e canal de denúncias (RH e SST validam); cadastro da Giovanna (Garantia) pela Diretoria.
  - APP REVENDEDORA: decisão e perguntas para o Leonardo na primeira resposta da conversa.
- Não consultadas (sem atividade depois de 28/11 ou só histórico antigo): KITS NOVOS, KITS NOVOS APP REP, DOCUMENTAÇÃO, COMPRAS, ENCOMENDAS, LISTAGEM KITS, ASSINATURA, TOP 10, CADASTRO PEÇAS, CENTRAL, "Integração negociação com inadimplência" e as seis de outubro ("Atualizar Sorelly Admin / RH").

## 1. Estado oficial (12:30, histórico)

| Item | Estado |
|---|---|
| Versão | 0.21.336 |
| Master | `1df9e190` (anterior: `774dcc7f`) |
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

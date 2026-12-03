# Consolidação geral de 01/12/2026

Pedido do Marcus: preservar e consolidar tudo o que foi feito em 01/12/2026 antes de reiniciar as conversas.
Este arquivo é o ponto de partida das conversas novas. Fonte: histórico do Git, pastas de trabalho e testes rodados na versão integrada.

## 0.D LEIA PRIMEIRO — Fechamento das conversas e Central de pendências (02/12/2026, 0.21.363)

Ponto de entrada ÚNICO de toda conversa nova. Vale sobre o resto deste arquivo e sobre `PAINEL.md` (24/11, substituído).

### 0.D.1 Ordem de leitura
1. Esta seção 0.D (estado, IDs, conversas).
2. A seção 0.C a 0.A abaixo, só se o assunto for Listagens ou valor do kit.
3. O arquivo de REGRA do assunto pelo roteador `docs/LEIA-ME.md`, e `Grep` em `docs/DECISOES.md`.
4. Dados reais (nomes, valores, IDs de clientes), fora do Git, em `C:\Sorelly\historico-conversas\`:
   - `central-pendencias-02-12-2026.local.md`: a Central completa (66 registros, com nomes e valores).
   - `conversas-encerradas-02-12-2026.local.md`: o que só existia nas conversas encerradas (multa do KIT-08, tabelas de Compras, perguntas abertas).
   - `kits-27-regra-4-acertos-02-12-2026.local.md`: os 27 kits (IDs, códigos, antes e agora) e a consulta para refazer a lista.
   - `levantamento-entrega-kits-01-12-2026.local.md` e `compras-28-11-pipeline.local.md`.
   - `fin01-prod04-conferencia-02-12-2026.local.md`: a conferência de FIN-01 e PROD-04 de 02/12 (nomes, valores, pedidos).

### 0.D.2 Estado em 02/12/2026, 11h
| Item | Estado | Evidência |
|---|---|---|
| Master | `ca64a8d8`, 0.21.362 (antes deste registro) | `git log origin/master` |
| Vercel | sucesso em `ca64a8d8` | status do commit no GitHub |
| CI | run 46886498885: falha só em "Fotos de referência" (TEC-02) | GitHub Actions |
| Pasta oficial | `C:\Sorelly\sorelly-oficial` em `29c41a7b` (0.21.363) = master (**atualizado 02/12 11h30**; às 10:52 ainda estava em `8313ab4b`) | `git log` da pasta; `logs/atualizacao.log`, linha de 02/12 11:13 |
| Porta 3000 | **LIGADA** às 11:13 de 02/12 (o Marcus abriu o atalho): processo `next dev` da pasta `C:\Sorelly\sorelly-oficial`. Antes, desligada de 00:02 a 11:13 | `netstat` e linha de comando do processo, 02/12 11h30. Nenhum servidor foi iniciado por esta conversa |
| 27 kits | feitos e preservados; não repetir | seção 0.C e arquivo privado acima |

TEC-01: a pasta oficial só se atualiza com o servidor ligado. Em 02/12 às 11:13 o Marcus ligou o servidor e a pasta passou para a master (`29c41a7b`). Nenhuma conversa liga, para ou troca a 3000. Ainda falta abrir as telas das versões 0.21.359 a 0.21.362 (conferência visual na 3000).

Leitura do banco (só leitura, 10:55): os 27 kits continuam com os valores da lista. 10 têm a marca da troca às 23:58 de 01/12 e 17 às 09:22 de 02/12, com os mesmos valores. Hipótese: um aparelho com estado antigo regravou o módulo `lst` e o sistema refez a troca sozinho. Conferir em KIT-02 (persistência).

### 0.D.3 Cadastro de pendências (IDs da Central de 02/12 + novos)
Estado e próximo passo resumidos. Nomes de pessoas e valores individuais: arquivo privado da Central. P1 = alta, P2 = normal, P3 = adiada. Registrar não autoriza executar.

| ID | P | Pendência | Estado | Próximo passo |
|---|---|---|---|---|
| CONT-01 | P1 | Relação privada dos 27 kits | **Concluído 02/12** | Arquivo `kits-27-...local.md`; valor anterior também em `cond.valorAntes` no kit |
| CONT-02 | P1 | Cobertura das conversas | **Concluído 02/12** | Tabela 0.D.4 (23 conversas lidas) |
| CONT-03 | P1 | Trabalho local e alterações sem commit | Preservado | Pontos conferidos (0.D.5); remover pasta só depois de classificar (CONT-04) |
| CONT-04 | P2 | Pastas e commits antigos fora da master | A reconciliar | Classificar incorporado, substituído, necessário ou indeterminado |
| TEC-01 | P1 | Versão servida na 3000 | **Conferido 02/12 11h30:** 3000 ligada, pasta oficial na master `29c41a7b` | Falta só a conferência visual das telas 0.21.359 a 0.21.362 |
| TEC-02 | P1 | Fotos de referência do CI | Falha confirmada | Dados de exemplo do CI com contas abertas e pagas; depois aprovação do Marcus |
| TEC-03 | P2 | 14 scripts de teste com falhas antigas | A reconciliar | Triagem delimitada |
| TEC-04 | P2 | Retomada e instruções conflitantes | Em andamento | Este 0.D é o ponto único; falta a linha "localizar o servidor oficial ativo, reutilizar e abrir a rota do setor" (pedido da CENTRAL) |
| TEC-05 | P2 | Tela de pendências | Proposta | Não iniciar sem decisão |
| TEC-06 | P2 | **Novo.** Docs do Obsidian (30/11) sem commit em `sorelly-acertos` | Preservado em ponto de recuperação | Marcus disse "só docs, sem publicar": decidir se entra na master; divergências em CMP-03 |
| FIN-01 | P1 (**risco de pagamento duplicado: ALTA**) | 6 obrigações para Pix parciais, vencimento 03/12 | **CONFERIDO em leitura 02/12, COM DIVERGÊNCIAS FINANCEIRAS PENDENTES** (ordem do Marcus). As 6 existem (pedidos 266 a 271 em `pf`, vínculo por `fornId`), sem duplicata, chave Pix existe nas 6. **5 de 6 com valor diferente do informado** (registrado R$ 14.256,80 contra R$ 11.200,00); 3 pagas, 3 pendentes (R$ 9.788,18); 3 pendentes não fecham com os Pix recebidos; 1 baixa de R$ 4.200,00 sem vínculo ao pedido | Decisão do Marcus sobre qual valor vale; ligar ou cancelar a baixa solta ANTES de pagar; gravar `fornId` na chave (FIN-06). Detalhes na seção 0.E e no arquivo privado |
| FIN-02 | P1 | Pix e condicionais em acerto de outra revendedora | A verificar | Rastrear por IDs; P0 se ativo |
| FIN-03 | P1 | Fila de uma revendedora | A conferir | IDs e histórico |
| FIN-04 | P1 | Reaparição de uma revendedora na fila | A conferir | Só unir ao FIN-02 com prova por ID |
| FIN-05 | P1 | Representantes a pagar no Direcionar | Publicado 0.21.359–361 | Diff `sorelly-direc-e` SUBSTITUÍDO pela master (03/12, seção 0.F) |
| FIN-06 | P1 | Destino de prestador pelo primeiro nome (`pf-mes.js`) | Condição no código | Vincular por ID |
| FIN-07 | P1 | Maquininhas, Getnet e desempates | A conferir e decidir | Vínculos por ID/CNPJ |
| FIN-08 | P1 | Falha de salvamento em Contas a pagar/receber | A verificar | Reproduzir isolado; P0 se ativo |
| FIN-09 | P1 | Doze baixas na DevMaster | A conciliar | Conferir as que já existem |
| FIN-10 | P1 | Classificação de Pix por titular; PXR e PXH | A decidir com dados | Mostrar registros por titular |
| FIN-11 | P1 | 1.810 contas sem numerário | A investigar | Origem do campo |
| FIN-12 | P1 | Três Pix de novembro da 68 Gang | A conciliar | Ligar à dívida por ID |
| FIN-13 | P2 | Relatório de notas fiscais | A recuperar | Requisitos |
| FIN-14 | P2 | Bloco ao selecionar cliente no Direcionar | A reconciliar | Conferir pedido visual |
| FIN-15 | P3 | Chaves Pix no cadastro oficial | Adiado | Anexo: a regra diz que a tela Destinos é órfã, mas ela já está no menu |
| FIN-16 | P1 | Link de pagamento por data do pagamento | Publicado 0.21.362 | Conferir na operação |
| FIN-17 | P1 | Dois casos antigos da fila do Direcionar (28/11) | A reconciliar | Por IDs |
| FIN-18 | P2 | **Novo (CENTRAL).** Linhas de crédito e vencimentos de fornecedor | Sem dono | Definir dono |
| FIN-19 | P1 | **Novo (CENTRAL).** Pix de revendedora pago a sócio ou prestador, sem definição fiscal | A decidir | Decisão da diretoria/contador |
| FIN-20 | P1 | **Novo (CENTRAL).** Varredura do Direcionar em 3 grupos e os 3 pedidos mais antigos | Pedida em 28/11, sem retorno | Fazer em leitura junto com FIN-17 |
| FAT-01 | P1 | Total de contas de novembro divergente | A conciliar | Explicar base e competência |
| FAT-02 | P1 | Fatura Itaú Black de 25/11 | A conferir | Comprovante |
| FAT-03 | P2 | Robô das 10h e total mensal | Regra a esclarecer | Anexo: em outubro a soma por dia já diferia do total do mês |
| FAT-04 | P2 | Campo do 1919 de 30/11 | Contexto a recuperar | Localizar tela e campo |
| PROD-01 | P1 | Chave Pix de uma prestadora (vencimento 08/12) | Confirmado em 02/12: não existe chave no cadastro | Titular antes de cadastrar; mais uma prestadora de 08/12 também sem chave |
| PROD-02 | P1 | 1.142 peças e 21 modelos de 30/11; bônus | A conciliar | O que já foi lançado |
| PROD-03 | P1 | Fechamento domiciliar de uma prestadora | A conciliar | Por ID |
| PROD-04 | P1 | Sete pedidos de 03/12 para 08/12 | **CONFERIDO 02/12 (ordem do Marcus):** os 7 (pedidos 254 a 260) têm vencimento 08/12, R$ 1.722,15; com os outros 5 já em 08/12 são 12 pedidos, R$ 5.350,65, igual à decisão | Falta só: chave Pix de 2 prestadoras (PROD-01 e outra); decidir o pedido antigo de R$ 72,00 que ainda vence em 03/12 |
| PROD-05 | P1 | Pix e conta de duas prestadoras | A conferir | Cadastros |
| PROD-06 | P2 | Quatro peças sem código e regras | A reconciliar | Sem aproximação |
| PROD-07 | P2 | Mensagens do fechamento | A conferir | Envio só com autorização |
| PROD-08 | P2 | **Novo (CADASTRO PEÇAS).** Regra de tags/adesivos e faixas de markup | Decisão do Marcus | Só 3 tags no código |
| PROD-09 | P1 | **Novo (CADASTRO PEÇAS).** Código de peça com número na frente não passa em `codigoPecaValido` | A conferir | Afeta o acerto; testar com código real em leitura |
| KIT-01 | P1 | Perfil de funcionária e supervisão | Validação pendente | Precisa de conta de supervisão |
| KIT-02 | P1 | Persistência de condicionais até a retirada | Validação pendente | Anexos: regravação do `lst` (0.D.2); como um kit real chega a `precond` |
| KIT-03 | P1 | Vinte atendimentos divergentes no Consolidado | A investigar | Por ID |
| KIT-04 | P1 | Dezesseis kits sem código e três divergências | A conciliar | Sem nome semelhante |
| KIT-05 | P2 | Ciclo vigente no Consolidado | Decisão de regra | Preparar casos |
| KIT-06 | P2 | Sincronização diária e lacunas visuais | A reconciliar | Confirmar |
| KIT-07 | P1 | Kits Novos no admin das representantes e assinatura | A reconciliar | Anexos (arquivo privado): 4 decisões do Kit novo, venda mínima R$ 500 × R$ 300, `entrega-kit-novo.js` órfão, bloco 15 sem condicional real; o pedido de 28/11 (3 visões) não começou |
| KIT-08 | P1 | Multa no acerto de uma revendedora (representante Fabila) | Em análise | Dados do caso no arquivo privado; falta o print do Marcus |
| KIT-09 | P2 | 85 listagens e 210 kits de novembro | Decisão | Nada será excluído sem ordem |
| KIT-10 | P2 | Foto maior e uma linha de agenda de 01/12 | A identificar | Qual foto; vínculo por ID |
| KIT-11 | P2 | Ajustes remanescentes de Listagens | A reconciliar | Sem reabrir o entregue |
| KIT-12 | P2 | Encaminhar agendamento (`wt-fluxo`) | Preservado, NÃO integrado (03/12, seção 0.F) | Marcus decide: a master publicou o contrário |
| KIT-13 | P1 | 55 kits sem dia de retirada | A reconciliar | Estado atual |
| KIT-14 | P1 | Envio KNK11-24 e representante sem código | A reconciliar | Rodada de 27/11: 0 enviados, 1 erro |
| KIT-15 | P2 | **Novo (KITS NOVOS).** Caso de indicação não achado no `kndados`; decisão A50 (Admin como fonte única de telefone, CPF e endereço?) | A decidir | Arquivo privado |
| KIT-16 | P2 | **Novo (ASSINATURA).** Autentique substitui ou soma à assinatura desenhada? | Decisão do Marcus | Texto do contrato, cossignatários, retorno à ficha |
| KIT-17 | P2 | **Novo (CENTRAL).** AGENDA E ENTREGAS não aberta | Falta caso concreto | Marcus manda um caso |
| KIT-18 | P1 | **Novo (CENTRAL).** Prazo de 3 dias da condicional (~120 atrasadas em 28/11) | Sem dono | Conferir número atual em leitura |
| COB-01 | P1 | Negociação do acerto, parcelas e recusa | A reconciliar | Anexo: `pendenciasDoAcerto` não copia `acordoParcelas` nem `recusouNegociar`; 3 perguntas no arquivo privado |
| COB-02 | P1 | Dívidas antigas e vencimentos | A reconciliar | Anexo: textos "15 dias" e "60 dias" contra a regra de 30 dias |
| COB-03 | P1 | Cobranças de vendas internas | A estruturar | Critérios |
| COB-04 | P2 | Jurídico, permissões e tela duplicada | Decisões | Duas telas de Inadimplência |
| MKT-01 | P1 | TOP 10 e elegibilidade | Validação pendente | Anexo: proposta do Top 10 de dezembro (arquivo privado) |
| MKT-02 | P2 | Listagem de 1.381 produtos | A exportar | — |
| MKT-03 | P2 | 1.142 fotos de produtos | A conciliar | Foto conta pela tela ou pela DevMaster? |
| MKT-04 | P2 | TOP 50, metas e artes | A validar | % de aumento da meta |
| MKT-05 | P2 | Equipe e funções | Decisões | — |
| MKT-06 | P2 | Premiações e campanha de janeiro | Propostas | Prêmios de dezembro |
| MKT-07 | P2 | Seletor de mês na Premiação do mês | Proposta | Causa: `encomendas-ranking.js` usa sempre o mês atual (`mesesJanela[n-1]`) |
| MKT-08 | P2 | **Novo (ENCOMENDAS).** Data de corte de encomenda do Natal; fila não lida | Decisão do Marcus | Ler a fila em leitura |
| CMP-01 | P1 | **Novo (COMPRAS).** Teto de dezembro passado; masculino, infantil e premium; data final de venda | Decisão do Marcus e do Nickolas | Tabelas no arquivo privado |
| CMP-02 | P1 | **Novo (COMPRAS).** Banho de 13 pedidos lançado como R$ 0; pedidos da Pontual na DevMaster | A conferir | Leitura |
| CMP-03 | P2 | **Novo (DOCUMENTAÇÃO).** Valor do teto (Obsidian × repositório), trava ou aviso, estoque geral, Axis | Decisão do Marcus | Arquivo privado |
| RH-01 | P2 | Escala de 42 horas (16/12) | Decisão | "6×1" é a mesma coisa? |
| RH-02 | P2 | NR-1 e canal de denúncias | Validação | — |
| RH-03 | P2 | Cadastro da Garantia | A conferir | Não está em `equipe.js` |
| APP-01 | P2 | App Revendedora e perguntas ao Leonardo | Decisão | Resumo da primeira resposta no arquivo privado |

Total: 66 IDs da Central + 14 novos = 80. Concluídos nesta rodada: CONT-01 e CONT-02.

### 0.D.4 Conversas: arquivar ou manter (leitura de 02/12)
Todo o contexto que só existia nas conversas foi copiado para esta seção ou para `conversas-encerradas-02-12-2026.local.md`. Arquivar não apaga pasta, ponto de recuperação nem nota.

| Conversa (id) | Preservado | IDs | Veredito |
|---|---|---|---|
| REPRESENTANTES (`local_da6c68a3`) | 0.21.357–358, seção 0.C, este 0.D | CONT-01/02, KIT-01/02/10 | PODE ARQUIVAR depois desta entrega |
| LISTAGEM (`local_967d2a43`) | `7c586b44` e seguintes; reserva em notas; pontos `pub-ficha` e `listagens-348` | KIT-01/10/11, TEC-02 | PODE ARQUIVAR |
| KITS NOVO APP REP (`local_ba5767d7`) | Caso da multa e 4 decisões no arquivo privado | KIT-07, KIT-08 | PODE ARQUIVAR |
| KITS NOVOS APP REP (`local_752e1bf2`) | `d0f2bce3`, `43a78102`, `3871633f`; levantamento copiado | KIT-07/13/14 | PODE ARQUIVAR |
| PRODUÇÃO (`local_afafc3b8`) | `b6607a24`, `d46f4b2c`; tag `recuperar-antes-0.21.351` | PROD-01/03/04 | PODE ARQUIVAR |
| DIRECIONAR (`local_0a7ae1de`) | 0.21.349–351; ponto `sorelly-direc-e` | FIN-05/06 | PODE ARQUIVAR |
| MARKETING (`local_7c47b26e`) | Causa e proposta no MKT-07 | MKT-01/03/04/05/06/07 | PODE ARQUIVAR |
| FATURAMENTO (`local_88e741a2`) | `fbda1d2a` | FAT-01 a 04 | PODE ARQUIVAR |
| APP REVENDEDORA (`local_1c67d070`) | Resumo no arquivo privado | APP-01 | PODE ARQUIVAR |
| FINANCEIRO (`local_6fe39631`) | Só leitura | FIN-10/11/12/15 | PODE ARQUIVAR |
| RH (`local_3358bd54`) | Só leitura | RH-01/02/03 | PODE ARQUIVAR |
| Integração negociação com inadimplência (`local_7c1b47fe`) | Diagnóstico no arquivo privado | COB-01/02/04 | PODE ARQUIVAR |
| DOCUMENTAÇÃO (`local_ad9da0e1`) | Ponto `Sorelly-sorelly-acertos/local`; fichas `.local.md` | TEC-06, CMP-03 | PODE ARQUIVAR |
| KITS NOVOS (`local_a5338158`) | Arquivo privado | KIT-07/14/15 | PODE ARQUIVAR |
| CENTRAL (`local_9fc37f46`) | Itens (a) a (d) viraram FIN-18/19/20, KIT-17/18, TEC-04 | — | PODE ARQUIVAR (há senha digitada em texto nela: trocar a senha) |
| COMPRAS (`local_be58cb4d`) | Tabelas no arquivo privado | CMP-01/02 | PODE ARQUIVAR |
| ENCOMENDAS (`local_26363b9e`) | MKT-08 | MKT-08 | PODE ARQUIVAR |
| LISTAGEM KITS (`local_1703f5ef`) | Anexo no KIT-02 | KIT-02 | PODE ARQUIVAR |
| ASSINATURA (`local_6f07ec78`) | KIT-16 | KIT-16 | PODE ARQUIVAR |
| TOP 10 (`local_1e2467d6`) | Anexo no MKT-01 | MKT-01/06/07 | PODE ARQUIVAR |
| CADASTRO PEÇAS (`local_2ed8b164`) | PROD-08/09 | PROD-08/09 | PODE ARQUIVAR |
| Atualizar Sorelly Admin (3h da manhã) ×3 e Atualizar RH do Sorelly Admin (3h30) ×3 (`local_b94f7449`, `local_56703bce`, `local_205684d5`, `local_638dc456`, `local_e48aa66e`, `local_8a1036f8`) | Tarefas de outubro concluídas | FAT-03, CONT-04 | PODEM ARQUIVAR |

Limites da leitura: KITS NOVOS APP REP foi lida nas ~240 mensagens mais recentes (30/11 e 01/12); o trecho antes da compactação dela não foi lido. PRODUÇÃO, DIRECIONAR e LISTAGEM foram lidas no fim (depois do registro de 01/12 22:30, nenhuma teve atividade).

### 0.D.5 Trabalho local recuperável (conferido 02/12)
- Pontos de recuperação: `C:\Sorelly\sorelly-admin\.git` (54 refs: 46 da manhã, 8 da noite) e `C:\Users\marcu\Downloads\sorelly-admin\sorelly-admin\.git` (11 refs). Todos abrem (`git cat-file`). Tags `recuperar-antes-0.21.346` e `recuperar-antes-0.21.351`. Ver: `git for-each-ref refs/recuperacao`.
- Comparação do estado atual com os pontos: `app-rep`, `listagens-348` e `sorelly-direc-e` iguais ao ponto da noite; `sorelly-acertos`, `sorelly-admin` e `wt-fluxo` iguais ao ponto da manhã, menos 2 linhas em `.claude/launch.json` (configuração do botão do servidor, sem código).
- Pastas com alterações sem commit: 26. Duas não tinham ponto e ganharam em 02/12 (só referências novas, nenhum arquivo mexido), no repositório de Downloads: `refs/recuperacao/2026-12-02/Projetos-do-downloads-sorelly-rh` (29 arquivos, RH de 18/11) e `refs/recuperacao/2026-12-02/Downloads-sorelly-admin-raiz` (pasta antiga de Downloads, 468 arquivos). Cinco pastas têm só `.claude/launch.json` alterado. A pasta `scratchpad\wt-trava` fica dentro de `AppData\Local\Temp` (pode ser limpa pelo Windows); o ponto `scratchpad-wt-trava` guarda o conteúdo.
- Os pontos ficam só neste computador (não são cópia externa). Nenhuma limpeza foi feita.

### 0.F Fechamento do código das pastas antigas (03/12/2026, 0.21.377) — VALE SOBRE 0.D.5
Método: cada pasta (2 repositórios, 52 pastas de trabalho, 9 ramos locais, 5 commits soltos e 4 stashes) foi comparada com a master 0.21.376. Conta só a linha que nunca existiu em nenhuma versão da master. Resultado: quase tudo já estava publicado ou foi refeito depois. O que sobrou está abaixo.

Cópia independente (fora dos repositórios): `C:\Sorelly\copias-privadas\2026-12-03\` = 2 pacotes Git verificados (`git bundle`: todos os `refs/recuperacao`, as tags `recuperar-*`, os ramos locais e os 4 stashes, guardados em `refs/recuperacao/2026-12-03/stash-*`) + `historico-conversas-03-12-2026.zip`. Fica no mesmo disco C: (não há outro disco). Restaurar: `git fetch <pacote>.bundle 'refs/recuperacao/*:refs/recuperacao/*'`.

| Trabalho | Origem | Situação | Onde está |
|---|---|---|---|
| Aba Entregas dos Expositores | pub-2311b, pub-2411 (23/11) | Publicado | 0.21.377 |
| Créditos de garantia no padrão planilha | sorelly-admin (27/11) | Publicado | 0.21.377 |
| `faltaDe` soma cobranças à parte (servidor) | sorelly-admin (28/11) | Publicado | 0.21.377 |
| Pedido por link entra em Novo | sorelly-admin (27/11) | Publicado | 0.21.377 |
| Multa: ocorrência gravada duas vezes conta uma | commit `e26956c3` (12/11, pasta wt-trava) | Publicado | 0.21.377 |
| Trava do caminho só quando mexe em tela | ramo `config/hook-caminho-28-11` e sorelly-acertos | Publicado | 0.21.377 |
| Gerador do mapa de telas | sorelly-admin | Publicado | 0.21.377 |
| Teste do Direcionar na regra de 25/11 | sorelly-acertos | Publicado (16 ok) | 0.21.377 |
| Encaminhar ao Agendamento + Consolidado tira da fila (KIT-12) | wt-fluxo; versão maior em sorelly-acertos (30/11) | NÃO integrado: decisão. A master publicou o contrário ("botão de encaminhar será combinado à parte", DirecionarPix) | `refs/recuperacao/2026-12-01/Sorelly-sorelly-acertos/local` |
| Três saldos em Contas a receber, "Quem pagou: Revendedora", completar pedido sem duplicar | sorelly-acertos (30/11) | NÃO integrado: dinheiro, falta conferir com número real | mesmo ponto (`lib/pago-por-revendedora.js`, `ContasReceberLista.js`, `pagamento-conta.js`, `server/recebimentos-antecipados.js`) |
| Pix do acerto vai ao CNPJ da maquininha (regra 12) | sorelly-acertos (30/11) | NÃO integrado: escolhe o destino do dinheiro; não aplica limpo | mesmo ponto (`domain/direcionar-pix.js`) |
| Destino do prestador pelo primeiro nome, com dúvida | sorelly-acertos (30/11) | NÃO integrado: refazer por ID (FIN-06). Defeito real na master: `pf-mes.js:70` usa `/s+/g` em vez de `/\s+/g` | mesmo ponto (`pf-mes.js`, `testar-destino-primeiro-nome.mjs`) |
| Financeiro familiar: Registrar pagamento direto da PF | sorelly-acertos (30/11) | NÃO integrado: grava repasse real, sem registro do pedido | mesmo ponto (`FinFamiliarSocios.js`, `financeiro-familiar.js`) |
| Solicitações do Link: colunas ocultas | sorelly-acertos (28/11) | Incompleto: fora do padrão (h-8, alinhado à esquerda) | mesmo ponto (`link-pagamento/Solicitacoes.js`) |
| Totais de revendedoras informados (REV_FIXAS) | sorelly-admin (27/11) | NÃO integrado: conferir 30/09 e 29 a 31/10 no Faturamento diário antes | `refs/recuperacao/2026-12-01/Sorelly-sorelly-admin/local` (`state/fd-patches.js`) |
| Pix adiantado: corte pelo último acerto da DevMaster | Downloads (23/11) | NÃO integrado: regra de dinheiro a confirmar; não aplica limpo | `refs/recuperacao/2026-12-02/Downloads-sorelly-admin-raiz/local` (`AtendimentoInternoCalculadora.js`) |
| Coluna DevMaster no Resumo de Pix | Downloads (24/11) | NÃO integrado: confirmar se vale depois da tela de Pix de 02/12 | mesmo ponto (`pages/pf/Resumo.js`) |
| Som da nova venda (caixa registradora, uma vez) | Downloads (24/11) | NÃO integrado: pedido sem registro; o arquivo mudou em 02/12 | mesmo ponto (`components/nova-venda.js`) |
| Top 100 das Encomendas: colunas novas | pub-2411, Downloads (24/11) | NÃO integrado: a média foi substituída (0.21.356/357); tirar as colunas de mês precisa do Marcus. Defeito na master: `app/api/encomendas/venda-app/route.js` importa `vendaAppDoSetor`, que não existe (rota sem uso) | `refs/recuperacao/2026-12-01/Projetos-pub-2411/local` (repositório de Downloads) |
| Stash "pasta antes de atualizar 19/11" (222 arquivos, base antiga) | repositório principal | Guardado; triagem fina não feita (1.374 linhas nunca na master, a maior parte em docs) | `refs/recuperacao/2026-12-03/stash-pasta-antes-de-atualizar-19-11` |
| Substituído pela master | direc-e (FIN-05), pub-kn, calculadora de 27/11, leitor, links, ocupacao, Comissões, Avisos, Kits novos, RH, menu, trava de produção, Família (`8bb917b9`), Atendimento (`93d02a45`), Contas a receber (23/11), Quem pagou (`24c415e4`), Leonardo e login, listagens-348, pub-1118h, pub-leitor4, sorelly-dir, app-rep | Nada a fazer | pontos de recuperação |
| Sobras (logs, scripts de uma vez com nomes, skills `.agents`) | várias | Não vão ao Git | pontos de recuperação + pacotes |

`icones-phosphor.css` alterado em várias pastas (inclusive a oficial) é arquivo gerado pelo `npm run dev`: não é trabalho.

### 0.E Conferência em leitura de FIN-01 e PROD-04 (02/12/2026, 11h30)
Só leitura (consultas SELECT nos módulos `pf` e `cp`). Nada foi lançado, pago, baixado nem corrigido. Nomes e valores por pessoa: arquivo privado `fin01-prod04-conferencia-02-12-2026.local.md`.

**FIN-01 · seis obrigações de 03/12**
| Item | Resultado |
|---|---|
| Existência | 6 de 6. Pedidos 266 a 271 em `pf.pedidos`, criados em 01/12, uma parcela "Pix revendedora" de 03/12 cada. Nenhuma duplicata |
| Vínculo por ID | Pedido → prestador por `fornId`: correto nas 6 (fornId 40 a 45) |
| Valor | Só 1 de 6 igual ao informado. Registrado R$ 14.256,80 contra R$ 11.200,00 informados (diferença R$ 3.056,80) |
| Situação | 3 pagas, 3 pendentes. Em aberto R$ 9.788,18 (R$ 9.472,82 com um crédito de R$ 315,36 lançado em 02/12) |
| Pedidos extras de 02 e 03/12 | 3 complementos (275, 273, 277), líquido +R$ 7,92, todos pagos |
| Conciliação | 3 pagas fecham exatamente com os Pix recebidos em Pagamentos; as 3 pendentes têm pedido maior que os Pix registrados (R$ 468,64 a R$ 1.987,12 a mais). Origem da diferença não está nos dados lidos |
| Baixa solta | Uma baixa de R$ 4.200,00 (pagamento 29, data 03/12, "Pedido ---") sem vínculo com o pedido pendente da mesma pessoa (268). Risco de pagar em duplicidade |
| Chave Pix | Existe nas 6 (`cp.chaves`, grupo "rep"). O vínculo com o prestador é só por nome: a chave não guarda `fornId` (FIN-06). O titular de cada chave só o Financeiro confirma |
| Telas | Cópia da chave nos perfis representante e Atendimento: não conferida (precisa abrir as telas) |

**Estado (ordem do Marcus, 02/12):** FIN-01 fica CONFERIDO, mas com divergências financeiras PENDENTES. **Prioridade alta: risco de pagamento duplicado da baixa solta (pessoa do fornId 42).** Até haver decisão, NENHUMA conversa paga, baixa, cancela ou altera valor destas obrigações: o ajuste (B) é feito pelo Financeiro com ordem do Marcus, nunca por inferência.

Correções necessárias (nenhuma feita; decisão do Marcus ou do Financeiro): (A) dizer qual valor vale, o informado ou o dos pedidos; (B) ligar ou cancelar a baixa de R$ 4.200,00 antes de qualquer pagamento; (C) explicar a diferença das 3 pendentes; (D) gravar `fornId` na chave Pix (FIN-06).

**PROD-04 · sete pedidos de produção**
| Item | Resultado |
|---|---|
| Datas | 7 de 7 com vencimento 08/12/2026 (pedidos 254 a 260, R$ 1.722,15). Com os 5 que já estavam em 08/12 são 12 pedidos, todos Pendente, R$ 5.350,65, igual à decisão de `docs/setores/producao/decisoes.md` |
| Chave Pix | Faltam 2 de 12 (PROD-01 e mais uma prestadora). Sem chave não se paga; nada foi inventado |
| A conferir | 1 pedido antigo (id 191, R$ 72,00, Pendente) ainda vence em 03/12 e não está no total de 08/12; o pedido 190 está pago. Decidir se paga em 03/12 ou muda para 08/12 |
| Doc antigo | `producao/decisoes.md` linha 22 ainda cita 03/12; vale a linha 33 (08/12) |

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

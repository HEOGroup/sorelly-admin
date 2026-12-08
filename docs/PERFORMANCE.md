# Regras de performance

Vale para toda pessoa e toda IA que mexer neste projeto. Leia antes de criar tela, hook, rota ou robô (cron).
A trava `npm run performance` confere as regras P1 a P9 nas linhas novas. Ela também roda no `npm run verificar`, no `npm run conferir` e no CI.

## 1. Por que existe

Em 30/11/2026 o sistema travava. As causas medidas foram estas:

| O que acontecia | Custo medido |
|---|---|
| A cada tecla, a casca fazia `JSON.stringify` de todos os módulos (só aci + pag somam 34 MB) | Digitação travando |
| O estado inteiro era comprimido em JS e gravado no `localStorage` 0,4 s depois de cada mudança, até ao trocar de tela | Tela congelando |
| Cada aba fazia cerca de 37 chamadas por minuto: módulos a cada 20 s e 5 s, versão a cada 30 s, chat a cada 4 s, telas com relógio próprio | Custo da Vercel e banco sempre acordado |
| Cada gravação lia e regravava o módulo inteiro (aci tinha 21 MB) | Fila de gravação e tabela inchada |
| Comprovantes e PDFs em base64 dentro do JSON | aci 21 MB, pag 13 MB |
| Dois navegadores recalculavam o mesmo campo de jeitos diferentes e regravavam o acerto, com os PDFs, a cada 30 s | 11 GB por dia no histórico |
| A casca carregava o app simulado da representante, o chat completo e os ícones inteiros | 1,8 MB de JS e 468 KB de CSS antes de abrir qualquer tela |

## 2. Como os dados andam agora

```
Abrir a página ──► GET /api/estado?m=...         (todos os módulos, uma chamada)
Voltar para a aba ─► GET /api/estado?m=mod.versão (só as chaves que mudaram: leitura por diferença)
Mexer em algo ────► 1 s depois: PUT /api/estado/<módulo>
                    (só a diferença; o servidor grava só as chaves que mudaram)
Arquivo (foto/PDF) ► enviado como data URL; o servidor guarda em anexo_modulo
                    e o módulo fica com o link /api/arquivo/ar_<hash>.<ext>
Recarregar ───────► traz tudo de novo
```

Não existe relógio buscando dados. Quem grava recebe a resposta do servidor. Se outra pessoa gravou o mesmo módulo no meio, a tela lê na hora só o que mudou.

## 3. Regras com trava automática

| Id | Nunca faça | Faça assim |
|---|---|---|
| **P1** | `setInterval` no navegador | `useAoAbrirEVoltar(fn, deps)` de `src/apps/montagem/lib/aba-visivel.js`: busca ao abrir a tela e ao voltar para a aba. Depois de gravar, use a resposta da gravação. |
| **P2** | `localStorage.setItem` / `sessionStorage.setItem` com dado da empresa | Dado vai para o banco (módulo ou rota). No navegador, só preferência de tela, como largura do menu ou menu recolhido. |
| **P3** | `JSON.parse(JSON.stringify(...))` para copiar estado | Copie só o pedaço que muda (`Object.assign`, spread). |
| **P4** | Tela importando outra tela (`pages/OutraTela`) | Mova o pedaço comum para `components/` ou `lib/`. Cada tela é um pacote separado (`router/rotas.js`). |
| **P5** | `import` direto de `mobile/` (apps de celular simulados, ~1 MB) | `React.lazy(() => import(...))` com `React.Suspense`, como em `pages/Inicio.js`. |
| **P6** | Guardar data URL (`toDataURL`, `readAsDataURL`) no estado ou no módulo | Pode gerar para **enviar**. O servidor troca por link. Para ler arquivo, use `src/apps/montagem/lib/arquivo.js`, que aceita data URL e link. |
| **P7** | `select *` no servidor | Selecione só as colunas usadas. Colunas como `foto` e `conteudo` são enormes. |
| **P8** | `CREATE` / `ALTER` no código do servidor | Migração em `banco/migracoes/*.sql`, com `CREATE INDEX CONCURRENTLY`. |
| **P9** | `e("img", {...})` sem `loading` | `loading:"lazy", decoding:"async"` em toda imagem de lista ou tabela. |

**Exceção:** comentário `performance-ok: <motivo>` na mesma linha. Exemplo: um relógio que só mostra a hora e não busca nada. Sem motivo, a trava reprova.

**Exceções aprovadas que buscam dados:** Direcionar lê o módulo pag a cada 5 s com a tela aberta (Marcus, 07/12/2026); `vigiarPagamentos` em `lib/sync-modulos.js` lê só o módulo pag a cada 10 s, com a aba visível, para quem confere pagamentos (Leonardo, 08/12/2026). Não copiar o modelo para outros módulos sem aprovação.

## 4. Regras sem trava (revisão de código)

1. **Estado imutável.** O reducer devolve objeto novo em tudo que muda. Nunca faça `s.lista.push(x)` nem `s.obj.campo = y`. A sincronização (`lib/sync-modulos.js`) descobre o que mudou pela identidade dos objetos. Se você mutar no lugar, a mudança só chega ao banco quando a aba for escondida ou fechada.
2. **Nada pesado no render.** Nada de `JSON.stringify`, `sort` ou `filter` de lista grande a cada render. Use `useMemo` com as dependências certas. Em `TabelaPlanilha`, passe `cols` e `linhas` memorizados (lista criada no render anula o memo dela) e use `limite` em listas longas.
3. **Contexto.** `use()` devolve o estado inteiro: toda tela que usa redesenha quando o estado muda. Componente que só precisa de um número pequeno (ex.: contador do chat) fica num filho pequeno, não na tela inteira.
4. **Uma chamada por necessidade.** Junte num lote (como `GET /api/estado?m=a,b,c`). Reaproveite a chamada em andamento (promessa compartilhada, como `lib/perfil.js`). Nunca faça `fetch` no render.
5. **Módulos (`sorelly.estado_modulo`).** Grave sempre por `gravarModulo` (`src/server/estado-modulo.js`): ele grava só as chaves que mudaram, registra no histórico e tira os arquivos do JSON. Robô que grava direto com `update ... versao = versao + 1` sem histórico obriga as telas a baixar o módulo inteiro. Lista que cresce sem fim (um item por acerto, por pedido) vai como **uma chave por item** (`a_<id>`, `lf_<id>`), nunca como um array numa chave só.
6. **Servidor.**
   - Nada de `await` de consulta ou `fetch` dentro de `for`/`map`: junte numa consulta só ou use `Promise.all` com limite.
   - Pagine o que cresce.
   - Guarde em cache o que é caro e muda pouco, com uma promessa só para chamadas simultâneas.
   - Rota de arquivo que nunca muda manda `Cache-Control: private, max-age=31536000, immutable`.
7. **Robôs (`vercel.json`).**
   - Cada execução precisa ser barata: pule quando nada mudou desde a última.
   - Grave só quando o resultado mudou.
   - Use `pg_try_advisory_lock` para duas execuções não rodarem juntas.
   - A tela nunca dispara robô.
8. **Dependência nova.** Precisa de motivo. Biblioteca grande (PDF, planilha, leitor de código) entra com `import()` dinâmico, só na hora do uso.
9. **Ícones.** Só Phosphor, pelos componentes `Icon` (`ui/icon.js`) e `Ph` (chat). O CSS sai de `scripts/gerar-icones.mjs` com os ícones usados. Ícone novo durante o `npm run dev`: rode `npm run icones`.

## 5. Antes de subir

```
npm run verificar            # lint + padrão visual + performance + build
npm run performance:relatorio # dívida antiga por regra (não reprova)
```

## 6. Para pedir à IA

Cole no começo do pedido:

> Siga docs/PERFORMANCE.md:
> - sem setInterval (useAoAbrirEVoltar);
> - nada de dado no localStorage;
> - estado imutável;
> - nada pesado no render;
> - sem tela importando tela;
> - arquivo nunca como data URL guardado;
> - servidor sem select *, sem consulta em laço, sem DDL.
>
> Rode `npm run performance` no fim.

## 7. O que ainda é dívida (próximos passos)

- **Estado único.** O estado da empresa inteira ainda é um reducer só, carregado ao abrir. O padrão de mercado é cada tela buscar o que usa, com cache por consulta (TanStack Query ou SWR), e o servidor ter tabelas por assunto em vez de blocos JSON. Faça um módulo por vez, começando por aci e pag, que já são "uma chave por item" (`estado_item` serve de modelo).
- **Next.js como casca.** Hoje é uma casca com React Router dentro, renderizada só no navegador. Migrar para as rotas do próprio Next dá divisão de código e prefetch nativos.
- **Arquivos antigos.** Migrados em 30/11/2026 (`npm run migrar-arquivos -- --gravar`: 692 arquivos, módulos de 44,5 MB para 3,7 MB). Rode de novo só se aparecer módulo grande com base64 (sem `--gravar` ele só mostra o que faria).
- **Tempo real.** Se algum setor precisar de "chegar sozinho" sem recarregar, o caminho é push (SSE ou serviço de tempo real), nunca um relógio de consulta.
- **Kits novos no navegador.** `src/apps/kits-novos/App.js` ainda grava o estado inteiro em `sorelly_kits_novos_curitiba_v2` (3,3 MB) a cada mudança. Nele estão os mapas das representantes (`perfis`), que não vão para o banco. Ordem: levar `perfis` para o `kndados` (como o `cfg`), depois tirar a gravação e ler a Base de revendedoras do servidor.
- **Lista inteira na tela.** Contas a receber e Contas a pagar desenham até 6.000 linhas (regra do Marcus de 21/11/2026, sem páginas). Apagar a busca leva cerca de 2,5 s. O padrão de mercado é desenhar só as linhas visíveis (virtualização) na `TabelaPlanilha`.

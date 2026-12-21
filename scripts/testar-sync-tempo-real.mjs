// TESTES DA SINCRONIZAÇÃO EM TEMPO REAL DO PIX (20/12/2026): representante ↔ Financeiro sem atualizar a tela. Dados INVENTADOS, nenhum servidor ligado, nenhum banco real.
// Uso (dentro da pasta do projeto):  node scripts/testar-sync-tempo-real.mjs
//   BASE=<pasta com lib/sync-modulos.js e lib/api.js antigos> node scripts/testar-sync-tempo-real.mjs     roda os MESMOS testes contra a versão anterior (prova de que falhavam)
//   SO=3,7 roda só os cenários 3 e 7.
// Cada cenário usa o cliente de verdade (lib/sync-modulos.js, lib/api.js, reducer) e as rotas de verdade (/api/estado), com banco e rede de mentira e relógio virtual (scripts/lib/arnes-sync-pix.mjs).
// [regressão] = comportamento que a versão anterior já tinha certo: o teste existe para ele não quebrar.
import { MODO, PERFIS, banco, semear, semearCadastro, kitDaRep, criarConta, outroToken, abrirAparelho, ate, avancar, agora, commits, acoes, ve, PESSOA_DIRECAO, errosDoRelogio, servidor, estadoPagRep } from "./lib/arnes-sync-pix.mjs";

semear(7);
let ok = 0, falha = 0; const falhas = [];
const t = (nome, cond, extra) => { if (cond) { ok++; console.log("  ok    " + nome); } else { falha++; falhas.push(nome); console.log("  FALHA " + nome + (extra === undefined ? "" : "  → " + (typeof extra === "string" ? extra : JSON.stringify(extra)))); } };
const SO = process.env.SO ? process.env.SO.split(",").map(Number) : null;
const copia = (v) => JSON.parse(JSON.stringify(v));
const pagBanco = (k) => banco.modulos.pag.conteudo[k];
const lerPag = (T) => T.dentro(() => T.sm.recarregarModulos(["pag"]));
const pedidosDe = (T, de, metodo, filtro) => T.amb.pedidos.filter((p) => p.t0 >= de && (!metodo || p.metodo === metodo) && (!filtro || filtro(p)));
const ehPag = (p) => /[?&,]m=([a-z_]+\.\d+,)*pag\./.test(p.caminho) || /^\/estado\?m=.*\bpag\./.test(p.caminho) || p.caminho === "/estado/pag";
const lfTeste = (id, nota) => ({ id, internoId: "I" + id, nome: "Cliente " + id, por: "Atendente Teste", enviadoTs: 1, linhas: [{ tipo: "pagamento", forma: "dinheiro", valor: 10, partes: [] }], nota: nota || "" });
const nota = (T, id) => { const x = (T.s.lancFin || []).find((z) => z.id === id); return x ? x.nota : undefined; };
const anotar = (T, id, txt) => T.d({ type: "FIN_ETAPA", id, patch: { nota: txt } });

semearCadastro();
["LFT1", "LFT7", "LFT8", "LFT11", "LFT12"].forEach((id) => { banco.modulos.pag.conteudo["lf_" + id] = lfTeste(id); });
const contaRep = await criarConta({ repCod: "AA", nome: "Rep Teste" }), contaRepB = await criarConta({ repCod: "BB", nome: "Rep Outra" }), contaFin = await criarConta({ setores: ["financeiro"], nome: "Financeiro Um" }), contaDir = await criarConta({ perfil: "ADMIN", pessoaId: PESSOA_DIRECAO, nome: "Direção" });
const MOD_FIN = ["cp", "sc", "px", "pf", "pag"];
const abrirRep = (nome, rede) => abrirAparelho({ nome: nome || "representante", login: contaRep, modulos: ["pag"], perfilRede: rede || PERFIS.celular });
const abrirFin = (nome) => abrirAparelho({ nome: nome || "financeiro", login: contaFin, modulos: MOD_FIN });
const abrirDir = (nome) => abrirAparelho({ nome: nome || "direção", login: contaDir, modulos: MOD_FIN });
const fechar = async (...ts) => { ts.forEach((T) => T.fechar()); servidor.interceptar = null; await avancar(50); };

const cenarios = [];
const cenario = (n, titulo, fn) => cenarios.push({ n, titulo, fn });

cenario(1, "resposta antiga chega depois da nova", async () => {
  const F = await abrirFin(), D = await abrirDir(); await avancar(3000);
  anotar(D, "LFT1", "a"); await ate(() => pagBanco("lf_LFT1").nota === "a", 5000);
  let atrasar = true; F.amb.rede.regra = (p) => { if (atrasar && p.metodo === "GET" && ehPag(p)) { atrasar = false; return { atrasoVolta: 3000 }; } return null; };
  lerPag(F); await avancar(400);                       // a leitura já passou pelo servidor (traz "a") e está voltando devagar
  const vistos = []; let gravado = 0; F.aoDesenhar.push(() => { if (gravado) vistos.push(nota(F, "LFT1")); });
  anotar(F, "LFT1", "c"); await ate(() => pagBanco("lf_LFT1").nota === "c", 3000); await avancar(300); gravado = agora(); vistos.push(nota(F, "LFT1"));
  await avancar(5000); lerPag(F); await avancar(3000);
  t("depois de gravar \"c\", a tela nunca volta a mostrar o valor antigo \"a\"", vistos.indexOf("a") < 0, vistos);
  t("no fim a tela e o banco têm \"c\"", nota(F, "LFT1") === "c" && pagBanco("lf_LFT1").nota === "c", { tela: nota(F, "LFT1"), banco: pagBanco("lf_LFT1").nota });
  await fechar(F, D);
});

cenario(2, "evento perdido e reconexão (envio que falha é repetido sozinho)", async () => {
  const R = await abrirRep(), F = await abrirFin(); await avancar(3000); F.telaDirecionar(); R.telaRepAcerto(() => "K2"); kitDaRep("K2"); kitDaRep("K2b");
  let semRede = true; R.amb.rede.regra = () => (semRede ? { erro: "rede" } : null);
  R.pids = ["p2"]; acoes.pedir(R, "K2", "p2", 120); await avancar(8000);
  t("sem internet o pedido não chegou ao banco (controle)", !pagBanco("dp_rp2"));
  t("a tela sabe que o pedido ainda não foi confirmado pelo servidor", R.estado("pag").pendente === true, R.estado("pag"));
  semRede = false; let t0 = agora();
  const chegou = await ate(() => ve.pedidoNaFila(F, "p2"), 25000);
  t("a internet volta e o pedido chega ao Financeiro sozinho, sem novo toque (até 25 s)", chegou, chegou ? Math.round(agora() - t0) + " ms" : "não chegou em 25 s");
  t("o pedido está uma vez só no banco", Object.keys(banco.modulos.pag.conteudo).filter((k) => k === "dp_rp2").length === 1 && (pagBanco("lf_LFR_PK2") || { linhas: [] }).linhas.length === 1);
  await avancar(3000); t("depois de confirmado, nada fica pendente", R.estado("pag").pendente === false && !R.estado("pag").tentativas, R.estado("pag"));
  // queda longa: as tentativas se espaçam; o sinal "internet voltou" dispara na hora
  semRede = true; const tQueda = agora(); R.kitAtual = "K2b"; R.pids = ["p2b"]; R.telaRepAcerto(() => "K2b"); acoes.pedir(R, "K2b", "p2b", 80); await avancar(40000);
  const tent = pedidosDe(R, tQueda).length;
  t("40 s sem internet: tentativas limitadas (no máximo 16 requisições, sem laço)", tent <= 16, tent + " requisições");
  semRede = false; t0 = agora(); R.sinal("online");
  const chegou2 = await ate(() => ve.pedidoNaFila(F, "p2b"), 3000);
  t("sinal de internet de volta: o pedido chega ao Financeiro em até 3 s", chegou2, chegou2 ? Math.round(agora() - t0) + " ms" : "não chegou em 3 s");
  // leitura perdida no Financeiro: a mudança chega na leitura seguinte
  kitDaRep("K2c"); let perder = 2; F.amb.rede.regra = (p) => (perder > 0 && p.metodo === "GET" && ehPag(p) ? (perder--, { perdeResposta: true }) : null);
  R.kitAtual = "K2c"; R.pids = ["p2c"]; R.telaRepAcerto(() => "K2c"); acoes.pedir(R, "K2c", "p2c", 60); t0 = agora();
  const chegou3 = await ate(() => ve.pedidoNaFila(F, "p2c"), 12000);
  t("[regressão] duas respostas de leitura perdidas no Financeiro: o pedido aparece em até 12 s", chegou3, chegou3 ? Math.round(agora() - t0) + " ms" : "não chegou");
  await fechar(R, F);
});

cenario(3, "clique duplo", async () => {
  const R = await abrirRep(), F = await abrirFin(); await avancar(3000); F.telaDirecionar(); kitDaRep("K3"); R.telaRepAcerto(() => "K3"); R.pids = ["p3"];
  const t0 = agora(), nAntes = banco.modulos.nac.conteudo._max;
  acoes.pedir(R, "K3", "p3", 90); await avancar(40); acoes.pedir(R, "K3", "p3", 90);
  await ate(() => ve.pedidoNaFila(F, "p3"), 8000); await avancar(2000);
  t("[regressão] dois toques em pedir: um pedido só na fila e uma linha só no acerto", (F.s.dp.pix || []).filter((x) => x.pid === "p3").length === 1 && pagBanco("lf_LFR_PK3").linhas.length === 1, { fila: (F.s.dp.pix || []).filter((x) => x.pid === "p3").length, linhas: pagBanco("lf_LFR_PK3").linhas.length });
  t("[regressão] dois toques em pedir: no máximo 2 envios e UM número de acerto gasto", pedidosDe(R, t0, "PUT").length <= 2 && banco.modulos.nac.conteudo._max === nAntes + 1, { envios: pedidosDe(R, t0, "PUT").length, numeros: banco.modulos.nac.conteudo._max - nAntes });
  const t1 = agora();
  acoes.direcionar(F, "p3", 90, "Financeiro Um"); await avancar(45); acoes.direcionar(F, "p3", 90, "Financeiro Um");
  await ate(() => ve.contaNaRep(R, "K3", "p3"), 8000); await avancar(3000);
  const e = estadoPagRep(R.s.lancFin, "K3", "p3");
  t("dois cliques em direcionar: a representante recebe UMA conta e o banco fica igual à tela do Financeiro", !!e && e.partes.length === 1 && JSON.stringify(pagBanco("dp_rp3").divisoes) === JSON.stringify(F.pag("dp_rp3").divisoes) && pagBanco("dp_rp3").status === "direcionado", e && e.partes);
  t("dois cliques em direcionar: no máximo 2 envios e nenhum aviso de erro", pedidosDe(F, t1, "PUT").length <= 2 && !F.avisos.some((a) => /não foi|erro|recus/i.test(a.txt)), { envios: pedidosDe(F, t1, "PUT").length, avisos: F.avisos.map((a) => a.txt) });
  t("nada pendente no fim", F.estado("pag").pendente === false && R.estado("pag").pendente === false, { F: F.estado("pag").pendente, R: R.estado("pag").pendente });
  await fechar(R, F);
});

cenario(4, "envio pendurado: é cortado, repetido e não trava os envios seguintes", async () => {
  const R = await abrirRep(), F = await abrirFin(); await avancar(3000); F.telaDirecionar(); kitDaRep("K4"); kitDaRep("K4b"); R.telaRepAcerto(() => R.kitAtual); R.kitAtual = "K4"; R.pids = ["p4"];
  let pendurar = 1; R.amb.rede.regra = (p) => (pendurar > 0 && p.metodo === "PUT" ? (pendurar--, { pendura: "antes" }) : null);
  const t0 = agora(); acoes.pedir(R, "K4", "p4", 70); await avancar(5000);
  t("enquanto o envio não responde, a tela diz que há mudança sem confirmação do servidor", R.estado("pag").pendente === true, R.estado("pag"));
  const chegou = await ate(() => ve.pedidoNaFila(F, "p4"), 55000);
  t("o envio pendurado é cortado e repetido: o pedido chega ao Financeiro (até 60 s)", chegou, chegou ? Math.round(agora() - t0) + " ms" : "não chegou em 60 s");
  R.kitAtual = "K4b"; R.pids = ["p4b"]; R.desenhar(); acoes.pedir(R, "K4b", "p4b", 75);
  const chegou2 = await ate(() => ve.pedidoNaFila(F, "p4b"), 8000);
  t("o pedido seguinte do mesmo aparelho sai normalmente", chegou2);
  t("cada pedido está uma vez só no banco", !!pagBanco("dp_rp4") && pagBanco("lf_LFR_PK4").linhas.length === 1);
  await fechar(R, F);
});

cenario(5, "falha depois de gravar (a resposta do envio se perde)", async () => {
  const R = await abrirRep(), F = await abrirFin(); await avancar(3000); F.telaDirecionar(); kitDaRep("K5"); R.telaRepAcerto(() => "K5"); R.pids = ["p5"];
  let perder = 1; R.amb.rede.regra = (p) => (perder > 0 && p.metodo === "PUT" ? (perder--, { perdeResposta: true }) : null);
  const t0 = agora(); acoes.pedir(R, "K5", "p5", 55);
  const chegou = await ate(() => ve.pedidoNaFila(F, "p5"), 8000); await avancar(20000);
  const gravacoes = commits("pag", t0).filter((c) => c.chaves.indexOf("dp_rp5") >= 0).length;
  t("[regressão] o pedido chegou ao Financeiro mesmo com a resposta perdida", chegou);
  t("[regressão] sem duplicar: uma gravação do pedido, uma linha no acerto, um pedido na fila", gravacoes === 1 && pagBanco("lf_LFR_PK5").linhas.length === 1 && (F.s.dp.pix || []).filter((x) => x.pid === "p5").length === 1, { gravacoes, linhas: pagBanco("lf_LFR_PK5").linhas.length });
  t("a tela confere com o servidor e deixa de marcar pendência (até 20 s)", R.estado("pag").pendente === false && !R.estado("pag").tentativas, R.estado("pag"));
  t("o número do acerto carimbado pelo servidor chegou ao aparelho", !!(R.pag("lf_LFR_PK5") || {}).numeroAcerto, (R.pag("lf_LFR_PK5") || {}).numeroAcerto);
  await fechar(R, F);
});

cenario(6, "aba escondida e retorno", async () => {
  const R = await abrirRep(), F = await abrirFin(); await avancar(3000); F.telaDirecionar(); kitDaRep("K6"); R.telaRepAcerto(() => "K6"); R.pids = ["p6"];
  await avancar(40000);
  F.esconder(); await avancar(3000); const tEsc = agora();
  acoes.pedir(R, "K6", "p6", 66); await avancar(60000);
  t("aba escondida: nenhuma leitura de pagamentos sai do aparelho", pedidosDe(F, tEsc, "GET").length === 0, pedidosDe(F, tEsc, "GET").length + " leituras");
  // ao voltar, a sincronização relê TODOS os módulos num lote; aqui o lote é lento (4 s), como no sistema de verdade
  F.amb.rede.regra = (p) => (p.metodo === "GET" && (p.caminho.match(/,/g) || []).length >= 2 ? { atrasoVolta: 4000 } : null);
  const t0 = agora(); F.mostrar();
  const viu = await ate(() => ve.pedidoNaFila(F, "p6"), 10000);
  t("ao voltar para a aba, o pedido aparece em até 1,5 s mesmo com a releitura geral demorando 4 s", viu && agora() - t0 <= 1500, viu ? Math.round(agora() - t0) + " ms" : "não apareceu em 10 s");
  await avancar(6000); F.amb.rede.regra = null;
  R.esconder(); await avancar(35000); acoes.direcionar(F, "p6", 66, "Financeiro Um"); await avancar(10000);
  const t1 = agora(); R.mostrar(); const viu2 = await ate(() => ve.contaNaRep(R, "K6", "p6"), 10000);
  t("[regressão] a representante volta para o aparelho e vê a conta em até 1,5 s", viu2 && agora() - t1 <= 1500, viu2 ? Math.round(agora() - t1) + " ms" : "não apareceu");
  await fechar(R, F);
});

cenario(7, "campo em foco e janela aberta: a alteração em andamento não se perde", async () => {
  const R = await abrirRep(), F = await abrirFin(), D = await abrirDir(); await avancar(3000); F.telaDirecionar(); kitDaRep("K7"); R.telaRepAcerto(() => "K7"); R.pids = ["p7"];
  // a pessoa está digitando num campo, com uma janela aberta: a fila continua chegando e os outros pedidos na tela não são recriados
  F.dentro(() => { F.amb.document.activeElement = { tagName: "INPUT", type: "text", closest: () => ({}) }; F.amb.document.querySelector = (q) => (q === "[role=dialog]" ? {} : null); });
  const outro = (F.s.lancFin || []).find((x) => x.id === "LFT8");
  const t0 = agora(); acoes.pedir(R, "K7", "p7", 77);
  const viu = await ate(() => ve.pedidoNaFila(F, "p7"), 5000);
  t("com campo em foco e janela aberta, o pedido novo chega em até 2 s", viu && agora() - t0 <= 2000, viu ? Math.round(agora() - t0) + " ms" : "não chegou");
  t("[regressão] o pagamento que não mudou continua o mesmo objeto na tela (campo, cursor e seleção não são recriados)", (F.s.lancFin || []).find((x) => x.id === "LFT8") === outro);
  await fechar(R, F); const G = await abrirFin("financeiro sem relógio"); await avancar(3000);   // sem tela pedindo leitura: o teste escolhe a hora de cada uma
  const servido = (de) => G.amb.pedidos.some((p) => p.t0 >= de && p.metodo === "GET" && ehPag(p) && p.tServidorFim != null);
  // (a) alteração em ENVIO: a leitura passa pelo servidor antes do envio e volta no meio dele, com o valor antigo da mesma chave
  anotar(D, "LFT7", "a"); await ate(() => pagBanco("lf_LFT7").nota === "a", 5000); lerPag(G); await ate(() => nota(G, "LFT7") === "a", 5000); await avancar(2500);
  anotar(D, "LFT7", "b"); await ate(() => pagBanco("lf_LFT7").nota === "b", 5000); await avancar(500);    // este aparelho ainda não leu "b"
  let seg = true; G.amb.rede.regra = (p) => { if (p.metodo === "PUT") return { atrasoIda: 1500 }; if (seg && p.metodo === "GET" && ehPag(p)) { seg = false; return { atrasoVolta: 700 }; } return null; };
  const vistos = []; G.aoDesenhar.push(() => vistos.push(nota(G, "LFT7")));
  let t1 = agora(); lerPag(G); await ate(() => servido(t1), 3000); anotar(G, "LFT7", "c");    // a leitura (traz "b") volta enquanto o envio de "c" está a caminho
  await avancar(12000);
  t("alteração em envio: o que a pessoa escreveu (\"c\") não é trocado na tela pela leitura que volta no meio", vistos.indexOf("b") < 0, vistos.filter((x, i) => i === 0 || x !== vistos[i - 1]));
  t("alteração em envio: no fim vale \"c\" na tela e no banco (a tela não regrava o valor lido por cima do próprio envio)", nota(G, "LFT7") === "c" && pagBanco("lf_LFT7").nota === "c", { tela: nota(G, "LFT7"), banco: pagBanco("lf_LFT7").nota });
  // (b) alteração que AINDA NÃO SAIU: a leitura chega antes do envio com a mudança de outra pessoa na mesma chave. Vale o servidor, e a pessoa tem de ser avisada (nunca some em silêncio)
  G.amb.rede.regra = null; await avancar(3000); lerPag(G); await avancar(2500);
  anotar(D, "LFT7", "d"); await ate(() => pagBanco("lf_LFT7").nota === "d", 5000); await avancar(300);
  anotar(G, "LFT8", "outro pagamento"); await avancar(450);                                   // um envio há menos de 1 s: a mudança seguinte espera 0,3 s para sair
  seg = true; G.amb.rede.regra = (p) => (seg && p.metodo === "GET" && ehPag(p) ? (seg = false, { atrasoVolta: 120 }) : null);
  const avisosAntes = G.avisos.length; t1 = agora(); lerPag(G); await ate(() => servido(t1), 3000); anotar(G, "LFT7", "e");   // "e" foi escrito sobre "c", sem ver o "d" da outra pessoa
  await avancar(8000);
  const avisou = G.avisos.slice(avisosAntes).some((a) => /mudou no servidor|Outra pessoa alterou/i.test(a.txt));
  t("alteração ainda não enviada × mudança de outra pessoa: a tela e o banco terminam iguais", nota(G, "LFT7") === pagBanco("lf_LFT7").nota, { tela: nota(G, "LFT7"), banco: pagBanco("lf_LFT7").nota });
  t("alteração ainda não enviada × mudança de outra pessoa: a alteração não some em silêncio (ou ela vale, ou a pessoa é avisada)", nota(G, "LFT7") === "e" || avisou, { tela: nota(G, "LFT7"), avisos: G.avisos.slice(avisosAntes).map((a) => a.txt) });
  await fechar(G);
  await fechar(R, F, D);
});

cenario(8, "erros do servidor e leitura pendurada: recuperação limitada, sem laço", async () => {
  const R = await abrirRep(), F = await abrirFin(), D = await abrirDir(); await avancar(3000); F.telaDirecionar(); await avancar(5000);
  // 5xx nas leituras por 20 s
  let modo = "500"; F.amb.rede.regra = (p) => (modo === "500" && p.metodo === "GET" ? { status: 503 } : modo === "429" && p.metodo === "GET" ? (modo = "", { status: 429, esperar: 5 }) : null);
  let t0 = agora(); await avancar(20000);
  const n5 = pedidosDe(F, t0, "GET", ehPag).length, n5t = pedidosDe(F, t0, "GET").length;
  t("servidor com erro 503 por 20 s: no máximo 7 leituras de pagamentos (espera que dobra) e 10 no total, sem laço", n5 >= 2 && n5 <= 7 && n5t <= 10, n5 + " de pagamentos, " + n5t + " no total");
  modo = ""; anotar(D, "LFT8", "x"); t0 = agora();
  const voltou = await ate(() => nota(F, "LFT8") === "x", 25000);
  t("o servidor volta: a mudança aparece sozinha em até 20 s", voltou && agora() - t0 <= 20000, voltou ? Math.round(agora() - t0) + " ms" : "não apareceu");
  await avancar(5000);
  // 429 com Retry-After
  modo = "429"; await ate(() => modo === "", 5000); t0 = agora(); await avancar(2000); F.sinal("focus"); await avancar(2500);
  // (a pessoa clicou na janela no meio da espera: a espera pedida pelo servidor continua valendo)
  t("erro 429 com pedido de espera de 5 s: nenhuma leitura antes da hora, nem com a janela ganhando foco", pedidosDe(F, t0 + 1, "GET").length === 0, pedidosDe(F, t0 + 1, "GET").length + " leituras em 4,5 s");
  await avancar(8000);
  // leitura pendurada
  let pend = 1; F.amb.rede.regra = (p) => (pend > 0 && p.metodo === "GET" && ehPag(p) ? (pend--, { pendura: true }) : null);
  await ate(() => pend === 0, 5000); anotar(D, "LFT8", "y"); t0 = agora();
  const viu = await ate(() => nota(F, "LFT8") === "y", 40000);
  t("leitura pendurada: é cortada e refeita; a mudança aparece em até 12 s", viu && agora() - t0 <= 12000, viu ? Math.round(agora() - t0) + " ms" : "não apareceu em 40 s");
  // envio com 409 e 5xx: repetido com limite, até passar
  kitDaRep("K8"); R.telaRepAcerto(() => "K8"); R.pids = ["p8"];
  let errosPut = [409, 503, 503]; R.amb.rede.regra = (p) => (p.metodo === "PUT" && errosPut.length ? { status: errosPut.shift() } : null);
  t0 = agora(); acoes.pedir(R, "K8", "p8", 88);
  const passou = await ate(() => !!pagBanco("dp_rp8"), 40000); await avancar(4000);
  t("envio recusado por 409 e 503 (3 vezes): repetido sozinho até gravar, sem duplicar", passou && pagBanco("lf_LFR_PK8").linhas.length === 1, passou ? Math.round(agora() - t0) + " ms" : "não gravou em 40 s");
  t("as repetições do envio são limitadas (no máximo 5 envios)", pedidosDe(R, t0, "PUT").length <= 5, pedidosDe(R, t0, "PUT").length + " envios");
  // 403 definitivo: não repete sozinho
  kitDaRep("K8b"); R.kitAtual = "K8b"; R.pids = ["p8b"]; R.telaRepAcerto(() => "K8b");
  R.amb.rede.regra = (p) => (p.metodo === "PUT" ? { status: 403 } : null);
  t0 = agora(); acoes.pedir(R, "K8b", "p8b", 89); await avancar(30000);
  t("[regressão] envio recusado com 403: um envio só em 30 s (não insiste)", pedidosDe(R, t0, "PUT").length === 1, pedidosDe(R, t0, "PUT").length + " envios");
  t("a recusa definitiva fica registrada para a tela mostrar", !!(R.estado("pag").erroEnvio && R.estado("pag").erroEnvio.perm), R.estado("pag").erroEnvio);
  // 401: sessão inválida. O aparelho sai do login e para de perguntar
  F.amb.rede.regra = (p) => ({ status: 401 }); F.amb.sessaoInvalida = true; let saiu = false; F.dentro(() => F.amb.window.addEventListener("sorelly-saiu", () => { saiu = true; F.desenhar(); }));
  await avancar(6000); t0 = agora(); await avancar(30000);
  t("erro 401 (sessão vencida): o aparelho sai do login", saiu && !F.amb.guarda.sorelly_token);
  t("depois de sair, o aparelho para de perguntar (no máximo 2 requisições em 30 s)", pedidosDe(F, t0).length <= 2, pedidosDe(F, t0).length + " requisições");
  await fechar(R, F, D);
});

cenario(9, "gravação recusada por uma trava do servidor: a tela aplica o que voltou e não reenvia em laço", async () => {
  const R = await abrirRep(), F = await abrirFin(); await avancar(3000); F.telaDirecionar(); kitDaRep("K9"); kitDaRep("K9b"); R.telaRepAcerto(() => R.kitAtual); R.kitAtual = "K9"; R.pids = ["p9"];
  acoes.pedir(R, "K9", "p9", 99); await ate(() => ve.pedidoNaFila(F, "p9"), 8000);
  R.kitAtual = "K9b"; R.pids = ["p9b"]; R.desenhar(); acoes.pedir(R, "K9b", "p9b", 98); await ate(() => ve.pedidoNaFila(F, "p9b"), 8000); await avancar(3000);
  // o cadastro mudou no servidor depois de a tela carregar: a conta perdeu a chave Pix (a tela ainda mostra a conta como disponível)
  const pxAntes = copia(banco.modulos.px.conteudo); banco.modulos.px.conteudo = { contas: [] };
  const t0 = agora(), avisosAntes = F.avisos.length;
  acoes.direcionar(F, "p9", 99, "Financeiro Um"); await avancar(60); acoes.direcionar(F, "p9b", 98, "Financeiro Um");   // a segunda ação recria os pedidos na memória da tela
  await avancar(6000);
  t("[regressão] o servidor recusou e o pedido NÃO ficou direcionado no banco", pagBanco("dp_rp9").status === "fila" && pagBanco("dp_rp9b").status === "fila", { p9: pagBanco("dp_rp9").status, p9b: pagBanco("dp_rp9b").status });
  t("[regressão] a tela do Financeiro volta a mostrar os dois pedidos na fila (o que o servidor devolveu entra na tela)", F.pag("dp_rp9").status === "fila" && F.pag("dp_rp9b").status === "fila", { p9: F.pag("dp_rp9").status, p9b: F.pag("dp_rp9b").status });
  anotar(F, "LFT8", "outra coisa"); await avancar(3000); anotar(F, "LFT8", "mais uma"); await avancar(8000);
  const recusas = F.avisos.slice(avisosAntes).filter((a) => /Conta indisponível|não foi direcionado|NÃO foi/i.test(a.txt)).length, enviosDp = pedidosDe(F, t0, "PUT", (p) => /dp_rp9/.test(p.corpo || "")).length;
  t("[regressão] a recusa não se repete: no máximo 2 envios desses pedidos e 2 avisos (um por pedido)", enviosDp <= 2 && recusas <= 2, { envios: enviosDp, avisos: recusas });
  // 20/12/2026 (integridade): a linha do lançamento que veio NA MESMA gravação do pedido recusado volta sem a conta (src/server/devolver-lf-recusado.js, chamada em estado-modulo.js).
  // Antes era só uma observação: o pedido voltava para a fila e a linha do acerto ficava com a conta recusada, que a representante via.
  const eR = estadoPagRep(R.s.lancFin, "K9", "p9"), eRb = estadoPagRep(R.s.lancFin, "K9b", "p9b"), eB = estadoPagRep([pagBanco("lf_LFR_PK9")], "K9", "p9"), eBb = estadoPagRep([pagBanco("lf_LFR_PK9b")], "K9b", "p9b"), eF = estadoPagRep([F.pag("lf_LFR_PK9")], "K9", "p9"), eFb = estadoPagRep([F.pag("lf_LFR_PK9b")], "K9b", "p9b");
  t("depois da recusa, o lançamento gravado NÃO fica com a conta recusada (os dois pedidos seguem sem conta no banco)", !!eB && eB.aguardando && !!eBb && eBb.aguardando, { p9: eB, p9b: eBb });
  t("depois da recusa, a representante NÃO vê a conta que o servidor recusou: continua esperando a conta", !!eR && eR.aguardando && !!eRb && eRb.aguardando, { p9: eR, p9b: eRb });
  t("depois da recusa, a tela do Financeiro também recebe o lançamento sem a conta recusada", !!eF && eF.aguardando && !!eFb && eFb.aguardando, { p9: eF, p9b: eFb });
  banco.modulos.px.conteudo = pxAntes;
  await fechar(R, F);
});

cenario(10, "troca de login no mesmo aparelho: não mostra nem envia dado de outra conta", async () => {
  const R = await abrirRep("representante AA"), X = await abrirFin("aparelho compartilhado"); await avancar(3000); kitDaRep("K10"); kitDaRep("K10b", "BB"); R.telaRepAcerto(() => "K10"); R.pids = ["p10"];
  acoes.pedir(R, "K10", "p10", 110); X.telaDirecionar(); await ate(() => ve.pedidoNaFila(X, "p10"), 8000); await avancar(2000);
  t("o Financeiro vê o pedido da representante AA (controle)", ve.pedidoNaFila(X, "p10"));
  // uma leitura do login do Financeiro ainda está voltando quando o login troca
  let seg = true; X.amb.rede.regra = (p) => (seg && p.metodo === "GET" && ehPag(p) ? (seg = false, { atrasoVolta: 2500 }) : null);
  kitDaRep("K10c"); const R2 = await abrirRep("representante AA 2"); await avancar(2500); R2.telaRepAcerto(() => "K10c"); R2.pids = ["p10c"]; acoes.pedir(R2, "K10c", "p10c", 111); await ate(() => !!pagBanco("dp_rp10c"), 5000);
  seg = true; lerPag(X); await avancar(300);
  const t0 = agora(); X.trocarLogin(null); await avancar(200); X.trocarLogin(contaRepB); await avancar(8000);
  const chavesX = Object.keys(X.pag()), alheias = chavesX.filter((k) => /K10$|rp10$|K10c|rp10c|LFT/.test(k));
  t("a outra conta (representante BB) não vê pagamento da representante AA nem do Financeiro", alheias.length === 0, alheias);
  t("[regressão] a resposta que estava voltando para o login anterior não entra na tela da conta nova", !X.pag("dp_rp10c") && !X.pag("lf_LFR_PK10c"));
  const enviosX = pedidosDe(X, t0, "PUT");
  t("[regressão] a conta nova não envia nada que era da conta anterior", enviosX.length === 0, enviosX.map((p) => (p.corpo || "").slice(0, 120)));
  t("os pagamentos da representante AA continuam inteiros no banco", !!pagBanco("dp_rp10") && !pagBanco("dp_rp10")._apagado && !!pagBanco("lf_LFR_PK10"));
  // a conta nova funciona: o pedido dela sobe e ela recebe a conta
  X.telaRepAcerto(() => "K10b"); X.pids = ["p10b"]; X.d({ type: "REP_PAG", op: "pedir", kitId: "K10b", rev: "Revendedora K10b", rep: "Rep Outra", pid: "p10b", forma: "pix", valor: 45, parcelas: 1, ctx: { aPagar: 45 } });
  const subiu = await ate(() => !!pagBanco("dp_rp10b"), 8000);
  t("a conta nova trabalha normalmente (o pedido dela chega ao banco)", subiu && pagBanco("dp_rp10b").repOrigem !== undefined);
  await fechar(R, R2, X);
});

cenario(11, "ambiente de simulação (porta 3110): o envio diz gravado sem gravar e a tela continua recebendo", async () => {
  const F = await abrirFin(), D = await abrirDir(); await avancar(3000); F.telaDirecionar(); await avancar(3000);
  F.amb.rede.regra = (p) => (p.metodo === "PUT" ? { resposta: { ok: true, versao: banco.modulos.pag.versao + 1 } } : null);   // simulação: responde versão + 1 e não grava
  anotar(F, "LFT11", "só na simulação"); await avancar(4000);
  const t0 = agora(), n0 = F.amb.pedidos.length; anotar(D, "LFT12", "gravado de verdade");
  const viu = await ate(() => nota(F, "LFT12") === "gravado de verdade", 15000);
  t("depois de um envio simulado, a mudança de outra pessoa ainda aparece (até 3 s)", viu && agora() - t0 <= 3000, viu ? Math.round(agora() - t0) + " ms" : "não apareceu em 15 s");
  await avancar(20000);
  const kb = F.amb.pedidos.slice(n0).reduce((s, p) => s + p.desce, 0) / 1024, leituras = F.amb.pedidos.slice(n0).filter((p) => p.metodo === "GET").length;
  t("[regressão] a tela não fica baixando o módulo inteiro a cada leitura (média abaixo de 1 KB por leitura)", leituras > 0 && kb / leituras < 1, (kb / leituras).toFixed(2) + " KB por leitura em " + leituras + " leituras");
  await fechar(F, D);
});

cenario(12, "uma leitura de pagamentos por vez; a resposta do envio nunca regride a versão", async () => {
  const R = await abrirRep(), F = await abrirFin(), D = await abrirDir(); await avancar(3000); F.telaDirecionar(); D.telaDirecionar(); kitDaRep("K12"); R.telaRepAcerto(() => "K12"); R.pids = ["p12"];
  F.amb.rede.regra = (p) => (p.metodo === "GET" ? { atrasoVolta: 700 } : null);   // leitura lenta: os relógios tentam ler por cima
  const t0 = agora(); acoes.pedir(R, "K12", "p12", 12); await ate(() => ve.pedidoNaFila(F, "p12"), 8000);
  acoes.direcionar(D, "p12", 12, "Direção"); await ate(() => ve.direcionado(F, "p12"), 8000); await avancar(15000);
  const gs = pedidosDe(F, t0, "GET", ehPag).filter((p) => p.tFim != null), juntas = gs.filter((a, i) => gs.some((b, j) => j > i && b.t0 < a.tFim - 1 && a.t0 < b.tFim - 1)).length;
  t("[regressão] nunca há duas leituras de pagamentos ao mesmo tempo no mesmo aparelho", juntas === 0, juntas + " sobrepostas em " + gs.length);
  const vs = pedidosDe(F, t0, "GET", ehPag).map((p) => Number((p.caminho.match(/pag\.(\d+)/) || [])[1])).filter((v) => !isNaN(v)), regrediu = vs.some((v, i) => i > 0 && v < vs[i - 1]);
  t("[regressão] a versão que o aparelho pergunta nunca anda para trás", !regrediu, vs.slice(-12));
  await fechar(R, F, D);
});

// 13 (rodada DIRECIONAR, pedido H 5.3): o comprovante que a representante acabou de anexar e que AINDA NÃO SAIU do aparelho não pode ser trocado pela leitura que traz a conta do Financeiro no mesmo pagamento.
// Antes: valia a cópia do servidor inteira, o anexo saía da tela dela (com aviso de conflito) e nunca chegava ao Financeiro, que seguia esperando o comprovante.
cenario(13, "comprovante anexado e ainda não enviado × conta do Financeiro que chega no mesmo pagamento", async () => {
  const R = await abrirRep(), F = await abrirFin(); await avancar(3000); F.telaDirecionar(); ["K13", "K13b", "K13c", "K13d"].forEach((k) => kitDaRep(k));
  const parteBanco = (kit) => { const lf = pagBanco("lf_LFR_P" + kit); return (lf && lf.linhas && lf.linhas[0] && (lf.linhas[0].partes || [])[0]) || {}; };
  const parteTela = (T, kit) => { const lf = T.pag("lf_LFR_P" + kit); return (lf && lf.linhas && lf.linhas[0] && (lf.linhas[0].partes || [])[0]) || {}; };
  const conflitoDe = (T, de) => T.avisos.slice(de).filter((a) => /mudou no servidor/i.test(a.txt)).map((a) => a.txt);
  // (a) sinal fraco: o envio do comprovante falha, o Financeiro direciona, e a repetição do envio LÊ o servidor antes de mandar de novo
  acoes.pedir(R, "K13", "p13", 130); await ate(() => ve.pedidoNaFila(F, "p13"), 8000); await avancar(2500);
  let semRede = true; R.amb.rede.regra = () => (semRede ? { erro: "rede" } : null);
  acoes.comprovante(R, "K13", "p13"); await avancar(1500);
  t("(a) controle: sem internet o comprovante está só no aparelho dela", !!parteTela(R, "K13").comprovante && !parteBanco("K13").comprovante);
  acoes.direcionar(F, "p13", 130); await ate(() => !!parteBanco("K13").descricao, 8000);
  t("(a) controle: o Financeiro direcionou e o banco tem a conta, ainda sem comprovante", !!parteBanco("K13").descricao && !parteBanco("K13").comprovante, parteBanco("K13"));
  let av0 = R.avisos.length; semRede = false; R.sinal("online"); await ate(() => !!parteBanco("K13").comprovante, 12000); await avancar(4000);
  t("(a) a conta do Financeiro chega à tela dela", ve.contaNaRep(R, "K13", "p13"));
  t("(a) o comprovante que ela anexou continua na tela dela", !!parteTela(R, "K13").comprovante && parteTela(R, "K13").comprovante.nome === "comp-p13.jpg", parteTela(R, "K13"));
  t("(a) o comprovante chega ao banco, na parte que tem a conta do Financeiro", !!parteBanco("K13").comprovante && parteBanco("K13").comprovante.nome === "comp-p13.jpg" && !!parteBanco("K13").descricao, parteBanco("K13"));
  t("(a) o Financeiro vê o comprovante sem atualizar a tela", ve.comprovante(F, "K13"));
  t("(a) o pedido continua um só e direcionado (nenhum pagamento novo)", pagBanco("dp_rp13").status === "direcionado" && Object.keys(banco.modulos.pag.conteudo).filter((k) => /rp13$/.test(k)).length === 1 && pagBanco("lf_LFR_PK13").linhas.length === 1, pagBanco("dp_rp13").status);
  t("(a) o pedido do Direcionar ganhou o nome do comprovante", !!(pagBanco("dp_rp13").comprovante && pagBanco("dp_rp13").comprovante.nome === "comp-p13.jpg"), pagBanco("dp_rp13").comprovante);
  t("(a) ela não recebe aviso de conflito (nada do que ela fez se perdeu)", conflitoDe(R, av0).length === 0, conflitoDe(R, av0));
  t("(a) nada fica pendente de envio", R.estado("pag").pendente === false, R.estado("pag"));
  // (b) a leitura com a conta volta entre o toque em "anexar" e a saída do envio (0,3 s)
  acoes.pedir(R, "K13b", "p13b", 131); await ate(() => ve.pedidoNaFila(F, "p13b"), 8000); await avancar(2500);
  F.amb.rede.regra = (p) => (p.metodo === "PUT" ? { atrasoIda: 400 } : null);
  acoes.direcionar(F, "p13b", 131); acoes.pedir(R, "K13c", "p13c", 5);            // um envio dela há menos de 1 s: o seguinte espera 0,3 s para sair
  await ate(() => !!parteBanco("K13b").descricao, 5000); F.amb.rede.regra = null;
  t("(b) controle: a tela dela ainda não leu a conta", !ve.contaNaRep(R, "K13b", "p13b"));
  let seg = true; R.amb.rede.regra = (p) => (seg && p.metodo === "GET" && ehPag(p) ? (seg = false, { atrasoVolta: 60 }) : null);
  av0 = R.avisos.length; const t1 = agora(); lerPag(R); await ate(() => R.amb.pedidos.some((p) => p.t0 >= t1 && p.metodo === "GET" && ehPag(p) && p.tServidorFim != null), 3000);
  const tAnexo = agora(); acoes.comprovante(R, "K13b", "p13b");
  await ate(() => ve.contaNaRep(R, "K13b", "p13b"), 3000);
  const leitura = R.amb.pedidos.filter((p) => p.t0 >= t1 && p.metodo === "GET" && ehPag(p))[0], envio = pedidosDe(R, tAnexo, "PUT")[0];
  t("(b) controle: a leitura com a conta voltou antes de o envio do comprovante sair", !!leitura && leitura.tFim != null && (!envio || envio.t0 >= leitura.tFim), { leitura: leitura && leitura.tFim, envio: envio && envio.t0 });
  await ate(() => !!parteBanco("K13b").comprovante, 8000); await avancar(4000);
  t("(b) o comprovante continua na tela dela, agora junto da conta", !!parteTela(R, "K13b").comprovante && !!parteTela(R, "K13b").descricao, parteTela(R, "K13b"));
  t("(b) o comprovante chega ao banco, na parte que tem a conta", !!parteBanco("K13b").comprovante && parteBanco("K13b").comprovante.nome === "comp-p13b.jpg" && !!parteBanco("K13b").descricao, parteBanco("K13b"));
  t("(b) ela não recebe aviso de conflito", conflitoDe(R, av0).length === 0, conflitoDe(R, av0));
  // (c) o que NÃO pode mudar: se o Financeiro já CONFIRMOU o pagamento, o arquivo novo não entra (vale o servidor) e ela é avisada
  const D = await abrirDir(); await avancar(3000);
  acoes.pedir(R, "K13d", "p13d", 132); await ate(() => ve.pedidoNaFila(F, "p13d"), 8000); acoes.comprovante(R, "K13d", "p13d", "primeiro"); await ate(() => !!parteBanco("K13d").comprovante, 8000);
  acoes.direcionar(F, "p13d", 132); await ate(() => ve.contaNaRep(R, "K13d", "p13d") || !!parteBanco("K13d").descricao, 8000); lerPag(R); await avancar(2500); lerPag(D); await avancar(2500);
  semRede = true; R.amb.rede.regra = () => (semRede ? { erro: "rede" } : null);
  acoes.comprovante(R, "K13d", "p13d", "segundo"); await avancar(1200);                                  // troca do arquivo, ainda só no aparelho
  acoes.confirmar(D, "K13d", "Direção"); await ate(() => parteBanco("K13d").ok === true, 8000);
  av0 = R.avisos.length; semRede = false; R.sinal("online"); await avancar(10000);
  t("(c) [regressão] pagamento já confirmado: o arquivo do banco não é trocado", parteBanco("K13d").ok === true && parteBanco("K13d").comprovante.nome === "comp-primeiro.jpg", parteBanco("K13d"));
  t("(c) [regressão] a tela dela fica igual ao banco (confirmado, com o arquivo que o Financeiro conferiu)", parteTela(R, "K13d").ok === true && parteTela(R, "K13d").comprovante.nome === "comp-primeiro.jpg", parteTela(R, "K13d"));
  t("(c) [regressão] ela é avisada de que a troca não entrou", R.avisos.slice(av0).length > 0, R.avisos.slice(av0).map((a) => a.txt));
  await fechar(R, F, D);
});

// 14 (rodada DIRECIONAR, pedido H 5.4): o comprovante que está no formulário do acerto e não está no lançamento é reenviado quando acontece (não só no Finalizar, e também antes de a conta chegar).
// REENVIO=antigo roda a tela de antes (sem o reenvio automático): os mesmos testes falham.
cenario(14, "comprovante que ficou só no formulário do acerto é reenviado sozinho, sem novo pagamento", async () => {
  const R = await abrirRep(), F = await abrirFin(); await avancar(3000); F.telaDirecionar(); ["K14", "K14b", "K14c"].forEach((k) => kitDaRep(k));
  const parteBanco = (kit) => { const lf = pagBanco("lf_LFR_P" + kit); return (lf && lf.linhas && lf.linhas[0] && (lf.linhas[0].partes || [])[0]) || {}; };
  const anexo = (n) => ({ nome: "comp-" + n + ".jpg", dados: "https://teste.invalid/comp-" + n + ".jpg" });
  const sucesso = (T, de) => T.avisos.slice(de).filter((a) => /Comprovante enviado ao financeiro/i.test(a.txt)).length;
  // (a) ela anexou sem sinal e fechou o admin das representantes: o arquivo ficou só no formulário (rascunho). Ao abrir de novo, com a conta ainda por chegar, a tela reenvia
  acoes.pedir(R, "K14", "p14", 140); acoes.pedir(R, "K14b", "p14b", 141); acoes.pedir(R, "K14c", "p14c", 142); await ate(() => ve.pedidoNaFila(F, "p14") && ve.pedidoNaFila(F, "p14b") && ve.pedidoNaFila(F, "p14c"), 8000); await avancar(2500);
  R.amb.rede.regra = () => ({ erro: "rede" }); acoes.comprovante(R, "K14", "p14"); acoes.comprovante(R, "K14b", "p14b"); acoes.comprovante(R, "K14c", "p14c"); await avancar(1000); await fechar(R);
  t("(a) controle: o banco não recebeu nenhum dos comprovantes", !parteBanco("K14").comprovante && !parteBanco("K14b").comprovante && !parteBanco("K14c").comprovante);
  const R2 = await abrirRep("representante de novo"); await avancar(3000);
  t("(a) controle: a tela reaberta tem o pagamento sem o comprovante e sem a conta", estadoPagRep(R2.s.lancFin, "K14", "p14").aguardando === true && estadoPagRep(R2.s.lancFin, "K14", "p14").comp === false);
  let av0 = R2.avisos.length; const dp0 = Object.keys(banco.modulos.pag.conteudo).filter((k) => k.startsWith("dp_")).length;
  R2.telaRepAcerto(() => "K14"); R2.pids = ["p14"]; R2.telaRepReenvio("K14", () => [{ pid: "p14", valor: 140, anexo: anexo("p14") }]);
  const chegou = await ate(() => !!parteBanco("K14").comprovante, 8000);
  t("(a) com a conta ainda por chegar, o comprovante do formulário chega ao banco sozinho", chegou && parteBanco("K14").comprovante.nome === "comp-p14.jpg", parteBanco("K14"));
  t("(a) o Financeiro vê o comprovante sem atualizar a tela", await ate(() => ve.comprovante(F, "K14"), 5000));
  t("(a) a tela dela mostra \"Comprovante enviado ao financeiro\"", sucesso(R2, av0) >= 1, R2.avisos.slice(av0).map((a) => a.txt));
  t("(a) nenhum pedido novo foi criado e o valor do pagamento não mudou", Object.keys(banco.modulos.pag.conteudo).filter((k) => k.startsWith("dp_")).length === dp0 && pagBanco("lf_LFR_PK14").linhas.length === 1 && pagBanco("lf_LFR_PK14").linhas[0].valor === 140);
  // (b) a conta chega depois de o acerto estar aberto: o reenvio sai na hora (antes só no Finalizar)
  R2.telaRepReenvio("K14b", () => [{ pid: "p14b", valor: 141, anexo: anexo("p14b") }]); await ate(() => !!parteBanco("K14b").comprovante, 8000);
  acoes.direcionar(F, "p14c", 142); await ate(() => !!parteBanco("K14c").descricao, 8000); lerPag(R2); await ate(() => ve.contaNaRep(R2, "K14c", "p14c"), 5000);
  t("(b) controle: a conta chegou à tela dela e o lançamento segue sem o arquivo", ve.contaNaRep(R2, "K14c", "p14c") && !parteBanco("K14c").comprovante);
  av0 = R2.avisos.length; R2.telaRepReenvio("K14c", () => [{ pid: "p14c", valor: 142, anexo: anexo("p14c") }]);
  const chegouC = await ate(() => !!parteBanco("K14c").comprovante, 8000);
  t("(b) com a conta recebida, o comprovante entra na parte que tem a conta, sem tocar em Finalizar", chegouC && parteBanco("K14c").comprovante.nome === "comp-p14c.jpg" && !!parteBanco("K14c").descricao, parteBanco("K14c"));
  t("(b) o pedido continua direcionado e ganha o nome do arquivo", pagBanco("dp_rp14c").status === "direcionado" && !!(pagBanco("dp_rp14c").comprovante && pagBanco("dp_rp14c").comprovante.nome === "comp-p14c.jpg"), pagBanco("dp_rp14c"));
  // (c) sem laço: depois de enviado, a tela não reenvia de novo; pagamento confirmado não é reenviado
  const n0 = (R2.reenvios || []).length, tQuieto = agora(); await avancar(15000);
  t("(c) depois de enviado, a tela não reenvia de novo (nenhum envio em 15 s)", (R2.reenvios || []).length === n0 && pedidosDe(R2, tQuieto, "PUT").length === 0, { reenvios: (R2.reenvios || []).length - n0, envios: pedidosDe(R2, tQuieto, "PUT").length });
  t("(c) um reenvio por pagamento (3 pagamentos, no máximo 3 reenvios)", (R2.reenvios || []).length <= 3, (R2.reenvios || []).map((x) => x.pid));
  await fechar(R2, F);
});

// 15 (rodada DIRECIONAR, pedido 2 do C): OUTRA CONTA na mesma aba. A sincronização já tirava da tela os pagamentos da conta anterior (cenário 10); os OUTROS módulos continuavam na memória.
// Agora a página é recarregada quando a conta muda (a memória começa do zero, em todos os módulos). A mesma conta que sai e entra de novo não recarrega (o que ela ainda não enviou continua).
// O arnês não tem navegador: aqui se confere que o pedido de recarregar acontece (e só quando a conta muda) e que nada é enviado enquanto a página não recarrega.
cenario(15, "outra conta na mesma aba: a página recarrega; a mesma conta de novo, não", async () => {
  const X = await abrirFin("aparelho compartilhado 15"); await avancar(3000); X.telaDirecionar();
  let recargas = 0; X.amb.window.location.reload = () => { recargas++; };
  anotar(X, "LFT8", "antes de sair"); await avancar(4000);
  t("uso normal não recarrega a página (controle)", recargas === 0, recargas);
  X.trocarLogin(null); await avancar(500);
  t("sair não recarrega a página", recargas === 0, recargas);
  X.trocarLogin(await outroToken(contaFin)); await avancar(4000);
  t("a MESMA conta entra de novo (login novo): a página não recarrega", recargas === 0, recargas);
  anotar(X, "LFT8", "depois de voltar"); const gravou = await ate(() => (pagBanco("lf_LFT8") || {}).nota === "depois de voltar", 8000);
  t("a mesma conta continua trabalhando (o que ela muda chega ao banco)", gravou, (pagBanco("lf_LFT8") || {}).nota);
  X.trocarLogin(null); await avancar(300);
  const t0 = agora(); X.trocarLogin(contaRepB); await avancar(50);
  t("OUTRA conta entra na mesma aba: a página é recarregada (uma vez)", recargas === 1, recargas);
  X.mudar((s) => Object.assign({}, s, { lancFin: (s.lancFin || []).concat([{ id: "LFT15", nome: "Sobra da conta anterior", linhas: [] }]) })); await avancar(8000);
  t("enquanto a página não recarrega, nada é enviado com o login novo", pedidosDe(X, t0, "PUT").length === 0 && !pagBanco("lf_LFT15"), pedidosDe(X, t0, "PUT").map((p) => (p.corpo || "").slice(0, 100)));
  t("o pedido de recarregar não se repete", recargas === 1, recargas);
  // outra aba do mesmo navegador trocou o login (o navegador avisa esta aba pelo evento "storage")
  const Y = await abrirFin("segunda aba 15"); await avancar(3000); let recY = 0; Y.amb.window.location.reload = () => { recY++; };
  Y.dentro(() => { Y.amb.guarda.sorelly_token = contaRepB.token; Y.amb.guarda.sorelly_conta = JSON.stringify({ perfil: "", pessoa: "", repCod: "BB" }); Y.amb.window.dispatchEvent({ type: "storage", key: "sorelly_token" }); }); await avancar(50);
  t("o login trocou em OUTRA aba do navegador: esta aba recarrega sem esperar a tela redesenhar", recY === 1, recY);
  const Z = await abrirFin("terceira aba 15"); await avancar(3000); let recZ = 0; Z.amb.window.location.reload = () => { recZ++; };
  const tkZ = await outroToken(contaFin); Z.dentro(() => { Z.amb.guarda.sorelly_token = tkZ.token; Z.amb.window.dispatchEvent({ type: "storage", key: "sorelly_token" }); Z.amb.window.dispatchEvent({ type: "storage", key: "outra_chave" }); }); await avancar(50);
  t("a mesma conta entrou de novo em outra aba: esta aba não recarrega", recZ === 0, recZ);
  await fechar(X, Y, Z);
});

// 16 (rodada DIRECIONAR, suspeita do agente I): a tela ATRASADA da representante (não leu a conta que o Financeiro acabou de direcionar) troca o comprovante e junta outro no mesmo pagamento.
// O lançamento do kit sai inteiro no envio dela: a conta e o direcionamento não podem voltar ao estado antigo (conta vazia) no banco. (Segundo pedido no mesmo kit a tela já recusa: "Esse acerto já tem pedido de pagamento".)
cenario(16, "tela atrasada da representante troca e junta comprovantes: a conta direcionada continua no banco", async () => {
  const R = await abrirRep(), F = await abrirFin(); await avancar(3000); F.telaDirecionar(); kitDaRep("K16");
  const linhaBanco = (i) => { const lf = pagBanco("lf_LFR_PK16"); return (lf && lf.linhas && lf.linhas[i]) || {}; };
  const parte0 = () => (linhaBanco(0).partes || [])[0] || {};
  const extra = (n) => ({ nome: "comp-" + n + ".jpg", dados: "https://teste.invalid/comp-" + n + ".jpg" });
  acoes.pedir(R, "K16", "p16", 160); await ate(() => ve.pedidoNaFila(F, "p16"), 8000); await avancar(2500);
  R.amb.rede.regra = (p) => (p.metodo === "GET" ? { erro: "rede" } : null);     // ela só consegue enviar; não consegue ler: a tela dela fica atrasada
  acoes.direcionar(F, "p16", 160); await ate(() => !!parte0().descricao, 8000); await avancar(1500);
  const contaAntes = parte0().descricao, divAntes = JSON.stringify(pagBanco("dp_rp16").divisoes || []);
  t("controle: o Financeiro direcionou e o banco tem a conta", !!contaAntes && pagBanco("dp_rp16").status === "direcionado", parte0());
  t("controle: a tela dela está atrasada (não leu a conta)", !ve.contaNaRep(R, "K16", "p16"));
  acoes.comprovante(R, "K16", "p16", "um"); await avancar(4000);
  t("(a) o primeiro comprovante chegou e a conta continua", !!parte0().comprovante && parte0().descricao === contaAntes, parte0());
  acoes.comprovante(R, "K16", "p16", "dois"); await avancar(4000);
  t("(b) a troca do arquivo chegou e a conta continua", !!parte0().comprovante && parte0().comprovante.nome === "comp-dois.jpg" && parte0().descricao === contaAntes, parte0());
  R.d({ type: "REP_PAG", op: "comprovante_extra", kitId: "K16", pid: "p16", anexo: extra("tres") }); await avancar(4000);
  t("(c) o comprovante a mais chegou e a conta continua", parte0().descricao === contaAntes && JSON.stringify(linhaBanco(0)).indexOf("comp-tres") >= 0, parte0());
  t("o pedido continua direcionado, com a mesma divisão", pagBanco("dp_rp16").status === "direcionado" && JSON.stringify(pagBanco("dp_rp16").divisoes || []) === divAntes, pagBanco("dp_rp16").divisoes);
  t("nenhuma linha nova de pagamento foi criada", (pagBanco("lf_LFR_PK16").linhas || []).filter((q) => q && q.tipo === "pagamento").length === 1, (pagBanco("lf_LFR_PK16").linhas || []).length);
  R.amb.rede.regra = null; R.sinal("online"); await avancar(4000); lerPag(R); await avancar(3000);
  t("com a rede de volta, a tela dela mostra a conta e o último comprovante", ve.contaNaRep(R, "K16", "p16") && R.estado("pag").pendente === false, R.estado("pag"));
  await fechar(R, F);
});

console.log("TESTES DA SINCRONIZAÇÃO EM TEMPO REAL · versão testada: " + (MODO === "base" ? "ANTERIOR (base)" : "ATUAL (pasta)"));
for (const c of cenarios) {
  if (SO && SO.indexOf(c.n) < 0) continue;
  console.log(c.n + ") " + c.titulo);
  const antes = falha;
  try { await c.fn(); } catch (e) { falha++; falhas.push(c.n + ") erro no cenário"); console.log("  FALHA erro no cenário: " + ((e && e.stack) || e).toString().split("\n").slice(0, 4).join(" | ")); servidor.interceptar = null; }
  if (process.env.VER && falha > antes) console.log("  (cenário " + c.n + " com falha)");
}
if (errosDoRelogio().length) { falha++; console.log("FALHA erros de execução no arnês: " + errosDoRelogio().length); errosDoRelogio().slice(0, 3).forEach((e) => console.log("  " + ((e && e.stack) || e).toString().split("\n").slice(0, 3).join(" | "))); }
if (banco.desconhecidas.size) console.log("consultas que o arnês não conhece (respondidas como vazias): " + [...banco.desconhecidas].join(" || "));
console.log("\n" + ok + " ok, " + falha + " falha" + (falha === 1 ? "" : "s") + (falha ? " · " + falhas.join(" · ") : ""));
process.exit(falha ? 1 : 0);

// Teste do COMPROVANTE DO PIX DIVIDIDO (Lucas, 21/12/2026, acerto 1238). Nomes e valores FICTÍCIOS. Sem banco, nada grava.
// Um pagamento da representante pago em dois Pix: cada lançamento de Negociações recebe o comprovante da SUA parte (antes todos recebiam o da primeira).
// Roda a regra pura (domain/comprovantes-rep.js) e o caminho real da tela (reducer, SYNC_MODULO "pag"). Uso: node scripts/testar-comprovante-pix-dividido.mjs
import path from "node:path";
import { createJiti } from "jiti";
globalThis.localStorage = { getItem(){ return null; }, setItem(){}, removeItem(){} };
globalThis.window = globalThis.window || { localStorage: globalThis.localStorage, addEventListener(){}, removeEventListener(){}, location:{ search:"" } };
const jiti = createJiti(path.join(process.cwd(), "x.js"), { alias: { "@": path.join(process.cwd(), "src") }, interopDefault: true });
const { parteDoLancamento } = await jiti.import("@/apps/montagem/domain/comprovantes-rep");
const { reducer } = await jiti.import("@/apps/montagem/state/reducer");
const { novo } = await jiti.import("@/apps/montagem/state/store");
let ok = 0, falha = 0; const t = (n, c, x) => { if(c) ok++; else { falha++; console.log("  FALHA "+n+(x!==undefined ? " -> "+JSON.stringify(x) : "")); } };
const comp = (n) => ({ nome:n+".jpg", url:"/api/arquivo/ar_"+n.repeat(32)+".jpg" }), pt = (valor, n) => ({ valor, descricao:"Fornecedor Alfa", ok:false, comprovante:n ? comp(n) : null });
const lanc = (id, valor, origemPix, extra) => Object.assign({ id, valor, origemPix, fornId:2, chave:"2|2026-12-31", mes:"2026-12", limite:"2026-12-31", data:"2026-12-21", revendedora:"Revendedora Teste", conta:"—", lf:{ repId:"LFR_PKT1", pid:"p1" }, arqNome:"", arqKey:"", arqData:"", aguardaComp:true, conferido:false }, extra || {});
const url = (p) => p && p.comprovante ? p.comprovante.url : null;

// ---- regra pura ----
const duas = { pid:"p1", partes:[pt(195.2, "a"), pt(1000, "b")] };
t("uma parte só: é ela, mesmo com valor diferente", url(parteDoLancamento(lanc(1, 50, "dp1#1"), { partes:[pt(195.2, "a")] }, 2))===comp("a").url);
t("dividido, #0 pega a primeira", url(parteDoLancamento(lanc(1, 195.2, "dp1#0"), duas, 2))===comp("a").url);
t("dividido, #1 pega a segunda", url(parteDoLancamento(lanc(1, 1000, "dp1#1"), duas, 2))===comp("b").url);
t("dois Pix do mesmo valor: vale a posição", url(parteDoLancamento(lanc(1, 100, "dp1#1"), { partes:[pt(100, "a"), pt(100, "b")] }, 2))===comp("b").url);
t("fatia do ciclo (#1~2) com valor menor: vale a posição", url(parteDoLancamento(lanc(1, 300, "dp1#1~2"), duas, 2))===comp("b").url);
t("origem do acerto (LF:…|0.1)", url(parteDoLancamento(lanc(1, 1000, "LF:LFR_PKT1|0.1"), duas))===comp("b").url);
t("posição não bate, valor único bate", url(parteDoLancamento(lanc(1, 1000, "dp1#0"), duas, 3))===comp("b").url);
t("sem parte certa: nada (nunca o arquivo de outro Pix)", parteDoLancamento(lanc(1, 77, "dp1#0"), duas, 3)===null);
t("a parte certa ainda sem comprovante não empresta o da outra", url(parteDoLancamento(lanc(1, 1000, "dp1#1"), { partes:[pt(195.2, "a"), pt(1000)] }, 2))===null);
t("linha que não existe", parteDoLancamento(lanc(1, 1, "dp1#0"), null, 1)===null);

// ---- caminho real: o comprovante chega do servidor e o lançamento recebe o da sua parte ----
const base = novo();
const pf = Object.assign({}, base.pf, { lancamentos:[lanc(9001, 195.2, "dp1#0"), lanc(9002, 1000, "dp1#1")] });
const dp = { id:"dp1", pid:"p1", kitId:"KT1", origem:"rep", valor:1195.2, status:"direcionado", divisoes:[{ via:"pix", parte:"pix#0", valor:195.2, destinoId:"d" }, { via:"pix", parte:"pix#0", valor:1000, destinoId:"d" }] };
const roda = (partes) => reducer(Object.assign({}, base, { pf, lancFin:[], dp:Object.assign({}, base.dp, { pix:[], kits:[] }) }), { type:"SYNC_MODULO", chave:"pag", conteudo:{ dp_dp1:dp, lf_LFR_PKT1:{ id:"LFR_PKT1", origem:"rep", nome:"Revendedora Teste", linhas:[{ pid:"p1", tipo:"pagamento", forma:"pix", valor:1195.2, enviada:true, partes }] } } });
const L = (s, id) => s.pf.lancamentos.find((x) => x.id===id);
let s = roda([pt(195.2, "a"), pt(1000, "b")]);
t("tela: R$ 195,20 com o comprovante dele", L(s, 9001).arqData===comp("a").url && !L(s, 9001).aguardaComp, L(s, 9001));
t("tela: R$ 1.000,00 com o comprovante dele", L(s, 9002).arqData===comp("b").url && !L(s, 9002).aguardaComp, L(s, 9002));
s = roda([pt(195.2, "a"), pt(1000)]);
t("tela: só o primeiro chegou, o segundo segue sem comprovante", !L(s, 9001).aguardaComp && L(s, 9002).aguardaComp && !L(s, 9002).arqData, L(s, 9002));
console.log(falha ? "COMPROVANTE PIX DIVIDIDO: "+falha+" falha(s), "+ok+" ok" : "COMPROVANTE PIX DIVIDIDO OK "+ok+"/"+ok); process.exit(falha ? 1 : 0);

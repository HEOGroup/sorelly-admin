// TESTE: pedido de pagamento da representante acima do total do acerto (Marcus, 10/12/2026: "retira esse negócio de bloqueio, coloca que pode"; caso Gabriela, 16/12/2026).
// O reducer (REP_PAG pedir) e a conta do acerto (derivarAcerto), em memória. Não toca no banco.
// Uso: node scripts/testar-pedido-acima-do-total.mjs   (saída 1 = alguma conferência falhou)
import { createJiti } from "jiti"; import fs from "node:fs"; import path from "node:path";
const raiz = process.cwd(), guard = {};
globalThis.localStorage = { getItem(k){ return guard[k] ?? null; }, setItem(k, v){ guard[k] = v; }, removeItem(k){ delete guard[k]; } };
globalThis.window = globalThis.window || { localStorage: globalThis.localStorage, addEventListener(){}, location:{ search:"" } };
const jiti = createJiti(path.join(raiz, "x.js"), { alias: { "@": path.join(raiz, "src") }, interopDefault: true });
const { reducer } = await jiti.import("@/apps/montagem/state/reducer"); const { novo: inicial } = await jiti.import("@/apps/montagem/state/store");
const C = await jiti.import("@/apps/montagem/domain/consignado"), A = await jiti.import("@/apps/montagem/domain/acerto-derivado");
let ok = 0, falhou = 0; const conf = (nome, cond) => { if (cond) ok++; else { falhou++; console.log("FALHOU:", nome); } };

// 1. reducer: o que chega ao financeiro
const pedir = (s, pid, valor, aPagar, mais) => reducer(s, Object.assign({ type:"REP_PAG", op:"pedir", kitId:"K1", rev:"Revendedora Teste", rep:"Rep Teste", pid, divida:0, forma:"pix", valor, parcelas:1, data:"2026-12-16", anexo:null, ctx:{ vendas:1864, aPagar, dividaAnt:0, pagos:[] } }, mais));
const tem = (s, pid) => ((s.dp && s.dp.pix) || []).some((x) => x.pid === pid && x.kitId === "K1" && x.status !== "cancelado");
const s1 = pedir(inicial(), "p1", 601.4, 1118.4);
conf("pedido dentro do total entra", tem(s1, "p1"));
conf("acima do total sem confirmar não entra (trava de pedido repetido)", !tem(pedir(s1, "p2", 529, 1118.4), "p2"));
const s2 = pedir(s1, "p2", 529, 1118.4, { acima:true });
conf("acima do total com o OK da tela chega ao financeiro", tem(s2, "p2"));
conf("com o OK, a linha também entra no lançamento do financeiro", (s2.lancFin || []).some((x) => x.linhas.some((l) => l.pid === "p2" && l.valor === 529)));
conf("o mesmo pagamento não entra duas vezes", pedir(s2, "p2", 529, 1118.4, { acima:true }).dp.pix.filter((x) => x.pid === "p2").length === 1);
conf("as duas partes que fecham o total com o excedente entram", tem(pedir(pedir(s1, "p3", 517, 1118.4), "p4", 12, 1130.4), "p4"));

// 2. conta: o excedente do brinde entra no total quando o acerto fica pago (caso Gabriela, anonimizado: venda 1.864, brinde Normal 208 para 196 de direito)
const V = C.novaVersaoRegras({});
const total = (pags) => A.derivarAcerto({ dividaSoExplicita:true, versaoBase:V, modalidade:"padrao", vez:0, condicionais:[], autoPecas:true, dividaAnterior:0,
  form:Object.assign({}, A.FORM_ACERTO_VAZIO, { vendaBruta:1864, brindes:[{ codigo:"CK1", cat:"normal", valor:112 }, { codigo:"P1", cat:"normal", valor:96 }, { codigo:"BB1", cat:"bb", valor:138 }], pagamentos:pags.map((v, i) => ({ pid:"q"+i, forma:"pix", valor:v, divida:0 })) }) }).totalAPagar;
conf("antes do segundo Pix o total é 1.118,40", Math.abs(total([601.4]) - 1118.4) < 0.01);
conf("com o Pix de 529 o total é 1.130,40 (não passa)", Math.abs(total([601.4, 529]) - 1130.4) < 0.01);
conf("com 517 ainda faltam os 12 do excedente", Math.abs(total([601.4, 517]) - 1130.4) < 0.01);

// 3. tela: o aviso usa o total com o pagamento que está sendo lançado, e o OK segue para o reducer
const tela = fs.readFileSync(path.join(raiz, "src/apps/montagem/mobile/representante.js"), "utf8");
conf("ctxPed refaz a conta com a lista de pagamentos", /var ctxPed = function\(lista, dd, vb\)\{ dd = dd \|\| derivarForm\(Object\.assign\(\{\}, formBase, \{pagamentos:lista\}\)\);/.test(tela));
conf("a tela manda acima:acimaL no pedido", /op:"pedir"[^\n]*acima:acimaL/.test(tela));

console.log(ok + " conferências certas, " + falhou + " falharam");
process.exit(falhou ? 1 : 0);

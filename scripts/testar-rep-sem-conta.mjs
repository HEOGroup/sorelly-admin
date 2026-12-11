// Teste: PIX DAS REPRESENTANTES (10/12/2026). Aparece no nome dela com ou sem conta a pagar; só o confirmado abate, uma vez; a sobra vai para a próxima conta. Dados INVENTADOS, nada de banco.
// Uso: node scripts/testar-rep-sem-conta.mjs
import { createJiti } from "jiti";
import path from "node:path";
const raiz = process.cwd();
globalThis.localStorage = { getItem(){ return null; }, setItem(){}, removeItem(){} };
globalThis.window = globalThis.window || { localStorage: globalThis.localStorage, addEventListener(){}, location:{ search:"" } };
const jiti = createJiti(path.join(raiz, "x.js"), { alias: { "@": path.join(raiz, "src") }, interopDefault: true });
const { reducer } = await jiti.import("@/apps/montagem/state/reducer");
const { novo: inicial } = await jiti.import("@/apps/montagem/state/store");
const P = await jiti.import("@/apps/montagem/domain/pf");
const R = await jiti.import("@/apps/montagem/domain/rep-creditos");
let ok = 0, falha = 0;
const t = (n, c, x) => { if(c){ ok++; console.log("  OK   "+n); } else { falha++; console.log("  FALHA "+n+(x!==undefined ? " -> "+x : "")); } };

const FID = 9001, HOJE = new Date().toISOString().slice(0, 10), AGORA = Date.parse(HOJE+"T12:00:00");
const parte = (v, confirmado) => ({ valor:v, ok:confirmado, descricao:"Rep Teste", comprovante:{ url:"/api/arquivo/teste" }, confEm:confirmado ? AGORA : undefined, dataPagamento:HOJE });
const acerto = (id, v, confirmado) => ({ id, nome:"Cliente "+id, linhas:[{ tipo:"pagamento", forma:"pix", valor:v, pid:"pid"+id, partes:[parte(v, confirmado)] }] });
let s = inicial();
s = reducer(s, { type:"PF", op:"mut", fn:() => "ok" });   // garante o módulo de Negociações no estado
const pf = JSON.parse(JSON.stringify(s.pf));
pf.fornecedores = [{ id:FID, nome:"Rep Teste", tipo:"prestador", cat:"Representante", ciclo:{ periodicidade:"mensal", cortes:[31], prazoDias:0 }, formas:["pix_revendedora"] }];
pf.pedidos = []; pf.lancamentos = []; pf.mqPassadas = [];
s = Object.assign({}, s, { pf, dp:{ pix:[], regras:[] }, cp:{ destinos:[] }, lancFin:[acerto("T1", 4000, true), acerto("T2", 300, false)] });
const ctx = () => ({ dp:s.dp.pix, destinos:s.cp.destinos, lancFin:s.lancFin });

console.log("1) sem conta a pagar");
const v1 = R.visaoRep(s.pf, ctx());
const conf = (ls) => ls.filter(x => x.et===3).reduce((a, x) => a+x.valor, 0), outros = (ls) => ls.filter(x => x.et<3).reduce((a, x) => a+x.valor, 0);
t("confirmado aparece no nome dela", conf(v1.soltos)===4000 && v1.soltos.every(x => x.nome==="Rep Teste"), conf(v1.soltos));
t("conferência aparece e não conta como pago", outros(v1.soltos)===300, outros(v1.soltos));
t("não cria conta, dívida nem lançamento", v1.pf.pedidos.length===0 && v1.pf.lancamentos.length===0);

console.log("2) a tela desenha a linha sem conta");
{
  const { renderToStaticMarkup } = await jiti.import("react-dom/server");
  const { e } = await jiti.import("@/shared/react");
  const { Ctx } = await jiti.import("@/apps/montagem/state/context");
  const tela = await jiti.import("@/apps/montagem/pages/pf/Lancamentos");
  const html = renderToStaticMarkup(e(Ctx.Provider, { value:{ state:s, dispatch(){} } }, e(tela.AbaPfLanc)));
  const i = html.indexOf("Rep Teste"), linha = html.slice(i, html.indexOf("</tr>", i));
  t("linha com o nome e 'Sem conta'", i>0 && linha.includes("Sem conta"));
  t("confirmado R$ 4.000,00 e conferência R$ 300,00", /4\.000,00/.test(linha) && /300,00/.test(linha));
  t("A pagar e Falta ficam —", (linha.match(/>—</g) || []).length>=3, (linha.match(/>—</g) || []).length);
}

console.log("3) conta lançada depois (pelo reducer, como na tela)");
const lanca = (total, data) => { s = reducer(s, { type:"PF", op:"pedido_add", fornId:FID, data, total, nfTipo:"sem", comNF:0, semNF:total, linhas:[{ forma:"pix_revendedora", venc:data, valor:total, parcelas:1, qtd:1 }], semLimite:true, forcar:true }); };
const dela = () => s.pf.lancamentos.filter(l => l.fornId===FID && !l.retirado);
const total = () => s.pf.pedidos.filter(p => p.fornId===FID && !p.ajusteChave).reduce((a, p) => a+p.total, 0);
const usado = () => dela().reduce((a, l) => a+l.valor, 0);
const fimMes = (n) => { const d = new Date(Date.UTC(+HOJE.slice(0, 4), +HOJE.slice(5, 7)+n, 0)); return d.toISOString().slice(0, 10); };
lanca(3000, fimMes(1));
t("só o confirmado entra (4.000, uma vez)", dela().length===1 && usado()===4000, usado());
t("com comprovante e histórico", dela()[0] && dela()[0].arqData==="/api/arquivo/teste" && (dela()[0].hist||[]).length===1);
t("sobra de 1.000 fica guardada", Math.round((usado()-total())*100)/100===1000, usado()-total());
lanca(2000, fimMes(2));
t("a próxima conta desconta a sobra: falta 1.000", Math.round((total()-usado())*100)/100===1000, total()-usado());
const js = P.janelasDoForn(s.pf, FID).sort((a, b) => a.limite.localeCompare(b.limite)), ult = js[js.length-1];
t("na 2ª data falta 1.000", ult && Math.round((ult.total-P.pagoJanela(s.pf, ult.chave))*100)/100===1000, ult && ult.total-P.pagoJanela(s.pf, ult.chave));
t("não repete o mesmo pagamento", dela().filter(l => l.origemPix).length===1);
t("depois de usado, sai da lista sem conta (só fica a conferência)", conf(R.visaoRep(s.pf, ctx()).soltos)===0);

console.log("\n"+ok+" ok, "+falha+" falha(s)");
process.exit(falha ? 1 : 0);

// Teste (30/11/2026): Direcionar › Pagamentos para fornecedores = vencidos que ainda faltam + de hoje até hoje+15 dias (inclusive), só o saldo que falta. Dados INVENTADOS.
// Uso: node scripts/testar-fornecedores-15-dias.mjs
import { createJiti } from "jiti";
import path from "node:path";
const raiz = process.cwd();
globalThis.localStorage = { getItem(){ return null; }, setItem(){}, removeItem(){} };
globalThis.window = globalThis.window || { localStorage: globalThis.localStorage, addEventListener(){}, location:{ search:"" } };
const jiti = createJiti(path.join(raiz, "x.js"), { alias: { "@": path.join(raiz, "src") }, interopDefault: true });
const { fornecedoresDoMesPf, limiteFornecedor, DIAS_FORN } = await jiti.import("@/apps/montagem/domain/pf-mes");
const { hojeIso, addDias } = await jiti.import("@/apps/montagem/domain/pf");
let ok = 0, falha = 0;
const t = (n, c, x) => { if(c){ ok++; console.log("  OK   "+n); } else { falha++; console.log("  FALHA "+n+(x ? " -> "+x : "")); } };

const hoje = hojeIso();
const forn = (id, nome) => ({ id, nome, tipo:"fornecedor", ciclo:{ periodicidade:"venc", cortes:[31], prazoDias:0 } });
const ped = (id, fornId, venc, valor) => ({ id, fornId, data:hoje, parcelas:[{ forma:"pix_revendedora", venc, valor, status:"Pendente" }] });
const venc = { vencida:addDias(hoje, -5), antiga:addDias(hoje, -40), parcial:addDias(hoje, 3), dia15:addDias(hoje, 15), dia16:addDias(hoje, 16), quitada:addDias(hoje, 2) };
const pf = {
  fornecedores:[forn(1, "Fornecedor Vencida"), forn(2, "Fornecedor Parcial"), forn(3, "Fornecedor Dia15"), forn(4, "Fornecedor Dia16"), forn(5, "Fornecedor Quitada"), forn(6, "Fornecedor Antiga")],
  pedidos:[ped(1, 1, venc.vencida, 300), ped(2, 2, venc.parcial, 500), ped(3, 3, venc.dia15, 100), ped(4, 4, venc.dia16, 80), ped(5, 5, venc.quitada, 90), ped(6, 6, venc.antiga, 70)],
  lancamentos:[{ chave:"2|"+venc.parcial, data:hoje, valor:200 }, { chave:"5|"+venc.quitada, data:hoje, valor:90 }],
  acertos:{}, mqFech:{}, mqDist:{}, mqPassadas:[], mqBaixas:[], mqFornId:null
};
const lista = fornecedoresDoMesPf(pf, { destinos:[] }, false, DIAS_FORN);
const por = (nome) => lista.find(x => x.nome.indexOf(nome)===0);

t("a regra usa 15 dias", DIAS_FORN===15 && limiteFornecedor()===addDias(hoje, 15));
t("vencida e ainda devida entra com o valor inteiro", por("Fornecedor Vencida") && por("Fornecedor Vencida").saldo===300, JSON.stringify(por("Fornecedor Vencida")));
t("vencida de meses atrás também entra (sem corte por mês)", por("Fornecedor Antiga") && por("Fornecedor Antiga").saldo===70);
t("parcela parcialmente paga mostra só o que falta", por("Fornecedor Parcial") && por("Fornecedor Parcial").saldo===300 && por("Fornecedor Parcial").pago===200);
t("vencimento no 15º dia entra", por("Fornecedor Dia15") && por("Fornecedor Dia15").saldo===100);
t("vencimento no 16º dia não entra", !por("Fornecedor Dia16"));
t("parcela quitada não entra", !por("Fornecedor Quitada"));
t("lista ordenada por vencimento", lista.every((x, i) => i===0 || lista[i-1].ate<=x.ate), lista.map(x => x.ate).join(" "));
t("soma dos valores exibidos = 300 + 70 + 300 + 100", Math.round(lista.reduce((s, x) => s+x.saldo, 0)*100)/100===770);

console.log("\n"+ok+" certos, "+falha+" errados");
process.exit(falha ? 1 : 0);

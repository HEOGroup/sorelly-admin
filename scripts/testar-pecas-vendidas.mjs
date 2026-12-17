// TESTE (30/11/2026, Consolidado: peças vendidas do acerto). Parte 1: contas com dados INVENTADOS, em memória. Parte 2 (só com --real): lê os acertos gravados e as peças das condicionais na DevMaster,
// SÓ LEITURA (SELECT e GET), e confere a lista contra o que a bipagem gravou. Não imprime nome, CPF, chave nem senha: só contagens e chaves de acerto.
// Uso: node scripts/testar-pecas-vendidas.mjs            (parte 1)
//      node --env-file=.env.local scripts/testar-pecas-vendidas.mjs --real     (parte 1 e 2)
import { createJiti } from "jiti"; import path from "node:path";
const raiz = process.cwd();
globalThis.localStorage = { getItem(){ return null; }, setItem(){}, removeItem(){} };
globalThis.window = globalThis.window || { localStorage: globalThis.localStorage, addEventListener(){}, location:{ search:"" } };
const jiti = createJiti(path.join(raiz, "x.js"), { alias: { "@": path.join(raiz, "src") }, interopDefault: true });
const { pecasVendidasDoAcerto, condsParaBuscar, condsDoAcerto } = await jiti.import("@/apps/montagem/domain/pecas-vendidas");
let ok = 0, bad = 0; const t = (n, c, x) => { if(c){ ok++; console.log("  OK   "+n); } else { bad++; console.log("  FALHA "+n+" -> "+(x ?? "")); } };

// condicional A: 3 anéis iguais (2 voltaram), 1 colar, 1 material cobrado (MU0031), 1 flanela (MP0062, também material). condicional B: 1 brinco (não voltou) e o mesmo anel com OUTRO valor.
const itens = {
  "000001": [{codigo:"A100", desc:"Anel", valor:50, qtd:2}, {codigo:"A100", desc:"Anel", valor:50, qtd:1}, {codigo:"C200", desc:"Colar", valor:80, qtd:1}, {codigo:"MU0031", desc:"Material", valor:115, qtd:1}, {codigo:"MP0062", desc:"Flanela", valor:12, qtd:1}],
  "000002": [{codigo:"B300", desc:"Brinco", valor:40, qtd:1}, {codigo:"A100", desc:"Anel", valor:60, qtd:1}],
};
const reg = (extra) => Object.assign({id:"x1", pecasVendidas:null, vendaBruta:null, formSnapshot:{devolucaoBip:{lidos:{"000001|A100":2, "000001|C200":1}, resumo:{conds:["000001","000002"], vendidas:5, valorVendido:150, materiais:127, voltaram:3, saiu:8}}}}, extra || {});
// saiu: A100x3 + C200 + MU0031 + MP0062 (6) + B300 + A100 (2) = 8; voltaram: A100x2 + C200 = 3 → vendidas = 5: A100 (1 de 50), MU0031 e MP0062 (material: 115 + 12), B300 (40), A100 (60) → venda 50+40+60 = 150 + material 127

console.log("1) Lista de peças vendidas: saiu menos voltou");
let r = pecasVendidasDoAcerto(reg(), itens);
t("estado ok", r.estado==="ok", r.estado);
t("3 linhas: A100 a 50, A100 a 60, B300 (o mesmo código com valor diferente não se mistura)", r.linhas.length===3, JSON.stringify(r.linhas.map(l => l.codigo+"@"+l.valor)));
t("peças vendidas = 3 (material fora)", r.pecas===3, r.pecas);
t("valor vendido = R$ 150,00", r.valor===150, r.valor);
t("valor total da linha = quantidade x valor unitário", r.linhas.every(l => Math.abs(l.total-l.qtd*l.valor)<0.001));
t("material cobrado fora da lista, separado: 2 peças, R$ 127,00", r.materiais.qtd===2 && r.materiais.valor===127 && !r.linhas.some(l => l.codigo==="MU0031"), JSON.stringify(r.materiais));
t("flanela MP0062 é cobrança à parte (decisão de 03/12/2026)", !r.linhas.some(l => l.codigo==="MP0062") && r.materiaisLinhas.some(l => l.codigo==="MP0062" && l.qtd===1 && l.total===12));
t("peça que voltou não aparece (C200)", !r.linhas.some(l => l.codigo==="C200"));
t("confere com o que a bipagem gravou", r.confere===true && r.dif===0, JSON.stringify({c:r.confere, d:r.dif}));

console.log("2) Conferência com o gravado: diferença aparece, nunca some");
const errado = reg(); errado.formSnapshot.devolucaoBip.resumo.valorVendido = 100;
r = pecasVendidasDoAcerto(errado, itens);
t("valor gravado diferente: confere=false e a diferença é de R$ 50,00 (nenhuma regra explica)", r.confere===false && r.dif===50 && r.regra==="atual", JSON.stringify({c:r.confere, d:r.dif}));
const qtdErrada = reg(); qtdErrada.formSnapshot.devolucaoBip.resumo.vendidas = 9;
t("quantidade gravada diferente: confere=false", pecasVendidasDoAcerto(qtdErrada, itens).confere===false);

console.log("3) Brinde e troca: só marca, não desconta");
r = pecasVendidasDoAcerto(reg({brindesLancados:[{codigo:"B300", cat:"normal"}], trocas:[{antigaCod:"A100", novaCod:"X1"}]}), itens);
t("B300 também é brinde (marca) e continua na lista", r.linhas.find(l => l.codigo==="B300").marca==="Também brinde" && r.pecas===3);
t("A100 também é troca (marca)", r.linhas.filter(l => l.codigo==="A100").every(l => l.marca==="Também troca"));
t("valor vendido não muda com brinde e troca", r.valor===150);

const velha = reg(); velha.formSnapshot.devolucaoBip.resumo.valorVendido = 162; velha.formSnapshot.devolucaoBip.resumo.materiais = 115;
r = pecasVendidasDoAcerto(velha, itens);
t("acerto gravado de 28/11 a 16/12 (flanela era venda): bate pela regra da época, sem diferença", r.confere===true && r.regra==="flanela-venda" && r.valor===162 && r.linhas.some(l => l.codigo==="MP0062"), JSON.stringify({c:r.confere, g:r.regra}));
const anterior = reg(); anterior.formSnapshot.devolucaoBip.resumo.valorVendido = 277;
t("acerto de antes da separação do material: bate com o material dentro da venda", (x => x.confere===true && x.regra==="tudo-venda" && x.linhas.some(l => l.codigo==="MU0031"))(pecasVendidasDoAcerto(anterior, itens)));

console.log("4) Estados sem lista");
t("sem bipagem da devolução: semBip com os totais digitados", (x => x.estado==="semBip" && x.pecas===12 && x.valor===844 && x.linhas.length===0)(pecasVendidasDoAcerto({id:"y", pecasVendidas:12, vendaBruta:844, formSnapshot:{}}, itens)));
t("peças ainda não buscadas: carregando", pecasVendidasDoAcerto(reg(), null).estado==="carregando");
t("DevMaster sem a lista de uma condicional: semItens (não chuta)", (x => x.estado==="semItens" && x.semLista.join()==="000002")(pecasVendidasDoAcerto(reg(), {"000001":itens["000001"], "000002":[]})));
t("condicionais vêm da bipagem; sem elas, das selecionadas", condsDoAcerto({condicionaisSelecionadas:["7","7","8"]}).join()==="7,8" && condsDoAcerto(reg()).join()==="000001,000002");
t("condsParaBuscar ignora acerto sem bipagem e não repete", condsParaBuscar([reg(), reg(), {id:"z", condicionaisSelecionadas:["999"], formSnapshot:{}}]).join()==="000001,000002");

if(process.argv.includes("--real")){
  console.log("5) REAL (só leitura): todos os acertos gravados com bipagem, peças da DevMaster");
  const { pool } = await jiti.import("@/server/db");
  const { todasAsPaginas } = await jiti.import("@/server/devmaster2");
  const q = await pool().query("select chave, valor from sorelly.estado_item where modulo='rpf' and chave like 'a\\_%' and valor->'formSnapshot'->'devolucaoBip'->'lidos' is not null");
  const regs = q.rows.map(x => Object.assign({id:x.chave}, x.valor));
  const total = (await pool().query("select count(*)::int n from sorelly.estado_item where modulo='rpf' and chave like 'a\\_%'")).rows[0].n;
  const nums = condsParaBuscar(regs), mapa = {};
  for(let i = 0; i < nums.length; i += 20){
    const lote = nums.slice(i, i+20), linhas = await todasAsPaginas("dmafj", { filtro: { afj_condicional: { in: lote } }, campos: ["afj_condicional", "afj_produto", "afj_descricao", "afj_quantidade", "afj_valorun"] });
    lote.forEach(n => { mapa[n] = []; });
    linhas.forEach(l => { const n = String(l.afj_condicional||"").trim(); if(mapa[n]) mapa[n].push({codigo:String(l.afj_produto||"").trim(), desc:String(l.afj_descricao||"").trim(), valor:Number(l.afj_valorun)||0, qtd:Number(l.afj_quantidade)||0}); });
  }
  const cont = {ok:0, semItens:0, outro:0, confere:0, naoConfere:0, semTotal:0}, dif = [], regrasUsadas = {};
  regs.forEach(rg => { const x = pecasVendidasDoAcerto(rg, mapa); if(x.estado==="ok"){ cont.ok++; if(x.confere===null) cont.semTotal++; else if(x.confere){ cont.confere++; regrasUsadas[x.regra] = (regrasUsadas[x.regra]||0)+1; } else { cont.naoConfere++; dif.push(rg.id+" dif R$ "+x.dif+" (lista "+x.pecas+"+"+x.materiais.qtd+" mat, gravado "+x.gravado.vendidas+")"); } } else if(x.estado==="semItens") cont.semItens++; else cont.outro++; });
  console.log("  conferem por regra: "+JSON.stringify(regrasUsadas)+" · sem total gravado para comparar: "+cont.semTotal);
  console.log("  acertos gravados: "+total+" · com bipagem (lidos): "+regs.length+" · sem bipagem: "+(total-regs.length)+" · condicionais buscadas: "+nums.length);
  console.log("  com lista de peças: "+cont.ok+" · sem lista na DevMaster: "+cont.semItens+" · outros: "+cont.outro);
  console.log("  lista CONFERE com a bipagem: "+cont.confere+" · NÃO confere: "+cont.naoConfere);
  dif.slice(0, 12).forEach(d => console.log("    "+d));
  t("nenhum acerto com lista deixa de conferir", cont.naoConfere===0, cont.naoConfere+" divergentes");
  await pool().end();
}
console.log("\n"+ok+" certos, "+bad+" falhas"); process.exit(bad ? 1 : 0);

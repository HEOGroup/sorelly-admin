// TESTE (03/12/2026): validação única para pôr revendedora na listagem (domain/listagem-inclusao.js) e as 3 portas do reducer
// (ADD_KIT = Listagens > Adicionar e Revendedora > Agendar; NOVA_INCLUIR = Kits novos). Dados INVENTADOS, em memória, sem navegador e sem servidor.
// Uso: node scripts/testar-listagem-inclusao.mjs (saída 1 = falha)
import { createJiti } from "jiti";
import path from "node:path";
const raiz = process.cwd();
globalThis.localStorage = { getItem(){ return null; }, setItem(){}, removeItem(){} };
globalThis.window = globalThis.window || { localStorage: globalThis.localStorage, addEventListener(){}, location:{ search:"" } };
const jiti = createJiti(path.join(raiz, "x.js"), { alias: { "@": path.join(raiz, "src") }, interopDefault: true });
const { reducer } = await jiti.import("@/apps/montagem/state/reducer");
const { novo } = await jiti.import("@/apps/montagem/state/store");
const { validarInclusao, reposicoesNaSemana, limiteReposSemana } = await jiti.import("@/apps/montagem/domain/listagem-inclusao");
let ok = 0, falha = 0;
const t = (n, c, x) => { if(c){ ok++; console.log("  OK   "+n); } else { falha++; console.log("  FALHA "+n+(x ? " -> "+x : "")); } };

const iso = (dt) => dt.getFullYear()+"-"+String(dt.getMonth()+1).padStart(2,"0")+"-"+String(dt.getDate()).padStart(2,"0");
const somaDias = (n) => { const d = new Date(); d.setDate(d.getDate()+n); return d; };
// uma segunda-feira daqui a 30 a 36 dias (prazo longe, semana fechada de segunda a domingo)
const longe = somaDias(30); while(longe.getDay()!==1) longe.setDate(longe.getDate()+1);
const DIA_OK = iso(longe), DIA_PRAZO = iso(new Date());   // hoje: o prazo de 2 dias úteis até 07:30 já passou

const kitDe = (id, lid, rev, tipo) => ({ id, lid, rev, tipoKit:tipo || "acerto_kit", status:"semvalor", valor:null, ordem:1 });
const base = () => {
  const s = novo();
  s.listagens = [
    { id:"LOK", rep:"Teste", horario:"10:00", destino:"Curitiba", retiradas:[], fechada:false, data:DIA_OK },
    { id:"LPR", rep:"Teste", horario:"10:00", destino:"Curitiba", retiradas:[], fechada:false, data:DIA_PRAZO },
    { id:"LFE", rep:"Teste", horario:"10:00", destino:"Curitiba", retiradas:[], fechada:true,  data:DIA_OK } ];
  s.kits = [];
  s.novas = [{ id:"N1", nome:"Maria Nova", bairro:"Centro", cidade:"Curitiba", valor:7000, status:"direcionada", rep:"Teste", expositor:false }];
  return s;
};
const adicionar = (s, extra) => reducer(s, Object.assign({ type:"ADD_KIT", lid:"LOK", rev:"Ana Teste", bairro:"Centro", vendas:[], prio:false, atrasado:false, tipoKit:"acerto_kit", conds:[], fone:"", cod:"000001", hora:null, porRep:true, porRepNome:"Teste" }, extra));

console.log("1. Validação única (validarInclusao)");
{
  const s = base(), lOk = s.listagens[0], lPr = s.listagens[1], lFe = s.listagens[2];
  t("listagem aberta, longe do prazo: pode incluir", validarInclusao(s, lOk, { rev:"Ana Teste", tipoKit:"acerto_kit", porRep:true })==="");
  t("listagem fechada: recusa", validarInclusao(s, lFe, { rev:"Ana Teste", tipoKit:"acerto_kit", porRep:true })!=="");
  t("prazo passou, representante, acerto: recusa", /Prazo encerrado/.test(validarInclusao(s, lPr, { rev:"Ana Teste", tipoKit:"acerto_kit", porRep:true })));
  t("prazo passou, representante, kit novo: recusa", /Prazo encerrado/.test(validarInclusao(s, lPr, { rev:"Ana Teste", tipoKit:"kit_novo", porRep:true })));
  t("prazo passou, representante, reposição: recusa", /Prazo encerrado/.test(validarInclusao(s, lPr, { rev:"Ana Teste", tipoKit:"reposicao", porRep:true })));
  t("prazo passou, só retirar condicional: não tem prazo", validarInclusao(s, lPr, { rev:"Ana Teste", tipoKit:"condicional", porRep:true })==="");
  t("prazo passou, saída: não tem prazo", validarInclusao(s, lPr, { rev:"Ana Teste", tipoKit:"saiu", porRep:true })==="");
  t("prazo passou, equipe (Deysiane): pode", validarInclusao(s, lPr, { rev:"Ana Teste", tipoKit:"acerto_kit", porRep:false })==="");
  t("limite de reposições padrão = 10", limiteReposSemana(s)===10, String(limiteReposSemana(s)));
}

console.log("2. Reposições por semana (mesma regra em qualquer porta)");
{
  let s = base();
  s.kits = Array.from({ length:9 }, (_, i) => kitDe("R"+i, "LOK", "Rev "+i, "reposicao"));
  t("9 reposições na semana: conta 9", reposicoesNaSemana(s, "Teste", DIA_OK)===9);
  t("a 10ª reposição entra", validarInclusao(s, s.listagens[0], { rev:"Rev 10", tipoKit:"reposicao", porRep:true })==="");
  s.kits.push(kitDe("R9", "LOK", "Rev 9", "reposicao"));
  t("a 11ª reposição é recusada", /Limite de reposi/.test(validarInclusao(s, s.listagens[0], { rev:"Rev 11", tipoKit:"reposicao", porRep:true })));
  t("acerto + kit não conta no limite", validarInclusao(s, s.listagens[0], { rev:"Rev 11", tipoKit:"acerto_kit", porRep:true })==="");
  t("a equipe não é barrada pelo limite", validarInclusao(s, s.listagens[0], { rev:"Rev 11", tipoKit:"reposicao", porRep:false })==="");
  // porta A (Listagens > Adicionar) agora também respeita o limite, pelo reducer
  const n = reducer(s, { type:"ADD_KIT", lid:"LOK", rev:"Rev 11", bairro:"Centro", vendas:[], prio:false, atrasado:false, tipoKit:"reposicao", conds:[], porRep:true, porRepNome:"Teste" });
  t("ADD_KIT da representante: a 11ª reposição não entra", n.kits.length===s.kits.length, String(n.kits.length));
}

console.log("3. Uma listagem por dia e prazo no ADD_KIT");
{
  let s = base();
  const a = adicionar(s, {});
  t("acerto + kit entra na listagem longe do prazo", a.kits.length===1 && a.kits[0].tipoKit==="acerto_kit");
  const b = adicionar(a, {});
  t("a mesma revendedora não entra duas vezes no dia", b.kits.length===1);
  const c = adicionar(s, { lid:"LPR" });
  t("ADD_KIT da representante fora do prazo: não entra", c.kits.length===0);
  const d = adicionar(s, { lid:"LPR", tipoKit:"condicional" });
  t("condicional fora do prazo entra (sem prazo)", d.kits.length===1 && d.kits[0].status==="condicional");
  const e = adicionar(s, { lid:"LPR", porRep:false });
  t("equipe inclui fora do prazo", e.kits.length===1);
}

console.log("4. Kit novo (porta de Kits novos) com a mesma validação");
{
  let s = base();
  const a = reducer(s, { type:"NOVA_INCLUIR", id:"N1", lid:"LOK", quem:"rep" });
  const k = a.kits[0];
  t("representante inclui kit novo dentro do prazo", a.kits.length===1 && k.tipoKit==="kit_novo" && k.status==="pendente" && k.valor===7000 && !k.atrasado);
  t("o cartão da revendedora nova vira 'na listagem'", a.novas[0].status==="na listagem" && a.novas[0].lid==="LOK");
  const b = reducer(s, { type:"NOVA_INCLUIR", id:"N1", lid:"LPR", quem:"rep" });
  t("representante fora do prazo: kit novo NÃO entra", b.kits.length===0 && b.novas[0].status==="direcionada");
  const c = reducer(s, { type:"NOVA_INCLUIR", id:"N1", lid:"LPR", quem:"kitnovo" });
  t("Michele fora do prazo sem autorização: não entra", c.kits.length===0);
  const d = reducer(s, { type:"NOVA_INCLUIR", id:"N1", lid:"LPR", quem:"kitnovo", autorizador:1 });
  t("Michele fora do prazo com autorização: entra como atrasado", d.kits.length===1 && d.kits[0].atrasado===true && d.kits[0].autorizadoPor===1);
  const e = reducer(s, { type:"NOVA_INCLUIR", id:"N1", lid:"LOK", quem:"kitnovo" });
  t("Michele dentro do prazo: entra sem autorização, não atrasado", e.kits.length===1 && e.kits[0].atrasado===false);
  const f = reducer(s, { type:"NOVA_INCLUIR", id:"N1", lid:"LFE", quem:"rep" });
  t("listagem fechada: nada entra", f.kits.length===0);
  // listagem cheia (15 no dia): o kit novo também respeita
  const cheio = base(); cheio.kits = Array.from({ length:15 }, (_, i) => kitDe("C"+i, "LOK", "Cheia "+i));
  const g = reducer(cheio, { type:"NOVA_INCLUIR", id:"N1", lid:"LOK", quem:"rep" });
  t("listagem com 15: o kit novo não entra", g.kits.length===15);
}

console.log("\n"+ok+" ok, "+falha+" falha(s)");
process.exit(falha ? 1 : 0);

// Teste de regressão (18/12/2026): o repasse automático do Pix mantém id, divId, obs e demais campos ao editar o Pix. Dados INVENTADOS.
// Uso: node scripts/testar-vinculo-repasse-pix.mjs
import { createJiti } from "jiti";
import path from "node:path";
const raiz = process.cwd();
globalThis.localStorage = { getItem(){ return null; }, setItem(){}, removeItem(){} };
globalThis.window = globalThis.window || { localStorage: globalThis.localStorage, addEventListener(){}, location:{ search:"" } };
const jiti = createJiti(path.join(raiz, "x.js"), { alias: { "@": path.join(raiz, "src") }, interopDefault: true });
const ffm = await jiti.import("@/apps/montagem/domain/financeiro-familiar");
let ok = 0, falha = 0;
const t = (n, c, x) => { if(c){ ok++; console.log("  OK   "+n); } else { falha++; console.log("  FALHA "+n+(x ? " -> "+x : "")); } };
const R = (ff, a) => ffm.ffReduz({ff:ff}, Object.assign({type:"FF", por:"teste"}, a));
const red = (ff, a) => { const r = R(ff, a); return (r.patch && r.patch.ff) || ff; };
const rp = (ff, pid) => ff.repasses.filter((r) => r.origemPixLancId===pid);
const falta = (ff, prest, dv) => ffm.baixaDividas(ff, prest).porId[dv].falta;
const base = () => ({personas:[{id:"ana", nome:"Ana", tipo:"SOCIO", ativo:true}, {id:"bia", nome:"Bia", tipo:"SOCIO", ativo:true}], categorias:[], contas:[], parcelas:{}, pix:[], repasses:[], hist:[], liberados:[], pixMeta:{}, pixUsados:{},
  contasBanc:[{id:"cbA1", nome:"Itaú Prest A", banco:"Itaú", prestadorId:"prA", ativo:true, chavePix:"chaveA1"}, {id:"cbA2", nome:"Nubank Prest A", banco:"Nubank", prestadorId:"prA", ativo:true, chavePix:"chaveA2"}, {id:"cbB", nome:"Conta Prest B", prestadorId:"prB", ativo:true}, {id:"cbX", nome:"Conta comum", ativo:true}],
  prest:[{id:"prA", nome:"Prest A", ativo:true}, {id:"prB", nome:"Prest B", ativo:true}],
  dividas:[{id:"dvA1", prestId:"prA", valor:1000, data:"2026-10-01"}, {id:"dvA2", prestId:"prA", valor:5000, data:"2026-11-01"}, {id:"dvB1", prestId:"prB", valor:800, data:"2026-10-01"}]});
// Pix de 700 em conta de A, ligado à dívida A2 (a mais NOVA: se perder o vínculo, cairia na A1, a mais antiga)
const montar = () => { let ff = red(base(), {op:"pix_add", personaId:"ana", data:"2026-12-10", valor:700, origem:"Rev Teste", contaId:"cbA1"}); const px = ff.pix[0], r = rp(ff, px.id)[0]; r.divId = "dvA2"; r.obs = "obs original"; r.origemDirecionar = "dpx9#0"; r.compKey = "an_abc123456"; return {ff, px, rid:r.id}; };

console.log("1) criação e vínculo inicial");
let {ff, px, rid} = montar();
t("um repasse por Pix", rp(ff, px.id).length===1);
t("vínculo na dívida certa (A2 abatida, A1 intacta)", falta(ff, "prA", "dvA2")===4300 && falta(ff, "prA", "dvA1")===1000);

console.log("2) alterações que mantêm o prestador");
const confere = (nome, f, extra) => { const r = rp(f, px.id); t(nome+": 1 repasse, mesmo id", r.length===1 && r[0].id===rid, JSON.stringify(r.map((x) => x.id))); t(nome+": mantém divId, obs, origemDirecionar, comprovante", r[0] && r[0].divId==="dvA2" && r[0].obs==="obs original" && r[0].origemDirecionar==="dpx9#0" && r[0].compKey==="an_abc123456", JSON.stringify(r[0])); if(extra) extra(r[0]); };
let g = red(ff, {op:"pix_set", id:px.id, patch:{data:"2026-12-11"}}); confere("data (pix_set)", g, (r) => t("data atualizada no repasse", r.data==="2026-12-11"));
g = red(ff, {op:"pix_set", id:px.id, patch:{valor:900}}); confere("valor (pix_set)", g, (r) => t("valor atualizado e A2 abatida em 900", r.valor===900 && falta(g, "prA", "dvA2")===4100 && falta(g, "prA", "dvA1")===1000));
g = red(ff, {op:"pix_editar", id:px.id, patch:{valor:650, data:"2026-12-09", origem:"Rev Teste Novo"}}); confere("pix_editar (valor, data, origem)", g, (r) => t("valor 650", r.valor===650));
g = red(ff, {op:"pix_editar", id:px.id, patch:{contaId:"cbA2"}}); confere("troca de conta do MESMO prestador", g, (r) => t("conta e chave novas, sem aviso de troca", r.conta==="Nubank Prest A" && r.chavePixDestino==="chaveA2" && !r.semDestino && !r.vinculoAnterior && falta(g, "prA", "dvA2")===4300));
g = red(ff, {op:"pix_set", id:px.id, patch:{casa:"casax"}}); confere("observação/casa (pix_set)", g);
g = red(ff, {op:"pix_div", id:px.id, tipo:"valor", valor:500, obs:"entrou menos"}); confere("divisão por valor (pix_div)", g, (r) => t("repasse acompanha o valor 500 (sem copiar para duas dívidas)", r.valor===500 && falta(g, "prA", "dvA2")===4500 && falta(g, "prA", "dvA1")===1000));
g = red(ff, {op:"pix_div", id:px.id, tipo:"data", data:"2026-12-12"}); confere("divergência de data", g);
g = red(ff, {op:"pix_div", id:px.id, tipo:"conta", contaId:"cbA2"}); confere("divergência de conta", g);

console.log("3) confirmação bancária e reexecução");
g = red(ff, {op:"pix_aud", id:px.id, auditoria:"CONFIRMADO"}); confere("pix_aud CONFIRMADO", g, () => t("não abate de novo (A2 continua 4300)", falta(g, "prA", "dvA2")===4300 && g.repasses.length===1));
const g2 = red(g, {op:"pix_aud", id:px.id, auditoria:"CONFIRMADO"}); t("repetir a confirmação não muda nada", JSON.stringify(g2.repasses)===JSON.stringify(g.repasses));
const e1 = red(ff, {op:"pix_set", id:px.id, patch:{data:"2026-12-11"}}), e2 = red(e1, {op:"pix_set", id:px.id, patch:{data:"2026-12-11"}});
t("repetir a mesma edição é idempotente (repasses iguais)", JSON.stringify(e1.repasses)===JSON.stringify(e2.repasses));
const e3 = red(ff, {op:"pix_set", id:px.id, patch:{valor:900}}), e4 = red(e3, {op:"pix_set", id:px.id, patch:{valor:900}});
t("repetir o mesmo valor não duplica abatimento", falta(e3, "prA", "dvA2")===falta(e4, "prA", "dvA2") && e4.repasses.length===1);
let dup = JSON.parse(JSON.stringify(ff)); dup.repasses.push(Object.assign({}, dup.repasses[0], {id:"rpDup", divId:""})); const dd = red(dup, {op:"pix_set", id:px.id, patch:{data:"2026-12-13"}});
t("repasse duplicado antigo é reduzido a um só, mantendo o que tem divId", rp(dd, px.id).length===1 && rp(dd, px.id)[0].id===rid && rp(dd, px.id)[0].divId==="dvA2");

console.log("4) troca de prestador ou de responsável");
g = R(ff, {op:"pix_editar", id:px.id, patch:{contaId:"cbB"}}); const gB = g.patch.ff, rB = rp(gB, px.id);
t("troca de prestador: a dívida anterior NÃO vai junto", rB.length===1 && rB[0].prestId==="prB" && !rB[0].divId, JSON.stringify(rB));
t("repasse novo nasce sem destino e guarda o vínculo anterior", rB[0].semDestino===true && rB[0].vinculoAnterior && rB[0].vinculoAnterior.divId==="dvA2" && rB[0].vinculoAnterior.prestId==="prA" && rB[0].vinculoAnterior.repasseId===rid, JSON.stringify(rB[0]));
t("a mensagem avisa o operador", /NÃO foi levada/.test(g.msg || ""), g.msg);
t("a dívida do prestador novo NÃO é abatida em silêncio (dvB1 falta 800)", falta(gB, "prB", "dvB1")===800);
t("a dívida do prestador anterior volta a faltar (A2 5000, A1 1000)", falta(gB, "prA", "dvA2")===5000 && falta(gB, "prA", "dvA1")===1000);
const gD = red(gB, {op:"repasse_set", id:rB[0].id, patch:{divId:"dvB1"}}); t("definir a dívida tira o semDestino e abate só ela", !rp(gD, px.id)[0].semDestino && rp(gD, px.id)[0].divId==="dvB1" && falta(gD, "prB", "dvB1")===100);
const gP = red(ff, {op:"pix_set", id:px.id, patch:{personaId:"bia"}}); const rP = rp(gP, px.id);
t("troca do responsável financeiro: não leva a dívida", rP.length===1 && !rP[0].divId && rP[0].semDestino===true && rP[0].vinculoAnterior.divId==="dvA2", JSON.stringify(rP));
g = R(ff, {op:"pix_editar", id:px.id, patch:{contaId:"cbX"}}); const gX = g.patch.ff;
t("conta sem prestador: repasse sai, vínculo fica registrado no Pix", rp(gX, px.id).length===0 && gX.pix[0].vinculoRepasseRemovido && gX.pix[0].vinculoRepasseRemovido.divId==="dvA2" && /voltou a faltar/.test(g.msg || ""), JSON.stringify(gX.pix[0]));
t("não mistura: o repasse sem destino de A nunca cai na pool de B", falta(gB, "prB", "dvB1")===800);

console.log("5) Pix sem vínculo anterior, prestador com várias dívidas");
let s = red(base(), {op:"pix_add", personaId:"ana", data:"2026-12-10", valor:300, origem:"Rev Sem", contaId:"cbA1"});
t("Pix novo sem divId continua abatendo a dívida mais antiga (regra existente)", falta(s, "prA", "dvA1")===700 && falta(s, "prA", "dvA2")===5000);
s = red(s, {op:"pix_set", id:s.pix[0].id, patch:{valor:400}}); t("editar valor mantém a regra e 1 repasse", falta(s, "prA", "dvA1")===600 && s.repasses.length===1 && !s.repasses[0].semDestino);

console.log("6) Pix antecipado e Pix usado em acerto");
let u = JSON.parse(JSON.stringify(ff)); u.pixUsados[px.id] = {internoId:"i_X", rev:"Rev Teste", valor:700};
t("valor de Pix usado em acerto continua travado", /não muda/.test(R(u, {op:"pix_set", id:px.id, patch:{valor:800}}).msg||"") && /não muda/.test(R(u, {op:"pix_editar", id:px.id, patch:{valor:800}}).msg||""));
const uD = red(u, {op:"pix_set", id:px.id, patch:{data:"2026-12-14"}}); t("editar a data de Pix usado mantém a marca e o vínculo", uD.pixUsados[px.id] && uD.pixUsados[px.id].internoId==="i_X" && rp(uD, px.id)[0].divId==="dvA2" && rp(uD, px.id)[0].id===rid);
let x = JSON.parse(JSON.stringify(ff)); x.pixUsados[px.id] = {internoId:"EXT-DM-000047838", rev:"Rev Teste", valor:700, externo:true, nota:"000047838", dm:{abf:"0000179938"}};
const xD = red(x, {op:"pix_aud", id:px.id, auditoria:"CONFIRMADO"}), xE = red(xD, {op:"pix_set", id:px.id, patch:{data:"2026-12-15"}});
t("uso externo EXT-DM preservado em confirmação e edição", JSON.stringify(xE.pixUsados[px.id])===JSON.stringify(x.pixUsados[px.id]) && rp(xE, px.id)[0].divId==="dvA2");
t("Pix usado não pode ser excluído", /já foi usado/.test(R(x, {op:"pix_del", id:px.id}).msg||""));

console.log("7) dívida quitada não reabre; histórico não muda");
let q = montar(); let ffq = q.ff; ffq.repasses.push({id:"rpQ", prestId:"prA", valor:4300, data:"2026-12-01", origem:"x", forma:"PIX", divId:"dvA2"}); 
t("antes: A2 quitada", falta(ffq, "prA", "dvA2")===0);
const qE = red(ffq, {op:"pix_set", id:q.px.id, patch:{data:"2026-12-12"}}); t("editar a data não reabre a dívida quitada", falta(qE, "prA", "dvA2")===0 && JSON.stringify(qE.repasses.find((r) => r.id==="rpQ"))===JSON.stringify(ffq.repasses.find((r) => r.id==="rpQ")));
const outro = JSON.stringify(base().dividas); t("editar Pix não altera dívidas nem outros repasses", JSON.stringify(qE.dividas)===JSON.stringify(ffq.dividas));

console.log("\n"+ok+" ok, "+falha+" com falha");
process.exit(falha ? 1 : 0);

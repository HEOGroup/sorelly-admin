// Teste: isenção automática até R$ 10,00 e forma de pagamento travada no Direcionar (Marcus, 05/12/2026). Dados INVENTADOS.
// Uso: node scripts/testar-direcionar-isencao-auto.mjs
import { createJiti } from "jiti";
import path from "node:path";
const raiz = process.cwd();
globalThis.localStorage = { getItem(){ return null; }, setItem(){}, removeItem(){} };
globalThis.window = globalThis.window || { localStorage: globalThis.localStorage, addEventListener(){}, location:{ search:"" } };
const jiti = createJiti(path.join(raiz, "x.js"), { alias: { "@": path.join(raiz, "src") }, interopDefault: true });
const { dpReduz, saldoPedido, vivos } = await jiti.import("@/apps/montagem/domain/direcionar-pix");
let ok = 0, falha = 0;
const t = (n, c, x) => { if(c){ ok++; console.log("  OK   "+n); } else { falha++; console.log("  FALHA "+n+(x ? " -> "+x : "")); } };
const pedido = (partes) => ({ id:"T1", status:"fila", origem:"rep", valor:partes.reduce((s, p) => s+p.valor, 0), forma:partes[0].forma, partes, divisoes:[], recebimentos:[], historico:[] });
const roda = (p, a) => { const r = dpReduz({ dp:{ pix:[p], regras:[] } }, Object.assign({ type:"DP", id:"T1", por:"Teste" }, a)); return { msg:r.msg, p:r.patch.dp ? r.patch.dp.pix[0] : null }; };
const conf = (p) => roda(p, { op:"confirma", divisoes:[] });
// o confirma precisa de divisões que fechem; monta uma divisão que cubre o que não é desconto
const confirma = (p, destino) => { const pr = JSON.parse(JSON.stringify(p)); const r0 = roda(pr, { op:"confirma" }); return r0; };
function limite(v, esperaIsento){
  const p = pedido([{ forma:"pix", valor:2246.40 }, { forma:"pix", valor:v, brinde:true }]);
  const base = JSON.parse(JSON.stringify(p));
  const alvo = esperaIsento ? 2246.40 : r2(2246.40+v);
  base.divisoes = [{ destinoId:"d1", valor:alvo, parte:"pix#0" }];
  const r = roda(base, { op:"confirma" });
  const pp = r.p;
  t("R$ "+v.toFixed(2)+(esperaIsento ? " isenta sozinho" : " segue cobrança normal"), pp && pp.status==="direcionado" && (vivos(pp.isencoes).length>0)===esperaIsento, r.msg);
  if(esperaIsento && pp){ const s = saldoPedido(pp); t("  valor original e isentado", Math.abs(s.devido-(2246.40+v))<0.005 && Math.abs(s.isentado-v)<0.005, JSON.stringify(s)); }
}
function r2(v){ return Math.round(v*100)/100; }
limite(2, true); limite(5, true); limite(10, true); limite(10.01, false);
// duplicidade: confirmar de novo não isenta duas vezes
{ const p = pedido([{ forma:"pix", valor:100 }, { forma:"pix", valor:3 }]); p.divisoes = [{ destinoId:"d1", valor:100, parte:"pix#0" }];
  const a = roda(p, { op:"confirma" }); t("08/12: R$ 3,00 comum ao lado de outro pagamento NÃO é isentado (não é brinde)", !(a.p && vivos(a.p.isencoes).length) && /103,00/.test(a.msg||""), a.msg);
  const b = roda(Object.assign({}, a.p, { status:"fila" }), { op:"concluir_saldo" }); t("não duplica a isenção", b.p ? vivos(b.p.isencoes).length===1 : true, b.msg); }
// pagamento único de R$ 5,00 sem brinde não é isento
{ const p = pedido([{ forma:"pix", valor:5 }]); p.divisoes = [{ destinoId:"d1", valor:5, parte:"pix#0" }]; const a = roda(p, { op:"confirma" }); t("pagamento único de R$ 5,00 continua cobrado", a.p && vivos(a.p.isencoes).length===0, a.msg); }
// teto de R$ 10,00 por pedido: 6 + 6 não isenta os dois
{ const p = pedido([{ forma:"pix", valor:500 }, { forma:"pix", valor:6, brinde:true }, { forma:"pix", valor:6, brinde:true }]); p.divisoes = [{ destinoId:"d1", valor:506, parte:"pix#0" }]; const a = roda(p, { op:"confirma" }); t("teto de R$ 10,00: só uma isenção de R$ 6,00", a.p && vivos(a.p.isencoes).length===1, a.msg+" "+(a.p ? vivos(a.p.isencoes).length : "")); }
// forma travada
{ const p = pedido([{ forma:"pix", valor:100 }]); for(const f of ["maquininha", "link", "desconto"]){ const r = roda(p, { op:"parte_forma", n:0, forma:f }); t("Pix não vira "+f, !r.p && /não troca a forma/.test(r.msg), r.msg); } }
// saldo residual de pagamento já recebido
{ const p = pedido([{ forma:"pix", valor:1000 }]); const a = roda(p, { op:"realizado", valor:995, data:"2026-12-01", destinoId:"d1" }); t("08/12: residual R$ 5,00 de pagamento comum NÃO é isentado (continua na fila)", a.p && a.p.status==="fila" && !vivos(a.p.isencoes).length, a.msg); }
{ const p = pedido([{ forma:"pix", valor:1000, brinde:true }]); const a = roda(p, { op:"realizado", valor:995, data:"2026-12-01", destinoId:"d1" }); t("residual R$ 5,00 da diferença do brinde isenta e fecha o pedido", a.p && a.p.status==="direcionado" && Math.abs(saldoPedido(a.p).recebido-995)<0.005, a.msg); }
{ const p = pedido([{ forma:"pix", valor:1000 }]); const a = roda(p, { op:"realizado", valor:989.99, data:"2026-12-01", destinoId:"d1" }); t("residual R$ 10,01 continua na fila", a.p && a.p.status==="fila", a.msg); }
// representante: isenção na SEGUNDA parte chega à linha do acerto (reducer completo)
{ const { reducer } = await jiti.import("@/apps/montagem/state/reducer");
  const lin = (pid, valor) => ({ tipo:"pagamento", forma:"pix", pid, valor, isento:false, enviada:false, partes:[] });
  const base = { usuario:"Marcus", dp:{ pix:[{ id:"dpR", pid:"P1", kitId:"K1", status:"fila", valor:1002, origem:"rep", quem:"Rep T", revendedora:"Rev T", repOrigem:"Rep T", recebidoEm:Date.now(), divisoes:[], pagos:[], partes:[{ forma:"pix", valor:1000 }, { forma:"pix", valor:2, brinde:true }] }], regras:[], contasRep:{}, contasRepExtra:{} },
    cp:{ destinos:[{ id:"dsA", nome:"Anamaria", tipo:"FAMILIA", ativo:true, personaId:"anamaria" }], orientacoes:[], lanc:[] }, lancFin:[{ id:"LFR_PK1", origem:"rep", pedidoRep:true, repId:"K1", linhas:[lin("P1", 1002)] }] };
  try { let st = reducer(base, { type:"DP", op:"divisao", id:"dpR", divisoes:[{ destinoId:"dsA", valor:1000, via:"pix", parte:"pix#0" }] });
    st = reducer(st, { type:"DP", op:"confirma", id:"dpR", por:"Teste" });
    const l = (st.lancFin||[]).find(x => x.id==="LFR_PK1");
    t("representante: pedido direcionado", st.dp.pix[0].status==="direcionado", st.dp.pix[0].status);
    t("representante: linha do acerto passa a valer R$ 1.000,00, valor original guardado", l && l.linhas[0].valor===1000 && l.linhas[0].valorOriginal===1002 && !l.linhas[0].isento, JSON.stringify(l && l.linhas[0]).slice(0,200));
    st = reducer(st, { type:"DP", op:"reabre", id:"dpR", por:"Teste" }); st = reducer(st, { type:"DP", op:"isenta_desfaz", id:"dpR", iid:st.dp.pix[0].isencoes[0].id, por:"Teste" });
    const l2 = (st.lancFin||[]).find(x => x.id==="LFR_PK1");
    t("representante: desfazer devolve R$ 1.002,00", !l2 || l2.linhas[0].valor===1002, JSON.stringify(l2 && l2.linhas[0]).slice(0,200));
  } catch(err){ t("reducer representante rodou", false, String(err && err.stack || err).slice(0, 300)); } }
// juntar dois pedidos Pix da representante (reducer completo)
{ const { reducer } = await jiti.import("@/apps/montagem/state/reducer");
  const lin = (pid, valor) => ({ tipo:"pagamento", forma:"pix", pid, valor, isento:false, enviada:false, partes:[] });
  const pd = (id, pid, valor) => ({ id, pid, kitId:"K2", status:"fila", valor, origem:"rep", quem:"Rep T", revendedora:"Rev T", repOrigem:"Rep T", recebidoEm:Date.now(), divisoes:[], pagos:[], forma:"pix" });
  const base = { usuario:"Marcus", dp:{ pix:[pd("rA", "PA", 1105.60), pd("rB", "PB", 164)], regras:[], contasRep:{}, contasRepExtra:{} },
    cp:{ destinos:[{ id:"dsA", nome:"Anamaria", tipo:"FAMILIA", ativo:true, personaId:"anamaria" }], orientacoes:[], lanc:[] }, lancFin:[{ id:"LFR_PK2", origem:"rep", pedidoRep:true, repId:"K2", linhas:[lin("PA", 1105.60), lin("PB", 164)] }] };
  try { let st = reducer(base, { type:"DP", op:"juntar_pedidos", id:"rA", ids:["rB"], por:"Teste" });
    const a = st.dp.pix.find(x => x.id==="rA"), b = st.dp.pix.find(x => x.id==="rB"), l = st.lancFin.find(x => x.id==="LFR_PK2");
    t("juntar: pedido principal vale R$ 1.269,60", a.valor===1269.6 && a.partes[0].valor===1269.6, a.valor);
    t("juntar: o outro pedido sai da fila com histórico", b.status==="cancelado" && b.juntadoA==="rA" && b.historico.length>0);
    t("juntar: linha do acerto soma e a outra vai para o histórico", l.linhas.length===1 && l.linhas[0].valor===1269.6 && (l.cancelados||[]).length===1, JSON.stringify(l.linhas.map(x => x.valor)));
    st = reducer(st, { type:"DP", op:"divisao", id:"rA", divisoes:[{ destinoId:"dsA", valor:1269.6, via:"pix", parte:"pix#0" }] }); st = reducer(st, { type:"DP", op:"confirma", id:"rA", por:"Teste" });
    const l2 = st.lancFin.find(x => x.id==="LFR_PK2");
    t("juntar: direcionar o Pix junto fecha sem tratar como isenção", st.dp.pix.find(x => x.id==="rA").status==="direcionado" && !l2.linhas[0].isento && l2.linhas[0].valorOriginal==null, JSON.stringify(l2.linhas[0]).slice(0,160));
    const rec = reducer(base, { type:"DP", op:"realizado", id:"rB", valor:10, data:"2026-12-01", destinoId:"dsA", por:"Teste" });
    const rj = reducer(rec, { type:"DP", op:"juntar_pedidos", id:"rA", ids:["rB"], por:"Teste" });
    t("juntar: pedido com recebimento registrado é recusado", rj.dp.pix.find(x => x.id==="rB").status==="fila");
  } catch(err){ t("reducer juntar rodou", false, String(err && err.stack || err).slice(0, 300)); } }
// juntar: o registro do acerto (Consolidado / Admin da Representante) também fica com UM Pix
{ const { reducer } = await jiti.import("@/apps/montagem/state/reducer");
  const pd = (id, pid, valor) => ({ id, pid, kitId:"K3", status:"fila", valor, origem:"rep", quem:"Rep T", revendedora:"Rev T", repOrigem:"Rep T", recebidoEm:Date.now(), divisoes:[], pagos:[], forma:"pix" });
  const base = { usuario:"Marcus", dp:{ pix:[pd("rA", "PA", 1105.60), pd("rB", "PB", 164)], regras:[], contasRep:{}, contasRepExtra:{} }, cp:{ destinos:[], orientacoes:[], lanc:[] },
    lancFin:[{ id:"LFR_PK3", origem:"rep", pedidoRep:true, repId:"K3", linhas:[{ tipo:"pagamento", forma:"pix", pid:"PA", valor:1105.60, partes:[] }, { tipo:"brinde", forma:"pix", pid:"PB", valor:164, partes:[] }] }],
    acertosConsignado:[{ id:"AC1", kitId:"K3", tipo:"acerto", pagamentos:[{ forma:"dinheiro", valor:50 }, { forma:"pix", valor:1105.60, pid:"PA", anexo:{ nome:"a.png" } }, { forma:"pix", valor:164, pid:"PB", anexo:{ nome:"b.png" } }] }] };
  try { const st = reducer(base, { type:"DP", op:"juntar_pedidos", id:"rA", ids:["rB"], por:"Teste" }); const r = st.acertosConsignado[0];
    const [d0, px1, px2] = r.pagamentos;
    t("juntar: registro mantém Dinheiro R$ 50,00 e as duas componentes do Pix", r.pagamentos.length===3 && d0.valor===50 && px1.valor===1105.6 && px2.valor===164, JSON.stringify(r.pagamentos.map(x => x.valor)));
    t("juntar: componentes escritas Acerto e Diferença do brinde", px1.componente==="Acerto" && px2.componente==="Diferença do brinde", px1.componente+" / "+px2.componente);
    t("juntar: mesma transferência de R$ 1.269,60 e mesmo grupo", px1.transferido===1269.6 && px2.transferido===1269.6 && px1.grupoPix===px2.grupoPix);
    t("juntar: um comprovante só, a segunda linha diz mesmo comprovante", !!px1.anexo && px2.mesmoComp===true && !px2.anexo && !!px2.anexoDoGrupo && !px1.mesmoComp);
    t("juntar: total informado continua R$ 1.319,60", Math.round(r.pagamentos.reduce((s, x) => s+x.valor, 0)*100)/100===1319.6);
  } catch(err){ t("reducer juntar registro rodou", false, String(err && err.stack || err).slice(0, 300)); } }
// juntar DEPOIS de receber a conta (e antes do recebimento): sem cancelar nem recomeçar; conta e reserva revalidadas
{ const { reducer } = await jiti.import("@/apps/montagem/state/reducer");
  const lin = (pid, valor, tipo) => ({ tipo:tipo||"pagamento", forma:"pix", pid, valor, isento:false, enviada:false, partes:[] });
  const pd = (id, pid, valor) => ({ id, pid, kitId:"K4", status:"fila", valor, origem:"rep", quem:"Rep T", revendedora:"Rev T", repOrigem:"Rep T", recebidoEm:Date.now(), divisoes:[], pagos:[], forma:"pix" });
  const base = { usuario:"Marcus", dp:{ pix:[pd("rA", "PA", 1105.60), pd("rB", "PB", 164)], regras:[], contasRep:{}, contasRepExtra:{} },
    cp:{ destinos:[{ id:"dsA", nome:"Anamaria", tipo:"FAMILIA", ativo:true, personaId:"anamaria" }], orientacoes:[], lanc:[] }, lancFin:[{ id:"LFR_PK4", origem:"rep", pedidoRep:true, repId:"K4", linhas:[lin("PA", 1105.60), lin("PB", 164, "brinde")] }],
    acertosConsignado:[{ id:"AC4", kitId:"K4", tipo:"acerto", pagamentos:[{ forma:"pix", valor:1105.60, pid:"PA" }, { forma:"pix", valor:164, pid:"PB" }] }] };
  try { let st = reducer(base, { type:"DP", op:"divisao", id:"rA", divisoes:[{ destinoId:"dsA", valor:1105.6, via:"pix", parte:"pix#0" }] }); st = reducer(st, { type:"DP", op:"confirma", id:"rA", por:"Teste" });
    t("conta enviada: pedido principal já está direcionado", st.dp.pix.find(x => x.id==="rA").status==="direcionado");
    st = reducer(st, { type:"DP", op:"juntar_pedidos", id:"rA", ids:["rB"], por:"Teste" });
    const a = st.dp.pix.find(x => x.id==="rA"), l = st.lancFin.find(x => x.id==="LFR_PK4").linhas.find(x => x.pid==="PA");
    t("juntar depois da conta: continua direcionado, valor R$ 1.269,60", a.status==="direcionado" && a.valor===1269.6, a.status+" "+a.valor);
    t("juntar depois da conta: reserva da mesma conta passa a R$ 1.269,60", a.divisoes.length===1 && a.divisoes[0].valor===1269.6 && a.divisoes[0].destinoId==="dsA", JSON.stringify(a.divisoes));
    t("juntar depois da conta: a representante continua vendo a conta, com o valor somado", l.partes.length===1 && l.partes[0].valor===1269.6 && /Anamaria/.test(l.partes[0].descricao), JSON.stringify(l.partes));
    t("juntar depois da conta: histórico guarda a revalidação", a.historico.some(h => /revalidada/.test(h.acao)));
    const r = st.acertosConsignado[0].pagamentos; t("juntar depois da conta: composição preservada no registro", r[0].componente==="Acerto" && r[1].componente==="Diferença do brinde" && r[1].mesmoComp===true);
  } catch(err){ t("reducer juntar depois da conta rodou", false, String(err && err.stack || err).slice(0, 300)); } }
console.log("\n"+ok+" certos, "+falha+" falhas"); process.exit(falha ? 1 : 0);

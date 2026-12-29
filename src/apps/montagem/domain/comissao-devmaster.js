// Sorelly Admin · montagem — domain/comissao-devmaster.js
// FECHAR O PAGAMENTO DAS REPRESENTANTES (29/12/2026, Marcus). Compara, por representante e data de pagamento, a comissão calculada pelo Admin (motor de domain/comissoes.js, sem mudar regra)
// com os títulos que já existem na DevMaster, que é quem paga hoje. Função pura; a leitura vem de src/server/comissoes-devmaster.js.
// Em qual pagamento cada atendimento cai: vale o TÍTULO da DevMaster. Título já pago = o atendimento sai da conta (nunca é pago de novo). Sem título, vale a data do calendário da representante;
// se essa data já passou, ele fica no próximo pagamento em aberto como atrasado.
import { chaveFech, nomeRepDoCodigo, r2, unico } from "@/apps/montagem/domain/comissoes";
import { limpaNome, numero } from "@/apps/montagem/domain/acerto-condicionais";
import { condicionaisDoRegistro } from "@/apps/montagem/domain/acerto-manual";

var dia = function(d){ return Math.round(Date.parse(String(d||"").slice(0, 10)+"T12:00:00Z")/86400000); };
export var SIT_DM = {titulo:"No título", sem:"Sem título", fora:"Fora da DevMaster", so:"Só na DevMaster", outro:"Combustível e outros", paga:"Paga"};

// p = {c, s, itens (itensComissao), dm, data, hoje, proximaDe(rep) = próximo pagamento dela} → {reps:[...], paga:bool}
export function compararRemessa(p){
  var c = p.c, dm = p.dm, D = p.data, cod = {}, nomes = {}, out = {}, usado = {};
  Object.keys(dm.clientes||{}).forEach(function(k){ var x = dm.clientes[k]; x.conds.forEach(function(n){ cod[n] = k; }); var l = limpaNome(x.nome); (nomes[l] = nomes[l] || []).push(k); });
  var repDe = function(v){ return unico(c, nomeRepDoCodigo(p.s, v)) || "Código "+(v || "sem vendedor"); };
  var rep = function(n){ return out[n] = out[n] || {rep:n, acertos:0, kits:0, repos:0, recebido:0, calc:0, retida:0, direto:0, titulo:0, aberto:0, fora:0, lancado:0, linhas:[]}; };
  // 1. atendimentos do Admin: um por registro e representante
  var regs = {}; p.itens.forEach(function(i){ if(!i.dest) return;
    if(i.pixRep){ if(i.pagoDireto && i.dataRem===D) rep(i.dest).direto += i.valorPago; return; }
    if(dia(i.data)<dia(D)-45) return;
    var k = i.r.id+"|"+i.dest, x = regs[k] = regs[k] || {id:i.r.id, r:i.r, rep:i.dest, data:i.data, dataRem:i.dataRem, tipo:i.tipo==="kitnovo" ? "kits" : i.tipo==="repos" ? "repos" : "acertos", status:i.status, rec:0, calc:0, lib:0, motivo:"", g:[]};
    x.rec += i.loja ? 0 : i.valorPago; x.calc += i.comissao; if(i.confirmado) x.lib += i.comissao; else if(!x.motivo) x.motivo = i.motivo || "Aguardando o OK do Financeiro"; });
  var L = Object.keys(regs).map(function(k){ return regs[k]; }), porCli = {};
  L.forEach(function(x){ var m = x.r.manual||{}, ns = condicionaisDoRegistro(x.r).map(numero); x.conds = ns; x.cod = (m.codRev && dm.clientes[m.codRev] ? m.codRev : "") || ns.map(function(n){ return cod[n]; }).filter(Boolean)[0] || ((nomes[limpaNome(x.r.rev)]||[]).length===1 ? nomes[limpaNome(x.r.rev)][0] : ""); if(x.cod) (porCli[x.cod] = porCli[x.cod] || []).push(x); });
  // 2. comissão da DevMaster → atendimento da mesma cliente. Kit e devolução: pela condicional. Venda: o acerto mais perto (até 3 dias antes e 12 depois).
  dm.grupos.forEach(function(g, i){ var l = porCli[g.cli]||[], porCond = l.filter(function(x){ return x.conds.indexOf(g.doc)>=0; }), venda = g.tipos.indexOf("venda")>=0 || g.tipos.indexOf("diferenca")>=0, kit = g.tipos.indexOf("kit")>=0;
    var a = (!venda && (porCond.filter(function(x){ return kit ? x.tipo!=="acertos" : x.tipo==="acertos"; })[0] || null)) || l.filter(function(x){ var q = dia(g.data)-dia(x.data); return q>=-3 && q<=12 && (venda || !kit ? x.tipo==="acertos" : x.tipo!=="acertos"); }).sort(function(x, y){ return Math.abs(dia(g.data)-dia(x.data))-Math.abs(dia(g.data)-dia(y.data)); })[0];
    if(a){ a.g.push(g); usado[i] = 1; } });
  var tit = function(n){ return dm.titulos[n]; };
  // 3. cada atendimento no pagamento dele (tit = em título aberto; semTit = a DevMaster reconhece, mas ainda sem título)
  L.forEach(function(x){ var pago = 0, em = 0, sem = 0, vencs = [], ab = "", pagos = [];
    x.g.forEach(function(g){ sem += g.sem; Object.keys(g.tits).forEach(function(n){ var t = tit(n), v = g.tits[n]; if(!t){ sem += v; return; } if(vencs.indexOf(t.venc)<0) vencs.push(t.venc); if(t.saldo>0.009){ ab = !ab || t.venc<ab ? t.venc : ab; em += v; } else { pago += v; if(pagos.indexOf(n)<0) pagos.push(n); } }); });
    var dmTot = r2(pago+em+sem), quitado = pago>0.009 && em<=0.009 && sem<=0.009, ef = quitado ? vencs.sort()[vencs.length-1] : ab || (x.dataRem<p.hoje ? p.proximaDe(x.rep) : x.dataRem);
    if(ef!==D) return;
    var calc = r2(quitado ? x.calc : Math.max(0, x.calc-pago)), ret = r2(quitado ? 0 : Math.min(calc, Math.max(0, x.calc-x.lib))), R = rep(x.rep), sit = quitado ? "paga" : em>0.009 ? "titulo" : sem>0.009 ? "sem" : "fora";
    R[x.tipo]++; R.recebido += x.rec; R.calc += calc; R.retida += ret; if(sit==="sem" || sit==="fora") R.fora += calc;
    R.linhas.push({id:x.id+"|"+x.rep, regId:x.id, data:x.data, rev:x.r.rev, tipo:x.status, rec:r2(x.rec), calc:calc, dm:r2(quitado ? pago : em+sem), sit:sit, atrasado:!quitado && em<=0.009 && x.dataRem<D, motivo:quitado ? "" : x.motivo, manual:!!x.r.manual, dmTot:dmTot, tit:r2(em), semTit:quitado ? 0 : r2(sem), pago:r2(pago), pagos:pagos, rep:x.rep}); });
  // 4. títulos da data: valor por representante e o que só existe na DevMaster
  Object.keys(dm.titulos).forEach(function(n){ var t = tit(n); if(t.venc!==D) return; var R = rep(repDe(t.vend)); R.titulo += t.valor; R.aberto += t.saldo; });
  dm.grupos.forEach(function(g, i){ if(usado[i]) return; var v = 0, pg = 0, pgs = []; Object.keys(g.tits).forEach(function(n){ var t = tit(n); if(t && t.venc===D){ v += g.tits[n]; if(!(t.saldo>0.009)){ pg += g.tits[n]; pgs.push(n); } } }); if(!(v>0.009)) return;
    var outro = g.tipos.indexOf("combustivel")>=0 || !g.cli, cl = dm.clientes[g.cli]; rep(repDe(g.vend)).linhas.push({id:"dm"+i, regId:"", data:g.data, rev:cl ? cl.nome : outro ? "Combustível e outros" : g.cli, tipo:g.tipos.indexOf("kit")>=0 ? "Kit novo ou reposição" : g.tipos.indexOf("minima")>=0 ? "Devolução sem venda" : outro ? "" : "Venda", rec:g.base, calc:0, dm:r2(v), sit:outro ? "outro" : "so", atrasado:false, motivo:"", manual:false, pago:r2(pg), pagos:pgs}); });
  // 5. comissão que a DevMaster reconhece sem título e que nenhum atendimento do Admin explica: não entra no saldo, mas nunca fica escondida
  var soltas = dm.grupos.filter(function(g, i){ return !usado[i] && g.sem>0.009; }).map(function(g){ var cl = dm.clientes[g.cli]; return {rep:repDe(g.vend), data:g.data, rev:cl ? cl.nome : g.cli, cli:g.cli, doc:g.doc, tipos:g.tipos.join("+"), valor:g.sem}; });
  var porRep = {}; Object.keys(dm.titulos).forEach(function(n){ var t = tit(n); if(t.venc!==D) return; var k = repDe(t.vend); (porRep[k] = porRep[k] || []).push(n); });
  var reps = Object.keys(out).map(function(k){ var R = out[k], f = (c.fech||{})[chaveFech(D, k)] || {};
    R.lancado = (f.pagamentos||[]).reduce(function(t, x){ return t+(x.valor||0); }, 0); ["recebido", "calc", "retida", "direto", "titulo", "aberto", "fora", "lancado"].forEach(function(q){ R[q] = r2(R[q]); });
    R.titulos = porRep[k] || []; R.dif = r2(R.calc-R.titulo); R.saldo = r2(R.aberto+R.fora-(R.titulo>0.009 && R.aberto<=0.009 && R.fora<=0.009 ? 0 : R.direto+R.lancado));
    R.linhas.sort(function(a, b){ return a.data.localeCompare(b.data) || String(a.rev).localeCompare(String(b.rev)); }); return R; })
    .filter(function(R){ return R.linhas.length || R.titulo>0.009 || R.direto>0.009; }).sort(function(a, b){ return a.rep.localeCompare(b.rep); });
  return {reps:reps, paga:pagaNaDevmaster(dm, D), soltas:soltas};
}
// A remessa inteira já foi paga pela DevMaster? (tem título com esse vencimento e nenhum está em aberto)
export var PAGA_DM_ATE = "2026-12-21";   // até esta data tudo já foi pago pela DevMaster (Marcus, 28/12/2026): nunca gerar de novo
export function pagaNaDevmaster(dm, data){ if(data<=PAGA_DM_ATE) return true; var l = Object.keys((dm && dm.titulos) || {}).map(function(n){ return dm.titulos[n]; }).filter(function(t){ return t.venc===data; }); return l.length>0 && l.every(function(t){ return !(t.saldo>0.009); }); }
export function totalComparado(reps){ var o = {}; ["acertos", "kits", "repos", "recebido", "calc", "retida", "direto", "titulo", "dif", "saldo", "fora"].forEach(function(k){ o[k] = r2(reps.reduce(function(t, x){ return t+x[k]; }, 0)); }); return o; }

// Sorelly Admin · montagem — domain/posicao-estado.js
// POSIÇÃO DE FORNECEDORES E PRESTADORES A PARTIR DO ESTADO (Marcus, 20/12/2026). Peça PURA, sem tela e sem banco: a tela do Direcionar (coluna Disponível) e o SERVIDOR
// (src/server/trava-saldo-fornecedor.js, dentro da transação do módulo pag) usam EXATAMENTE a mesma conta. Só lê.
//   est = {pf, cp, dp:[pedidos do Direcionar], lancFin:[...], meios:[...], contas:[...]}   (dp = s.dp.pix; meios = s.lp.meios; contas = s.saldosContas.contas)
//   linha = linha do bloco Fornecedores e prestadores (fornecedoresDoMesPf / prestadoresServicoPf): {id, destinoId, saldo, itens?}
// Disponível da linha = mínimo entre o disponível da posição (saldo devedor − conferência − direcionados) e o que falta (saldo da linha).
// Pix já direcionado e que ainda NÃO virou lançamento no pf ("sem vínculo") também reserva: sem isso, dois operadores direcionando ao mesmo tempo usariam o mesmo saldo.
import { cartoesLancamento, fornDoDestino, contaDoDestino, janelasDoForn, mesAtual, mesMais, ehProdPecas, PT_FORN } from "@/apps/montagem/domain/pf";
import { creditoAplicado, resumoPoint } from "@/apps/montagem/domain/point-conta";   // 29/12/2026: crédito UTILIZADO da conta corrente da Point abate a obrigação do mês de destino
import { DIAS_FORN, fornecedoresDoMesPf, prestadoresServicoPf, limiteFornecedor } from "@/apps/montagem/domain/pf-mes";
import { etapasDirecionar, etapasDoCiclo } from "@/apps/montagem/domain/etapas-direcionar";
import { posicaoCiclo, somarPosicoes } from "@/apps/montagem/domain/posicao-fornecedor";

var r2 = function(n){ return Math.round((Number(n)||0)*100)/100; };

// chaves de janela ("fornId|AAAA-MM-DD") que a linha cobre
export function chavesDaLinha(x){
  var m = /^(?:fp|ps)(\d+)-(\d{4}-\d{2}-\d{2})$/.exec((x && x.id) || ""); if(m) return [m[1]+"|"+m[2]];
  var ks = []; ((x && x.itens) || []).forEach(function(l){ if(l.janela && ks.indexOf(l.janela)<0) ks.push(l.janela); }); return ks;
}
// {chave: posicao} das janelas das linhas dadas
export function posicoesPorChave(est, linhas){
  var out = {}, pf = est && est.pf; if(!pf || !pf.fornecedores || !pf.lancamentos) return out;
  var meses = {}; (linhas || []).forEach(function(x){ chavesDaLinha(x).forEach(function(k){ var lim = String(k).split("|")[1] || ""; if(lim.length>=7){ meses[lim.slice(0, 7)] = 1; var a = Number(lim.slice(0, 4)), mm = Number(lim.slice(5, 7))-1; meses[(mm<1 ? (a-1)+"-12" : a+"-"+String(mm).padStart(2, "0"))] = 1; } }); });
  var nMes = Object.keys(meses); if(!nMes.length) return out;
  var vinc = {}; pf.lancamentos.forEach(function(l){ if(l && !l.retirado && l.origemPix) vinc[l.origemPix] = 1; if(l && !l.retirado) (l.origensVinculadas || []).forEach(function(o){ vinc[o] = 1; }); });   // 29/12/2026: origem ligada a lançamento que já existia (pix-identidade.js) também é vínculo
  var dp = est.dp || [];
  var etD = etapasDirecionar({vinc:vinc, dp:dp, destinos:(est.cp && est.cp.destinos) || [], lancFin:est.lancFin || [], meios:est.meios || [], contas:est.contas || [], mq:pf.mqPassadas || []});
  // crédito utilizado da Point (pf.ptCreditoUsos): só lê quando há registro; sem registro a conta é exatamente a de antes. Cada mês de destino abate UMA obrigação (a primeira janela do mês).
  var credChave = creditoPorChave(pf);
  nMes.forEach(function(mes){ cartoesLancamento(pf, mes).grupos.forEach(function(g){ g.cards.forEach(function(cd){ if(out[cd.chave]) return;
    var v = etapasDoCiclo(pf, cd, dp, etD), ds = (cd.descSaiu || []).reduce(function(t, y){ return t+y.valor; }, 0), cu = credChave[cd.chave] || 0;
    out[cd.chave] = posicaoCiclo({negociado:cd.total, ajustes:Math.max(0, (cd.ajuste || 0)-ds), maquininha:cd.mq, direcionados:v.vDir, conferencia:v.vConf, confirmados:v.vOk, creditoUsado:cu}); }); }); });
  return out;
}
// {chave da janela: crédito utilizado em reais} da Point. Lista vazia ou ausente = {} (nenhuma leitura a mais, nenhuma mudança).
export function creditoPorChave(pf){
  var out = {}; if(!pf || !Array.isArray(pf.ptCreditoUsos) || !pf.ptCreditoUsos.length) return out;
  var porVenc = creditoAplicado(pf, PT_FORN).porVenc, js = janelasDoForn(pf, PT_FORN);
  Object.keys(porVenc).forEach(function(mes){ var j = js.filter(function(x){ return x.mes===mes; }).sort(function(a, b){ return String(a.limite).localeCompare(String(b.limite)); })[0]; if(j && porVenc[mes]>0) out[j.chave] = porVenc[mes]; });
  return out;
}
export function posDeLinha(posPorChave, x){ var ps = chavesDaLinha(x).map(function(k){ return posPorChave[k]; }).filter(Boolean); return ps.length ? somarPosicoes(ps) : null; }
export function dispDaLinha(posPorChave, x){ var p0 = posDeLinha(posPorChave, x); return p0 ? Math.max(0, Math.min(p0.disponivel, x.saldo)) : Math.max(0, x.saldo); }

// Disponível de CADA linha já sem a reserva "sem vínculo" do destino dela (a tela mostrava o saldo cheio e o servidor recusava: agora as duas contas dão o mesmo número).
// A reserva sem vínculo é do destino, não da janela: abate primeiro a linha que vence antes. Devolve {idDaLinha: disponível}.
export function dispDasLinhas(est, linhas, posPorChave){
  var pos = posPorChave || posicoesPorChave(est, linhas), out = {}, porDest = {};
  (linhas || []).forEach(function(x){ out[x.id] = dispDaLinha(pos, x); if(x.destinoId) (porDest[x.destinoId] = porDest[x.destinoId] || []).push(x); });
  Object.keys(porDest).forEach(function(id){ var sv = reservaSemVinculo(est, id); if(!(sv>0.005)) return;
    porDest[id].slice().sort(function(a, b){ return String(a.ate || "9999").localeCompare(String(b.ate || "9999")); }).forEach(function(x){ var tira = Math.min(out[x.id], sv); out[x.id] = r2(out[x.id]-tira); sv = r2(sv-tira); }); });
  return out;
}
// RESERVA "SEM VÍNCULO": dinheiro que o Direcionar já mandou (ou vai mandar) ao cadastro e que ainda NÃO está em Negociações (sem lançamento de mesma origem). Reserva até o lançamento existir.
// Vale para o CADASTRO, não para o destino: dois destinos ligados ao mesmo fornecedor dividem o mesmo saldo (antes cada destino tinha a sua reserva e a dívida era reservada duas vezes).
// Entra: (1) divisão Pix de pedido direcionado ou agendado; (2) a mesma divisão já CONFIRMADA no Direcionar quando o lançamento não nasceu (o dinheiro saiu: nunca some da conta),
// salvo se um lançamento manual do mesmo cadastro, mesmo valor e até 5 dias de distância já a cobre; (3) "Pagamento já realizado" parcial, enquanto o pedido está na fila.
// Não entra: destino de prestador da família (vai para o Financeiro familiar), Produção Casa (regra própria), cartão, link, dinheiro, pedido de exemplo.
var VIVO = {direcionado:1, agendamento:1};
// dinheiro CONFIRMADO sem lançamento só reserva quando a confirmação é desta data em diante: o que é mais antigo é achado de auditoria (decisão da direção), nunca bloqueio automático por histórico
export var SEM_VINCULO_CONFIRMADO_DESDE = "2026-12-20";
var recente = function(dia){ return !dia || dia>=SEM_VINCULO_CONFIRMADO_DESDE; };
var ehPixDiv = function(d, p){ return String((d && d.via) || (p && p.forma) || "pix")==="pix"; };
var diaDe = function(v){ if(!v) return ""; if(typeof v==="string" && /^\d{4}-\d{2}-\d{2}/.test(v)) return v.slice(0, 10); var t = new Date(v); return isNaN(t) ? "" : new Date(t.getTime()-3*3600e3).toISOString().slice(0, 10); };   // dia em Brasília
var diasEntre = function(a, b){ return Math.abs((Date.parse(a+"T12:00:00Z")-Date.parse(b+"T12:00:00Z"))/864e5); };
function etapasDoEstado(est){
  var pf = est.pf || {}, vinc = {}; (pf.lancamentos || []).forEach(function(l){ if(l && !l.retirado && l.origemPix) vinc[l.origemPix] = 1; if(l && !l.retirado) (l.origensVinculadas || []).forEach(function(o){ vinc[o] = 1; }); });
  return etapasDirecionar({vinc:vinc, dp:est.dp || [], destinos:(est.cp && est.cp.destinos) || [], lancFin:est.lancFin || [], meios:est.meios || [], contas:est.contas || [], mq:pf.mqPassadas || []});
}
// cadastro do pf ligado ao destino: a MESMA ligação da ponte do Direcionar (state/reducer.js: fornDoDestino para FORNECEDOR, contaDoDestino para prestador e representante)
function fornDoDest(est, destinoId){
  var d = ((est.cp && est.cp.destinos) || []).filter(function(z){ return z && z.id===destinoId; })[0]; if(!d || d.prestFamId) return null;   // prestador da família: a ponte lança no Financeiro familiar, nunca em Negociações
  try { var f = (d.tipo==="FORNECEDOR" ? fornDoDestino(est.pf, d.nome, d.fornId) : contaDoDestino(est.pf, d.nome, d.fornId)) || null; return f && !ehProdPecas(f) ? f : null; } catch(x){ return null; }   // Produção Casa tem regra própria (obrigação por ciclo): fora desta trava
}
export function cadastroDoDestino(est, destinoId){ return est && est.pf ? fornDoDest(est, destinoId) : null; }
// todos os destinos (fornecedor ou prestador da empresa) ligados ao mesmo cadastro do destino dado; sem cadastro, só ele mesmo
export function destinosDoCadastro(est, destinoId){
  var f = cadastroDoDestino(est, destinoId); if(!f) return [destinoId];
  var ids = ((est.cp && est.cp.destinos) || []).filter(function(z){ if(!z || (z.tipo!=="FORNECEDOR" && z.tipo!=="PRESTADOR")) return false; var g = fornDoDest(est, z.id); return !!g && g.id===f.id; }).map(function(z){ return z.id; });
  return ids.indexOf(destinoId)<0 ? ids.concat([destinoId]) : ids;
}
// lista das reservas sem vínculo do cadastro do destino: [{valor, janela, origem, confirmado}]
export function reservasSemVinculo(est, destinoId){
  var pf = est && est.pf, vinc = {}, out = []; ((pf && pf.lancamentos) || []).forEach(function(l){ if(l && !l.retirado && l.origemPix) vinc[String(l.origemPix).split("~")[0]] = 1; if(l && !l.retirado) (l.origensVinculadas || []).forEach(function(o){ vinc[String(o).split("~")[0]] = 1; }); });
  var ids = {}, f = cadastroDoDestino(est, destinoId); destinosDoCadastro(est, destinoId).forEach(function(id){ ids[id] = 1; });
  var manuais = f ? ((pf && pf.lancamentos) || []).filter(function(l){ return l && !l.retirado && !l.origemPix && !l.auto && l.fornId===f.id; }) : [], usado = {};
  var coberto = function(valor, dia){ var c = manuais.filter(function(l){ return !usado[l.id] && Math.round((Number(l.valor) || 0)*100)===Math.round(valor*100) && (!dia || !l.data || diasEntre(String(l.data).slice(0, 10), dia)<=5); })[0]; if(c) usado[c.id] = 1; return !!c; };
  var etD = null;
  ((est && est.dp) || []).forEach(function(p){ if(!p || p.exemplo || p.demo) return;
    if(p.status==="fila"){   // "Pagamento já realizado" parcial: o dinheiro já foi; o pedido ainda não fechou e por isso não há lançamento
      (Array.isArray(p.recebimentos) ? p.recebimentos : []).forEach(function(z, n){ if(!z || z.estornadoEm || z.desfeitaEm || !ids[z.destinoId] || String(z.via || "pix")!=="pix") return; var v = Number(z.valor) || 0; var dz = diaDe(z.data || z.ts); if(!(v>0) || !recente(dz) || coberto(v, dz)) return; out.push({valor:v, janela:"", origem:p.id+"@"+(z.id || n), confirmado:true}); });
      return; }
    if(!VIVO[p.status]) return;
    (Array.isArray(p.divisoes) ? p.divisoes : []).forEach(function(d, k){ if(!d || !ids[d.destinoId] || !ehPixDiv(d, p) || vinc[p.id+"#"+k]) return; var v = Number(d.valor) || 0; if(!(v>0)) return;
      if(!etD) etD = etapasDoEstado(est); var x = etD[p.id+"#"+k], conf = !!(x && x.et>=3) || !!p.fechadoPorSaldo;
      var dc = conf ? diaDe(p.confirmadoEm || p.confirmadoRegistroEm) : ""; if(conf && (!recente(dc) || coberto(v, dc))) return;   // confirmado e já lançado à mão em Negociações: não conta duas vezes
      out.push({valor:v, janela:d.janela || "", origem:p.id+"#"+k, confirmado:conf}); }); });
  return out;
}
export function reservaSemVinculo(est, destinoId){ return r2(reservasSemVinculo(est, destinoId).reduce(function(t, x){ return t+x.valor; }, 0)); }
// linhas do bloco Fornecedores e prestadores (sem Produção Casa, que tem regra própria) — as mesmas que a tela mostra no modo padrão
export function linhasDoDestino(est, destinoId){
  var pf = est && est.pf; if(!pf || !pf.fornecedores || !pf.pedidos) return [];
  return fornecedoresDoMesPf(pf, est.cp, false, DIAS_FORN).concat(prestadoresServicoPf(pf, est.cp, false, limiteFornecedor().slice(0, 7))).filter(function(x){ return x.destinoId===destinoId; });
}
// disponível do destino: soma das linhas abertas do CADASTRO menos a reserva sem vínculo. semPosicao = o destino não tem negociação aberta (a trava não se aplica).
// janelasExtra = janelas ("cadastro|AAAA-MM-DD") que a própria gravação escolheu (Adiantar próximo mês): entram mesmo fora do horizonte das linhas, senão o adiantamento legítimo era recusado.
export function disponivelDoDestino(est, destinoId, janelasExtra){
  // módulo que não carregou NUNCA vira "sem posição" (que desliga o limite) nem reserva zero: sai dito, e quem chama decide (a tela avisa; o servidor já falha fechado).
  // Conteúdo vazio ({}) ou sem as listas também é "não carregado": antes um pf vazio dava "sem posição" e um Pix de qualquer valor passava.
  var pf = est && est.pf, falta = ["pf", "cp", "dp"].filter(function(k){ return !est || est[k]==null; });
  if(pf && !(Array.isArray(pf.fornecedores) && Array.isArray(pf.pedidos) && Array.isArray(pf.lancamentos)) && falta.indexOf("pf")<0) falta.push("pf");
  if(est && est.cp && !Array.isArray(est.cp.destinos) && falta.indexOf("cp")<0) falta.push("cp");
  if(falta.length) return {semPosicao:false, naoCarregado:falta, disponivel:0, saldo:0, semVinculo:0};
  var linhas = linhasDoDestino(est, destinoId), f = fornDoDest(est, destinoId);
  // destino ligado ao cadastro pelo código (fornId) com NOME diferente, ou inativo: a ponte que cria o lançamento acha o cadastro pelo código, então a trava também acha
  if(f){ var re = new RegExp("^(?:fp|ps)"+f.id+"-"), tem = {}; linhas.forEach(function(x){ tem[x.id] = 1; });
    fornecedoresDoMesPf(pf, est.cp, false, DIAS_FORN).concat(prestadoresServicoPf(pf, est.cp, false, limiteFornecedor().slice(0, 7))).forEach(function(x){ if(re.test(x.id) && !tem[x.id]){ tem[x.id] = 1; linhas.push(x); } }); }
  // janelas cobertas pelas linhas e as escolhidas pela gravação (só do próprio cadastro, depois do horizonte)
  var ate = limiteFornecedor(), coberta = {}; linhas.forEach(function(x){ chavesDaLinha(x).forEach(function(k){ coberta[k] = 1; }); });
  var extras = []; (f ? janelasExtra || [] : []).forEach(function(k){ var m = /^(\d+)\|(\d{4}-\d{2}-\d{2})$/.exec(String(k || "")); if(!m || Number(m[1])!==Number(f.id) || coberta[k] || m[2]<=ate) return; coberta[k] = 1; extras.push({id:"fp"+f.id+"-"+m[2], saldo:0, chave:k}); });
  // reserva sem vínculo: a que aponta para uma janela futura fora desta conta reserva a própria janela, não as de agora
  var sv = 0, svJan = {}; reservasSemVinculo(est, destinoId).forEach(function(x){ var m = /\|(\d{4}-\d{2}-\d{2})$/.exec(x.janela || ""); if(m && m[1]>ate) svJan[x.janela] = r2((svJan[x.janela] || 0)+x.valor); else sv = r2(sv+x.valor); });
  // cada data futura escolhida tem o SEU disponível (o adiantamento não usa o saldo das datas de agora, nem o contrário)
  var dExtra = 0, sExtra = 0, porJanela = {}; if(extras.length){ var pe = posicoesPorChave(est, extras); extras.forEach(function(x){ var p1 = pe[x.chave], dj = p1 ? r2(Math.max(0, p1.disponivel-(svJan[x.chave] || 0))) : 0; porJanela[x.chave] = dj; dExtra += dj; if(p1) sExtra += Math.max(0, p1.saldoDevedor); }); }
  if(!linhas.length && !extras.length){
    // nenhuma linha aberta. Se a dívida está toda COBERTA POR RESERVA (Pix direcionado ou em conferência, ainda não confirmado), o destino TEM posição e o disponível é zero:
    // antes a janela coberta saía da lista, a posição virava "sem posição" e um segundo operador reservava por cima (reserva maior que a dívida, sem autorização).
    var cob = f ? reservadasDoForn(est, f.id) : null;
    if(!cob) return sv>0.005 ? {semPosicao:false, cobertoPorReserva:true, disponivel:0, saldo:0, semVinculo:sv, linhas:0} : {semPosicao:true, disponivel:0, saldo:0, semVinculo:0};   // dívida já coberta por dinheiro que saiu e ainda não está em Negociações: tem posição, disponível zero
    return {semPosicao:false, cobertoPorReserva:true, disponivel:r2(Math.max(0, cob.disponivel-sv)), saldo:cob.saldo, semVinculo:sv, linhas:0};
  }
  var pos = posicoesPorChave(est, linhas), disp = dExtra, saldo = sExtra;
  linhas.forEach(function(x){ disp += dispDaLinha(pos, x); saldo += Math.max(0, x.saldo); });   // `saldo` aqui = o que FALTA nas linhas abertas (conta o Pix ainda não confirmado como pago); o saldo DEVEDOR de cada obrigação é posicaoCiclo().saldoDevedor
  var base = r2(Math.max(0, disp-dExtra-sv));   // datas de agora: linhas abertas menos a reserva sem vínculo que não aponta para data futura
  return {semPosicao:false, disponivel:r2(base+dExtra), disponivelBase:base, porJanela:porJanela, saldo:r2(saldo), semVinculo:sv, linhas:linhas.length+extras.length};
}
// janelas recentes do cadastro (mês atual e 3 anteriores, e as seguintes) que têm reserva viva (Direcionado ou Conferência): {disponivel, saldo} somados. null = nenhuma reserva.
function reservadasDoForn(est, fornId){
  // o MESMO horizonte das linhas abertas (3 meses para trás até o limite do Direcionar: fim do mês ou hoje + 10 dias): janela futura fora do horizonte não entra, senão o resultado dependeria da ordem das reservas
  var desde = mesMais(mesAtual(), -3), ate = limiteFornecedor(), falsas = janelasDoForn(est.pf, fornId).filter(function(j){ return j.mes>=desde && j.limite<=ate; }).map(function(j){ return {id:"fp"+fornId+"-"+j.limite, saldo:0}; });
  if(!falsas.length) return null;
  var pos = posicoesPorChave(est, falsas), disp = 0, saldo = 0, n = 0;
  var dentro = {}; falsas.forEach(function(x){ chavesDaLinha(x).forEach(function(k){ dentro[k] = 1; }); });   // posicoesPorChave devolve o mês inteiro: só as janelas do horizonte contam
  Object.keys(pos).forEach(function(k){ if(!dentro[k]) return; var p = pos[k]; if(!(p.reservado>0.005)) return; n++; disp += p.disponivel; saldo += Math.max(0, p.saldoDevedor); });
  return n ? {disponivel:r2(disp), saldo:r2(saldo)} : null;
}

// POINT (29/12/2026): os números NOMEADOS do mês com a MESMA posição que a coluna Disponível e a trava do servidor usam. est como acima; mes = "AAAA-MM" (mês da parcela na conta corrente).
// Devolve o resumoPoint (dívida acumulada, negociação mensal, pago no mês, crédito disponível, crédito utilizado, ainda direcionável) + posicao (posicaoCiclo da janela do mês, ou null).
export function posicaoPoint(est, mes, o){
  var pf = est && est.pf; if(!pf || !Array.isArray(pf.fornecedores) || !Array.isArray(pf.pedidos) || !Array.isArray(pf.lancamentos)) return null;
  var js = janelasDoForn(pf, PT_FORN).filter(function(j){ return j.mes===mes; }).sort(function(a, b){ return String(a.limite).localeCompare(String(b.limite)); });
  var pos = js.length ? posDeLinha(posicoesPorChave(est, js.map(function(j){ return {id:"fp"+PT_FORN+"-"+j.limite, saldo:0}; })), {itens:js.map(function(j){ return {janela:j.chave}; })}) : null;
  return Object.assign(resumoPoint(pf, PT_FORN, {hoje:(o && o.hoje) || "", mes:mes, posicao:pos}), {posicao:pos});
}

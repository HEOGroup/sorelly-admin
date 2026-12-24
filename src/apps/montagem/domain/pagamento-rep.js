// Sorelly Admin · montagem — domain/pagamento-rep.js
// Pagamentos da representante no acerto (app dela): ela informa só FORMA + VALOR e SOLICITA A CONTA; o app nunca espera (segue para os brindes etc.).
// O pedido sobe NA HORA no Controle de pagamentos (Financeiro) como um lançamento s.lancFin de origem "rep" (id "LFR_P"+kitId, uma linha por pagamento, ligada pelo `pid`).
// Pix/link/crédito/débito pedem conta: dinheiro, acerto com loja e Pix representante não pedem (não passam por aqui).
// Quem resolve: regra automática do Financeiro (domain/pix-regras.js, inclusive a conta fixa da representante) ou qualquer pessoa que pode definir contas (podeConferirPag).
// Quando a conta chega, o app da representante avisa e o nome da conta é gravado no pagamento do acerto (acertosConsignado[].pagamentos[].descricao).
import { pxAplicar } from "@/apps/montagem/domain/pix-regras";
import { contasDefinidas, contasEnviadas } from "@/apps/montagem/domain/atendimento-interno";
import { bancoDaConta } from "@/apps/montagem/lib/mensagem-pix";
import { contaPublica } from "@/apps/montagem/lib/pagamento-publico";   // 17/12/2026: o nome da conta que a representante vê (conta = o texto interno, que o Consolidado usa)
import { mesmaConta } from "@/apps/montagem/lib/nome-conta";
import { descricaoDaConta } from "@/apps/montagem/domain/rep-rotulo-conta";   // 20/12/2026: a função única do texto "destino · conta" (sem repetir o nome)

var FORMAS_PEDEM_CONTA = ["pix", "link", "credito", "debito"];
var pedeConta = function(forma){ return FORMAS_PEDEM_CONTA.indexOf(forma)>=0; };
var idPedidoRep = function(kitId){ return "LFR_P"+kitId; };
var pedidoDe = function(lancFin, kitId){ return (lancFin||[]).find(function(x){ return x.id===idPedidoRep(kitId); }) || null; };

// cria/atualiza o pedido do kit com mais um pagamento e já aplica o que as regras decidem sozinhas
function repPedirConta(lancFin, px, a, agora){
  var lf0 = lancFin || [], id = idPedidoRep(a.kitId), ant = lf0.find(function(x){ return x.id===id; });
  var linha = {tipo:"pagamento", forma:a.forma, valor:a.valor, isento:false, pid:a.pid, parcelas:a.parcelas||1, data:a.data||"", pedidoTs:agora, enviada:false, maqRep:(a.forma==="credito" || a.forma==="debito") ? String(a.maqRep||"").slice(0, 120) : "", divida:Math.round((Number(a.divida)||0)*100)/100,
    partes:[{descricao:"", valor:a.valor, comprovante:a.anexo && a.anexo.dados ? {nome:a.anexo.nome, url:a.anexo.dados} : null, ok:false}]};
  var base = ant ? Object.assign({}, ant, {linhas:ant.linhas.filter(function(l){ return l.pid!==a.pid; }).concat([linha]), conferido:false})
    : {id:id, origem:"rep", pedidoRep:a.kitId, repAcertoId:null, nome:a.rev, por:a.rep, enviadoTs:agora, etapaComprovantes:true, finalizado:true, conferido:false, linhas:[linha]};
  var novo = pxAplicar(px, base, lf0);
  return ant ? lf0.map(function(x){ return x.id===id ? novo : x; }) : [novo].concat(lf0);
}
// a representante apagou o pagamento antes de registrar o acerto: some do pedido (e o pedido some se ficar vazio)
function repRemoverPedido(lancFin, kitId, pid){
  var id = idPedidoRep(kitId);
  return (lancFin||[]).map(function(x){ if(x.id!==id) return x;
    var ls = x.linhas.filter(function(l){ return l.pid!==pid; });
    return ls.length ? Object.assign({}, x, {linhas:ls}) : null; }).filter(Boolean);
}
// CANCELAR COM HISTÓRICO (01/12/2026): a linha sai dos pagamentos do acerto (não conta como recebido) e fica guardada em cancelados, com motivo, quem e quando; o comprovante dela passa para a linha mantida (refPid), se essa ainda não tem
function repCancelarPedido(lancFin, kitId, pid, refPid, motivo, por){
  var id = idPedidoRep(kitId);
  return (lancFin||[]).map(function(x){ if(x.id!==id) return x;
    var l = (x.linhas||[]).filter(function(q){ return q.pid===pid; })[0]; if(!l) return x;
    var comp = (l.partes||[]).map(function(p){ return p.comprovante; }).filter(Boolean)[0] || null;
    var canc = Object.assign({}, l, {canceladaEm:Date.now(), canceladaPor:por||"", motivoCancelamento:motivo||"", duplicadaDe:refPid||""});
    var ls = x.linhas.filter(function(q){ return q.pid!==pid; }).map(function(q){
      if(!refPid || q.pid!==refPid || !comp) return q;
      return Object.assign({}, q, {partes:(q.partes||[]).map(function(p, i){ return i===0 && !p.comprovante ? Object.assign({}, p, {comprovante:comp}) : p; })}); });
    return Object.assign({}, x, {linhas:ls, cancelados:(x.cancelados||[]).concat([canc])}); });
}
// situação de um pagamento para a representante: aguardando a conta, conta recebida ou já pago (maquininha única)
function estadoPagRep(lancFin, kitId, pid){
  var lf = pedidoDe(lancFin, kitId), l = lf && lf.linhas.find(function(x){ return x.pid===pid; });
  if(!l) return null;
  var def = contasDefinidas(l) && contasEnviadas(l), ps = l.partes || [];
  return {aguardando:!def, publica:def ? ps.map(contaPublica).filter(Boolean).join(" + ") : "", itens:def ? ps : [], conta:def ? ps.map(function(q){ return q.descricao; }).join(" + ") : "", partes:def ? ps.map(function(q){ return q.descricao; }) : [], valores:def ? ps.map(function(q){ return Number(q.valor)||0; }) : [], auto:l.auto || "", ts:l.pedidoTs || (lf && lf.enviadoTs) || 0, pago:def && ps.every(function(q){ return q.ok; }), comp:ps.some(function(q){ return !!q.comprovante; }), forma:l.edPag ? l.forma : "", parcelas:l.edPag ? l.parcelas : 0};   // 08/12/2026: tipo e parcelas corrigidos pelo Marcus voltam para o acerto dela
}
// pagamentos do pedido no formato do formulário do acerto (se a representante sair da tela e voltar antes de registrar)
function pagamentosDoPedido(lancFin, kitId, st){
  var lf = pedidoDe(lancFin, kitId); if(!lf) return [];
  return lf.linhas.filter(function(l){ return l.pid; }).map(function(l){ var q = (l.partes||[])[0] || {}, c = q.comprovante;
    var desc = contasDefinidas(l) && contasEnviadas(l) ? l.partes.map(function(z){ return z.descricao; }).join(" + ") : ""; if(st && l.forma==="pix") desc = rotuloPixDaConta(st, desc);   // o Consolidado só reconhece o rótulo da forma de pagamento
    return Object.assign({forma:l.forma, descricao:desc, parcelas:l.parcelas||1, data:l.data||"", valor:l.valor, anexo:c ? {nome:c.nome, tipo:"", dados:c.url, tamanho:0} : null, pid:l.pid}, l.divida!=null ? {divida:l.divida} : {}); });
}
// O Direcionar grava "Destino · conta" (ex.: "CNPJ 34 · Sorelly Atacadista · Safra 34"); o Consolidado e as Comissões só reconhecem o rótulo da forma de pagamento (ex.: "PIX - SAFRA - 34"). Esta função traduz um para o outro (banco + número do CNPJ); se não achar, mantém o texto (Marcus, 04/11/2026: o Pix tem que cair na coluna da conta).
var semAcento = function(x){ return String(x||"").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim(); };
function rotuloPixDaConta(st, desc){
  var fp = (st.formasPagamento||[]).find(function(f){ return f.k==="pix"; }); if(!fp || !desc) return desc;
  return String(desc).split(" + ").map(function(parte){
    if((fp.descricoes||[]).indexOf(parte)>=0) return parte;
    var ultimo = parte.split(" · ").pop(), conta = ((st.saldosContas||{}).contas||[]).find(function(c){ return semAcento(c.nome)===semAcento(ultimo); }); if(!conta) return parte;
    var exato = (fp.descricoes||[]).find(function(d){ return d==="PIX - "+conta.nome; }); if(exato) return exato;   // o cadastro das chaves cria o rótulo "PIX - " + nome da conta
    var banco = semAcento(bancoDaConta(conta.nome)).split(" ")[0], cnpj = String(conta.bloco||"").replace(/\D/g, "");
    var re = cnpj ? new RegExp("(^|[^0-9])"+cnpj+"([^0-9]|$)") : null;
    var ach = (fp.descricoes||[]).find(function(d){ var x = semAcento(d); return x.indexOf(banco)>=0 && (!re || re.test(x)); });
    return ach || parte; }).join(" + ");
}
// o rótulo já é um que o Consolidado reconhece? (todas as partes são "PIX - ..." ou estão na lista de descrições da forma Pix)
function rotuloReconhecido(st, desc){
  if(!desc) return false;
  var fp = (st.formasPagamento||[]).find(function(f){ return f.k==="pix"; }), lista = (fp && fp.descricoes) || [];
  return String(desc).split(" + ").every(function(p){ return /^PIX - /i.test(p) || lista.indexOf(p)>=0; });
}
// ISOLAMENTO DE PAGAMENTOS (01/12/2026): um pagamento (pid) pertence a UM atendimento. O rascunho da tela (aparelho e servidor) guardava o formulário do atendimento anterior com o código da próxima revendedora e devolvia o Pix dela no acerto seguinte (Isabelly -> Alessandra, R$ 1.015,20). Esta função tira do formulário todo pagamento cujo pid já está num acerto REGISTRADO de outro kit. Nada é apagado dos acertos gravados.
function pagamentosDoProprioAtendimento(acertos, kitId, pagamentos){
  var dono = {}; (acertos||[]).forEach(function(r){ if(!r || r.tipo!=="acerto" || String(r.kitId)===String(kitId)) return; (r.pagamentos||[]).forEach(function(p){ if(p && p.pid) dono[p.pid] = r.kitId; }); });
  var ls = pagamentos||[]; return ls.some(function(p){ return p && p.pid && dono[p.pid]!=null; }) ? ls.filter(function(p){ return !(p && p.pid && dono[p.pid]!=null); }) : ls;
}
// PAGAMENTO DE ATENDIMENTO ANTERIOR (18/12/2026, Bruna, caso Beatriz de Mello Aparicio): o acerto de 25/11 ficou sem registro e o kit continuou aberto. No acerto de 18/12, no mesmo kit,
// o Pix de 25/11 (R$ 454,50, já confirmado) voltou sozinho para a tela, cobriu o valor novo e ela não conseguiu pedir a conta. Pagamento com data de mais de 15 dias antes do acerto é de outra visita: não volta para o formulário.
var DIAS_PAG_ATENDIMENTO = 15;
// 23/12/2026 (Jessica Castro, caso Maria Luiza Costa Maciel): link de pagamento é gravado SEM data. Os 2 links de 26/11 (R$ 1.400,00 e R$ 115,60, já confirmados)
// passavam pelo filtro e voltavam no acerto de 23/12. Sem data, vale o dia em que o pagamento foi lançado, que está no próprio pid ("p" + Date.now() em base 36, novoPidPag).
function dataDoPag(p){
  var dt = String((p && p.data) || ""); if(/^\d{4}-\d{2}-\d{2}/.test(dt)) return dt.slice(0, 10);
  var m = /^p([0-9a-z]{8})/.exec(String((p && p.pid) || "")); if(!m) return "";
  var ts = parseInt(m[1], 36); if(!(ts>Date.UTC(2025, 0, 1)) || ts>Date.now()+86400000) return "";
  return new Date(ts).toISOString().slice(0, 10);
}
function pagamentosRecentes(pagamentos, hojeISO){
  var lim = new Date(String(hojeISO||"")+"T12:00:00"); if(isNaN(lim)) return pagamentos||[];
  lim.setDate(lim.getDate()-DIAS_PAG_ATENDIMENTO); var corte = lim.toISOString().slice(0, 10);
  return (pagamentos||[]).filter(function(p){ var dt = dataDoPag(p); return !dt || dt>=corte; });
}
// QUANTO JÁ FOI PEDIDO AO FINANCEIRO NESTE ATENDIMENTO (23/12/2026, Jessica, caso Lethicia Cordeiro Alves): o acerto de 30/11 ficou sem registro e o kit continuou aberto.
// No acerto de 23/12, no mesmo kit, o aviso dizia "Este acerto já tem R$ 1.042,40 pedido ao financeiro" (os Pix de 30/11) e travava o pedido novo. Mesma regra de pagamentosRecentes:
// pedido recebido há mais de 15 dias é de outra visita e não conta. Pedido sem data conta (como antes). Usado no aviso da tela e na trava do reducer (REP_PAG pedir).
function jaPedidoNoAtendimento(dpPix, kitId, agoraMs){
  var corte = (Number(agoraMs) || Date.now()) - DIAS_PAG_ATENDIMENTO*86400000;
  return (dpPix||[]).filter(function(x){ return x && x.origem==="rep" && x.kitId===kitId && x.status!=="cancelado" && !(Number(x.recebidoEm)>0 && Number(x.recebidoEm)<corte); })
    .reduce(function(t, x){ return t+(Number(x.valor)||0); }, 0);
}
// Mesma regra para as CONDICIONAIS:o acerto da Alessandra (30/11/2026) levou as 2 condicionais da Isabelly junto com a dela (095245) pelo mesmo rascunho. Uma condicional já registrada num acerto de OUTRO kit não entra de novo.
function condicionaisDoProprioAtendimento(acertos, kitId, nums){
  var dono = {}; (acertos||[]).forEach(function(r){ if(!r || r.tipo!=="acerto" || String(r.kitId)===String(kitId)) return; (r.condicionaisSelecionadas||[]).forEach(function(n){ dono[n] = r.kitId; }); });
  var ls = nums||[]; return ls.some(function(n){ return dono[n]!=null; }) ? ls.filter(function(n){ return dono[n]==null; }) : ls;
}
// o que já pertence a outro acerto registrado: o reducer RECUSA o registro (sem apagar nada) e a tela mostra o aviso
function conflitosDeAtendimento(acertos, kitId, pagamentos, nums){
  var pg = (pagamentos||[]).filter(function(p){ return p && p.pid; }), pids = pg.length ? pg.map(function(p){ return p.pid; }).filter(function(x){ return pagamentosDoProprioAtendimento(acertos, kitId, pg).every(function(q){ return q.pid!==x; }); }) : [];
  var cs = (nums||[]).filter(function(n){ return condicionaisDoProprioAtendimento(acertos, kitId, nums).indexOf(n)<0; });
  return {pids:pids, conds:cs, ha:pids.length>0 || cs.length>0};
}
// grava o nome da conta nos pagamentos já registrados do acerto (e liga o pedido ao acerto); devolve o estado (o mesmo objeto se nada mudou)
// LOOP ENTRE NAVEGADORES (30/11/2026): cada navegador recalcula a descrição com as formas de pagamento e as contas que ELE tem. Quando dois navegadores tinham
// dados diferentes, um gravava "PIX - Itaú Marco PJ" e o outro "Itaú Marco PJ · Itaú Marco PJ", sem parar: o acerto inteiro (com os PDFs) ia ao banco a cada 30 s
// (cerca de 10 GB por dia no histórico). Regra: nunca trocar uma descrição já reconhecida por uma que este navegador não reconhece. Assim todos convergem para o rótulo certo.
function sincContasRep(st){
  var mud = false, lfs = st.lancFin || [];
  var ac = (st.acertosConsignado||[]).map(function(r){
    if(r.tipo!=="acerto" || !(r.pagamentos||[]).some(function(p){ return p.pid; })) return r;
    var lf = pedidoDe(lfs, r.kitId); if(!lf) return r;
    // EDITAR ACERTO DA DIREÇÃO (08/12/2026, Marcus: "não quero uma correção que funcione só no Direcionar"): o lançamento é a fonte única.
    // Pagamento retirado ou juntado pela edição sai da lista do acerto (fica em pagRetiradosDirecao, com a data); pagamento novo da edição entra.
    var ret = (lf.edAcerto && lf.edAcerto.retirados) || {}, saiu = r.pagamentos.filter(function(p){ return p.pid && ret[p.pid] && !lf.linhas.some(function(x){ return x && x.pid===p.pid; }); });
    var novasEd = lf.linhas.filter(function(x){ return x && x.tipo==="pagamento" && x.edAc && x.criadaPor && x.pid && !r.pagamentos.some(function(p){ return p.pid===x.pid; }); });
    var ps = r.pagamentos.filter(function(p){ return saiu.indexOf(p)<0; }).map(function(p){ if(!p.pid) return p;
      var l = lf.linhas.find(function(x){ return x.pid===p.pid; });
      if(!l) return p;
      // VALOR CORRIGIDO (IA ou Marcus, 05/12/2026): o valor operacional do pagamento do acerto segue o do lançamento (fonte única); o informado original fica em corr.orig. Os totais e o Consolidado leem este valor.
      if(l.corr && l.corr.hist && l.corr.hist.length && (Math.round((Number(p.valor)||0)*100)!==l.corr.atual || !p.corr || p.corr.hist.length!==l.corr.hist.length)) p = Object.assign({}, p, {valor:l.corr.atual/100, corr:l.corr});
      if(l.edPag && (p.forma!==l.forma || Number(p.parcelas||1)!==Number(l.parcelas||1))) p = Object.assign({}, p, {forma:l.forma, parcelas:l.parcelas, edPag:l.edPag});   // modo e parcelas trocados pela direção
      if(!(contasDefinidas(l) && contasEnviadas(l))) return p;
      var d = l.partes.map(function(q){ return q.descricao; }).join(" + "); if(l.forma==="pix") d = rotuloPixDaConta(st, d);
      if(p.descricao===d || (String(p.descricao||"").split(" + ").length===String(d).split(" + ").length && mesmaConta(p.descricao, d))) return p;   // mesma conta escrita de outro jeito ("ITAU MARCO PJ", "PIX - Itaú Marco PJ"): mantém o rótulo gravado, nunca cria conta nova (06/12/2026)   // 08/12/2026: "Ligia (Didi) + Itaú Marco PJ" → "Itaú Marco PJ" (junção da direção) NÃO é a mesma conta: o acerto passa a mostrar só a conta que recebeu
      if(l.forma==="pix" && rotuloReconhecido(st, p.descricao) && !rotuloReconhecido(st, d)) return p;   // não piora o que já está certo (ver LOOP ENTRE NAVEGADORES)
      return Object.assign({}, p, {descricao:d}); });
    novasEd.forEach(function(x){ ps.push({pid:x.pid, data:x.data||"", forma:x.forma, valor:Number(x.valor)||0, divida:0, parcelas:x.parcelas||1, descricao:(x.partes||[]).map(function(q){ return q.descricao; }).filter(Boolean).join(" + "), edAc:x.edAc, comprovanteNoFinanceiro:true}); });
    if(!saiu.length && !novasEd.length && ps.every(function(p, i){ return p===r.pagamentos[i]; })) return r;
    var extra = saiu.length ? {pagRetiradosDirecao:(r.pagRetiradosDirecao||[]).concat(saiu.map(function(p){ var q = Object.assign({}, p, {retiradoEm:ret[p.pid]}); delete q.anexo; return q; }))} : {};
    mud = true; return Object.assign({}, r, {pagamentos:ps}, extra);
  });
  return mud ? Object.assign({}, st, {acertosConsignado:ac}) : st;
}

// CÓDIGO DE PAGAMENTO ÚNICO POR ACERTO (02/12/2026, Lucas): o Pix de R$ 58,00 da Flavia saiu com o pid do Pix de R$ 141,00 da Luana (acerto anterior da mesma representante)
// e não entrou no Direcionar. true = este pid já está em pedido de OUTRO kit (fila do Direcionar ou Controle de pagamentos).
function pidEmOutroKit(s, pid, kitId){ if(!pid) return false; var k = String(kitId||"");
  if(((s && s.dp && s.dp.pix) || []).some(function(x){ return x && x.pid===pid && String(x.kitId||"")!==k; })) return true;
  return ((s && s.lancFin) || []).some(function(x){ return x && x.origem==="rep" && x.id!==idPedidoRep(k) && (x.linhas||[]).some(function(l){ return l && l.pid===pid; }); }); }
var novoPidPag = function(){ return "p"+Date.now().toString(36)+Math.floor(Math.random()*46656).toString(36); };
// 07/12/2026 (Marcus, caso Lysie/Tayna, acerto 475): Pix que o Financeiro dividiu em mais de uma conta = uma parte por conta, cada uma com o seu valor.
// Antes ia tudo numa parte só, com os nomes das contas juntos e sem valor, e a representante via duas contas sem saber quanto mandar em cada uma.
// 11/12/2026 (rodada 1 dos cadastros): `extra(descricao, divisao)` (opcional) devolve os campos que a parte nova guarda a mais: a identidade da conta e a instrução definida
// (lib/chave-da-parte.js › identidadeEInstrucao). Só entra quando a parte é de UMA conta; parte com contas juntas ("A + B") fica como antes.
// 20/12/2026 (rodada do Direcionar, defeito "Conta · Conta"): o TEXTO da parte sai de descricaoDaConta (domain/rep-rotulo-conta.js): destino e conta com o mesmo nome aparecem uma vez só.
// Só o texto muda. As divisões continuam sendo juntadas pelo texto completo de antes ("destino · conta"), e `extra` continua recebendo esse texto completo (a identidade e a instrução do Pix são lidas como sempre).
function partesDasDivisoes(divisoes, valor, comp, nomeDestino, extra){
  var ps = [], cheios = [], origem = [], r2 = function(x){ return Math.round(x*100)/100; };
  (divisoes||[]).forEach(function(d){ var nd = nomeDestino(d.destinoId)||"", cheio = nd+(d.conta ? " · "+d.conta : ""), j = cheios.indexOf(cheio);
    if(j>=0) ps[j].valor = r2(ps[j].valor+(Number(d.valor)||0)); else { ps.push({descricao:d.conta ? descricaoDaConta(nd, d.conta) : nd, valor:r2(Number(d.valor)||0), comprovante:comp||null, ok:false}); cheios.push(cheio); origem.push(d); } });
  var soma = r2(ps.reduce(function(t, q){ return t+q.valor; }, 0));
  var comExtra = function(q, i){ return extra && cheios[i] ? Object.assign(q, extra(cheios[i], origem[i])) : q; };
  if(ps.length>1 && ps.every(function(q){ return q.descricao && q.valor>0; }) && Math.abs(soma-valor)<0.01) return ps.map(comExtra);
  var unica = {descricao:ps.map(function(q){ return q.descricao; }).filter(function(z, i, a){ return z && a.indexOf(z)===i; }).join(" + ") || "Conta definida", valor:valor, comprovante:comp||null, ok:false};   // uma conta só (ou soma diferente do valor, ex.: isenção parcial): como antes
  return [ps.length===1 ? comExtra(unica, 0) : unica];
}
// COMISSÃO EFETIVA (08/12/2026, Marcus): a comissão do contrato não muda; quando o pago difere do devido, o resultado efetivo do acerto muda.
// saldo = devido − pago (positivo = faltou; negativo = pagou a mais). Efetiva = contratual + saldo. Sem diferença ou sem venda = null (vale a contratual).
function comissaoEfetiva(r, saldo){ var venda = Number(r && (r.vendaLiquida!=null ? r.vendaLiquida : r.vendaBruta))||0, c = Number(r && (r.comissaoFinal!=null ? r.comissaoFinal : r.comissao))||0;
  if(!(venda>0) || !(Math.abs(Number(saldo)||0)>=0.01)) return null; var v = Math.round((c+Number(saldo))*100)/100;
  return {v:v, pct:Math.round(v/venda*10000)/100, c:c, contrato:Number(r.comissaoPct)||0}; }
export { comissaoEfetiva, partesDasDivisoes, pidEmOutroKit, novoPidPag, rotuloPixDaConta, pedeConta, idPedidoRep, pedidoDe, repPedirConta, repRemoverPedido, repCancelarPedido, estadoPagRep, pagamentosDoPedido, pagamentosDoProprioAtendimento, pagamentosRecentes, jaPedidoNoAtendimento, condicionaisDoProprioAtendimento, conflitosDeAtendimento, sincContasRep };

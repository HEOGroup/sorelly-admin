// Sorelly Admin — domain/auditoria-acertos.js
// AUDITORIA PERMANENTE DOS ACERTOS (diretoria, 05/12/2026): o que a auditoria manual achou vira conferência automática, sempre com os dados do momento.
// PURO e SÓ LEITURA: recebe as listas, devolve linhas prontas para a tela. Não grava, não corrige, não dá baixa.
// NÃO é outro motor financeiro: toda conta vem das funções oficiais (comissoes.js: devidoDe, pagoDe, faltaDe, brindeConcedidoDe, itensComissao, resumoSituacao;
// credito-acerto.js: creditosPagamento, sobraDoAcerto). Aqui só se compara e se classifica.
//
// Entrada (dados): {acertos, dividas, pedidos, comis, hoje, ctx}
//   acertos = s.acertosConsignado (Atendimento interno + representantes) · dividas = s.inad.dividas · pedidos = pedidos do Direcionar ({internoId|kitId, status, valor, aPagar})
//   comis = comisEfetiva(s) · ctx.confirmado(r, p, i) = situação real do pagamento (integração com Pagamentos; sem ela vale o padrão conservador de credito-acerto.js)
// CONTRATO DOS TRÊS SALDOS (item 6 da diretoria; não misturar):
//   saldoJoias       = r.pendente        → o que falta só das JOIAS (base do acerto − pago). Serve para a multa de 10% e para as peças do próximo mês.
//   saldoAcerto      = faltaDe(r)        → tudo que falta DESTE acerto: joias + taxa + diferença de brinde (menos isenção) + multas + cobranças à parte − pago − crédito usado.
//   saldoFinanceiro  = saldoAcerto contando só pagamento CONFIRMADO (pagoDoAcerto(r, ctx).confirmado). É o que o Financeiro ainda não viu entrar.
//   Consolidado, Inadimplência e dívida anterior usam saldoAcerto (faltaDe). r.pendente NUNCA é "quanto ela deve".
import { devidoDe, pagoDe, faltaDe, brindeConcedidoDe, isencaoBrindeDe, creditoUsadoDe, itensComissao, resumoSituacao, r2 } from "@/apps/montagem/domain/comissoes";
import { creditosPagamento, sobraDoAcerto, pagoDoAcerto } from "@/apps/montagem/domain/credito-acerto";

var LANCAMENTO = "2026-11-10";   // primeiro dia de acertos reais; antes disso é piloto ou teste
function nomeIgual(t){ return String(t||"").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim(); }
function ehAcerto(r){ return !!r && r.tipo==="acerto" && !r.cancelado && !r._apagado; }
function ordem(a, b){ var ka = String(a.data||"")+" "+String(a.hora||"")+" "+String(a.id||""), kb = String(b.data||"")+" "+String(b.hora||"")+" "+String(b.id||""); return ka<kb ? -1 : ka>kb ? 1 : 0; }

// ── Registros de teste e de antes do lançamento ──
// motivo: "marcado" (demo/teste19) · "nome" (revendedora com a palavra teste) · "piloto" (antes de 10/11/2026: confirmar se foi atendimento real)
function motivoTeste(r){
  if(!r) return "";
  if(r.demo || r.teste19 || /^AC19_/.test(String(r.id||""))) return "marcado";
  if(/\bteste\b/i.test(String(r.rev||""))) return "nome";
  if(r.data && r.data<LANCAMENTO) return "piloto";
  return "";
}
function registrosDeTeste(acertos){
  return (acertos||[]).filter(function(r){ return r && !r._apagado && motivoTeste(r); }).map(function(r){
    return {id:r.id, data:r.data||"", base:r.origem==="interno" ? "Atendimento interno" : "Representante", rep:r.rep||"", rev:r.rev||"", tipo:r.tipo||"", motivo:motivoTeste(r), venda:r2(r.vendaBruta||0), acerto:r2(r.valorAcerto||0)}; }).sort(ordem);
}
function validos(acertos){ return (acertos||[]).filter(function(r){ return ehAcerto(r) && !motivoTeste(r); }); }

// ── Acertos repetidos ──
// mesmo atendimento interno (internoId) ou mesmo kit da representante (kitId) com mais de um registro; e o MESMO código guardado duas vezes na lista (cópia entre bases).
function acertosRepetidos(acertos){
  var grupos = {}, out = [];
  validos(acertos).forEach(function(r){ var k = r.internoId ? "i:"+r.internoId : (r.origem!=="interno" && r.kitId ? "k:"+r.kitId : ""); if(k) (grupos[k] = grupos[k] || []).push(r); });
  Object.keys(grupos).forEach(function(k){ var g = grupos[k].slice().sort(ordem); if(g.length<2) return;
    var ids = {}; g = g.filter(function(r){ if(ids[r.id]) return false; ids[r.id] = 1; return true; }); if(g.length<2) return;
    var p = g[0];
    g.forEach(function(r, i){ out.push({atendimento:k.slice(2), id:r.id, data:r.data||"", hora:r.hora||"", rev:r.rev||"", por:r.por||r.rep||"", ordem:i+1, de:g.length, primeiro:i===0,
      venda:r2(r.vendaBruta||0), devido:devidoDe(r), pago:pagoDe(r), falta:faltaDe(r), diferenca:r2(r.excedenteBrinde||0),
      igualAoPrimeiro:i===0 ? true : (Math.abs(devidoDe(r)-devidoDe(p))<0.01 && Math.abs(pagoDe(r)-pagoDe(p))<0.01 && Math.abs((r.vendaBruta||0)-(p.vendaBruta||0))<0.01)}); }); });
  return out.sort(function(a, b){ return a.atendimento<b.atendimento ? -1 : a.atendimento>b.atendimento ? 1 : a.ordem-b.ordem; });
}
function copiasDoMesmoCodigo(acertos){
  var n = {}, out = []; (acertos||[]).forEach(function(r){ if(ehAcerto(r) && r.id) (n[r.id] = n[r.id] || []).push(r); });
  Object.keys(n).forEach(function(id){ if(n[id].length>1) out.push({id:id, data:n[id][0].data||"", rev:n[id][0].rev||"", copias:n[id].length, bases:n[id].map(function(r){ return r.origem||"?"; }).join(" + "), venda:r2(n[id][0].vendaBruta||0)}); });
  return out.sort(ordem);
}
// o repetido que NÃO é o primeiro do atendimento: {id: true}
function idsRepetidos(acertos){ var m = {}; acertosRepetidos(acertos).forEach(function(x){ if(!x.primeiro) m[x.id] = 1; }); return m; }

// ── Pagamento a mais (origem dos créditos) ──
// Um por acerto: quanto passou do devido, quanto disso está confirmado (vira crédito), quanto aguarda, quanto já foi usado e o saldo. Não concede nada.
function pagamentosAMais(acertos, ctx){
  var rep = idsRepetidos(acertos), porRev = {}, out = [];
  validos(acertos).forEach(function(r){ if(rep[r.id]) return; var s = sobraDoAcerto(r, ctx); if(!(s.confirmada>0.004 || s.aguardando>0.004)) return; (porRev[nomeIgual(r.rev)] = porRev[nomeIgual(r.rev)] || r.rev); });
  Object.keys(porRev).forEach(function(k){ creditosPagamento(validos(acertos).filter(function(r){ return !rep[r.id]; }), porRev[k], {ctx:ctx}).forEach(function(c){
    var r = (acertos||[]).find(function(x){ return x.id===c.origemId; }) || {};
    out.push({id:c.origemId, data:c.data, base:r.origem==="interno" ? "Atendimento interno" : "Representante", rep:r.rep||"", rev:r.rev||porRev[k], devido:c.devido, pago:pagoDe(r), sobra:r2(c.valor+c.aguardando), confirmado:c.valor, aguardando:c.aguardando, usado:c.usado, saldo:c.saldo,
      formas:(r.pagamentos||[]).filter(function(p){ return p && !p.solicitacao; }).map(function(p){ return p.forma; }).filter(function(f, i, a){ return f && a.indexOf(f)===i; }).join(" + "), usos:c.usos}); }); });
  return out.sort(ordem);
}

// ── Dívidas suspeitas na Inadimplência ──
// Para cada dívida aberta que nasceu de um acerto: por que ela existe e se parece verdadeira. Causas:
//   repetido            = nasceu de um registro repetido do mesmo atendimento
//   isenta              = a diferença de brinde foi isentada (registro.isencaoBrinde) e a dívida continua aberta
//   pix_da_diferenca    = a dívida é só a diferença de brinde e o Direcionar tem um pedido direcionado exatamente desse valor (o Pix veio à parte e não entrou no acerto)
//   pedido_com_diferenca= o pedido direcionado do atendimento já inclui a diferença (valor do pedido = devido do acerto)
//   pedido_aguardando   = há pedido com a diferença, ainda não direcionado
//   isencao_possivel    = diferença de brinde até R$ 10,00, sem pedido de cobrança (cabe a isenção aprovada em 05/12/2026)
//   nao_cobrada         = diferença de brinde acima de R$ 10,00, sem pedido de cobrança (dívida provavelmente verdadeira)
//   falta_do_acerto     = falta de joias, taxa ou multa (dívida de verdade, não é suspeita)
var CAUSA_TXT = {repetido:"Nasceu de acerto repetido", isenta:"Diferença isenta, dívida ainda aberta", pix_da_diferenca:"Pix da diferença direcionado à parte", pedido_com_diferenca:"Pedido direcionado já inclui a diferença",
  pedido_aguardando:"Pedido com a diferença aguardando", isencao_possivel:"Diferença até R$ 10,00 sem cobrança", nao_cobrada:"Diferença de brinde não cobrada", falta_do_acerto:"Falta do acerto", sem_acerto:"Acerto não encontrado"};
var SUSPEITA = {repetido:true, isenta:true, pix_da_diferenca:true, pedido_com_diferenca:true, pedido_aguardando:true, isencao_possivel:true};
function igual(a, b){ return Math.abs((a||0)-(b||0))<=0.011; }
function pedidosDoAcerto(pedidos, r){ return (pedidos||[]).filter(function(p){ return p && (r.internoId ? p.internoId===r.internoId : (!!r.kitId && (p.kitId===r.kitId || p.pedidoRep===r.kitId))); }); }
function causaDaDivida(r, pedidos, repetidos, valorDivida){
  if(!r) return "sem_acerto";
  if(repetidos[r.id]) return "repetido";
  var dif = r2(r.excedenteBrinde||0), ise = isencaoBrindeDe(r), falta = valorDivida!=null ? valorDivida : faltaDe(r);
  if(ise>0.004 && igual(falta, ise)) return "isenta";
  if(!(dif>0.004) || !igual(falta, r2(dif-ise))) return "falta_do_acerto";
  var ps = pedidosDoAcerto(pedidos, r).filter(function(p){ return p.status!=="cancelado"; }), dev = devidoDe(r);
  if(ps.some(function(p){ return p.status==="direcionado" && igual(p.valor, dif); })) return "pix_da_diferenca";
  if(ps.some(function(p){ return p.status==="direcionado" && igual(p.valor, dev) && igual(p.aPagar, dev); })) return "pedido_com_diferenca";
  if(ps.some(function(p){ return p.status!=="direcionado" && igual(p.aPagar, dev); })) return "pedido_aguardando";
  return dif<=10.004 ? "isencao_possivel" : "nao_cobrada";
}
function dividasDosAcertos(acertos, dividas, pedidos){
  var porId = {}, repetidos = idsRepetidos(acertos); (acertos||[]).forEach(function(r){ if(r && r.id && !porId[r.id]) porId[r.id] = r; });
  return (dividas||[]).filter(function(d){ return d && d.acertoId && d.sit!=="Quitada" && !d._apagado; }).map(function(d){
    var r = porId[d.acertoId] || null, causa = causaDaDivida(r, pedidos, repetidos, r2(d.valor||0));
    return {id:d.id, acertoId:d.acertoId, data:d.data||"", rev:(r && r.rev) || d.nome||"", base:r ? (r.origem==="interno" ? "Atendimento interno" : "Representante") : "", rep:(r && r.rep) || d.rep||"", valor:r2(d.valor||0), situacao:d.sit||"",
      diferenca:r ? r2(r.excedenteBrinde||0) : 0, saldoAcerto:r ? faltaDe(r) : 0, causa:causa, causaTxt:CAUSA_TXT[causa], suspeita:!!SUSPEITA[causa]}; }).sort(ordem);
}
// Dívida falsa que vai ser cobrada de novo: o próximo acerto da mesma revendedora enxerga a falta como "dívida anterior" (e a regra aplica multa). Só leitura.
function riscoDeCobrancaDupla(linhasDivida){ var l = (linhasDivida||[]).filter(function(x){ return x.suspeita && x.causa!=="pedido_aguardando"; }); return {quantidade:l.length, valor:r2(l.reduce(function(t, x){ return t+x.valor; }, 0))}; }

// ── Brindes: direito, usado, diferença, isenção ──
// Só as linhas que pedem atenção: isenção registrada, ou brinde usado acima do direito sem diferença cobrada (brinde sem direito).
function brindesParaConferir(acertos){
  return validos(acertos).map(function(r){ var b = brindeConcedidoDe(r), semCobrar = r2(b.utilizado - b.direito - b.diferenca);
    return {id:r.id, data:r.data||"", rev:r.rev||"", rep:r.rep||"", direito:b.direito, usado:b.utilizado, diferenca:b.diferenca, isencao:b.isencao, direitoEfetivo:b.direitoEfetivo, aPagar:b.diferencaAPagar,
      semCobrar:semCobrar>0.01 ? semCobrar : 0, perdoado:!!(r.perdaoBrinde && r.perdaoBrinde.valor>0)}; }).filter(function(x){ return x.isencao>0.004 || x.semCobrar>0.004; }).sort(ordem);
}

// ── Assinatura ──
// Acerto concluído sem assinatura é permitido (05/12/2026), mas o registro tem que dizer isso (semAssinatura: quem, quando, motivo). Aqui: os que não têm assinatura NEM a marca.
function acertosSemMarcaDeAssinatura(acertos){
  return validos(acertos).filter(function(r){ return !r.assinatura && !r.semAssinatura; }).map(function(r){ return {id:r.id, data:r.data||"", base:r.origem==="interno" ? "Atendimento interno" : "Representante", rep:r.rep||"", por:r.por||"", rev:r.rev||""}; }).sort(ordem);
}

// ── Comissão das representantes ──
// Regra do Configurador (padrão 8%, % própria por representante): % sobre o valor do ACERTO de joias efetivamente pago (linha a linha, até o valor do acerto);
// libera só com OK do financeiro na linha + conferência do agendamento + promissória; o que a revendedora não pagou fica retido. Mesma conta de Financeiro › Comissões.
// Por representante e data de pagamento: esperado (total), liberado, pendente, pago registrado e a diferença (pago − liberado: positivo = pago a mais).
function comissoesPorRepresentante(comis, acertos, agora){
  var lista = (acertos||[]).filter(function(r){ return r && !r.cancelado && !r._apagado && !motivoTeste(r); });
  var itens = itensComissao(comis, {acertosConsignado:lista}, agora), grupos = {}, out = [];
  itens.forEach(function(i){ if(i.dest && i.dataRem) grupos[i.dest+"|"+i.dataRem] = {rep:i.dest, data:i.dataRem}; });
  Object.keys(grupos).forEach(function(k){ var g = grupos[k], x = resumoSituacao(comis, itens, g.rep, g.data, agora), meus = x.itens.filter(function(i){ return !i.pixRep; });
    out.push({rep:g.rep, data:g.data, atendimentos:meus.map(function(i){ return i.r && i.r.id; }).filter(function(v, i2, a){ return v && a.indexOf(v)===i2; }).length,
      esperado:x.comissaoTotal, liberado:x.confirmado, pendente:x.pendente, combustivel:x.comb, pagoRegistrado:x.pagos, diferenca:r2(x.pagos-x.aPagar),
      semOkFinanceiro:meus.filter(function(i){ return !i.fin; }).length, semConferencia:meus.filter(function(i){ return !i.conferido; }).length, semPromissoria:meus.filter(function(i){ return i.promOk===false; }).length}); });
  return out.sort(function(a, b){ return a.data<b.data ? -1 : a.data>b.data ? 1 : a.rep<b.rep ? -1 : 1; });
}

// ── Os três saldos de cada acerto (só os que têm diferença entre eles) ──
function saldosDivergentes(acertos, ctx){
  return validos(acertos).map(function(r){ var joias = Math.max(0, r2(r.pendente||0)), acerto = faltaDe(r), fin = Math.max(0, r2(devidoDe(r) - pagoDoAcerto(r, ctx).confirmado - creditoUsadoDe(r)));
    return {id:r.id, data:r.data||"", rev:r.rev||"", rep:r.rep||"", saldoJoias:joias, saldoAcerto:acerto, saldoFinanceiro:fin, telaGravada:r.memoria && r.memoria.restante!=null ? r2(r.memoria.restante) : null}; })
    .filter(function(x){ return Math.abs(x.saldoJoias-x.saldoAcerto)>0.01; }).sort(ordem);
}

// ── Tudo de uma vez, com o resumo ──
function auditarAcertos(d){
  d = d || {}; var soma = function(l, c){ return r2((l||[]).reduce(function(t, x){ return t+(x[c]||0); }, 0)); };
  var repetidos = acertosRepetidos(d.acertos), copias = copiasDoMesmoCodigo(d.acertos), aMais = pagamentosAMais(d.acertos, d.ctx), dividas = dividasDosAcertos(d.acertos, d.dividas, d.pedidos),
      brindes = brindesParaConferir(d.acertos), semMarca = acertosSemMarcaDeAssinatura(d.acertos), testes = registrosDeTeste(d.acertos), saldos = saldosDivergentes(d.acertos, d.ctx),
      comissoes = d.comis ? comissoesPorRepresentante(d.comis, d.acertos, d.agora || Date.now()) : [];
  var extras = repetidos.filter(function(x){ return !x.primeiro; }), suspeitas = dividas.filter(function(x){ return x.suspeita; });
  return {repetidos:repetidos, copias:copias, aMais:aMais, dividas:dividas, brindes:brindes, semMarca:semMarca, testes:testes, saldos:saldos, comissoes:comissoes,
    resumo:{repetidosAtendimentos:repetidos.filter(function(x){ return x.primeiro; }).length, repetidosRegistros:extras.length, repetidosVenda:soma(extras, "venda"), repetidosFalta:soma(extras, "falta"),
      copias:copias.length, aMais:aMais.length, aMaisValor:soma(aMais, "sobra"), creditoConfirmado:soma(aMais, "confirmado"), creditoAguardando:soma(aMais, "aguardando"), creditoSaldo:soma(aMais, "saldo"),
      dividasSuspeitas:suspeitas.length, dividasSuspeitasValor:soma(suspeitas, "valor"), cobrancaDupla:riscoDeCobrancaDupla(dividas),
      isencoes:brindes.filter(function(x){ return x.isencao>0.004; }).length, isencoesValor:soma(brindes, "isencao"), brindeSemCobrar:soma(brindes.filter(function(x){ return !x.perdoado; }), "semCobrar"),
      semMarca:semMarca.length, testes:testes.length, testesVenda:soma(testes, "venda"),
      comissaoEsperada:soma(comissoes, "esperado"), comissaoLiberada:soma(comissoes, "liberado"), comissaoPaga:soma(comissoes, "pagoRegistrado")}};
}

export { LANCAMENTO, CAUSA_TXT, motivoTeste, registrosDeTeste, acertosRepetidos, copiasDoMesmoCodigo, pagamentosAMais, causaDaDivida, dividasDosAcertos, riscoDeCobrancaDupla, brindesParaConferir, acertosSemMarcaDeAssinatura, comissoesPorRepresentante, saldosDivergentes, auditarAcertos };

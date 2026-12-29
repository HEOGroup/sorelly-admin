// Sorelly Admin · montagem — domain/point-conta.js
// CONTA CORRENTE DA POINT COM O PAGAMENTO REAL (29/12/2026).
// O painel antigo (pf.js, ptDados) faz saldo = abertura + pedidos − Pix negociado − boleto e NÃO lê os lançamentos: o Pix pago a mais em um mês não virava crédito em lugar nenhum
// (a Point fica fora de ajustarExcessos). Aqui a conta separa, por mês e no acumulado:
//   negociado   = parcela Pix do mês (o acerto mensal combinado);
//   pago        = lançamentos da Point que valem (não retirados) na janela do mês;
//   comprovado  = a parte do pago com comprovante anexado E conferida (lido = leitura do comprovante com o mesmo valor, quando as leituras são passadas);
//   pago a mais = pago − negociado, quando positivo → é o CRÉDITO GERADO no mês;
//   crédito usado = só por registro explícito em pf.ptCreditoUsos (quem, quando, de qual mês, para qual parcela ou para o saldo). Nada é abatido sozinho;
//   crédito disponível = gerado − usado. Negativo = um lançamento saiu depois do uso: vira PENDÊNCIA, nunca é escondido;
//   dívida restante = abertura + pedidos − pago − boleto − (parcelas ainda não vencidas ficam dentro dela).
// Só cálculo. Os registros de uso entram pelo pfReduz (ops pt_credito_usar e pt_credito_desfaz), que chama validarUsoCredito.

var DESTINO_SALDO = "saldo";   // uso do crédito direto na conta corrente (reduz a dívida total, não muda parcela)
function cent(v){ return Math.round((Number(v) || 0)*100); }
function reais(c){ return Math.round(c)/100; }
function mesDe(l){ var m = String((l && (l.mes || l.limite || l.data)) || ""); return /^\d{4}-\d{2}/.test(m) ? m.slice(0, 7) : ""; }
function temArquivo(l){ return !l.aguardaComp && !!(l.arqKey || l.arqId || l.arqNome || (typeof l.arqData === "string" && l.arqData.indexOf("/api/arquivo/") >= 0)); }
function somaItens(pd){ return ((pd && pd.itens) || []).reduce(function(s, i){ return s+cent(i.valor); }, 0); }
// a mesma chave conta UMA vez (duas gravações juntadas com o mesmo registro não dobram o uso); ordem fixa (data, chave) para o resultado não depender da ordem da lista
function usosDe(pf){ var visto = {}; return (Array.isArray(pf && pf.ptCreditoUsos) ? pf.ptCreditoUsos : []).filter(function(u){ return u && !u.desfeito; })
  .sort(function(a, b){ return String(a.em || "").localeCompare(String(b.em || "")) || String(a.chave || "").localeCompare(String(b.chave || "")); })
  .filter(function(u){ var k = String(u.chave || ""); if(k && visto[k]) return false; visto[k] = 1; return true; }); }
// CRÉDITO AUDITADO (29/12/2026): só o pago a mais de mês de origem já auditado pode ser usado. Mês fora desta lista fica BLOQUEADO até a auditoria (entra aqui depois dela, por decisão da direção).
var MESES_CREDITO_AUDITADO = ["2026-11"];
function creditoAuditado(mes){ return MESES_CREDITO_AUDITADO.indexOf(String(mes || "")) >= 0; }
var mesBr = function(m){ return String(m).slice(5, 7)+"/"+String(m).slice(0, 4); };

/**
 * pf = Negociações; fornId = cadastro da conta corrente (PT_FORN); o = {leituras:{arquivo:{valor}}, hoje:"AAAA-MM-DD"}.
 * Devolve {meses:[…], total:{…}, pendencias:[…], usos:[…]} com todos os valores em reais (2 casas).
 */
function contaPoint(pf, fornId, o){
  o = o || {};
  var leit = o.leituras || null, hoje = String(o.hoje || "").slice(0, 7);
  var peds = ((pf && pf.pedidos) || []).filter(function(p){ return p && p.fornId === fornId && !p.ajusteChave; }).sort(function(a, b){ return String(a.data).localeCompare(String(b.data)); });
  var porMes = {}, ordem = [];
  var linha = function(mes){ if(!porMes[mes]){ porMes[mes] = {mes:mes, pedidoId:null, temParcela:false, pedidos:0, negociado:0, boleto:0, pago:0, nLanc:0, comAnexo:0, conferido:0, comprovado:0, lido:0, venc:"", status:""}; ordem.push(mes); } return porMes[mes]; };
  peds.forEach(function(pd){ var mes = String(pd.data || "").slice(0, 7), r = linha(mes), p = (pd.parcelas || [])[0];
    r.pedidoId = r.pedidoId == null ? pd.id : r.pedidoId; r.pedidos += somaItens(pd); if(p){ r.temParcela = true; r.negociado += cent(p.valor); r.venc = p.venc || r.venc; r.status = p.status || r.status; } });
  Object.keys((pf && pf.ptBoleto) || {}).forEach(function(mes){ if(porMes[mes]) porMes[mes].boleto = cent(pf.ptBoleto[mes]); });
  ((pf && pf.lancamentos) || []).forEach(function(l){ if(!l || l.fornId !== fornId || l.retirado || (l.auto && (l.paraChave || l.deChave))) return;
    var mes = mesDe(l); if(!mes) return; var r = linha(mes), c = cent(l.valor), arq = temArquivo(l);
    r.pago += c; r.nLanc++; if(arq) r.comAnexo += c; if(l.conferido) r.conferido += c; if(arq && l.conferido) r.comprovado += c;
    if(leit && arq){ var id = String(l.arqKey || l.arqId || l.arqData || "").match(/a[rn]_[a-z0-9]+/i), k = id && Object.keys(leit).filter(function(n){ return String(n).toLowerCase().indexOf(id[0].toLowerCase()) === 0; })[0], lv = k && leit[k]; if(lv && cent(lv.valor != null ? lv.valor : lv.leitura && lv.leitura.valor) === c) r.lido += c; } });
  ordem.sort();
  var usos = usosDe(pf), usadoDe = {}, recebido = {}, usadoSaldo = 0;
  usos.forEach(function(u){ usadoDe[u.deMes] = (usadoDe[u.deMes] || 0)+cent(u.valor); if(u.paraMes === DESTINO_SALDO) usadoSaldo += cent(u.valor); else recebido[u.paraMes] = (recebido[u.paraMes] || 0)+cent(u.valor); });
  var pend = [], T = {pedidos:0, negociado:0, boleto:0, pago:0, comAnexo:0, conferido:0, comprovado:0, lido:0, pagoAMais:0, pagoAMenos:0, creditoGerado:0, creditoUsado:0, creditoDisponivel:0, aPagar:0};
  var ini = cent(pf && pf.ptSaldoIni), sReg = ini, sEfe = ini;
  var meses = ordem.map(function(mes){ var r = porMes[mes];
    var passado = !!hoje && mes < hoje, mais = Math.max(0, r.pago-r.negociado), cred = recebido[mes] || 0;
    var falta = Math.max(0, r.negociado-r.pago-cred), usado = usadoDe[mes] || 0, disp = mais-usado;
    sReg += r.pedidos-r.negociado-r.boleto;          // a conta do painel antigo: supõe a parcela paga exata
    sEfe += r.pedidos-r.pago-r.boleto;               // a conta real: só o que foi lançado
    if(disp < 0) pend.push({tipo:"credito-negativo", mes:mes, valor:reais(-disp), txt:"O crédito de "+mes+" foi usado em "+reais(usado).toFixed(2)+" e hoje o mês só gera "+reais(mais).toFixed(2)+": um pagamento saiu depois do uso. Rever o uso."});
    if(r.pago > 0 && !r.temParcela) pend.push({tipo:"pago-sem-parcela", mes:mes, valor:reais(r.pago), txt:"Há pagamento lançado em "+mes+" sem mês cadastrado na conta corrente."});
    if(cred > Math.max(0, r.negociado-r.pago)) pend.push({tipo:"credito-acima-da-parcela", mes:mes, valor:reais(cred-Math.max(0, r.negociado-r.pago)), txt:"O crédito aplicado em "+mes+" passa do que falta na parcela."});
    T.pedidos += r.pedidos; T.negociado += r.negociado; T.boleto += r.boleto; T.pago += r.pago; T.comAnexo += r.comAnexo; T.conferido += r.conferido; T.comprovado += r.comprovado; T.lido += r.lido;
    T.pagoAMais += mais; T.creditoGerado += mais; T.creditoUsado += usado; T.creditoDisponivel += disp; if(passado) T.pagoAMenos += falta; T.aPagar += falta;
    return {mes:mes, pedidoId:r.pedidoId, venc:r.venc, status:r.status, pedidos:reais(r.pedidos), negociado:reais(r.negociado), boleto:reais(r.boleto), pago:reais(r.pago), nLanc:r.nLanc, comAnexo:reais(r.comAnexo), conferido:reais(r.conferido),
      comprovado:reais(r.comprovado), lido:reais(r.lido), pagoAMais:reais(mais), pagoAMenos:reais(passado ? falta : 0), creditoGerado:reais(mais), creditoUsado:reais(usado), creditoDisponivel:reais(disp), creditoRecebido:reais(cred),
      faltaParcela:reais(falta), saldoRegistrado:reais(sReg), dividaEfetiva:reais(sEfe)}; });
  var total = {}; Object.keys(T).forEach(function(k){ total[k] = reais(T[k]); });
  total.saldoIni = reais(ini); total.saldoRegistrado = reais(sReg); total.dividaEfetiva = reais(sEfe); total.creditoNoSaldo = reais(usadoSaldo);
  // dívida restante = a conta real; o crédito ainda disponível JÁ está dentro dela (o pago a mais reduziu a dívida). O que muda com o uso é ONDE ele abate (parcela x saldo), não o total.
  total.dividaRestante = total.dividaEfetiva;
  return {meses:meses, total:total, pendencias:pend, usos:usos.map(function(u){ return Object.assign({}, u); })};
}

/**
 * Pode registrar este uso do crédito? uso = {chave, deMes, paraMes ("AAAA-MM" ou "saldo"), valor, por}. Devolve {ok:true} | {ok:true, repetido:true} | {ok:false, motivo}.
 * Regras: valor > 0; o mês de origem tem crédito gerado; soma dos usos do mês ≤ crédito gerado (o mesmo crédito nunca é usado duas vezes);
 * a parcela de destino existe, é de outro mês e ainda tem o que abater; a mesma chave com os mesmos dados não repete (idempotente); a mesma chave com dados diferentes é recusada.
 */
function validarUsoCredito(pf, fornId, uso, o){
  var u = uso || {}, v = cent(u.valor);
  if(!u.chave) return {ok:false, motivo:"Falta a chave do registro (evita repetir o mesmo uso)."};
  if(!String(u.por || "").trim()) return {ok:false, motivo:"Falta quem autorizou o uso do crédito."};
  if(!/^\d{4}-\d{2}$/.test(u.deMes || "")) return {ok:false, motivo:"Informe o mês de origem do crédito."};
  if(u.paraMes !== DESTINO_SALDO && !/^\d{4}-\d{2}$/.test(u.paraMes || "")) return {ok:false, motivo:"Informe a parcela de destino ou o saldo da conta corrente."};
  if(!(v > 0)) return {ok:false, motivo:"Informe o valor."};
  var todos = Array.isArray(pf && pf.ptCreditoUsos) ? pf.ptCreditoUsos : [], igual = todos.filter(function(x){ return x && x.chave === u.chave; })[0];
  if(igual){ if(!igual.desfeito && igual.deMes === u.deMes && igual.paraMes === u.paraMes && cent(igual.valor) === v) return {ok:true, repetido:true}; return {ok:false, motivo:"Esta chave já foi usada em outro registro de crédito."}; }
  var c = contaPoint(pf, fornId, o), de = c.meses.filter(function(m){ return m.mes === u.deMes; })[0];
  if(!de || !(de.creditoGerado > 0)) return {ok:false, motivo:"O mês de origem não tem pagamento a mais."};
  if(!creditoAuditado(u.deMes)) return {ok:false, motivo:"O crédito de "+mesBr(u.deMes)+" ainda não foi auditado: fica bloqueado até a auditoria."};
  if(v > cent(de.creditoDisponivel)) return {ok:false, motivo:"Crédito insuficiente: disponível R$ "+de.creditoDisponivel.toFixed(2).replace(".", ",")+"."};
  if(u.paraMes !== DESTINO_SALDO){
    if(u.paraMes === u.deMes) return {ok:false, motivo:"O crédito não abate o mesmo mês em que nasceu."};
    var para = c.meses.filter(function(m){ return m.mes === u.paraMes; })[0];
    if(!para || !(para.negociado > 0)) return {ok:false, motivo:"A parcela de destino não existe na conta corrente."};
    if(v > cent(para.faltaParcela)) return {ok:false, motivo:"O valor passa do que falta na parcela de destino (R$ "+para.faltaParcela.toFixed(2).replace(".", ",")+")."};
  }
  return {ok:true};
}

// COMPRA DO CADASTRO DE PEÇAS QUE NÃO CHEGOU À CONTA CORRENTE (29/12/2026). Não existe ligação automática: a compra só vira dívida quando o Financeiro lança o pedido no mês da conta
// corrente ("+ Pedido" no painel, op pt_item_add). Essa decisão continua humana; aqui sai só o AVISO. Em dezembro/2026 cinco compras recebidas ficaram fora da conta por 3 a 4 semanas.
// Entra no aviso: compra do fornecedor da conta corrente com romaneio, mercadoria recebida (alguma data de chegada) e valor a pagar, que não é rascunho nem cancelada,
// sem item de mesmo romaneio (só os números, sem zero à esquerda) e sem item de mesmo valor no mesmo mês, há pelo menos o.dias dias (padrão 7) e no máximo o.maxDias (padrão 120:
// compra mais velha que isso é histórico importado da planilha, assunto de auditoria e não de pendência do dia).
// cpc = módulo do Cadastro de peças ({pedidos:[{id, forn, data, romaneio, pagar, valor, desc, nota, status, chegPontual, chegSorelly}]}); o = {hoje, dias, nome (texto do fornecedor no Cadastro de peças)}
function soNum(v){ return String(v == null ? "" : v).replace(/\D/g, "").replace(/^0+/, ""); }
function comprasSemContaCorrente(pf, cpc, fornId, o){
  o = o || {};
  var f = ((pf && pf.fornecedores) || []).filter(function(x){ return x && x.id === fornId; })[0], nome = String(o.nome || (f && f.nome) || "").toLowerCase().trim(), min = o.dias == null ? 7 : o.dias, max = o.maxDias == null ? 120 : o.maxDias, hoje = String(o.hoje || "").slice(0, 10);
  if(!nome || !hoje) return [];
  var roms = {}, valMes = {}, refs = {};
  ((pf && pf.pedidos) || []).forEach(function(pd){ if(!pd || pd.fornId !== fornId) return; (pd.itens || []).forEach(function(i){ var n = soNum(i.cod); if(n) roms[n] = 1; if(i.cpcId) refs[i.cpcId] = 1; valMes[String(i.data || pd.data || "").slice(0, 7)+"|"+cent(i.valor)] = 1; }); });
  return ((cpc && cpc.pedidos) || []).filter(function(c){
    if(!c || String(c.forn || "").toLowerCase().trim() !== nome) return false;
    if(/cancel|rascunho|or[cç]amento/i.test(String(c.status || ""))) return false;                // preliminar ou cancelado nunca vira obrigação
    if(!soNum(c.romaneio) || !(cent(c.pagar) > 0) || !(c.chegPontual || c.chegSorelly || c.chegEllos)) return false;   // sem romaneio, sem valor ou sem mercadoria recebida: ainda não é compra
    if(refs[c.id] || roms[soNum(c.romaneio)] || valMes[String(c.data || "").slice(0, 7)+"|"+cent(c.pagar)]) return false;
    var d = (Date.parse(hoje+"T12:00:00Z")-Date.parse(String(c.data).slice(0, 10)+"T12:00:00Z"))/864e5; return !isNaN(d) && d >= min && d <= max; })
    .map(function(c){ return {id:c.id, ref:"cpc:"+c.id+":"+soNum(c.romaneio), romaneio:String(c.romaneio), data:c.data, mes:String(c.data).slice(0, 7), bruto:reais(cent(c.valor)), desconto:Number(c.desc) || 0, pagar:reais(cent(c.pagar)), nota:String(c.nota || ""), status:String(c.status || ""),
      dias:Math.round((Date.parse(hoje+"T12:00:00Z")-Date.parse(String(c.data).slice(0, 10)+"T12:00:00Z"))/864e5), txt:"Compra de "+String(c.data).slice(8, 10)+"/"+String(c.data).slice(5, 7)+" (romaneio "+c.romaneio+") sem pedido na conta corrente"}; })
    .sort(function(a, b){ return String(a.data).localeCompare(String(b.data)) || String(a.id).localeCompare(String(b.id)); });
}

// CRÉDITO QUE VALE NA OBRIGAÇÃO (29/12/2026). A ÚNICA leitura de pf.ptCreditoUsos para a posição do fornecedor (domain/posicao-estado.js: a tela do Direcionar e a trava do servidor passam por ela).
// Vale: uso não desfeito, de chave única, de mês de origem AUDITADO, enquanto a soma dos usos do mês de origem não passa do crédito gerado nele. O que não vale fica em `ignorados` (nunca some) e NÃO abate.
// Crédito não utilizado não aparece aqui: nunca abate sozinho. Devolve {porMes:{mês da parcela de destino: reais}, porVenc:{mês do vencimento da parcela: reais}, noSaldo, total, aplicados, ignorados}.
function creditoAplicado(pf, fornId, o){
  var c = contaPoint(pf, fornId, o), linha = {}; c.meses.forEach(function(m){ linha[m.mes] = m; });
  var somaDe = {}, porMes = {}, porVenc = {}, noSaldo = 0, total = 0, aplicados = [], ignorados = [];
  c.usos.forEach(function(u){ var v = cent(u.valor), de = linha[u.deMes], gerado = de ? cent(de.creditoGerado) : 0, para = u.paraMes === DESTINO_SALDO ? null : linha[u.paraMes];
    var motivo = !(v > 0) ? "sem-valor" : !creditoAuditado(u.deMes) ? "mes-nao-auditado" : (somaDe[u.deMes] || 0)+v > gerado ? "acima-do-credito" : (u.paraMes !== DESTINO_SALDO && !para) ? "destino-inexistente" : "";
    if(motivo){ ignorados.push({chave:u.chave, deMes:u.deMes, paraMes:u.paraMes, valor:reais(v), motivo:motivo}); return; }
    somaDe[u.deMes] = (somaDe[u.deMes] || 0)+v; total += v; aplicados.push({chave:u.chave, deMes:u.deMes, paraMes:u.paraMes, valor:reais(v)});
    if(!para){ noSaldo += v; return; }
    porMes[u.paraMes] = (porMes[u.paraMes] || 0)+v; var mv = String(para.venc || "").slice(0, 7) || u.paraMes; porVenc[mv] = (porVenc[mv] || 0)+v; });
  var emReais = function(m){ var x = {}; Object.keys(m).forEach(function(k){ x[k] = reais(m[k]); }); return x; };
  return {porMes:emReais(porMes), porVenc:emReais(porVenc), noSaldo:reais(noSaldo), total:reais(total), aplicados:aplicados, ignorados:ignorados, conta:c};
}

// RESUMO NOMEADO DO MÊS (para a tela ler, sem recalcular). o = {hoje, mes ("AAAA-MM"), posicao (posicaoCiclo do mês, quando quem chama tem o estado do Direcionar)}.
//   dividaAcumulada   = conta corrente real (abertura + pedidos − pago − boleto);   negociacaoMensal = parcela Pix do mês no Admin;   pagoNoMes = lançamentos que valem no mês;
//   creditoDisponivel = pago a mais de mês AUDITADO ainda não usado;   creditoBloqueado = pago a mais de mês sem auditoria;   creditoUtilizado = usos que valem (total) e creditoUtilizadoNoMes (neste mês);
//   aindaDirecionavel = disponível da posição do mês (com as reservas do Direcionar) ou, sem posição, negociação − crédito utilizado no mês − pago no mês.
function resumoPoint(pf, fornId, o){
  o = o || {};
  var ap = creditoAplicado(pf, fornId, o), c = ap.conta, mes = String(o.mes || o.hoje || "").slice(0, 7), m = c.meses.filter(function(x){ return x.mes === mes; })[0] || null;
  var usadoDe = {}; ap.aplicados.forEach(function(u){ usadoDe[u.deMes] = (usadoDe[u.deMes] || 0)+cent(u.valor); });
  var disp = 0, bloq = 0; c.meses.forEach(function(x){ var g = cent(x.creditoGerado); if(!(g > 0)) return; if(creditoAuditado(x.mes)) disp += Math.max(0, g-(usadoDe[x.mes] || 0)); else bloq += g; });
  var neg = m ? cent(m.negociado) : 0, pago = m ? cent(m.pago) : 0, noMes = cent(ap.porMes[mes]), p = o.posicao || null;
  return {mes:mes, temMes:!!m, dividaAcumulada:c.total.dividaEfetiva, negociacaoMensal:reais(neg), pagoNoMes:reais(pago), creditoDisponivel:reais(disp), creditoBloqueado:reais(bloq),
    creditoUtilizado:ap.total, creditoUtilizadoNoMes:reais(noMes), creditoNoSaldo:ap.noSaldo, obrigacaoDoMes:reais(Math.max(0, neg-noMes)),
    aindaDirecionavel:p ? p.disponivel : reais(Math.max(0, neg-noMes-pago)), comPosicao:!!p, ignorados:ap.ignorados, pendencias:c.pendencias};
}

// DIVERGÊNCIA ENTRE O ADMIN E O TÍTULO DA DEVMASTER (29/12/2026). Só SINAL: não escolhe valor e não muda limite. titulo = null/undefined quando o dado não chegou (nada é presumido).
function divergenciaNegociacao(valorAdmin, valorTitulo){
  var a = cent(valorAdmin), tem = valorTitulo != null && valorTitulo !== "" && !isNaN(Number(valorTitulo)), t = tem ? cent(valorTitulo) : null;
  var comp = [{nome:"Negociação no Admin", valor:reais(a)}]; if(tem) comp.push({nome:"Título na DevMaster", valor:reais(t)}, {nome:"Diferença", valor:reais(a-t)});
  return {admin:reais(a), titulo:tem ? reais(t) : null, temTitulo:tem, diferenca:tem ? reais(a-t) : null, diverge:tem && a !== t, composicao:comp};
}

export { contaPoint, validarUsoCredito, comprasSemContaCorrente, DESTINO_SALDO, MESES_CREDITO_AUDITADO, creditoAuditado, creditoAplicado, resumoPoint, divergenciaNegociacao };

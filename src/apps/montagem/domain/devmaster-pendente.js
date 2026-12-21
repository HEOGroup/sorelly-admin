// Sorelly Admin · montagem — domain/devmaster-pendente.js
// MARCA "DevMaster · Pendente de conciliação" (rodada financeira de 20/12/2026).
// Um movimento da DevMaster atribuível a um fornecedor ou prestador, sem lançamento do Admin ligado a ele, aparece como PENDENTE.
// Peça pura: sem React, sem banco, sem rede. Só LÊ o que recebe e devolve uma lista nova; nada é gravado.
//
// REGRAS
//  1. Pendente NÃO liquida: o item sai com abate 0 e liquida false. Ele não entra no pago, na dívida nem na reserva.
//  2. Vínculo retira a pendência sem repetir o pagamento: quando um lançamento válido passa a apontar o movimento (campo dmMov),
//     o movimento sai da lista. O valor continua contado UMA vez, pelo lançamento. A peça nunca cria lançamento.
//  3. Lançamento retirado não segura vínculo: a pendência volta.
//  4. Movimento estornado não é pendência. O estorno também não é.
//  5. Movimento sem fornecedor seguro (caixa compartilhado, mais de um candidato) não é forçado: vai para "ambiguos", fora do total.
//  6. Fonte indisponível NUNCA vira lista vazia: devolve {indisponivel:true, itens:null, total:null}. Lista vazia só com fonte lida e nada pendente.
//
// FORMATO MÍNIMO DO MOVIMENTO (entrada)
//   { id, fornId, valor, data }                       obrigatório
//     id      texto ESTÁVEL do movimento na DevMaster. Para uma baixa agrupada use idMovimento(): caixa + grupo da baixa + numerário + cliente (+ autorização do cartão).
//             O id não pode depender da ordem da leitura nem da data da consulta. O vínculo do lançamento guarda este texto.
//     fornId  número do fornecedor no Admin, ou null quando a atribuição não é segura.
//     valor   bruto do movimento, maior que zero.
//     data    data efetiva (AAAA-MM-DD).
//   opcionais: natureza ("Pix", "Cartão/maquininha", "Link", ...), conta (nome do caixa ou banco), documento, origem (quem pagou),
//              estornado (true), estornoDe (id do movimento que este desfaz), codigos (códigos das baixas que formam o movimento).
// FORMATO MÍNIMO DO LANÇAMENTO (entrada)
//   { id, fornId, valor, retirado?, dmMov? }   dmMov = id de um movimento, ou lista de ids (um lançamento pode cobrir vários movimentos).
//   Várias partes do mesmo movimento: cada lançamento aponta o mesmo id; a soma das partes é comparada com o valor do movimento.
var r2 = function(n){ return Math.round((Number(n) || 0)*100)/100; };
var MARCA = "DevMaster · Pendente de conciliação";
var TOL = 0.01;

function lista(v){ return v==null || v==="" ? [] : (Array.isArray(v) ? v : [v]).map(String).filter(function(s){ return s.length>0; }); }
function limpa(t){ return String(t==null ? "" : t).replace(/\s+/g, " ").trim(); }

// id estável de uma baixa agrupada da DevMaster. Mesma baixa = mesmo id em qualquer leitura.
export function idMovimento(o){
  var p = o || {};
  return ["dm", limpa(p.conta), limpa(p.grupo), limpa(p.numerario), limpa(p.cliente), limpa(p.autorizacao)].join(":").replace(/:+$/, "");
}

// Junta as linhas de baixa (uma por parcela) em movimentos. caixas = { "BANCO/AGÊNCIA/CONTA": {fornId, natureza} } vem da configuração; nada fixo aqui.
// Só entradas de cliente (o dinheiro que a revendedora mandou direto ao fornecedor). Caixa sem fornId = atribuição não segura (fornId null).
// linhas indisponíveis (null) devolvem null: quem chama repassa como fonte indisponível.
export function movimentosDeBaixas(linhas, caixas){
  if(!Array.isArray(linhas)) return null;
  var cx = caixas || {}, mapa = {}, ordem = [];
  linhas.forEach(function(x){
    if(!x || x.abf_tipo!=="E" || x.abf_tpclifor!=="C") return;
    var conta = [limpa(x.abf_banco), limpa(x.abf_agencia), limpa(x.abf_conta)].join("/"), c = cx[conta]; if(!c) return;
    var cartao = c.natureza && c.natureza!=="Pix";
    var id = idMovimento({conta:conta, grupo:x.abf_grupobx || x.abf_codigo, numerario:x.abf_numerario, cliente:x.abf_clifor, autorizacao:cartao ? (x.abf_nsu || x.abf_codautorizacao) : ""});
    var m = mapa[id];
    if(!m){ m = mapa[id] = {id:id, fornId:c.fornId==null ? null : c.fornId, valor:0, data:String(x.abf_datapgto || "").slice(0, 10), natureza:c.natureza || "", conta:c.nome || conta, documento:[limpa(x.abf_prefixo), limpa(x.abf_numero)].join("-"), origem:limpa(x.abf_clifor), estornado:false, codigos:[], parcelas:0}; ordem.push(id); }
    m.valor = r2(m.valor+(Number(x.abf_valorreais) || 0)); m.parcelas++; m.codigos.push(limpa(x.abf_codigo));
    if(x.abf_estornado==="S") m.estornado = true;
  });
  return ordem.map(function(id){ return mapa[id]; });
}

function indisponivel(motivo){ return {indisponivel:true, marca:MARCA, motivo:motivo || "A DevMaster não respondeu.", itens:null, total:null, porFornecedor:null, vinculados:null, ambiguos:null, avisos:[]}; }

// movimentos: lista no formato acima, ou null / {indisponivel:true} quando a fonte não respondeu.
// lancamentos: lançamentos do Admin (pf.lancamentos e passadas da maquininha), com o campo de vínculo.
// opc: { fornId (só um fornecedor), desde (AAAA-MM-DD), campoVinculo ("dmMov"), vinculos ({idDoMovimento: idDoLançamento ou lista}),
//        fornIndisponiveis ([fornId] cuja leitura falhou), indisponivel (true), motivo }
export function pendentesDevmaster(movimentos, lancamentos, opc){
  var o = opc || {};
  if(o.indisponivel) return indisponivel(o.motivo);
  if(movimentos && !Array.isArray(movimentos) && movimentos.indisponivel) return indisponivel(movimentos.motivo || o.motivo);
  if(!Array.isArray(movimentos)) return indisponivel(o.motivo);
  var campo = o.campoVinculo || "dmMov", lancs = Array.isArray(lancamentos) ? lancamentos : [];
  var fora = {}; lista(o.fornIndisponiveis).forEach(function(f){ fora[f] = 1; });

  // quem aponta cada movimento (só lançamento válido: não retirado)
  var aponta = {};
  var liga = function(movId, l){ (aponta[movId] = aponta[movId] || []).push(l); };
  lancs.forEach(function(l){ if(!l || l.retirado) return; lista(l[campo]).forEach(function(id){ liga(id, l); }); });
  if(o.vinculos) Object.keys(o.vinculos).forEach(function(movId){
    lista(o.vinculos[movId]).forEach(function(lid){
      var l = lancs.find(function(x){ return x && String(x.id)===lid; });
      if(!l || l.retirado) return;
      if(!(aponta[movId] || []).some(function(x){ return x===l; })) liga(movId, l);
    });
  });

  // estornos: o movimento estornado e o movimento que o desfaz saem os dois
  var desfeito = {}; movimentos.forEach(function(m){ if(m && m.estornoDe) desfeito[String(m.estornoDe)] = 1; });

  var itens = [], vinculados = [], ambiguos = [], avisos = [], visto = {}, ign = {estornados:0, repetidos:0, invalidos:0, foraDoFiltro:0};
  var trechos = [];
  movimentos.forEach(function(m){
    if(!m || m.id==null || String(m.id)===""){ ign.invalidos++; return; }
    var id = String(m.id), valor = r2(m.valor);
    if(visto[id]){ ign.repetidos++; return; } visto[id] = 1;
    if(m.estornado || m.estornoDe || desfeito[id]){ ign.estornados++; return; }
    if(!(valor>0)){ ign.invalidos++; return; }
    if(o.desde && String(m.data || "")<o.desde){ ign.foraDoFiltro++; return; }
    if(o.fornId!=null && m.fornId!=null && m.fornId!==o.fornId){ ign.foraDoFiltro++; return; }
    var ls = aponta[id] || [];
    var base = {movId:id, fornId:m.fornId==null ? null : m.fornId, valor:valor, data:String(m.data || ""), natureza:m.natureza || "", conta:m.conta || "", documento:m.documento || "", origem:m.origem || ""};
    if(ls.length){
      var somaL = r2(ls.reduce(function(s, l){ return s+(Number(l.valor) || 0); }, 0));
      var v = Object.assign({}, base, {lancIds:ls.map(function(l){ return l.id; }), valorLancamentos:somaL});
      // um lançamento que cobre vários movimentos é comparado pelo conjunto, mais abaixo
      vinculados.push(v);
      return;
    }
    if(m.fornId==null){ ambiguos.push(Object.assign({}, base, {motivo:m.motivo || "Favorecido não identificado com segurança."})); return; }
    if(fora[String(m.fornId)]) return;
    itens.push(Object.assign({chave:"dmp:"+id, marca:MARCA}, base, {abate:0, liquida:false}));
  });

  // conferência dos vínculos: soma das partes × valor do(s) movimento(s); mesmo lançamento inteiro em dois movimentos de valor cheio = possível repetição
  var porLanc = {};
  vinculados.forEach(function(v){ v.lancIds.forEach(function(lid){ (porLanc[lid] = porLanc[lid] || []).push(v); }); });
  vinculados.forEach(function(v){
    var grupoMovs = {}, grupoLancs = {};
    var anda = function(x){ if(grupoMovs[x.movId]) return; grupoMovs[x.movId] = x; x.lancIds.forEach(function(lid){ grupoLancs[lid] = 1; (porLanc[lid] || []).forEach(anda); }); };
    anda(v);
    var somaM = r2(Object.keys(grupoMovs).reduce(function(s, k){ return s+grupoMovs[k].valor; }, 0));
    var somaL = r2(Object.keys(grupoLancs).reduce(function(s, lid){ var l = lancs.find(function(x){ return x && String(x.id)===String(lid) && !x.retirado; }); return s+(l ? Number(l.valor) || 0 : 0); }, 0));
    v.diferenca = r2(somaL-somaM);
    if(Math.abs(v.diferenca)>TOL && !v.avisado){
      Object.keys(grupoMovs).forEach(function(k){ grupoMovs[k].avisado = true; });
      avisos.push({tipo:"valor", movIds:Object.keys(grupoMovs), lancIds:Object.keys(grupoLancs), valorMovimentos:somaM, valorLancamentos:somaL, diferenca:r2(somaL-somaM)});
    }
    var forns = v.lancIds.map(function(lid){ var l = lancs.find(function(x){ return x && String(x.id)===String(lid); }); return l ? l.fornId : null; });
    if(v.fornId!=null && forns.some(function(f){ return f!=null && f!==v.fornId; })) avisos.push({tipo:"fornecedor", movIds:[v.movId], lancIds:v.lancIds, fornMovimento:v.fornId, fornLancamentos:forns});
  });
  vinculados.forEach(function(v){ delete v.avisado; });
  // vínculo que aponta movimento que não veio na leitura: não some com nada, só avisa (o movimento pode ser de outro período ou ter sido estornado)
  Object.keys(aponta).forEach(function(id){ if(!visto[id]) avisos.push({tipo:"vinculo_sem_movimento", movIds:[id], lancIds:aponta[id].map(function(l){ return l.id; })}); });

  itens.sort(function(a, b){ return a.data<b.data ? -1 : a.data>b.data ? 1 : a.movId<b.movId ? -1 : 1; });
  var porFornecedor = {};
  itens.forEach(function(i){ var p = (porFornecedor[i.fornId] = porFornecedor[i.fornId] || {n:0, valor:0}); p.n++; p.valor = r2(p.valor+i.valor); });
  Object.keys(fora).forEach(function(f){ trechos.push(Number(f)); porFornecedor[f] = {indisponivel:true, n:null, valor:null}; });
  return {indisponivel:false, parcial:trechos.length>0, fornIndisponiveis:trechos, marca:MARCA, itens:itens, total:r2(itens.reduce(function(s, i){ return s+i.valor; }, 0)), abate:0,
    porFornecedor:porFornecedor, vinculados:vinculados, ambiguos:ambiguos, avisos:avisos, ignorados:ign};
}

// Pendentes de UM fornecedor para a tela. Fonte indisponível (toda ou só deste fornecedor) devolve {indisponivel:true}, nunca zero.
export function pendentesDoFornecedor(resultado, fornId){
  if(!resultado || resultado.indisponivel) return {indisponivel:true, marca:MARCA, itens:null, total:null, motivo:(resultado && resultado.motivo) || "A DevMaster não respondeu."};
  if((resultado.fornIndisponiveis || []).indexOf(fornId)>=0) return {indisponivel:true, marca:MARCA, itens:null, total:null, motivo:"A leitura deste fornecedor falhou."};
  var itens = resultado.itens.filter(function(i){ return i.fornId===fornId; });
  return {indisponivel:false, marca:MARCA, itens:itens, total:r2(itens.reduce(function(s, i){ return s+i.valor; }, 0)), abate:0};
}

// O pendente nunca soma no pago: esta conta existe para a tela não somar por engano. pago = só lançamentos válidos.
export function pagoComPendentes(lancamentos, resultado){
  var pago = r2((Array.isArray(lancamentos) ? lancamentos : []).reduce(function(s, l){ return s+(l && !l.retirado ? Number(l.valor) || 0 : 0); }, 0));
  var ind = !resultado || resultado.indisponivel;
  return {pago:pago, pendenteDevmaster:ind ? null : resultado.total, indisponivel:!!ind, totalQueAbate:pago};
}

export { MARCA as MARCA_DEVMASTER_PENDENTE };

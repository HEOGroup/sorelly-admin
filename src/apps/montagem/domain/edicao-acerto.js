// Sorelly Admin · montagem — domain/edicao-acerto.js
// EDITAR ACERTO (Marcus, 08/12/2026): a direção edita todos os pagamentos NÃO confirmados de um acerto de uma vez: pagamento, modo, conta, valor, parcelas, data e comprovante,
// e também junta, separa, adiciona e retira pagamentos. Peça pura (sem tela e sem banco): serve ao servidor (src/server/edicao-acerto.js) e ao teste (scripts/testar-edicao-acerto.mjs).
// Nunca confirma, nunca baixa, nunca abate, nunca muda venda nem comissão. Parte confirmada (ok) não é tocada: reabra a conferência antes.
// Sem motivo digitado: o histórico é automático (quem, quando, antes e depois) em lf.edAcerto.hist, na correção de valor (corr, a mesma da rota de valor) e em compHist do comprovante.
// Formato do pedido: {linhas:[{de:[{i,j}], manter, forma:"pix"|"credito"|"debito"|"link", parcelas, valorCent, data, conta:{id,cta,rot}|null, compNovo:[{nome,url}], compTira:[url]}]}
//   de = partes de origem (linha i, parte j do lançamento). Mais de uma = juntar. Vazio = pagamento novo. Parte editável que não aparece em nenhum `de` = retirada.
//   sep:{i,j} (só em linha sem `de`) = parte separada daquela: fica no mesmo pagamento e herda a conta.
//   manter = linha sem alteração (fica exatamente como está).
import { cent, montarAuditoria } from "@/apps/montagem/domain/correcao-valor";

export var MOTIVO_EDICAO = "Editar acerto";
var FORMAS = ["pix", "credito", "debito", "link"];
var r2 = function(n){ return Math.round((Number(n)||0)*100)/100; };
var arq = function(c){ return c && c.url ? {nome:String(c.nome||"Comprovante").slice(0, 120), url:String(c.url)} : null; };
var arquivos = function(p){ return [p && p.comprovante].concat((p && p.extras) || []).filter(function(c){ return c && c.url; }); };
var formaDp = function(f){ return f==="credito" || f==="debito" ? "maquininha" : f==="link" ? "link" : "pix"; };
var parcDe = function(f, n){ n = Math.floor(Number(n)||0); return f==="debito" || f==="pix" ? 1 : n>=1 ? n : 1; };
var semDados = function(x){ return JSON.parse(JSON.stringify(x, function(k, v){ return k==="url" && typeof v==="string" && v.indexOf("data:")===0 ? "" : v; })); };   // performance-ok: cópia só na gravação da edição (uma por clique do Marcus), tira data: do histórico

// parte que a edição pode tocar: pagamento comum e não isento. Confirmado também (09/12/2026, Marcus): a confirmação, o carimbo de quem confirmou e o comprovante ficam; a edição entra no histórico do acerto
export function parteEditavel(lf, i, j){
  var q = lf && lf.linhas && lf.linhas[i], p = q && Array.isArray(q.partes) ? q.partes[j] : null;
  return !!(q && p && q.tipo==="pagamento" && !q.isento);
}
// soma em centavos dos pagamentos comuns do lançamento (para a tela mostrar a diferença em relação ao valor a pagar)
export function somaPagamentos(lf){ var s = 0; ((lf && lf.linhas) || []).forEach(function(q){ if(q && q.tipo==="pagamento" && !q.isento) s += cent(q.valor); }); return s; }

// Aplica a edição. lf = lançamento; dps = {pid: item dp_} dos pagamentos do lançamento (pode faltar); o = {por, ts, novoPid()}.
// Devolve {ok, igual, lf, dps:{pid: dp}, auds:{pid: auditoria}, resumo:[texto]} ou {ok:false, erro}.
export function aplicarEdicaoAcerto(lf, dps, pedido, o){
  var falha = function(m){ return {ok:false, erro:m}; };
  if(!lf || !Array.isArray(lf.linhas)) return falha("Lançamento não encontrado.");
  var rows = (pedido && Array.isArray(pedido.linhas)) ? pedido.linhas : null; if(!rows) return falha("Edição vazia.");
  dps = dps || {}; var ts = (o && o.ts) || Date.now(), por = (o && o.por) || "", resumo = [], usados = {}, erro = "";
  var nPid = 0, novoPid = function(){ nPid++; return o && o.novoPid ? o.novoPid(nPid) : "E"+ts.toString(36)+nPid+Math.random().toString(36).slice(2, 6); };

  // 1. conferência do pedido
  var R = rows.map(function(r, n){
    var de = (Array.isArray(r.de) ? r.de : []).map(function(d){ return {i:Number(d.i), j:Number(d.j)}; });
    de.forEach(function(d){ var k = d.i+"|"+d.j; if(!parteEditavel(lf, d.i, d.j)) erro = erro || "Pagamento isento não se edita pela Editar acerto."; if(usados[k]) erro = erro || "O mesmo pagamento apareceu duas vezes na edição."; usados[k] = 1; });
    if(r.manter){ if(de.length!==1) erro = erro || "Linha sem alteração precisa de uma origem só."; return {manter:true, de:de, n:n}; }
    var forma = String(r.forma||""), vc = Math.round(Number(r.valorCent));
    if(FORMAS.indexOf(forma)<0) erro = erro || "Forma de pagamento inválida.";
    if(!(vc>0)) erro = erro || "Valor inválido em um dos pagamentos.";
    var conta = r.conta && r.conta.rot ? {id:String(r.conta.id||""), cta:String(r.conta.cta||""), rot:String(r.conta.rot).slice(0, 160)} : null;
    var sep = r.sep && parteEditavel(lf, Number(r.sep.i), Number(r.sep.j)) ? {i:Number(r.sep.i), j:Number(r.sep.j)} : null;   // parte separada de outra: fica no mesmo pagamento e herda a conta (nunca o comprovante)
    if(!de.length && !conta && !sep) erro = erro || "Escolha a conta do pagamento novo.";
    var data = /^\d{4}-\d{2}-\d{2}$/.test(String(r.data||"")) ? String(r.data) : "";
    return {de:de, sep:de.length ? null : sep, n:n, forma:forma, parcelas:parcDe(forma, r.parcelas), vc:vc, conta:conta, data:data, compNovo:(Array.isArray(r.compNovo) ? r.compNovo : []).map(arq).filter(Boolean), compTira:(Array.isArray(r.compTira) ? r.compTira : []).map(String), compPrincipal:String(r.compPrincipal||""), compMotivo:String(r.compMotivo||"").slice(0, 160)};
  });
  // confirmado edita, mas não some nem se mistura: toda parte confirmada precisa estar no pedido, e juntar só confirmado com confirmado (09/12/2026)
  lf.linhas.forEach(function(q, i){ if(q && q.tipo==="pagamento" && !q.isento) (q.partes||[]).forEach(function(p, j){ if(p && p.ok===true && !usados[i+"|"+j]) erro = erro || "Pagamento confirmado não se retira nem se separa pela edição: reabra a conferência antes."; }); });
  R.forEach(function(r){ if(!r.manter && r.de.length>1){ var oks = r.de.map(function(d){ return lf.linhas[d.i].partes[d.j].ok===true; }); if(oks.some(function(x){ return x; }) && !oks.every(function(x){ return x; })) erro = erro || "Não junte pagamento confirmado com pagamento não confirmado."; } if(!r.manter && r.sep && !r.de.length){ var ps = lf.linhas[r.sep.i] && lf.linhas[r.sep.i].partes[r.sep.j]; if(ps && ps.ok===true) erro = erro || "Pagamento confirmado não se separa: reabra a conferência antes."; } });
  if(erro) return falha(erro);
  if(!R.some(function(r){ return !r.manter; }) && lf.linhas.every(function(q, i){ return !q || (q.partes||[]).every(function(p, j){ return !parteEditavel(lf, i, j) || usados[i+"|"+j]; }); })) return {ok:true, igual:true, lf:lf, dps:{}, auds:{}, resumo:[]};

  // 2. cada linha editada vira uma parte nova (comprovantes das origens seguem juntos, sem repetir arquivo)
  var divAnt = function(i, j){ var q = lf.linhas[i], dp = q && dps[q.pid], ds = (dp && dp.divisoes) || []; return ds.length===(q.partes||[]).length ? ds[j] : ds.length===1 ? ds[0] : null; };
  R.forEach(function(r){
    if(r.manter){ r.casa = r.de[0].i; r.parte = lf.linhas[r.casa].partes[r.de[0].j]; r.div = divAnt(r.casa, r.de[0].j); var qm = lf.linhas[r.casa]; r.forma = String(qm.forma||"pix"); r.parcelas = parcDe(r.forma, qm.parcelas); return; }
    var orig = r.de.map(function(d){ return lf.linhas[d.i].partes[d.j]; }), base = orig[0] || {}, vistos = {}, lista = [], hist = [];
    orig.forEach(function(p){ arquivos(p).forEach(function(c){ if(!vistos[c.url]){ vistos[c.url] = 1; lista.push(arq(c)); } }); hist = hist.concat(p.compHist || []); });
    var antesN = lista.length;
    // JUNTAR com escolha (09/12/2026): o comprovante não escolhido sai da coluna, mas o arquivo fica no histórico (compHist) com o motivo; o escolhido é registrado como principal
    var escolhido = r.compPrincipal ? lista.filter(function(c){ return c.url===r.compPrincipal; })[0] || null : null;
    if(r.compPrincipal && !escolhido) erro = erro || "O comprovante escolhido como principal não pertence aos pagamentos juntados.";
    r.compTira.forEach(function(u){ var k = lista.findIndex(function(c){ return c.url===u; }); if(k>=0){ hist.push({ts:ts, por:por, acao:"removido", alvo:k, de:lista[k], para:null, motivo:MOTIVO_EDICAO+(escolhido ? " · juntar pagamentos: não foi o principal" : "")}); lista.splice(k, 1); } });
    if(escolhido){ hist.push({ts:ts, por:por, acao:"principal", alvo:0, de:null, para:escolhido, motivo:MOTIVO_EDICAO+" · juntar pagamentos"+(r.compMotivo ? ": "+r.compMotivo : "")}); resumo.push("Comprovante principal escolhido ao juntar"); }
    r.compNovo.forEach(function(c){ if(vistos[c.url] && lista.some(function(x){ return x.url===c.url; })) return; hist.push({ts:ts, por:por, acao:"adicionado", alvo:lista.length, de:null, para:c, motivo:MOTIVO_EDICAO}); lista.push(c); });
    if(r.sep) base = {descricao:String(lf.linhas[r.sep.i].partes[r.sep.j].descricao||"")};
    var okMantido = !r.sep && orig.length>0 && orig.every(function(x){ return x && x.ok===true; });   // 09/12/2026 (Marcus): editar um pagamento confirmado não o desconfirma: ok e carimbo ficam (nada é confirmado de novo nem em dobro); o antes fica no histórico
    var p = Object.assign({}, base, {descricao:r.conta ? r.conta.rot : String(base.descricao||""), valor:r.vc/100, ok:okMantido, comprovante:lista[0] || null});
    if(lista.length>1) p.extras = lista.slice(1); else delete p.extras;
    if(r.data) p.dataPagamento = r.data;
    if(r.conta && r.de.length && String(base.descricao||"") && String(base.descricao||"")!==r.conta.rot){   // 09/12/2026: conta trocada na edição também entra no registro da conta (contaHist), o mesmo da troca pelo Financeiro
      p.contaHist = (base.contaHist || []).concat([{ts:ts, por:por, de:String(base.descricao||""), para:r.conta.rot, onde:MOTIVO_EDICAO}]); if(!("contaOriginal" in base)) p.contaOriginal = String(base.descricao||"");
      resumo.push("Conta de "+String(base.descricao||"")+" para "+r.conta.rot); }
    if(hist.length){ p.compHist = hist; if(!("compOriginal" in base)) p.compOriginal = arq(base.comprovante); }
    if(r.de.length>1) p.juntouDe = r.de.map(function(d){ var q = lf.linhas[d.i], x = q.partes[d.j]; return {pid:String(q.pid||""), valor:Number(x.valor)||0, descricao:String(x.descricao||"")}; });
    if(!okMantido){ delete p.confPor; delete p.confEm; } else resumo.push("Pagamento confirmado editado (continua confirmado)");
    r.parte = p; r.casa = r.de.length ? r.de[0].i : r.sep ? r.sep.i : -1; r.mexeuComp = lista.length!==antesN || r.compNovo.length>0;
    r.div = r.conta ? {destinoId:r.conta.id, valor:r.vc/100, regra:0, conta:r.conta.cta, via:formaDp(r.forma)} : (r.de.length || r.sep) ? (function(){ var d0 = r.de.length ? divAnt(r.de[0].i, r.de[0].j) : divAnt(r.sep.i, r.sep.j); return d0 ? Object.assign({}, d0, {valor:r.vc/100}) : null; })() : null;
  });

  // 3. monta as linhas do lançamento: cada linha antiga recebe as partes da sua casa com a mesma forma e as mesmas parcelas; o resto vira linha nova
  var chF = function(r){ return r.forma+"|"+r.parcelas; }, linhas = [], ndps = {}, retirados = Object.assign({}, (lf.edAcerto && lf.edAcerto.retirados) || {}), modelo = null;
  lf.linhas.forEach(function(q){ if(!modelo && q && q.tipo==="pagamento" && dps[q.pid]) modelo = dps[q.pid]; });
  var corrDe = function(q, para){ var de = cent(q.valor); if(de===para) return q.corr; var prev = q.corr && Array.isArray(q.corr.hist) ? q.corr : null;
    return {orig:prev ? prev.orig : de, atual:para, manual:true, revisadoPor:por, hist:(prev ? prev.hist : []).concat([{ts:ts, origem:"manual", por:por, de:de, para:para, lido:null, comp:"", motivo:MOTIVO_EDICAO}])}; };
  var edPagDe = function(q, forma, parcelas){ var de = {forma:q.forma||"pix", parcelas:q.parcelas==null ? null : q.parcelas}; if(String(de.forma)===forma && Number(de.parcelas||1)===Number(parcelas||1)) return q.edPag;
    return {orig:(q.edPag && q.edPag.orig) || de, hist:((q.edPag && q.edPag.hist) || []).concat([{ts:ts, por:por, de:de, para:{forma:forma, parcelas:parcelas}}])}; };
  var divs = function(lista){ return lista.map(function(x){ return x.div; }).filter(Boolean).map(function(d){ return Object.assign({}, d); }); };
  var dpNovo = function(pid, forma, parcelas, lista, valor){ if(!modelo) return; var p0 = lista[0].parte;
    ndps[pid] = {id:"r"+pid, origem:modelo.origem||"rep", atendente:"", quem:modelo.quem||"", repOrigem:modelo.repOrigem||"", revendedora:modelo.revendedora||"", kitId:modelo.kitId, pid:pid, vendas:0, aPagar:modelo.aPagar||0, pagos:[], valor:valor, divida:r2(modelo.divida||0), maq:"", obs:"", recebidoEm:ts,
      status:"direcionado", semDirecionamento:true, confirmadoPor:por+" · edição do acerto", confirmadoEm:ts, divisoes:divs(lista), forma:formaDp(forma), modo:formaDp(forma)==="maquininha" ? forma : "", parcelas:parcelas, comprovante:p0.comprovante ? {nome:p0.comprovante.nome} : null, edAc:{criadoPor:por, criadoEm:ts}}; };
  var linhaNova = function(base, forma, parcelas, lista){ var pid = novoPid(), valor = r2(lista.reduce(function(t, x){ return t+cent(x.parte.valor); }, 0)/100);
    linhas.push({tipo:"pagamento", forma:forma, valor:valor, isento:false, pid:pid, parcelas:parcelas, data:String((base && base.data) || ""), pedidoTs:ts, enviada:true, manual:true, edAc:ts, criadaPor:por, maqRep:String((base && base.maqRep) || ""), partes:lista.map(function(x){ return x.parte; })});
    dpNovo(pid, forma, parcelas, lista, valor); resumo.push("Pagamento novo de "+valor.toFixed(2).replace(".", ",")); };
  lf.linhas.forEach(function(q, i){
    if(!q || q.tipo!=="pagamento" || q.isento || !Array.isArray(q.partes)){ linhas.push(q); return; }
    var fixas = [], daCasa = R.filter(function(r){ return r.casa===i; }).sort(function(a, b){ return a.n-b.n; }), tinhaEditavel = false;
    q.partes.forEach(function(p, j){ if(parteEditavel(lf, i, j)) tinhaEditavel = true; else fixas.push({parte:p, div:divAnt(i, j), fixa:true}); });
    if(!tinhaEditavel){ linhas.push(q); return; }
    var dp = dps[q.pid] || null;
    if(dp && Array.isArray(dp.recebimentos) && dp.recebimentos.length && !fixas.length) { erro = erro || "Pagamento com recebimento registrado: reabra pelo mecanismo oficial antes de editar."; }
    var chave = fixas.length ? String(q.forma||"pix")+"|"+parcDe(String(q.forma||"pix"), q.parcelas) : daCasa.length ? chF(daCasa[0]) : "";
    var fica = daCasa.filter(function(r){ return chF(r)===chave; }), sai = daCasa.filter(function(r){ return chF(r)!==chave; });
    if(!fixas.length && !fica.length){   // a linha ficou sem pagamento: retirada (ou juntada em outra); o pedido do Direcionar vira cancelado, com histórico
      var destino = R.filter(function(r){ return !r.manter && r.de.some(function(d){ return d.i===i; }); })[0], txt = destino ? "Juntado em outro pagamento do acerto" : "Retirado do acerto";
      retirados[String(q.pid||"")] = ts; resumo.push(txt+": "+(Number(q.valor)||0).toFixed(2).replace(".", ","));
      if(dp) ndps[q.pid] = Object.assign({}, dp, {status:"cancelado", canceladoEm:ts, canceladoPor:por, motivoCancelamento:MOTIVO_EDICAO+": "+txt.toLowerCase(), divisoes:[], historico:(dp.historico||[]).concat([{ts:ts, por:por, acao:"cancelou", motivo:MOTIVO_EDICAO+": "+txt.toLowerCase(), antes:{status:dp.status, valor:dp.valor, divisoes:dp.divisoes||[]}}])});
    } else {
      var todas = fixas.concat(fica), forma = chave.split("|")[0], parcelas = Number(chave.split("|")[1]), para = todas.reduce(function(t, x){ return t+cent(x.parte.valor); }, 0);
      var mexeu = fica.some(function(r){ return !r.manter; }) || todas.length!==q.partes.length;
      if(!mexeu){ linhas.push(q); }
      else {
        var corr = corrDe(q, para), edPag = edPagDe(q, forma, parcelas), nl = Object.assign({}, q, {forma:forma, parcelas:parcelas, valor:para/100, partes:todas.map(function(x){ return x.parte; }), manual:true, edAc:ts});
        if(corr) nl.corr = corr; if(edPag) nl.edPag = edPag;
        linhas.push(nl);
        if(dp){ var nd = Object.assign({}, dp, {valor:para/100, forma:formaDp(forma), modo:formaDp(forma)==="maquininha" ? forma : "", parcelas:parcelas, divisoes:divs(todas)});
          if(corr) nd.corr = corr; if(edPag) nd.edPag = edPag;
          var p0 = todas[0].parte; if(fica.some(function(r){ return r.mexeuComp; })) nd.comprovante = p0.comprovante ? Object.assign({}, dp.comprovante && dp.comprovante.nome===p0.comprovante.nome ? dp.comprovante : {}, {nome:p0.comprovante.nome}) : null;
          if(dp.status==="fila" && todas.every(function(x){ return x.parte.descricao; })){ nd.status = "direcionado"; nd.semDirecionamento = true; nd.confirmadoPor = por+" · edição do acerto"; nd.confirmadoEm = ts; }
          nd.edAc = {hist:((dp.edAc && dp.edAc.hist) || []).concat([{ts:ts, por:por, de:{valor:dp.valor, forma:dp.forma, modo:dp.modo||"", parcelas:dp.parcelas==null ? null : dp.parcelas, divisoes:dp.divisoes||[]}}])};
          ndps[q.pid] = nd; }
        if(cent(q.valor)!==para) resumo.push("Valor de "+(Number(q.valor)||0).toFixed(2).replace(".", ",")+" para "+(para/100).toFixed(2).replace(".", ","));
      }
    }
    var grupos = {}; sai.forEach(function(r){ (grupos[chF(r)] = grupos[chF(r)] || []).push(r); });
    Object.keys(grupos).forEach(function(k){ linhaNova(q, k.split("|")[0], Number(k.split("|")[1]), grupos[k]); });
  });
  if(erro) return falha(erro);
  var base0 = lf.linhas.filter(function(q){ return q && q.tipo==="pagamento"; })[0] || null;
  R.filter(function(r){ return r.casa===-1; }).forEach(function(r){ linhaNova(base0, r.forma, r.parcelas, [r]); });
  if(!linhas.some(function(q){ return q && q.tipo==="pagamento" && !q.isento; })) return falha("O acerto não pode ficar sem nenhum pagamento. Use o Cancelar do pedido se for o caso.");

  var antes = semDados(lf.linhas.filter(function(q, i){ return q && (q.partes||[]).some(function(p, j){ return parteEditavel(lf, i, j); }); }));
  var hist = ((lf.edAcerto && lf.edAcerto.hist) || []).concat([{ts:ts, por:por, resumo:resumo, antes:antes}]).slice(-30);
  var nlf = Object.assign({}, lf, {linhas:linhas, conferido:!!lf.conferido && linhas.every(function(q){ return !q || !Array.isArray(q.partes) || q.partes.every(function(p){ return !p || p.ok; }); }), edAcerto:{retirados:retirados, hist:hist}});
  var auds = {}; linhas.forEach(function(q){ if(q && q.pid && q.corr && (ndps[q.pid] || q.edAc===ts)){ var a = montarAuditoria(nlf, ndps[q.pid] || dps[q.pid] || null, q.pid); if(a) auds[q.pid] = a; } });
  return {ok:true, lf:nlf, dps:ndps, auds:auds, resumo:resumo};
}

// TRAVA DO SERVIDOR (dentro de gravarModulo, módulo "pag"): gravação comum (tela aberta antes, admin das representantes, chamada direta) não desfaz a edição do acerto.
// Linha editada (edAc) volta com a estrutura gravada (forma, parcelas, valor e a quantidade e o valor das partes); linha retirada não volta; linha criada pela edição não some.
// Confirmação, conta e comprovante seguem as regras de sempre. permitir = a própria rota da edição.
export function protegerEdicaoAcerto(guardado, novo, permitir){
  if(permitir) return 0;
  var n = 0;
  Object.keys(novo).forEach(function(k){
    var g = guardado[k], v = novo[k];
    if(k.indexOf("lf_")!==0 || !g || typeof g!=="object" || !g.edAcerto || !Array.isArray(g.linhas)) return;
    if(!v || typeof v!=="object" || !Array.isArray(v.linhas)){ novo[k] = g; n++; return; }   // lançamento editado pela direção não é apagado por gravação comum
    var ret = g.edAcerto.retirados || {}, mexeu = false, linhas = v.linhas.filter(function(l){ if(l && l.pid && ret[String(l.pid)] && !g.linhas.some(function(a){ return a && a.pid===l.pid; })){ mexeu = true; return false; } return true; });
    linhas = linhas.map(function(l){ if(!l || !l.pid) return l; var a = g.linhas.filter(function(x){ return x && x.edAc && String(x.pid)===String(l.pid); })[0]; if(!a) return l;
      var igual = String(l.forma)===String(a.forma) && Number(l.parcelas||1)===Number(a.parcelas||1) && cent(l.valor)===cent(a.valor) && Array.isArray(l.partes) && l.partes.length===a.partes.length && l.partes.every(function(p, j){ return p && cent(p.valor)===cent(a.partes[j].valor); });
      if(igual && l.edAc===a.edAc) return l;
      mexeu = true;
      if(igual) return Object.assign({}, l, {edAc:a.edAc});
      return a; });
    g.linhas.forEach(function(a){ if(a && a.edAc && a.pid && !linhas.some(function(l){ return l && l.pid===a.pid; })){ linhas.push(a); mexeu = true; } });
    if(JSON.stringify(v.edAcerto||null)!==JSON.stringify(g.edAcerto)) mexeu = true;
    if(mexeu){ novo[k] = Object.assign({}, v, {linhas:linhas, edAcerto:g.edAcerto}); n++; }
  });
  return n;
}

// TROCAR A CONTA DO PAGAMENTO (Financeiro, 09/12/2026, pedido do Financeiro via Leonardo: "o Pix foi feito para o Sicredi 46, mas ela marcou Safra 46").
// Antes de confirmar, o Financeiro troca a conta de UM pagamento Pix de representante para a conta em que o dinheiro caiu (Consolidado › Ficha do atendimento).
// Só a conta muda: valor, forma, comprovante e confirmação ficam como estão. Pagamento já confirmado não troca (reabra a conferência antes).
// Registro: cada troca entra em contaHist da parte e do pedido do Direcionar {ts, por, porId, de, para}; contaOriginal guarda a conta que a representante marcou.
// lf = lançamento; dp = pedido do Direcionar do pagamento (pode faltar); alvo = {pid, j}; conta = {id, cta, rot} (rot montado pelo servidor com rotuloDestino); o = {por, porId, ts}.
// Devolve {ok, igual, lf, dp, de, para} ou {ok:false, erro}.
export function trocarContaParte(lf, dp, alvo, conta, o){
  var falha = function(m){ return {ok:false, erro:m}; };
  if(!lf || !Array.isArray(lf.linhas)) return falha("Lançamento não encontrado.");
  var pid = String((alvo && alvo.pid) || ""), j = Math.floor(Number(alvo && alvo.j) || 0);
  var i = lf.linhas.findIndex(function(q){ return q && String(q.pid||"")===pid; }), q = i>=0 ? lf.linhas[i] : null;
  if(!q) return falha("Pagamento não encontrado neste acerto.");
  if(q.tipo!=="pagamento" || q.isento) return falha("Este pagamento não tem conta para trocar.");
  if(String(q.forma||"")!=="pix") return falha("A troca de conta vale só para pagamento Pix.");
  var p = Array.isArray(q.partes) ? q.partes[j] : null; if(!p) return falha("Pagamento não encontrado neste acerto.");
  if(p.ok===true) return falha("Pagamento já confirmado: reabra a conferência antes de trocar a conta.");
  var de = String(p.descricao||""); if(!de) return falha("Este pagamento ainda não tem conta: defina a conta pelo Direcionar.");
  if(!conta || !conta.rot || !conta.id) return falha("Escolha a conta certa.");
  if(de===conta.rot) return {ok:true, igual:true};
  var ts = (o && o.ts) || Date.now(), h = {ts:ts, por:String((o && o.por) || ""), porId:(o && o.porId!=null) ? String(o.porId) : "", de:de, para:String(conta.rot)};
  var np = Object.assign({}, p, {descricao:String(conta.rot), contaHist:(p.contaHist || []).concat([h])}); if(!("contaOriginal" in p)) np.contaOriginal = de;
  var nq = Object.assign({}, q, {partes:q.partes.map(function(x, k){ return k===j ? np : x; })});
  var nlf = Object.assign({}, lf, {linhas:lf.linhas.map(function(x, k){ return k===i ? nq : x; })});
  var ndp = null;
  if(dp){ var ds = Array.isArray(dp.divisoes) ? dp.divisoes : [], nova = {destinoId:String(conta.id), conta:String(conta.cta||"")}, nds;
    if(ds.length===q.partes.length) nds = ds.map(function(d, k){ return k===j ? Object.assign({}, d, nova) : d; });
    else if(q.partes.length===1) nds = [Object.assign({valor:Number(p.valor)||0, regra:0, via:"pix"}, ds[0] || {}, nova, {valor:Number(p.valor)||0})];
    else nds = ds;   // divisão diferente das partes (caso raro): o lançamento é a fonte; a divisão do pedido fica como está
    ndp = Object.assign({}, dp, {divisoes:nds, contaHist:(dp.contaHist || []).concat([Object.assign({parte:j, antes:ds}, h)])}); }
  return {ok:true, lf:nlf, dp:ndp, de:de, para:String(conta.rot)};
}

// TRAVA DA TROCA DE CONTA (dentro de gravarModulo, módulo "pag"): tela aberta antes da troca (cópia velha) não volta a conta antiga.
// Parte com contaHist guardado e que chega com um registro MENOR (a cópia é de antes da troca) volta com a conta, o registro e a conta original guardados.
// O mesmo no pedido do Direcionar (divisoes e contaHist). Mudança de estrutura (partes juntadas ou separadas) fica com as outras travas. permitir = a própria rota da troca.
export function protegerTrocaConta(guardado, novo, permitir){
  if(permitir) return 0;
  var n = 0, tam = function(x){ return (x && Array.isArray(x.contaHist)) ? x.contaHist.length : 0; };
  Object.keys(novo).forEach(function(k){
    var g = guardado[k], v = novo[k];
    if(!g || typeof g!=="object" || !v || typeof v!=="object") return;
    if(k.indexOf("lf_")===0 && Array.isArray(g.linhas) && Array.isArray(v.linhas)){
      var mexeu = false, linhas = v.linhas.map(function(l){
        if(!l || !l.pid || !Array.isArray(l.partes)) return l;
        var a = g.linhas.filter(function(x){ return x && String(x.pid)===String(l.pid); })[0];
        if(!a || !Array.isArray(a.partes) || a.partes.length!==l.partes.length || !a.partes.some(function(x){ return tam(x)>0; })) return l;
        var trocou = false, partes = l.partes.map(function(p, j){ var ga = a.partes[j];
          if(!p || !ga || tam(ga)<=tam(p)) return p;
          trocou = true; var np = Object.assign({}, p, {descricao:ga.descricao, contaHist:ga.contaHist}); if("contaOriginal" in ga) np.contaOriginal = ga.contaOriginal; return np; });
        if(!trocou) return l; mexeu = true; return Object.assign({}, l, {partes:partes}); });
      if(mexeu){ novo[k] = Object.assign({}, v, {linhas:linhas}); n++; }
    } else if(k.indexOf("dp_")===0 && tam(g)>tam(v)){
      novo[k] = Object.assign({}, v, {divisoes:g.divisoes, contaHist:g.contaHist}); n++;
    }
  });
  return n;
}

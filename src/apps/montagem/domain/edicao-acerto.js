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
import { contasDefinidas } from "@/apps/montagem/domain/atendimento-interno";
import { instrucaoVencida, semIdentidadeAntiga } from "@/apps/montagem/lib/conta-identidade";

export var MOTIVO_EDICAO = "Editar acerto";
var FORMAS = ["pix", "credito", "debito", "link", "dinheiro"];   // 11/12/2026 (Marcus: "preciso editar todos"): dinheiro também
var r2 = function(n){ return Math.round((Number(n)||0)*100)/100; };
var arq = function(c){ return c && c.url ? {nome:String(c.nome||"Comprovante").slice(0, 120), url:String(c.url)} : null; };
var arquivos = function(p){ return [p && p.comprovante].concat((p && p.extras) || []).filter(function(c){ return c && c.url; }); };
var formaDp = function(f){ return f==="credito" || f==="debito" ? "maquininha" : f==="link" ? "link" : f==="dinheiro" ? "dinheiro" : "pix"; };
var parcDe = function(f, n){ n = Math.floor(Number(n)||0); return f==="debito" || f==="pix" || f==="dinheiro" ? 1 : n>=1 ? n : 1; };
var semDados = function(x){ return JSON.parse(JSON.stringify(x, function(k, v){ return k==="url" && typeof v==="string" && v.indexOf("data:")===0 ? "" : v; })); };   // performance-ok: copia só UM lançamento para comparar antes e depois da edição, sem os arquivos

// CONTA ESCOLHIDA NA EDIÇÃO (Lucas, 22/12/2026, acerto 1309): o servidor manda o.contaDoCadastro (lib/chave-da-parte.js), que troca o nome mostrado pelo texto do cadastro e traz a identidade
// e a instrução do Pix, as mesmas que o Direcionar grava. A tela nunca manda chave: conta.guarda só nasce aqui. Sem a função (teste antigo) ou destino fora do cadastro = como antes.
var contaGravada = function(conta, forma, o){ var c = conta && o && o.contaDoCadastro ? o.contaDoCadastro(conta, forma) : null; return c ? {id:conta.id, cta:conta.cta, rot:String(c.rot).slice(0, 160), guarda:c.guarda || null} : conta; };
var comIdentidade = function(p, conta, ts){ var g = conta && conta.guarda; if(!g || (p.pix && !instrucaoVencida(p))) return p;   // mesma conta com a instrução já definida: não muda
  return Object.assign({}, p, g, g.pix ? {pix:Object.assign({}, g.pix, {em:ts+1})} : null); };   // em depois da troca (contaHist.ts): a instrução nova vale
var identidadeDaDivisao = function(conta){ var g = conta && conta.guarda; return g && g.contaId ? {contaId:g.contaId, contaOrigem:g.contaOrigem} : null; };

// parte que a edição pode tocar: pagamento comum, não isento, não confirmado
export function parteEditavel(lf, i, j){
  var q = lf && lf.linhas && lf.linhas[i], p = q && Array.isArray(q.partes) ? q.partes[j] : null;
  return !!(q && p && q.tipo==="pagamento" && !q.isento && !p.ok);
}
// DIFERENÇA DO BRINDE (Lucas, 22/12/2026, acerto 1312: entrou como Pix de R$ 12,00 na Pontual e o comprovante é débito de R$ 34,00 na Getnet · Pontual).
// A linha "brinde" ainda não confirmada também se edita: forma, conta, valor, data e comprovante. Ela NÃO se junta, separa nem exclui aqui (para não cobrar existe o Isentar),
// e linha que a tela não mandou fica exatamente como está (tela aberta antes desta versão não conhece a linha e não pode retirá-la).
export function brindeEditavel(lf, i, j){
  var q = lf && lf.linhas && lf.linhas[i], ps = q && Array.isArray(q.partes) ? q.partes : [], p = ps[j];
  return !!(q && p && q.tipo==="brinde" && !q.isento && !q.desconto && !p.ok && ps.length===1 && String(p.descricao||""));
}
var grupoForma = function(f){ return f==="credito" || f==="debito" ? "maquininha" : String(f||"pix"); };
// pedido do Direcionar da linha: pelo código (representante) ou pela posição da linha (atendimento interno). pos = lugar da linha dentro do pedido.
function pedidoDaLinha(lf, i, q, dps, doAcerto){
  if(q.pid) return dps[q.pid] ? {pid:String(q.pid), dp:dps[q.pid], pos:0} : null;
  var k = lf.internoId ? Object.keys(doAcerto||{}).filter(function(x){ var d = doAcerto[x]; return d && d.internoId===lf.internoId && d.status!=="cancelado" && Array.isArray(d.linhas) && d.linhas.indexOf(i)>=0; })[0] : null;
  return k ? {chave:k, dp:doAcerto[k], pos:doAcerto[k].linhas.indexOf(i)} : null;
}
// pedido com a parte do brinde trocada. As divisões ficam na mesma posição da lista: Negociações e a maquininha acham o lançamento por ela.
// edB = marca da edição DENTRO da parte: o servidor junta o pedido campo a campo, e uma marca solta no pedido sobreviveria ao lado do valor velho (ver protegerEdicaoAcerto).
function pedidoComBrinde(ped, r, ts, por, corr){
  var d = ped.dp, f = formaDp(r.forma), v = r.vc/100, ps = Array.isArray(d.partes) ? d.partes.slice() : [], de = ps[ped.pos] ? Number(ps[ped.pos].valor)||0 : Number(d.valor)||0, ds = (d.divisoes||[]).slice();
  if(ps[ped.pos]) ps[ped.pos] = Object.assign({}, ps[ped.pos], {forma:f, valor:v, brinde:true, edB:ts}, ps[ped.pos].formaPedida ? {formaPedida:f} : null);
  var ix = ds.findIndex(function(z){ return String((z && z.parte)||"").split("#")[1]===String(ped.pos); }); if(ix<0 && ds.length===1 && ps.length<=1) ix = 0;
  var nova = r.div ? Object.assign({casa:""}, r.div, {via:f, valor:v, parte:f+"#"+ped.pos}) : ix>=0 ? Object.assign({}, ds[ix], {via:f, valor:v, parte:f+"#"+ped.pos}) : null;
  if(nova){ if(ix>=0) ds[ix] = nova; else ds.push(nova); }
  var n = Object.assign({}, d, {valor:r2((cent(d.valor)-cent(de)+r.vc)/100), forma:ps[0] && ps[0].forma ? ps[0].forma : f, divisoes:ds,
    edAc:Object.assign({}, d.edAc, {hist:((d.edAc && d.edAc.hist) || []).concat([{ts:ts, por:por, de:{valor:d.valor, forma:d.forma, partes:d.partes||[], divisoes:d.divisoes||[]}}])})});
  if(Array.isArray(d.partes)) n.partes = ps;
  if(ped.pid && corr) n.corr = corr;
  if(ped.pid){ n.modo = f==="maquininha" ? r.forma : ""; n.parcelas = r.parcelas; }
  return n;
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
    var br = de.some(function(d){ return brindeEditavel(lf, d.i, d.j); }); if(br && de.length>1) erro = erro || "A diferença do brinde não se junta com outro pagamento.";
    de.forEach(function(d){ var k = d.i+"|"+d.j; if(!parteEditavel(lf, d.i, d.j) && !brindeEditavel(lf, d.i, d.j)) erro = erro || "Pagamento confirmado ou isento não se edita: reabra a conferência antes."; if(usados[k]) erro = erro || "O mesmo pagamento apareceu duas vezes na edição."; usados[k] = 1; });
    if(r.manter){ if(de.length!==1) erro = erro || "Linha sem alteração precisa de uma origem só."; return {manter:true, de:de, n:n}; }
    var forma = String(r.forma||""), vc = Math.round(Number(r.valorCent));
    if(FORMAS.indexOf(forma)<0) erro = erro || "Forma de pagamento inválida.";
    if(!(vc>0)) erro = erro || "Valor inválido em um dos pagamentos.";
    if(br && forma==="dinheiro") erro = erro || "A diferença do brinde não muda para dinheiro aqui.";
    if(br && de.length===1 && !(r.conta && r.conta.rot) && grupoForma(forma)!==grupoForma(lf.linhas[de[0].i].forma)) erro = erro || "Escolha a conta da diferença do brinde na nova forma de pagamento.";
    var conta = r.conta && r.conta.rot ? {id:String(r.conta.id||""), cta:String(r.conta.cta||""), rot:String(r.conta.rot).slice(0, 160)} : null;
    var sep = r.sep && parteEditavel(lf, Number(r.sep.i), Number(r.sep.j)) ? {i:Number(r.sep.i), j:Number(r.sep.j)} : null;   // parte separada de outra: fica no mesmo pagamento e herda a conta (nunca o comprovante)
    if(forma==="dinheiro") conta = null;
    conta = contaGravada(conta, forma, o);
    if(!de.length && !conta && !sep && forma!=="dinheiro") erro = erro || "Escolha a conta do pagamento novo.";
    if(!conta && forma!=="dinheiro" && de.some(function(d){ var x = lf.linhas[d.i] && lf.linhas[d.i].partes && lf.linhas[d.i].partes[d.j]; return !!x && x.descricao==="Dinheiro"; })) erro = erro || "Escolha a conta do pagamento que deixou de ser dinheiro.";
    var data = /^\d{4}-\d{2}-\d{2}$/.test(String(r.data||"")) ? String(r.data) : "";
    return {de:de, sep:de.length ? null : sep, n:n, forma:forma, parcelas:parcDe(forma, r.parcelas), vc:vc, conta:conta, data:data, compNovo:(Array.isArray(r.compNovo) ? r.compNovo : []).map(arq).filter(Boolean), compTira:(Array.isArray(r.compTira) ? r.compTira : []).map(String), compPrincipal:String(r.compPrincipal||""), compMotivo:String(r.compMotivo||"").slice(0, 160)};
  });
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
    var p = Object.assign({}, base, {descricao:r.forma==="dinheiro" ? "Dinheiro" : r.conta ? r.conta.rot : String(base.descricao||""), valor:r.vc/100, ok:false, comprovante:lista[0] || null});
    if(lista.length>1) p.extras = lista.slice(1); else delete p.extras;
    if(r.data) p.dataPagamento = r.data;
    if(r.conta && r.de.length && String(base.descricao||"") && String(base.descricao||"")!==r.conta.rot){   // 09/12/2026: conta trocada na edição também entra no registro da conta (contaHist), o mesmo da troca pelo Financeiro
      var hC = {ts:ts, por:por, de:String(base.descricao||""), para:r.conta.rot, onde:MOTIVO_EDICAO}; p = semIdentidadeAntiga(p, hC); p.contaHist = (base.contaHist || []).concat([hC]); if(!("contaOriginal" in base)) p.contaOriginal = String(base.descricao||"");
      resumo.push("Conta de "+String(base.descricao||"")+" para "+r.conta.rot); }
    if(r.conta) p = comIdentidade(p, r.conta, ts);
    if(hist.length){ p.compHist = hist; if(!("compOriginal" in base)) p.compOriginal = arq(base.comprovante); }
    if(r.de.length>1) p.juntouDe = r.de.map(function(d){ var q = lf.linhas[d.i], x = q.partes[d.j]; return {pid:String(q.pid||""), valor:Number(x.valor)||0, descricao:String(x.descricao||"")}; });
    delete p.confPor; delete p.confEm;
    r.parte = p; r.casa = r.de.length ? r.de[0].i : r.sep ? r.sep.i : -1; r.mexeuComp = lista.length!==antesN || r.compNovo.length>0;
    r.div = r.forma==="dinheiro" ? null : r.conta ? Object.assign({destinoId:r.conta.id, valor:r.vc/100, regra:0, conta:r.conta.cta, via:formaDp(r.forma)}, identidadeDaDivisao(r.conta)) : (r.de.length || r.sep) ? (function(){ var d0 = r.de.length ? divAnt(r.de[0].i, r.de[0].j) : divAnt(r.sep.i, r.sep.j); return d0 ? Object.assign({}, d0, {valor:r.vc/100}) : null; })() : null;
  });

  // 3. monta as linhas do lançamento: cada linha antiga recebe as partes da sua casa com a mesma forma e as mesmas parcelas; o resto vira linha nova
  var mapa = {}, excluidas = [];   // EXCLUIR (10/12/2026): posição antiga → nova de cada linha (null = saiu) e as linhas excluídas
  var chF = function(r){ return r.forma+"|"+r.parcelas; }, linhas = [], ndps = {}, dpsChave = {}, brindes = [], retirados = Object.assign({}, (lf.edAcerto && lf.edAcerto.retirados) || {}), modelo = null;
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
    mapa[i] = linhas.length;
    var rb = q && q.tipo==="brinde" ? R.filter(function(r){ return r.casa===i && !r.manter; })[0] : null;
    if(rb){   // DIFERENÇA DO BRINDE: a mesma linha, com os dados novos, e o pedido dela no Direcionar
      var ped = pedidoDaLinha(lf, i, q, dps, o && o.pedidosDoAcerto);
      if(ped && ped.dp.status==="fila") erro = erro || "A diferença do brinde ainda espera a conta: escolha a conta no Direcionar.";
      if(ped && Array.isArray(ped.dp.recebimentos) && ped.dp.recebimentos.length) erro = erro || "Pagamento com recebimento registrado: reabra pelo mecanismo oficial antes de editar.";
      var corrB = corrDe(q, rb.vc), nb = Object.assign({}, q, {forma:rb.forma==="pix" && !q.forma ? "" : rb.forma, valor:rb.vc/100, partes:[rb.parte], manual:true, edAc:ts});
      if(rb.forma==="pix") delete nb.parcelas; else nb.parcelas = rb.parcelas;
      if(corrB) nb.corr = corrB; linhas.push(nb); brindes.push(i);
      if(ped){ var ndb = pedidoComBrinde(ped, rb, ts, por, corrB); if(ped.pid) ndps[ped.pid] = ndb; else dpsChave[ped.chave] = ndb; }
      if(cent(q.valor)!==rb.vc) resumo.push("Diferença do brinde de "+(Number(q.valor)||0).toFixed(2).replace(".", ",")+" para "+(rb.vc/100).toFixed(2).replace(".", ","));
      return; }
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
      mapa[i] = null; if(!destino) excluidas.push({i:i, pid:String(q.pid||""), forma:q.forma||"pix", valor:Number(q.valor)||0});
      if(q.pid) retirados[String(q.pid)] = ts; resumo.push(txt+": "+(Number(q.valor)||0).toFixed(2).replace(".", ","));
      if(dp) ndps[q.pid] = Object.assign({}, dp, {status:"cancelado", excluidoDoAcerto:ts, canceladoEm:ts, canceladoPor:por, motivoCancelamento:MOTIVO_EDICAO+": "+txt.toLowerCase(), divisoes:[], historico:(dp.historico||[]).concat([{ts:ts, por:por, acao:"cancelou", motivo:MOTIVO_EDICAO+": "+txt.toLowerCase(), antes:{status:dp.status, valor:dp.valor, divisoes:dp.divisoes||[]}}])});
    } else {
      var todas = fixas.concat(fica), forma = chave.split("|")[0], parcelas = Number(chave.split("|")[1]), para = todas.reduce(function(t, x){ return t+cent(x.parte.valor); }, 0);
      var mexeu = fica.some(function(r){ return !r.manter; }) || todas.length!==q.partes.length;
      if(!mexeu){ linhas.push(q); }
      else {
        var corr = corrDe(q, para), edPag = edPagDe(q, forma, parcelas), nl = Object.assign({}, q, {forma:forma, parcelas:parcelas, valor:para/100, partes:todas.map(function(x){ return x.parte; }), manual:true, edAc:ts});
        if(corr) nl.corr = corr; if(edPag) nl.edPag = edPag;
        if((lf.origem==="rep" || lf.origem==="func") && contasDefinidas(nl)) nl.enviada = true;   // 15/12/2026 (caso Michele, Jessica Castro): conta definida na edição já aparece para a representante, igual ao Direcionar (FIN_LINHA)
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
  // 10/12/2026: sem nenhuma linha só pode se o acerto ainda tiver outro pagamento (sobra de versão anterior, pedido solto); senão ele sumiria da tela
  if(!(o && o.outros>0) && !linhas.some(function(q){ return q && q.tipo==="pagamento" && !q.isento; })) return falha("O acerto não pode ficar sem nenhum pagamento. Use o Cancelar do pedido se for o caso.");

  var antes = semDados(lf.linhas.filter(function(q, i){ return brindes.indexOf(i)>=0 || q && (q.partes||[]).some(function(p, j){ return parteEditavel(lf, i, j); }); }));
  var hist = ((lf.edAcerto && lf.edAcerto.hist) || []).concat([{ts:ts, por:por, resumo:resumo, antes:antes}]).slice(-30);
  var nlf = Object.assign({}, lf, {linhas:linhas, conferido:!!lf.conferido && linhas.every(function(q){ return !q || !Array.isArray(q.partes) || q.partes.every(function(p){ return !p || p.ok; }); }), edAcerto:Object.assign({}, lf.edAcerto, {retirados:retirados, hist:hist})});
  var auds = {}; linhas.forEach(function(q){ if(q && q.pid && q.corr && (ndps[q.pid] || q.edAc===ts)){ var a = montarAuditoria(nlf, ndps[q.pid] || dps[q.pid] || null, q.pid); if(a) auds[q.pid] = a; } });
  return {ok:true, lf:nlf, dps:ndps, dpsChave:dpsChave, auds:auds, resumo:resumo, mapa:mapa, excluidas:excluidas};
}

// ---------- EXCLUIR UMA FORMA DE PAGAMENTO (Marcus, 10/12/2026) ----------
// O acerto pode mostrar pagamento que NÃO é linha do lançamento: pedido solto ou resumo "já pago" de uma versão anterior (caso Elen). Cada um tem uma chave.
export function chavePago(q){ return q.edK ? String(q.edK) : q.pid ? "p:"+q.pid : q.pagId ? "g:"+q.pagId : "v:"+String(q.forma||"")+"|"+cent(q.valor)+"|"+String(q.data||""); }
var LF_IDX = /^LF(.+)#(\d+)$/;
// dps = pedidos do Direcionar (qualquer acerto; filtra aqui). outrosLf = outros lançamentos do mesmo acerto. Devolve os pagamentos de fora do lançamento.
export function foraDoLancamento(lf, dps, outrosLf){
  if(!lf) return [];
  var todas = [lf].concat(outrosLf||[]).filter(Boolean), pids = {};
  todas.forEach(function(l){ (l.linhas||[]).forEach(function(q){ if(q && q.pid) pids[q.pid] = 1; }); });
  var meus = (dps||[]).filter(function(x){ return x && x.status!=="cancelado" && ((lf.semLf && x.id===lf.dpId) || (lf.internoId ? x.internoId===lf.internoId : !!lf.pedidoRep && x.kitId===lf.pedidoRep && x.origem==="rep")); });
  var out = [], vistos = {}, pidFora = {};
  meus.forEach(function(x){ if(!lf.semLf && (x.pid ? pids[x.pid] : (!lf.internoId || (x.linhas && x.linhas.length)))) return; if(x.pid) pidFora[x.pid] = 1;
    out.push({tipo:"pedido", chave:"o:"+x.id, id:x.id, pid:x.pid||"", forma:x.forma||"pix", modo:x.modo||"", parcelas:x.parcelas==null ? null : x.parcelas, valor:Number(x.valor)||0, data:x.dataPagamento || x.confirmadoEm || x.recebidoEm || 0, comp:x.comprovante||null, divisoes:x.divisoes||[]}); });
  var temLinha = function(q){ if(q.pid && pids[q.pid]) return true;
    var m = LF_IDX.exec(String(q.pagId||"")); if(m) return todas.some(function(l){ return l.internoId===m[1] && !!(l.linhas||[])[+m[2]]; });
    if(q.pid || q.pagId) return false; if(typeof q.linha==="number") return !!(lf.linhas||[])[q.linha];
    return todas.some(function(l){ return (l.linhas||[]).some(function(z){ return z && z.forma===q.forma && cent(z.valor)===cent(q.valor); }); }); };
  meus.forEach(function(x){ (x.pagos||[]).forEach(function(q){ if(!q || temLinha(q) || (q.pid && pidFora[q.pid])) return; var k = chavePago(q); if(vistos[k]) return; vistos[k] = 1;
    out.push({tipo:"pago", chave:k, pid:q.pid||"", forma:q.forma||"pix", modo:q.modo||"", parcelas:Number(q.parcInf)||null, valor:Number(q.valor)||0, data:q.data||"", comp:q.comp||null, obs:q.obs||""}); }); });
  return out;
}

// ACERTO SEM LANÇAMENTO (11/12/2026): só pedidos do Direcionar e "já pago". Faz as vezes do lançamento para listar e editar; nunca é gravado.
export function semLancamento(dp){
  return {id:"", semLf:true, dpId:String(dp.id||""), internoId:dp.internoId||"", pedidoRep:dp.origem==="rep" ? String(dp.kitId||"") : "", linhas:[]};
}

// EDITAR OS PAGAMENTOS DE FORA DO LANÇAMENTO (Marcus, 11/12/2026: "preciso que eu possa editar todos"): pedido solto e resumo "já pago".
// dps = {chave dp_: pedido} do acerto; itens = foraDoLancamento; edicoes = [{chave, forma, parcelas, valorCent, data, conta, compNovo, compTira}].
// Não confirma, não baixa, não abate. O "já pago" editado fica em dp.pagosEditados (a sincronização das representantes não desfaz).
export function aplicarEdicaoFora(dps, itens, edicoes, o){
  var falha = function(m){ return {ok:false, erro:m}; }, por = (o && o.por) || "", ts = (o && o.ts) || Date.now(), out = {}, resumo = [];
  var atual = function(k){ return out[k] || dps[k]; };
  for(var n=0; n<(edicoes||[]).length; n++){
    var ed = edicoes[n] || {}, it = (itens||[]).filter(function(x){ return x.chave===String(ed.chave); })[0];
    if(!it) return falha("O pagamento mudou enquanto a edição era feita. Atualize a tela e tente de novo.");
    var forma = String(ed.forma||""), vc = Math.round(Number(ed.valorCent));
    if(FORMAS.indexOf(forma)<0) return falha("Forma de pagamento inválida.");
    if(!(vc>0)) return falha("Valor inválido em um dos pagamentos.");
    var conta = forma!=="dinheiro" && ed.conta && ed.conta.rot ? {id:String(ed.conta.id||""), cta:String(ed.conta.cta||""), rot:String(ed.conta.rot).slice(0, 160)} : null; conta = contaGravada(conta, forma, o);
    var parc = parcDe(forma, ed.parcelas), modo = forma==="credito" || forma==="debito" ? forma : "";
    var data = /^\d{4}-\d{2}-\d{2}$/.test(String(ed.data||"")) ? String(ed.data) : "";
    var novos = (Array.isArray(ed.compNovo) ? ed.compNovo : []).map(arq).filter(Boolean), tirou = Array.isArray(ed.compTira) && ed.compTira.length>0;
    var comp = novos.length ? novos[novos.length-1] : null;
    if(it.tipo==="pedido"){
      var k = Object.keys(dps).filter(function(x){ return atual(x) && atual(x).id===it.id; })[0], d = k && atual(k);
      if(!d || d.status==="cancelado") return falha("O pagamento mudou enquanto a edição era feita. Atualize a tela e tente de novo.");
      if(d.status==="confirmado") return falha("Pagamento confirmado não se edita: reabra a conferência antes.");
      var mudouValor = vc!==cent(d.valor), mudouGrupo = formaDp(forma)!==String(d.forma||"pix"), ds = d.divisoes||[];
      if(mudouValor && d.recebimentos && d.recebimentos.length) return falha("Pagamento com recebimento registrado: reabra pelo mecanismo oficial antes de mudar o valor.");
      var nd = Object.assign({}, d, {valor:vc/100, forma:formaDp(forma), modo:modo, parcelas:parc, edFora:ts});
      if(forma==="dinheiro") nd.divisoes = [];
      else if(conta) nd.divisoes = [Object.assign({destinoId:conta.id, valor:vc/100, regra:0, conta:conta.cta, via:formaDp(forma)}, identidadeDaDivisao(conta))];
      else if(mudouGrupo) nd.divisoes = [];
      else if(mudouValor){ if(ds.length>1) return falha("Pagamento dividido em mais de uma conta: escolha a conta para mudar o valor."); nd.divisoes = ds.map(function(x){ return Object.assign({}, x, {valor:vc/100}); }); }
      if(Array.isArray(d.partes) && d.partes.length===1) nd.partes = [Object.assign({}, d.partes[0], {forma:formaDp(forma), valor:vc/100})];
      if(data) nd.dataPagamento = data;
      if(comp || tirou){ nd.comprovante = comp; nd.compHist = (d.compHist||[]).concat([{ts:ts, por:por, acao:comp ? (d.comprovante ? "substituido" : "adicionado") : "removido", de:semDados(d.comprovante||null), para:comp ? {nome:comp.nome} : null, motivo:MOTIVO_EDICAO}]); }
      nd.edAc = Object.assign({}, d.edAc, {hist:((d.edAc && d.edAc.hist) || []).concat([{ts:ts, por:por, de:{valor:d.valor, forma:d.forma, modo:d.modo||"", parcelas:d.parcelas==null ? null : d.parcelas, divisoes:ds}}])});
      out[k] = nd;
    } else {
      var achou = 0;
      Object.keys(dps).forEach(function(k2){
        var d2 = atual(k2); if(!d2 || d2.status==="cancelado" || !Array.isArray(d2.pagos)) return;
        var de = null, pagos = d2.pagos.map(function(q){ if(!q || chavePago(q)!==it.chave) return q;
          de = q; var trocou = formaDp(q.forma==="getnet" ? "credito" : String(q.forma||"pix"))!==formaDp(forma);
          var nq = Object.assign({}, q, {edK:it.chave, forma:forma, modo:modo, valor:vc/100, parc:parc, parcInf:parc, data:data || q.data || "", obs:conta ? conta.rot : forma==="dinheiro" ? "DINHEIRO" : trocou ? "" : (q.obs||"")});
          if(conta || trocou) nq.cnpj = "";
          if(comp || tirou) nq.comp = comp;
          return nq; });
        if(!de) return; achou++;
        var novoQ = pagos.filter(function(q){ return q && q.edK===it.chave; })[0];
        out[k2] = Object.assign({}, d2, {pagos:pagos, pagosEditados:(d2.pagosEditados||[]).filter(function(z){ return z.chave!==it.chave; }).concat([{chave:it.chave, pago:novoQ, de:semDados(de), ts:ts, por:por}])});
      });
      if(!achou) return falha("O pagamento mudou enquanto a edição era feita. Atualize a tela e tente de novo.");
    }
    resumo.push("Editado: "+(vc/100).toFixed(2).replace(".", ","));
  }
  return {ok:true, dps:out, resumo:resumo};
}

// Reflete a exclusão nos pedidos do acerto. dps = {chave dp_: pedido} (só deste acerto). o = {por, ts, excluidas, mapa, itens} (itens = os de foraDoLancamento escolhidos).
export function aplicarExclusoes(lf, dps, o){
  var por = o.por || "", ts = o.ts || Date.now(), mapa = o.mapa || {}, itens = o.itens || [], resumo = [], out = {};
  var exI = {}, exPid = {}; (o.excluidas||[]).forEach(function(z){ exI[z.i] = 1; if(z.pid) exPid[z.pid] = 1; });
  var exPago = {}, exPed = {}; itens.forEach(function(x){ if(x.tipo==="pago") exPago[x.chave] = 1; else exPed[x.id] = 1; resumo.push("Excluído do acerto: "+(Number(x.valor)||0).toFixed(2).replace(".", ",")); });
  var novoI = function(i){ return mapa[i]!=null ? mapa[i] : i; };
  var idxPago = function(q){ var m = LF_IDX.exec(String(q.pagId||"")); if(m && lf.internoId && m[1]===lf.internoId) return +m[2]; return lf.internoId && typeof q.linha==="number" ? q.linha : null; };
  var cancela = function(d){ return Object.assign({}, d, {status:"cancelado", excluidoDoAcerto:ts, canceladoEm:ts, canceladoPor:por, motivoCancelamento:MOTIVO_EDICAO+": excluído do acerto", divisoes:[], historico:(d.historico||[]).concat([{ts:ts, por:por, acao:"cancelou", motivo:MOTIVO_EDICAO+": excluído do acerto", antes:{status:d.status, valor:d.valor, divisoes:d.divisoes||[]}}])}); };
  // chaves que não podem voltar como "já pago": as escolhidas e os pagamentos (pid) excluídos. Posição de linha não entra: ela muda quando uma linha sai
  var barra = {}; Object.keys(exPago).forEach(function(c){ barra[c] = {chave:c}; }); Object.keys(exPid).forEach(function(p){ barra["p:"+p] = {chave:"p:"+p, pid:p}; });
  itens.forEach(function(x){ if(x.tipo==="pedido" && x.pid) barra["p:"+x.pid] = {chave:"p:"+x.pid, pid:x.pid}; else if(x.tipo==="pago") barra[x.chave] = {chave:x.chave, pid:x.pid||"", forma:x.forma, valor:x.valor}; });
  Object.keys(dps||{}).forEach(function(k){
    var d = dps[k], novoCancelado = !!d && d.excluidoDoAcerto===ts && d.status==="cancelado"; if(!d || (d.status==="cancelado" && !novoCancelado)) return;
    var n = d, mudou = novoCancelado;
    if(exPed[d.id]){ n = cancela(d); mudou = true; }
    if(n.status!=="cancelado" && lf.internoId && Array.isArray(d.linhas) && d.linhas.length){   // interno: o pedido aponta para as linhas pela posição
      var ficam = [], saem = []; d.linhas.forEach(function(i, p){ if(exI[i]) saem.push(p); else ficam.push(novoI(i)); });
      if(saem.length){
        if(!ficam.length){ n = cancela(d); mudou = true; }
        else {
        var sem = function(l){ return (l||[]).filter(function(_, p){ return saem.indexOf(p)<0; }); }, partes = Array.isArray(d.partes) && d.partes.length===d.linhas.length ? sem(d.partes) : d.partes;
        var foraV = saem.map(function(p){ return cent((d.partes && d.partes[p] && d.partes[p].valor) || 0); }), valor = r2((cent(d.valor)-foraV.reduce(function(t, v){ return t+v; }, 0))/100);
        var divisoes = Array.isArray(d.divisoes) && d.divisoes.length===d.linhas.length ? sem(d.divisoes) : (d.divisoes||[]).length===1 ? [Object.assign({}, d.divisoes[0], {valor:valor})] : (d.divisoes||[]).filter(function(z){ var p = foraV.indexOf(cent(z.valor)); if(p<0) return true; foraV.splice(p, 1); return false; });
        n = Object.assign({}, n, {linhas:ficam, partes:partes, valor:valor, divisoes:divisoes, linhasExcluidas:(d.linhasExcluidas||0)+saem.length}); mudou = true; }
      } else if(JSON.stringify(ficam)!==JSON.stringify(d.linhas)){ n = Object.assign({}, n, {linhas:ficam}); mudou = true; }
    }
    if(Array.isArray(d.pagos) && d.pagos.length){
      var tirados = [], resto = [], mexeuPos = false;
      d.pagos.forEach(function(q){ var i = idxPago(q); if(exPago[chavePago(q)] || (q.pid && exPid[q.pid]) || (i!=null && exI[i])){ tirados.push(q); return; }
        if(i!=null && novoI(i)!==i){ mexeuPos = true; var c = Object.assign({}, q); if(c.pagId) c.pagId = "LF"+lf.internoId+"#"+novoI(i); if(typeof c.linha==="number") c.linha = novoI(i); resto.push(c); } else resto.push(q); });
      if(tirados.length || mexeuPos){ n = Object.assign({}, n, {pagos:resto}); mudou = true; }
    }
    var jaBarra = {}; (d.pagosExcluidos||[]).forEach(function(z){ jaBarra[z.chave] = 1; });
    var novas = Object.keys(barra).filter(function(c){ return !jaBarra[c]; });
    if(novas.length){ n = Object.assign({}, n, {pagosExcluidos:(d.pagosExcluidos||[]).concat(novas.map(function(c){ return Object.assign({ts:ts, por:por}, barra[c]); }))}); mudou = true; }
    if(mudou) out[k] = n;
  });
  var ed = Object.assign({retirados:{}, hist:[]}, lf.edAcerto), semPid = (o.excluidas||[]).filter(function(z){ return !z.pid; }).length;
  if(semPid) ed.semPid = (ed.semPid||0)+semPid;
  if(itens.length){ ed.pagosFora = (ed.pagosFora||[]).concat(itens.map(function(x){ return {chave:x.chave, tipo:x.tipo, forma:x.forma, valor:x.valor, ts:ts, por:por}; })); ed.hist = (ed.hist||[]).concat([{ts:ts, por:por, resumo:resumo, antes:itens}]).slice(-30); }
  return {lf:(semPid || itens.length) ? Object.assign({}, lf, {edAcerto:ed}) : lf, dps:out, resumo:resumo};
}

// TRAVA DO SERVIDOR (dentro de gravarModulo, módulo "pag"): gravação comum (tela aberta antes, admin das representantes, chamada direta) não desfaz a edição do acerto.
// Linha editada (edAc) volta com a estrutura gravada (forma, parcelas, valor e a quantidade e o valor das partes); linha retirada não volta; linha criada pela edição não some.
// Confirmação, conta e comprovante seguem as regras de sempre. permitir = a própria rota da edição.
export function protegerEdicaoAcerto(guardado, novo, permitir){
  if(permitir) return 0;
  var n = 0;
  // 10/12/2026: o que foi EXCLUÍDO do acerto não volta por gravação comum (tela aberta antes ou sincronização do admin das representantes)
  Object.keys(novo).forEach(function(k){
    var g = guardado[k], v = novo[k]; if(k.indexOf("dp_")!==0 || !g || typeof g!=="object") return;
    if(g.excluidoDoAcerto){ if(!v || v.status!=="cancelado" || v.excluidoDoAcerto!==g.excluidoDoAcerto){ novo[k] = g; n++; } return; }
    if(!v || typeof v!=="object") return;
    if(Array.isArray(g.pagosExcluidos) && g.pagosExcluidos.length){ var fora = {}; g.pagosExcluidos.forEach(function(z){ fora[z.chave] = 1; });
      var pg = (v.pagos||[]).filter(function(q){ return !fora[chavePago(q)]; });
      if(pg.length!==(v.pagos||[]).length || JSON.stringify(v.pagosExcluidos||null)!==JSON.stringify(g.pagosExcluidos)){ v = novo[k] = Object.assign({}, v, {pagos:pg, pagosExcluidos:g.pagosExcluidos}); n++; } }
    // 11/12/2026: "já pago" e pedido solto editados pela direção também não voltam
    if(Array.isArray(g.pagosEditados) && g.pagosEditados.length){ var edit = {}; g.pagosEditados.forEach(function(z){ edit[z.chave] = z.pago; });
      var pg2 = (v.pagos||[]).map(function(q){ return (q && edit[chavePago(q)]) || q; });
      if(JSON.stringify(pg2)!==JSON.stringify(v.pagos||[]) || JSON.stringify(v.pagosEditados||null)!==JSON.stringify(g.pagosEditados)){ v = novo[k] = Object.assign({}, v, {pagos:pg2, pagosEditados:g.pagosEditados}); n++; } }
    if(g.edFora && v.edFora!==g.edFora){ v = novo[k] = Object.assign({}, v, {valor:g.valor, forma:g.forma, modo:g.modo, parcelas:g.parcelas, divisoes:g.divisoes, partes:g.partes, dataPagamento:g.dataPagamento, comprovante:g.comprovante, edFora:g.edFora}); n++; }
    // 22/12/2026: a diferença do brinde corrigida no pedido do atendimento interno não volta por tela aberta antes (a tela que já viu a edição traz a mesma marca edB e segue livre)
    var mB = function(d){ return JSON.stringify((d.partes||[]).map(function(z){ return (z && z.edB) || 0; }).filter(Boolean)); };
    if(g.status==="direcionado" && v.status!=="cancelado" && mB(g)!=="[]" && mB(v)!==mB(g)){ v = novo[k] = Object.assign({}, v, {valor:g.valor, forma:g.forma, partes:g.partes, divisoes:g.divisoes, status:g.status, edAc:g.edAc}); n++; }
    if(g.linhasExcluidas && Array.isArray(v.linhas) && Array.isArray(g.linhas) && v.linhas.length>g.linhas.length){ novo[k] = Object.assign({}, v, {linhas:g.linhas, partes:g.partes, valor:g.valor, divisoes:g.divisoes, linhasExcluidas:g.linhasExcluidas}); n++; }
  });
  Object.keys(novo).forEach(function(k){
    var g = guardado[k], v = novo[k];
    if(k.indexOf("lf_")!==0 || !g || typeof g!=="object" || !g.edAcerto || !Array.isArray(g.linhas)) return;
    if(!v || typeof v!=="object" || !Array.isArray(v.linhas)){ novo[k] = g; n++; return; }   // lançamento editado pela direção não é apagado por gravação comum
    if(g.edAcerto.semPid && g.internoId && v.linhas.length>g.linhas.length){ novo[k] = Object.assign({}, v, {linhas:g.linhas, edAcerto:g.edAcerto}); n++; return; }   // interno: linha excluída não volta
    var ret = g.edAcerto.retirados || {}, mexeu = false, linhas = v.linhas.filter(function(l){ if(l && l.pid && ret[String(l.pid)] && !g.linhas.some(function(a){ return a && a.pid===l.pid; })){ mexeu = true; return false; } return true; });
    linhas = linhas.map(function(l){ if(!l || !l.pid) return l; var a = g.linhas.filter(function(x){ return x && x.edAc && String(x.pid)===String(l.pid); })[0]; if(!a) return l;
      var igual = String(l.forma)===String(a.forma) && Number(l.parcelas||1)===Number(a.parcelas||1) && cent(l.valor)===cent(a.valor) && Array.isArray(l.partes) && l.partes.length===a.partes.length && l.partes.every(function(p, j){ return p && cent(p.valor)===cent(a.partes[j].valor) && String(p.descricao||"")===String(a.partes[j].descricao||""); });   // 20/12/2026: mesma ordem de contas, não só os mesmos valores (edição que reordena partes)
      if(igual && l.edAc===a.edAc) return l;
      mexeu = true;
      if(igual && !l.partes.some(function(p, j){ return p.ok===true && a.partes[j].ok!==true; })) return Object.assign({}, l, {edAc:a.edAc});   // 20/12/2026: tela que ainda não viu a edição não confirma parte da linha editada
      return a; });
    g.linhas.forEach(function(a){ if(a && a.edAc && a.pid && !linhas.some(function(l){ return l && l.pid===a.pid; })){ linhas.push(a); mexeu = true; } });
    // 22/12/2026: a diferença do brinde não tem código no atendimento interno: acha pelo tipo (é uma por acerto). Sem a marca da edição = tela antiga ou reenvio com o valor velho
    g.linhas.forEach(function(a){ if(!a || a.pid || a.tipo!=="brinde" || !a.edAc) return; var x = linhas.findIndex(function(l){ return l && l.tipo==="brinde" && !l.pid; }); if(x<0){ linhas = linhas.concat([a]); mexeu = true; } else if(linhas[x].edAc!==a.edAc){ linhas = linhas.map(function(l, y){ return y===x ? a : l; }); mexeu = true; } });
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
  var np = Object.assign(semIdentidadeAntiga(p, h), {descricao:String(conta.rot), destinoId:String(conta.id), contaHist:(p.contaHist || []).concat([h])}); if(!("contaOriginal" in p)) np.contaOriginal = de;   // 17/12/2026: a chave e a identidade da conta anterior saem junto
  np = comIdentidade(np, conta, ts);   // 22/12/2026: e entram as da conta nova
  var nq = Object.assign({}, q, {partes:q.partes.map(function(x, k){ return k===j ? np : x; })});
  var nlf = Object.assign({}, lf, {linhas:lf.linhas.map(function(x, k){ return k===i ? nq : x; })});
  var ndp = null;
  if(dp){ var ds = Array.isArray(dp.divisoes) ? dp.divisoes : [], nova = Object.assign({destinoId:String(conta.id), conta:String(conta.cta||"")}, identidadeDaDivisao(conta)), nds;
    if(ds.length===q.partes.length) nds = ds.map(function(d, k){ return k===j ? Object.assign(semIdentidadeAntiga(d), nova) : d; });
    else if(q.partes.length===1) nds = [Object.assign({valor:Number(p.valor)||0, regra:0, via:"pix"}, semIdentidadeAntiga(ds[0] || {}), nova, {valor:Number(p.valor)||0})];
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

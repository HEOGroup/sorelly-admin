// Sorelly Admin · montagem — domain/auditoria-pix-negociacoes.js
// CRUZAMENTO DIRECIONAR x NEGOCIAÇÕES (Marcus, 20/12/2026). Peça PURA e só de LEITURA: não grava, não corrige, não confirma. Serve à auditoria e ao teste.
// Pergunta dos dois lados: (1) todo Pix confirmado para fornecedor, prestador ou representante tem UM abatimento que vale, no cadastro certo e no valor certo?
// (2) todo abatimento que veio do Direcionar ainda corresponde ao destino que o Admin mostra hoje? A mudança de conta depois do pagamento não pode deixar o abatimento antigo valendo.
// REGRA DO ABATIMENTO (domain/pf.js): o lançamento abate quando pixVale(l) = não retirado. "conferido" e "aguardaComp" NÃO entram na soma: por isso este cruzamento nunca usa só o conferido.
// VÍNCULOS: origemPix "<id do pedido>#<n>" (n = posição da divisão; fatia de ciclo leva "~k"), fornId (cadastro de Negociações) e lf (a parte do acerto: {repId, pid} ou {internoId, li, k}).
import { pixVale, fornDoDestino, contaDoDestino, ehRepresentante } from "@/apps/montagem/domain/pf";
import { alvosPf } from "@/apps/montagem/domain/edicao-pf";
import { destinoDaDescricao } from "@/apps/montagem/domain/beneficiarios-pix";

var r2 = function(v){ return Math.round((Number(v)||0)*100)/100; };
var ORIGEM_DP = /^(.+)#(\d+)(?:~(\d+))?$/;
var dias = function(a, b){ return Math.abs((Date.parse(String(a).slice(0, 10)+"T12:00:00")-Date.parse(String(b).slice(0, 10)+"T12:00:00"))/864e5); };
var prim = function(t){ return String(t||"").toUpperCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().split(/\s+/)[0] || ""; };

// a parte do acerto que o lançamento aponta (a mesma leitura do reducer, sincCompFornecedor)
function parteDoLancamento(lancFin, l){ var v = l && l.lf; if(!v) return null; var x, li;
  if(v.repId){ x = (lancFin||[]).filter(function(z){ return z.id===v.repId; })[0]; li = x && (x.linhas||[]).filter(function(z){ return z.pid===v.pid; })[0]; return li ? (li.partes||[])[0] || null : null; }
  x = (lancFin||[]).filter(function(z){ return z.internoId===v.internoId; })[0]; li = x && (x.linhas||[])[v.li]; return li ? (li.partes||[])[v.k] || null : null; }
// cadastro de Negociações que o TEXTO da conta aponta hoje (null = conta da empresa, pessoa da família ou texto sem cadastro)
function fornDaDescricao(pf, cp, descricao){ var d = destinoDaDescricao((cp && cp.destinos) || [], descricao); if(!d) return null;
  if(d.tipo!=="FORNECEDOR" && d.tipo!=="REPRESENTANTE" && !(d.tipo==="PRESTADOR" && !d.prestFamId)) return {destino:d, forn:null};
  var fo = d.tipo==="FORNECEDOR" ? fornDoDestino(pf, d.nome, d.fornId) : contaDoDestino(pf, d.nome, d.fornId); if(fo && d.tipo==="REPRESENTANTE" && !ehRepresentante(fo)) fo = null;
  return {destino:d, forn:fo || null}; }

/**
 * e = {pix:[pedidos do Direcionar], lancFin:[lançamentos dos acertos], pf, cp}. Devolve {itens:[...], resumo:{porTipo, valorPorTipo, lancamentosDoDirecionar, divisoesParaNegociacoes}}.
 * tipos (cada item: {tipo, dpId, n, lancId, fornId, fornNome, fornAtual, valor, valorAtual, abate, conferido, aguardaComp, revendedora, texto}):
 *   abate_destino_antigo  o lançamento vale, mas a divisão do pedido hoje aponta outro cadastro (ou nenhum): abatimento antigo indevido
 *   abate_conta_trocada   o lançamento vale e a divisão não mudou, mas o TEXTO da conta da parte do acerto aponta outro destino (conta trocada à mão depois do pagamento)
 *   abate_pedido_aberto   o lançamento vale, mas o pedido não está mais confirmado (fila, cancelado ou apagado)
 *   valor_diferente       mesmo cadastro, valor do lançamento diferente do valor da divisão
 *   duplicado             o mesmo Pix abate mais de uma vez (dois lançamentos do Direcionar, ou um do Direcionar e um manual igual em até 5 dias)
 *   sem_lancamento        Pix confirmado para fornecedor, prestador ou representante sem nenhum abatimento que valha (não entrou em Negociações)
 */
export function cruzarPixNegociacoes(e){
  var pf = (e && e.pf) || {}, cp = (e && e.cp) || {}, lancs = pf.lancamentos || [], pix = (e && e.pix) || [], lancFin = (e && e.lancFin) || [], itens = [], porDp = {}, nDiv = 0;
  var nomeF = function(id){ var f = (pf.fornecedores||[]).filter(function(x){ return String(x.id)===String(id); })[0]; return f ? f.nome : id!=null && id!=="" ? "cadastro "+id : ""; };
  var dpDe = {}; pix.forEach(function(p){ if(p && p.id) dpDe[p.id] = p; });
  var doDir = lancs.filter(function(l){ return l && l.origemPix && !/^LF:/.test(l.origemPix) && ORIGEM_DP.test(l.origemPix); });
  var item = function(tipo, l, extra, texto){ itens.push(Object.assign({tipo:tipo, dpId:"", n:null, lancId:l ? l.id : null, fornId:l ? l.fornId : null, fornNome:l ? nomeF(l.fornId) : "", fornAtual:"", valor:l ? r2(l.valor) : 0, valorAtual:null,
    abate:l ? pixVale(l) : false, conferido:l ? !!l.conferido : false, aguardaComp:l ? !!l.aguardaComp : false, revendedora:l ? l.revendedora || "" : "", texto:texto}, extra || {})); };
  doDir.forEach(function(l){ var m = ORIGEM_DP.exec(l.origemPix), k = m[1]+"#"+m[2]; (porDp[k] = porDp[k] || []).push(l); });
  Object.keys(porDp).forEach(function(k){ var m = ORIGEM_DP.exec(k), id = m[1], n = Number(m[2]), todos = porDp[k], vivos = todos.filter(pixVale); if(!vivos.length) return;
    var dp = dpDe[id], alvo = dp ? alvosPf(pf, cp, dp)[n] : null, l0 = vivos[0], base = {dpId:id, n:n}, soma = r2(vivos.reduce(function(t, x){ return t+(Number(x.valor)||0); }, 0));
    var forns = {}; vivos.forEach(function(x){ forns[String(x.fornId)] = 1; });
    if(Object.keys(forns).length>1 || vivos.filter(function(x){ return !/~\d+$/.test(x.origemPix); }).length>1){ item("duplicado", l0, Object.assign({}, base, {valor:soma, lancId:vivos.map(function(x){ return x.id; }).join(", ")}), "O mesmo Pix do Direcionar tem "+vivos.length+" lançamentos valendo"); return; }
    if(!dp || dp.status!=="direcionado"){ item("abate_pedido_aberto", l0, Object.assign({}, base, {valor:soma}), !dp ? "O pedido do Direcionar não existe mais e o lançamento continua abatendo" : "O pedido está como "+(dp.status || "sem estado")+" e o lançamento continua abatendo"); return; }
    if(!alvo || String(alvo.fornId)!==String(l0.fornId)){ var dz = ((cp.destinos)||[]).filter(function(z){ return z.id===((dp.divisoes||[])[n]||{}).destinoId; })[0];
      item("abate_destino_antigo", l0, Object.assign({}, base, {valor:soma, fornAtual:alvo ? nomeF(alvo.fornId) : dz ? dz.nome : "sem destino"}), "O Pix hoje aponta "+(alvo ? nomeF(alvo.fornId) : dz ? dz.nome : "outro destino")+" e o abatimento antigo continua valendo em "+nomeF(l0.fornId)); return; }
    var pt = parteDoLancamento(lancFin, l0), fd = pt && String(pt.descricao||"").trim() ? fornDaDescricao(pf, cp, pt.descricao) : null;
    if(fd && !(fd.forn && String(fd.forn.id)===String(l0.fornId))){ item("abate_conta_trocada", l0, Object.assign({}, base, {valor:soma, fornAtual:fd.destino.nome}), "A conta do pagamento hoje é "+fd.destino.nome+" e o abatimento continua valendo em "+nomeF(l0.fornId)); return; }
    if(Math.abs(soma-r2(alvo.valor))>0.004) item("valor_diferente", l0, Object.assign({}, base, {valor:soma, valorAtual:r2(alvo.valor)}), "Lançamento de "+soma.toFixed(2).replace(".", ",")+" x divisão de "+r2(alvo.valor).toFixed(2).replace(".", ","));
    var man = lancs.filter(function(x){ return x && !x.origemPix && !x.auto && pixVale(x) && String(x.fornId)===String(l0.fornId) && Math.abs(r2(x.valor)-soma)<0.01 && dias(x.data, l0.data)<=5 && prim(x.revendedora)===prim(l0.revendedora); })[0];
    if(man) item("duplicado", l0, Object.assign({}, base, {valor:soma, lancId:l0.id+", "+man.id}), "Lançamento manual igual (nº "+man.id+") em até 5 dias: o mesmo Pix pode estar abatendo duas vezes"); });
  // inverso: Pix confirmado para Negociações sem abatimento que valha
  pix.forEach(function(dp){ if(!dp || dp.status!=="direcionado") return; var alvo = alvosPf(pf, cp, dp);
    Object.keys(alvo).forEach(function(n){ nDiv++; var a = alvo[n], k = dp.id+"#"+n, vivos = (porDp[k] || []).filter(pixVale); if(vivos.length) return;
      var rev = dp.revendedora || dp.quem || dp.repOrigem || "", dt = dp.confirmadoEm ? new Date(dp.confirmadoEm).toISOString().slice(0, 10) : "";
      var outro = lancs.filter(function(x){ return x && pixVale(x) && String(x.fornId)===String(a.fornId) && Math.abs(r2(x.valor)-r2(a.valor))<0.01 && ((/^LF:/.test(x.origemPix||"") && dp.pid && x.lf && x.lf.pid===dp.pid) || (!x.origemPix && (!dt || dias(x.data, dt)<=5) && prim(x.revendedora)===prim(rev))); })[0];
      if(outro) return;   // já abate por lançamento manual ou pelo crédito da representante (as mesmas proteções de pf.js, pix_dir)
      var ret = (porDp[k] || [])[0];
      item("sem_lancamento", null, {dpId:dp.id, n:Number(n), fornId:a.fornId, fornNome:nomeF(a.fornId), valor:r2(a.valor), revendedora:rev, lancId:ret ? ret.id : null}, ret ? "O lançamento nº "+ret.id+" está retirado ("+(ret.retiradoMotivo || "sem comprovante")+") e nenhum outro abate este Pix" : "Pix confirmado sem lançamento em Negociações"); }); });
  var porTipo = {}, valorPorTipo = {}; itens.forEach(function(x){ porTipo[x.tipo] = (porTipo[x.tipo]||0)+1; valorPorTipo[x.tipo] = r2((valorPorTipo[x.tipo]||0)+x.valor); });
  return {itens:itens, resumo:{porTipo:porTipo, valorPorTipo:valorPorTipo, lancamentosDoDirecionar:doDir.length, divisoesParaNegociacoes:nDiv}};
}
export { parteDoLancamento, fornDaDescricao };

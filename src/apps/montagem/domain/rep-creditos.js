// PIX DAS REPRESENTANTES (regra do Marcus, 10/12/2026): o Pix aparece e acumula no nome da representante, com ou sem conta a pagar.
// Peça pura (sem tela e sem banco). Direcionado e Conferência não abatem. Só o CONFIRMADO é usado, uma vez, pelo MESMO caminho da confirmação do Direcionar (pfReduz "pix_dir").
// Sem conta: nada é criado (nem dívida, nem comissão). Com conta: o confirmado entra como lançamento ligado ao comprovante; o que sobrar segue para a próxima conta pela regra de sempre (ajustarExcessos).
import { pfReduz, contaDoDestino, ehRepresentante, janelasDoForn, pagoJanela } from "@/apps/montagem/domain/pf";
import { lancamentoConferido } from "@/apps/montagem/domain/atendimento-interno";   // mesma leitura de acerto conferido do Direcionar
import { pedidoSemLinhaNoLancamento } from "@/apps/montagem/domain/comprovante-vinculo";

var DESDE = "2026-11-01";   // o sistema começou a ser usado em novembro/2026
var USADO = "Pix confirmado para a representante, usado nesta conta";
var norm = function(s){ return String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim(); };
var pri = function(s){ return norm(s).split(" ")[0] || ""; };
var diaDe = function(ms){ var d = new Date(ms); return isNaN(d.getTime()) ? "" : d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2, "0")+"-"+String(d.getDate()).padStart(2, "0"); };
var dias = function(a, b){ return Math.abs((Date.parse(a+"T12:00:00")-Date.parse(b+"T12:00:00"))/864e5); };

// acerto conferido: marca gravada ou todas as linhas confirmadas/isentas
var lfConferido = function(l){ return !!l.conferido || (Array.isArray(l.linhas) && lancamentoConferido(l.linhas.filter(function(q){ return q && (q.tipo==="pagamento" || q.tipo==="brinde" || (q.partes||[]).length); })) && l.linhas.some(function(q){ return q && !q.isento; })); };
// lançamento do pedido do Direcionar: PI… → LF…; o segundo pedido do mesmo atendimento (final "~2", diferença do brinde) é do MESMO lançamento (10/12/2026)
export var lfIdDoPedido = function(id){ return String(id).replace(/^PI/, "LF").replace(/~\d+$/, ""); };
// etapa de uma parte do acerto: 1 Direcionado, 2 Conferência, 3 Confirmado (a mesma regra da visão CNPJ)
// PEDIDO SEM LINHA (20/12/2026, achado da sessão DIRECIONAR; mesma regra da tela do Direcionar desde o caso Bruna): o pedido ativo cujo pagamento não está no lançamento do acerto
// NÃO herda o Confirmado do acerto nem a parte de outro pedido. Representante: o lançamento tem linhas com código e nenhuma é a deste pedido. Atendimento interno: as posições
// guardadas no pedido não existem mais no lançamento. No oficial de 20/12: 3 casos pequenos.
export var pedidoSemLinha = function(ped, lf){
  if(!ped || ped.status==="cancelado" || !lf || !Array.isArray(lf.linhas)) return false;
  if(ped.origem==="rep" && ped.pid) return pedidoSemLinhaNoLancamento(ped, lf);
  if(ped.internoId && Array.isArray(ped.linhas) && ped.linhas.length) return ped.linhas.every(function(i){ return !lf.linhas[i]; });
  return false; };
var etapaParte = function(pt, lf, ped){
  if(pedidoSemLinha(ped, lf)){ var ms = ped.etapaManual; return ms && ms.et>=0 && ms.et<=2 ? Math.max(1, ms.et) : 1; }
  if((pt && pt.ok) || (lf && lfConferido(lf) && !(pt && pt.ok===false && lf.conferido))) return 3;   // 20/12/2026 (guarda): a marca do acerto inteiro não esconde a parte marcada pendente (ok:false); no oficial de 20/12 não há nenhum caso
  var m = ped && ped.etapaManual; if(m && m.et>=0 && m.et<=2) return Math.max(1, m.et);
  var leg = !!(lf && lf.etapaComprovantes && lf.finalizado && !lf.viaConfere);
  return pt && (pt.comprovante || leg) ? 2 : 1; };

// representante de um destino ou nome: o cadastro (pf.fornecedores) ou o destino do tipo REPRESENTANTE, mesmo sem cadastro. Só nome igual, nunca "parecido".
function repDe(pf, destinos, nome){
  var n = norm(nome); if(!n || !pf) return null;
  var d = (destinos || []).filter(function(z){ return (z.tipo==="REPRESENTANTE" || z.tipo==="PRESTADOR") && norm(z.nome)===n; })[0];
  var f = d ? contaDoDestino(pf, d.nome, d.fornId) : (pf.fornecedores || []).filter(function(x){ return norm(x.nome)===n; })[0];
  if(f && ehRepresentante(f)) return {chave:"f"+f.id, fornId:f.id, nome:f.nome};
  if(d && d.tipo==="REPRESENTANTE") return {chave:"d:"+n, fornId:null, nome:d.nome};
  return null;
}

var partesDoLf = function(lf){ return !lf || !Array.isArray(lf.linhas) ? [] : [].concat.apply([], lf.linhas.map(function(q, li){ return !q || q.isento ? [] : (q.partes || []).map(function(pt, pj){ return {pt:pt, q:q, li:li, pj:pj, k:lf.id+"|"+li+"."+pj}; }); })); };
var partesDoPedido = function(p, lf){ var ls = partesDoLf(lf);
  if(p.internoId && Array.isArray(p.linhas)) return ls.filter(function(x){ return p.linhas.indexOf(x.li)>=0; });
  return p.pid && ls.some(function(x){ return x.q.pid===p.pid; }) ? ls.filter(function(x){ return x.q.pid===p.pid; }) : ls; };

// pagamentos Pix identificados como de representante que AINDA NÃO viraram lançamento em Negociações.
// ctx = {dp, lancFin, destinos}. O que já tem lançamento (pela divisão, pela linha do acerto ou lançado à mão) fica de fora: nunca conta duas vezes.
function pagamentosRep(pf, ctx){
  if(!pf || !Array.isArray(pf.lancamentos)) return [];
  var des = {}, lfRep = {}, lfId = {}, lfs = [], porChave = {}, pool = {}, manuais = [], usadas = {}, out = [];
  (ctx.destinos || []).forEach(function(d){ des[d.id] = d; });
  // 18/12/2026 (Lucas, "sem conta" de Pix já lançados): o acerto da representante que já tem o lançamento oficial (LFR_P…, ligado pelo repAcertoId) às vezes ganha,
  // no navegador, uma cópia LFR_<acerto> sem código de pagamento; a cópia não é outro dinheiro e fica de fora (senão o mesmo Pix aparecia "sem conta").
  var ligado = {}; (ctx.lancFin || []).forEach(function(l){ if(l && l.pedidoRep && l.repAcertoId) ligado[l.repAcertoId] = l.id; });
  (ctx.lancFin || []).forEach(function(l){ if(!l || l.cancelado || l.demo) return; if(!l.pedidoRep && l.repAcertoId && ligado[l.repAcertoId] && ligado[l.repAcertoId]!==l.id) return; lfs.push(l); lfId[l.id] = l; if(l.pedidoRep) lfRep[l.pedidoRep] = l; });
  var linhaDe = function(lf){ return lf && lf.pid ? "p:"+lf.pid : lf && lf.internoId!=null ? "i:"+lf.internoId+"|"+lf.li : ""; };
  pf.lancamentos.forEach(function(l){
    if(l.origemPix) porChave[l.origemPix] = l;
    if(l.auto || (l.retirado && l.retiradoMotivo!=="destino")) return;   // retirado por reabertura ou edição não cobre nada; por destino corrigido cobre (o dinheiro foi para outro lugar)
    var k = linhaDe(l.lf); if(k) pool[k] = (pool[k] || 0)+(Number(l.valor) || 0); else if(!l.origemPix) manuais.push(l); });
  var cobre = function(k, v){ if(!k || !(pool[k]>=v-0.01)) return false; pool[k] -= v; return true; };
  var junta = function(o){
    if(!o.data || o.data<DESDE) return;
    var i = o.fornId==null ? -1 : manuais.findIndex(function(m){ return m.fornId===o.fornId && Math.abs(m.valor-o.valor)<0.01 && dias(m.data, o.data)<=5 && pri(m.revendedora)===pri(o.revendedora); });
    if(i>=0){ manuais.splice(i, 1); return; }   // já lançado à mão: vale o manual
    out.push(o); };
  var monta = function(key, rep, v, et, p, lf, x, conta){
    var pt = x && x.pt, q = x && x.q;
    var data = (pt && pt.confEm && diaDe(pt.confEm)) || (p && p.confirmadoEm && diaDe(p.confirmadoEm)) || (pt && String(pt.dataPagamento || q.data || "").slice(0, 10)) || (lf && lf.enviadoTs && diaDe(lf.enviadoTs)) || "";
    var ref = !x ? (p && p.pid && p.kitId ? {repId:"LFR_P"+p.kitId, pid:p.pid} : null) : lf.internoId!=null && !q.pid ? {internoId:lf.internoId, li:x.li, k:x.pj} : q.pid ? {repId:lf.id, pid:q.pid} : null;
    return {key:key, chave:rep.chave, fornId:rep.fornId, nome:rep.nome, valor:Math.round(v*100)/100, et:et, data:data, lf:ref, conta:conta || "",
      revendedora:(p && (p.revendedora || p.quem)) || (lf && lf.nome) || "—", comp:(pt && pt.comprovante && pt.comprovante.url) || (p && p.comprovante && p.comprovante.url) || ""}; };
  // 1) pedidos do Direcionar
  (ctx.dp || []).forEach(function(p){
    if(!p || p.demo || (p.status!=="direcionado" && p.status!=="agendamento")) return;
    var lf = (p.kitId && lfRep[p.kitId]) || lfId[lfIdDoPedido(p.id)], partes = partesDoPedido(p, lf);
    (p.divisoes || []).forEach(function(d, n){ var v = Number(d.valor) || 0; if(!(v>0)) return;
      var livre = partes.filter(function(x){ return !usadas[x.k] && Math.abs((Number(x.pt.valor) || 0)-v)<0.01; });
      var mp = livre.filter(function(x){ return !d.conta || String(x.pt.descricao || "").indexOf(d.conta)>=0; })[0] || livre[0]; if(mp) usadas[mp.k] = true;
      var dest = des[d.destinoId], rep = dest && repDe(pf, ctx.destinos, dest.nome), key = p.id+"#"+n;
      var ja = porChave[key];
      // 14/12/2026 (Lucas, Sandra R$ 656,20 = R$ 571,00 + R$ 85,20): uma divisão paga com 2+ comprovantes na folha. As partes que somam o valor da divisão
      // são dela; sem isso o passo 2 via a parte de R$ 571,00 "sem lançamento" e a Conferência mostrava o mesmo Pix duas vezes.
      if(ja && !mp){ var soltas = partes.filter(function(x){ return !usadas[x.k] && (Number(x.pt.valor) || 0)>0; }), juntas = [], soma = 0;
        soltas.forEach(function(x){ var pv = Number(x.pt.valor) || 0; if(soma+pv<=v+0.01){ juntas.push(x); soma += pv; } });
        if(juntas.length>1 && Math.abs(soma-v)<0.01) juntas.forEach(function(x){ usadas[x.k] = true; }); }
      if(ja){ if(!ja.auto && !ja.retirado) cobre(linhaDe(ja.lf), Number(ja.valor) || 0); return; }
      if(!rep || (d.via && d.via!=="pix")) return;
      if(mp && cobre(linhaDe(mp.q.pid ? {pid:mp.q.pid} : lf && lf.internoId!=null ? {internoId:lf.internoId, li:mp.li} : null), v)) return;
      junta(monta(key, rep, v, etapaParte(mp ? mp.pt : null, lf, p), p, lf, mp, d.conta || dest.nome));
    });
  });
  // 2) partes do acerto sem divisão no Direcionar (lançadas no acerto ou no atendimento). Só vale quando a conta COMEÇA pelo nome da representante:
  //    "Sicredi 59 · Mayara" é dinheiro para o CNPJ 59 (o nome é da maquininha), não para ela.
  var naFila = {}; (ctx.dp || []).forEach(function(p){ if(p && p.status==="fila" && p.pid) naFila[p.pid] = true; });   // ainda não foi direcionado: não é pagamento
  lfs.forEach(function(lf){ partesDoLf(lf).forEach(function(x){
    var pt = x.pt, q = x.q, v = Number(pt.valor) || 0, key = "LF:"+x.k; if(usadas[x.k] || !(v>0) || pt.brinde || (q.forma && q.forma!=="pix") || porChave[key]) return;
    if(naFila[q.pid] && etapaParte(pt, lf, null)<3) return;
    var conta = String(pt.descricao || q.conta || ""), rep = repDe(pf, ctx.destinos, conta.split("·")[0].trim()); if(!rep) return;
    if(cobre(linhaDe(q.pid ? {pid:q.pid} : lf.internoId!=null ? {internoId:lf.internoId, li:x.li} : null), v)) return;
    junta(monta(key, rep, v, etapaParte(pt, lf, null), null, lf, x, conta));
  }); });
  return out.sort(function(a, b){ return a.data.localeCompare(b.data); });
}

// há conta para receber: alguma data em aberto, ou uma conta do mês do pagamento em diante
var temConta = function(pf, x){ return janelasDoForn(pf, x.fornId).some(function(j){ return j.total-pagoJanela(pf, j.chave)>0.005 || j.mes>=x.data.slice(0, 7); }); };

// usa os confirmados de quem tem conta: viram lançamento pelo caminho oficial. soForn (opcional) = {fornId:true}. Devolve {pf, usados:{key:true}}; sem nada a fazer, o pf é o mesmo.
function abaterRep(pf, lista, soForn){
  var itens = (lista || []).filter(function(x){ return x.et===3 && x.fornId!=null && (!soForn || soForn[x.fornId]) && temConta(pf, x); });
  if(!itens.length) return {pf:pf, usados:{}};
  var r = pfReduz({pf:pf}, {op:"pix_dir", mq:[], itens:itens.map(function(x){ return {origemPix:x.key, lf:x.lf, fornId:x.fornId, chave:"", valor:x.valor, data:x.data, revendedora:x.revendedora, conta:x.conta, por:"",
    arqData:x.comp, arqNome:x.comp ? "Comprovante" : "", hist:USADO}; })});
  if(!r.patch || !r.patch.pf) return {pf:pf, usados:{}};
  var tem = {}, usados = {}; r.patch.pf.lancamentos.forEach(function(l){ if(l.origemPix) tem[l.origemPix] = true; });
  itens.forEach(function(x){ if(tem[x.key]) usados[x.key] = true; });
  return {pf:r.patch.pf, usados:usados};
}

// o Financeiro lançou ou mudou a conta a pagar de uma representante: os confirmados dela que ainda não foram usados entram nessa conta, com histórico.
// antes/depois = pf antes e depois da ação; só mexe nas representantes cujas contas mudaram. Devolve o pf (o mesmo "depois" quando não há o que usar).
function abaterNaContaNova(antes, depois, ctx){
  var contas = function(pf){ var m = {}; ((pf && pf.pedidos) || []).forEach(function(p){ if(!p.ajusteChave) (m[p.fornId] = m[p.fornId] || []).push([p.id, p.total, (p.parcelas || []).map(function(q){ return [q.venc, q.valor]; })]); }); return m; };
  var a = contas(antes), d = contas(depois), so = {}, algum = false;
  Object.keys(d).forEach(function(id){ if(JSON.stringify(a[id])!==JSON.stringify(d[id])){ so[id] = true; algum = true; } });
  return algum ? abaterRep(depois, pagamentosRep(depois, ctx), so).pf : depois;
}

// leitura para a tela (não grava nada): o pf com o que já pode abater e a lista do que segue solto, sem conta. Guarda a última conta para não refazer a cada clique.
var ULT = null;
function visaoRep(pf, ctx){
  if(ULT && ULT.pf===pf && ULT.dp===ctx.dp && ULT.lf===ctx.lancFin && ULT.ds===ctx.destinos) return ULT.out;
  var lista = pagamentosRep(pf, ctx), r = abaterRep(pf, lista), out = {pf:r.pf, soltos:lista.filter(function(x){ return !r.usados[x.key]; })};
  ULT = {pf:pf, dp:ctx.dp, lf:ctx.lancFin, ds:ctx.destinos, out:out};
  return out;
}

export { etapaParte, repDe, pagamentosRep, abaterRep, abaterNaContaNova, visaoRep };

// Sorelly Admin · montagem — domain/auditoria-financeira.js
// AUDITORIA FINANCEIRA SÓ LEITURA (20/12/2026). Peça PURA: sem tela, sem banco, nada é gravado e nenhum cadastro novo de pagamentos é criado.
// Rastreia cada pagamento pela corrente  pedido → divisão (parte) → comprovante → lançamento → obrigação  e devolve achados tipados.
//   est = {pf, cp, dp:[pedidos do Direcionar], lancFin:[acertos], ff, meios, contas}     (dp = s.dp.pix; lancFin = s.lancFin; meios = s.lp.meios; contas = s.saldosContas.contas)
// Identidade SEMPRE por id estável: pedido (dp.id), divisão (pedido#k), parte do acerto (acerto|linha.parte), lançamento (pf.lancamentos.id / ff.pix.id),
// operação (uni.gid ou E2E do comprovante), destino (cp.destinos.id) e obrigação (janela "fornId|AAAA-MM-DD"). Valor, nome ou horário isolado NUNCA prova identidade:
// só entra como evidência de um candidato (risco "potencial"). Dois pagamentos legítimos de mesmo valor continuam sendo dois.
// As etapas vêm das MESMAS regras das telas (etapasDirecionar, etapaLanc, etapaParte): a auditoria não inventa outra conta, só compara as leituras.
import { lfIdDoPedido } from "@/apps/montagem/domain/rep-creditos";
import { etapasDirecionar, etapaLanc, partesDe } from "@/apps/montagem/domain/etapas-direcionar";
import { contaDoDestino, fornDoDestino, ehRepresentante } from "@/apps/montagem/domain/pf";

var cent = function(n){ return Math.round((Number(n) || 0)*100); };
var VIVO = {direcionado:1, agendamento:1};
var ETAPAS = ["Na fila", "Direcionado", "Conferência", "Confirmado"];
var norm = function(s){ return String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim(); };
var pri = function(s){ return norm(s).split(" ")[0] || ""; };
var diaDe = function(ms){ var d = new Date(ms); return !ms || isNaN(d.getTime()) ? "" : d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2, "0")+"-"+String(d.getDate()).padStart(2, "0"); };
var dias = function(a, b){ return a && b ? Math.abs((Date.parse(a+"T12:00:00")-Date.parse(b+"T12:00:00"))/864e5) : 999; };
var baseOrigem = function(o){ return String(o || "").split("~")[0]; };
// id estável do ARQUIVO do comprovante (chave guardada no servidor). O NOME do arquivo não é id: só evidência.
function idArquivo(x){
  var t = typeof x === "string" ? x : x && (x.url || x.key || x.arqKey || x.arqId) || "";
  var m = /(?:^|\/)((?:ar|an)_[A-Za-z0-9]+)/.exec(String(t)); return m ? m[1] : "";
}
// identificador fim a fim do Pix (E2E / txid), quando a leitura do comprovante guardou. Tira caracteres invisíveis.
function e2eDe(pt){ var l = pt && (pt.confLeitura || pt.leitura) || null, t = l && (l.e2e || l.txid || l.endToEnd) || ""; return String(t).replace(/[^A-Za-z0-9]/g, ""); }

// LIVRO onde a divisão é quitada. propria = conta da própria empresa (não é pagamento de fornecedor: fica fora do escopo de Negociações).
//   pf = Negociações (fornecedor, prestador, representante) · ff = Financeiro familiar · mq = cartão/link (Maquininha, fora do abatimento por Pix)
//   sem_cadastro = destino de fornecedor/prestador sem cadastro em Negociações · sem_destino = divisão sem destino no cadastro
export function escopoDaDivisao(pf, destino, d){
  var via = String((d && d.via) || "pix");
  if(!destino) return {livro:"sem_destino", fornId:null};
  if(destino.tipo === "CNPJ") return {livro:"propria", fornId:null};
  if(via !== "pix") return {livro:"mq", fornId:null};
  if(destino.tipo === "FAMILIA" || (destino.tipo === "PRESTADOR" && destino.prestFamId)) return {livro:"ff", fornId:null};
  var fo = !pf || !pf.fornecedores ? null : destino.tipo === "FORNECEDOR" ? fornDoDestino(pf, destino.nome, destino.fornId) : contaDoDestino(pf, destino.nome, destino.fornId);
  if(!fo || (destino.tipo === "REPRESENTANTE" && !ehRepresentante(fo))) return {livro:"sem_cadastro", fornId:null};
  return {livro:"pf", fornId:fo.id};
}

// etapa do PEDIDO como o Direcionar mostra (leitura resumida de etapaAuto, pages/DirecionarPix.js, que é função da tela): o acerto conferido confirma o pedido inteiro.
export function etapaPedidoDirecionar(p, lf){
  if(!p || p.status === "cancelado") return null;
  if(p.status === "fila") return 0;
  var daqui = partesDe(p, lf);
  if(lf && lf.conferido && daqui.length) return 3;
  var m = p.etapaManual; if(m && m.et >= 0 && m.et <= 2) return Math.max(1, m.et);
  if(p.semDirecionamento) return p.forma === "maquininha" && !daqui.some(function(x){ return !!x.pt.comprovante; }) ? 1 : 2;
  var comp = !!(p.comprovante && (p.comprovante.nome || p.comprovante.url)) || (daqui.length > 0 && daqui.every(function(x){ return !!x.pt.ok || !!x.pt.comprovante; }));
  return comp ? 2 : 1;
}

function indices(est){
  var pf = est.pf || {}, ff = est.ff || {}, ix = {lanc:{}, ff:{}, mq:{}, lfId:{}, lfRep:{}, des:{}, dp:{}, manuais:[]};
  ((est.cp && est.cp.destinos) || []).forEach(function(d){ if(d) ix.des[d.id] = d; });
  (est.lancFin || []).forEach(function(l){ if(!l || l._apagado || l.cancelado || l.demo) return; ix.lfId[l.id] = l; if(l.pedidoRep) ix.lfRep[l.pedidoRep] = l; });
  (est.dp || []).forEach(function(p){ if(p && !p._apagado) ix.dp[p.id] = p; });
  (pf.lancamentos || []).forEach(function(l){ if(!l) return; if(l.origemPix) (ix.lanc[baseOrigem(l.origemPix)] = ix.lanc[baseOrigem(l.origemPix)] || []).push(l); else if(!l.auto) ix.manuais.push(l); });
  ["pix", "repasses", "dividas"].forEach(function(k){ (ff[k] || []).forEach(function(x){ if(x && x.origemDirecionar && !x.removido) (ix.ff[baseOrigem(x.origemDirecionar)] = ix.ff[baseOrigem(x.origemDirecionar)] || []).push({livro:k, x:x}); }); });
  (pf.mqPassadas || []).forEach(function(x){ if(x && x.origemPix) (ix.mq[x.origemPix] = ix.mq[x.origemPix] || []).push(x); });
  return ix;
}
var lfDoPedido = function(ix, p){ return (p.kitId && ix.lfRep[p.kitId]) || ix.lfId[lfIdDoPedido(p.id)] || null; };
var temComp = function(l){ return !!(l && (l.arqKey || l.arqId || l.arqNome || /^(data:|\/api\/arquivo)/.test(String(l.arqData || "")))); };

// RAZÃO ÚNICA: uma linha por divisão (parte) de cada pedido do Direcionar, com todos os vínculos por id e a leitura de cada tela.
export function partesDoEstado(est){
  est = est || {};
  var pf = est.pf || {}, ix = indices(est), etD = etapasDirecionar({dp:est.dp || [], lancFin:est.lancFin || [], destinos:(est.cp && est.cp.destinos) || []});
  var usadas = {}, manualUsado = {}, out = [];
  // destino de uma parte do acerto SEM divisão no pedido: o id gravado na parte; senão o nome EXATO de um cadastro em algum trecho da descrição; senão o CNPJ escrito
  var destinoDaParte = function(pt){ if(pt.destinoId && ix.des[pt.destinoId]) return ix.des[pt.destinoId];
    var segs = String(pt.descricao || "").split("·").map(norm).filter(Boolean), todos = (est.cp && est.cp.destinos) || [];
    var d = todos.filter(function(z){ return z && z.tipo !== "CNPJ" && segs.indexOf(norm(z.nome)) >= 0; })[0] || todos.filter(function(z){ return z && segs.indexOf(norm(z.nome)) >= 0; })[0]; if(d) return d;
    var cn = (/CNPJ\s*(34|46|59|67)\b/.exec(String(pt.descricao || "")) || [])[1]; return cn ? todos.filter(function(z){ return z && z.tipo === "CNPJ" && z.cnpjId === cn; })[0] || null : null; };
  var monta = function(p, lf, nPartes, etPed, id, k, d, mp, chaveEt){
    var v = Number(d.valor) || 0, dest = ix.des[d.destinoId] || null, esc = escopoDaDivisao(pf, dest, d);
    var pt = mp ? mp.pt : null, todos = ix.lanc[id] || [], vivos = todos.filter(function(l){ return !l.retirado; }), retirados = todos.filter(function(l){ return !!l.retirado; });
    var pelaParte = mp ? (ix.lanc["LF:"+mp.k] || []).filter(function(l){ return !l.retirado; }) : [];
    var ffs = ix.ff[id] || [], mqs = ix.mq[id] || [], diaPed = diaDe(p.confirmadoEm || p.recebidoEm);
    // candidato MANUAL (lançado à mão, sem origem): mesmo cadastro + mesmo valor + até 5 dias + mesmo 1º nome de quem pagou (a regra de pfReduz "pix_dir"). Cada manual serve a UMA parte.
    var manuais = [];
    if(esc.livro === "pf" && !vivos.length && !pelaParte.length){
      var c = ix.manuais.filter(function(l){ return !manualUsado[l.id] && !l.retirado && l.fornId === esc.fornId && Math.abs((Number(l.valor) || 0)-v) < 0.01 && dias(l.data, diaPed) <= 5 && pri(l.revendedora) === pri(p.revendedora || p.quem); })[0];
      if(c){ manualUsado[c.id] = true; var ev = ["mesmo cadastro", "mesmo valor", "data até 5 dias", "mesmo 1º nome de quem pagou"];
        if(d.janela && d.janela === c.chave) ev.push("mesma obrigação (janela)");
        if(c.arqNome && ((p.comprovante && p.comprovante.nome === c.arqNome) || (pt && pt.comprovante && pt.comprovante.nome === c.arqNome))) ev.push("mesmo nome de arquivo (indício)");
        if(idArquivo(c) && pt && idArquivo(pt.comprovante) === idArquivo(c)) ev.push("mesmo arquivo");
        manuais.push({id:c.id, evidencias:ev, l:c}); } }
    var etLivro = null, marca = null, eD = etD[chaveEt] || null;
    if(vivos.length){ etLivro = Math.min.apply(null, vivos.map(function(l){ return etapaLanc(l, etD); })); marca = vivos.every(function(l){ return !!l.conferido; }); }
    else if(pelaParte.length){ etLivro = Math.min.apply(null, pelaParte.map(function(l){ return etapaLanc(l, etD); })); marca = pelaParte.every(function(l){ return !!l.conferido; }); }
    else if(ffs.length){ marca = ffs.every(function(f){ return f.x.auditoria === "CONFIRMADO"; }); etLivro = marca ? 3 : null; }
    else if(manuais.length){ etLivro = etapaLanc(manuais[0].l, etD); marca = !!manuais[0].l.conferido; }
    var l0 = vivos[0] || (manuais[0] && manuais[0].l) || pelaParte[0] || null, arqs = {};
    [pt && pt.comprovante, p.comprovante].concat(vivos).forEach(function(a){ var i = idArquivo(a); if(i) arqs[i] = 1; });
    out.push({id:id, pedidoId:p.id, k:k, semDivisao:k == null, status:p.status, valorCent:cent(v), via:String(d.via || p.forma || "pix"), conta:d.conta || "", destinoId:d.destinoId || "", destinoTipo:dest ? dest.tipo : "", livro:esc.livro, fornId:esc.fornId,
      obrigacao:d.janela || (l0 && l0.chave) || "", acertoId:lf ? lf.id : "", numeroAcerto:(lf && lf.numeroAcerto) || p.numeroAcerto || "", parteId:mp ? mp.k : "", parteOk:pt ? !!pt.ok : null, parteValorCent:pt ? cent(pt.valor) : null,
      partesDaLinha:nPartes, operacaoGid:(p.uni && p.uni.gid) || "", e2e:e2eDe(pt), arquivos:Object.keys(arqs), comprovante:!!(pt && pt.comprovante) || !!(p.comprovante && (p.comprovante.nome || p.comprovante.url)) || vivos.some(temComp),
      leituraCent:pt && pt.confLeitura && pt.confLeitura.valor != null ? cent(pt.confLeitura.valor) : null, reaberto:retirados.some(function(l){ return l.retiradoMotivo === "reabertura"; }) && !vivos.length,
      acertoConferidoParteNao:!!(lf && lf.conferido && pt && !pt.ok),
      etapas:{direcionar:etPed, parte:eD ? eD.et : null, mao:!!(eD && eD.mao), livro:etLivro, marcaLivro:marca, abateNegociacoes:vivos.length > 0 || pelaParte.length > 0 || manuais.length > 0},
      datas:{recebido:diaDe(p.recebidoEm), direcionar:p.confirmadoEm ? diaDe(p.confirmadoEm) : "", pagamento:(pt && String(pt.dataPagamento || "").slice(0, 10)) || String(p.dataPagamento || "").slice(0, 10) || "", lancamento:l0 ? l0.data : "", vencimento:l0 ? l0.limite || "" : "", competencia:l0 ? l0.mes || "" : ""},
      vinculos:{lancamentos:vivos.map(function(l){ return l.id; }), retirados:retirados.map(function(l){ return {id:l.id, motivo:l.retiradoMotivo || ""}; }), pelaParte:pelaParte.map(function(l){ return l.id; }), ff:ffs.map(function(f){ return f.livro+":"+f.x.id; }), mq:mqs.map(function(x){ return x.id; }), manuais:manuais.map(function(m){ return {id:m.id, evidencias:m.evidencias}; })},
      lancCent:vivos.concat(pelaParte).reduce(function(t, l){ return t+cent(l.valor); }, 0), lancFornIds:vivos.map(function(l){ return l.fornId; }), lancContas:vivos.map(function(l){ return l.conta || ""; }), lancChaves:vivos.map(function(l){ return l.chave || ""; }), ffCent:ffs.reduce(function(t, f){ return t+cent(f.x.valor); }, 0)});
  };
  (est.dp || []).forEach(function(p){
    if(!p || p._apagado || p.demo || p.exemplo) return;
    var lf = lfDoPedido(ix, p), partes = VIVO[p.status] ? partesDe(p, lf) : [], etPed = etapaPedidoDirecionar(p, lf), comDivisao = false;
    (p.divisoes || []).forEach(function(d, k){
      var v = Number(d && d.valor) || 0; if(!(v > 0)) return; comDivisao = true;
      // a MESMA escolha da parte do acerto que etapasDirecionar faz (valor igual; a conta desempata)
      var livre = partes.filter(function(x){ return !usadas[x.k] && Math.abs((Number(x.pt.valor) || 0)-v) < 0.01; });
      var mp = livre.filter(function(x){ return !d.conta || String(x.pt.descricao || "").indexOf(d.conta) >= 0; })[0] || livre[0] || null; if(mp) usadas[mp.k] = true;
      monta(p, lf, partes.length, etPed, p.id+"#"+k, k, d, mp, p.id+"#"+k);
    });
    // PEDIDO SEM DIVISÃO (a direção confirmou por inteiro, ou a maquininha já estava paga): cada parte do acerto ligada ao pedido é uma parte; o id é pedido#p<linha.parte>
    if(!comDivisao && VIVO[p.status]) partes.forEach(function(x){
      if(!(p.internoId && Array.isArray(p.linhas)) && !(x.q.pid && x.q.pid === p.pid)) return;
      var v = Number(x.pt.valor) || 0; if(!(v > 0) || x.pt.brinde || usadas[x.k]) return; usadas[x.k] = true;
      var dest = destinoDaParte(x.pt), forma = String(x.q.forma || p.forma || "pix");
      monta(p, lf, partes.length, etPed, p.id+"#p"+x.k.split("|")[1], null, {valor:v, via:forma === "pix" ? "pix" : forma, conta:"", destinoId:dest ? dest.id : "", janela:""}, x, "LF:"+x.k);
    });
  });
  var porPed = {}; out.forEach(function(x){ if(!x.semDivisao) (porPed[x.pedidoId] = porPed[x.pedidoId] || []).push(x); });
  Object.keys(porPed).forEach(function(id){ var xs = porPed[id]; if(xs[0].status !== "direcionado" || xs[0].etapas.direcionar === 3) return;
    if(xs.every(function(x){ return x.etapas.marcaLivro === true && (x.vinculos.lancamentos.length ? x.lancCent === x.valorCent : x.vinculos.ff.length > 0); })) xs.forEach(function(x){ x.etapas.direcionar = 3; }); });
  return out.map(function(x){ x.situacao = situacaoDaParte(x); return x; });
}

// divergência MATERIAL de uma parte: manda para revisão; nunca se resolve por maioria, pela etapa mais avançada ou porque "o valor bate em outro lugar"
export function divergenciasDaParte(x){
  var dv = [];
  if(x.livro === "pf" && x.vinculos.lancamentos.length+x.vinculos.pelaParte.length && Math.abs(x.lancCent-x.valorCent) > 0) dv.push({tipo:"valor", de:"lançamento", difCent:x.lancCent-x.valorCent});
  if(x.livro === "ff" && x.vinculos.ff.length && Math.abs(x.ffCent-x.valorCent) > 0) dv.push({tipo:"valor", de:"família", difCent:x.ffCent-x.valorCent});
  if(x.leituraCent != null && Math.abs(x.leituraCent-(x.parteValorCent != null ? x.parteValorCent : x.valorCent)) > 0) dv.push({tipo:"valor", de:"comprovante", difCent:x.leituraCent-(x.parteValorCent != null ? x.parteValorCent : x.valorCent)});
  if(VIVO[x.status] && x.partesDaLinha > 0 && !x.parteId && x.livro !== "mq") dv.push({tipo:"valor", de:"parte do acerto", difCent:null});   // nenhuma parte do acerto tem o valor da divisão
  if(x.livro === "pf" && x.lancFornIds.some(function(f){ return f !== x.fornId; })) dv.push({tipo:"favorecido", de:"lançamento"});
  if(x.livro === "pf" && x.conta && x.lancContas.some(function(c){ return c && c !== "—" && norm(c) !== norm(x.conta); })) dv.push({tipo:"favorecido", de:"conta"});
  return dv;
}

// SITUAÇÃO FINANCEIRA ÚNICA da parte (regra-alvo, a mesma para as cinco telas):
//   reserva = valor que segura o disponível da obrigação (Direcionado ou Conferência) · abate = valor que quita a obrigação (Confirmado), UMA vez, pela linha do livro.
export function situacaoDaParte(x){
  var s = function(codigo, etapa, reserva, abate, extra){ return Object.assign({codigo:codigo, etapa:etapa, nome:etapa == null ? "" : ETAPAS[etapa], reservaCent:reserva, abateCent:abate, revisao:[]}, extra || {}); };
  var pago = x.lancCent || x.ffCent || 0, ep = x.etapas.parte == null ? (x.comprovante ? 2 : 1) : x.etapas.parte;
  if(x.status === "cancelado") return s("cancelado", null, 0, x.etapas.marcaLivro ? pago : 0);          // cancelar libera a reserva; pagamento já confirmado no livro não se desfaz sozinho
  if(x.status === "fila") return s("fila", 0, 0, x.etapas.marcaLivro ? pago : 0);
  if(x.livro !== "pf" && x.livro !== "ff") return s("fora_do_escopo", ep, 0, 0, {motivo:x.livro});      // conta própria, cartão/link, sem cadastro: não abate fornecedor
  var dv = divergenciasDaParte(x);
  if(x.reaberto) return s("reaberto", Math.min(ep, x.comprovante ? 2 : 1), x.valorCent, 0);             // a reabertura prevalece sobre marca antiga de conferido
  var ligado = x.vinculos.lancamentos.length+x.vinculos.pelaParte.length+x.vinculos.ff.length > 0;
  if(!ligado && x.vinculos.manuais.length) return s("vinculo_manual", x.etapas.livro, x.etapas.livro === 3 ? 0 : x.valorCent, x.etapas.livro === 3 ? x.valorCent : 0, {revisao:dv});
  if(!ligado) return s("sem_vinculo", ep, ep < 3 ? x.valorCent : 0, 0, {abatePendenteCent:ep === 3 ? x.valorCent : 0, revisao:dv});   // referência provisória: reserva até o lançamento existir
  if(dv.length) return s("revisao", 2, Math.max(x.valorCent, pago), 0, {revisao:dv});
  if(x.etapas.marcaLivro || ep === 3) return s("confirmado", 3, 0, pago);
  var e = x.etapas.mao ? Math.max(1, ep) : Math.max(ep, x.comprovante ? 2 : 1);
  return s(e === 2 ? "conferencia" : "direcionado", e, pago || x.valorCent, 0);
}
// o PEDIDO só é Confirmado com todas as partes obrigatórias confirmadas; enquanto houver parte pendente fica em Conferência (se alguma já saiu de Direcionado)
export function situacaoDoPedido(partes){
  var ps = (partes || []).filter(function(x){ return x.situacao && x.situacao.etapa != null; }); if(!ps.length) return null;
  if(ps.every(function(x){ return x.situacao.etapa === 3; })) return 3;
  return ps.some(function(x){ return x.situacao.etapa >= 2; }) ? 2 : ps.some(function(x){ return x.situacao.etapa === 1; }) ? 1 : 0;
}

// OPERAÇÕES: um Pix repartido em várias partes (ex.: R$ 600,00 + R$ 4,00 = R$ 604,00) é UMA operação.
// Prova = uni.gid (junção gravada) ou E2E igual. Mesmo arquivo no MESMO acerto e para o MESMO destino = indício (operação provável, sinalizada).
export function operacoesDoEstado(partes){
  var grupos = {}, ordem = [];
  (partes || []).forEach(function(x){ if(!VIVO[x.status]) return;
    var k = x.operacaoGid ? "uni:"+x.operacaoGid : x.e2e ? "e2e:"+x.e2e : x.arquivos.length && x.acertoId ? "arq:"+x.arquivos[0]+"|"+x.acertoId+"|"+x.destinoId : "parte:"+x.id;
    if(!grupos[k]){ grupos[k] = {id:k, prova:/^(uni|e2e):/.test(k) ? "comprovada" : /^arq:/.test(k) ? "indício" : "própria", partes:[], valorCent:0}; ordem.push(k); }
    grupos[k].partes.push(x.id); grupos[k].valorCent += x.valorCent; });
  return ordem.map(function(k){ var g = grupos[k]; if(g.prova === "indício" && g.partes.length < 2) g.prova = "própria"; return g; });
}

// ACHADOS. Cada achado: {tipo, sub, ids:{…}, valorCent, evidencia:[…], risco:"comprovado"|"potencial"}.
export function auditarFinanceiro(est){
  est = est || {};
  var pf = est.pf || {}, ff = est.ff || {}, ix = indices(est), partes = partesDoEstado(est), porId = {}, achados = [];
  var naoCarregado = ["pf", "cp", "dp", "lancFin", "ff"].filter(function(k){ return est[k] == null; });   // módulo ausente NUNCA vira zero silencioso: sai dito
  partes.forEach(function(x){ porId[x.id] = x; });
  var add = function(tipo, sub, ids, valorCent, evidencia, risco){ achados.push({tipo:tipo, sub:sub, ids:ids, valorCent:valorCent, evidencia:evidencia, risco:risco}); };
  var idsDe = function(x){ return {pedido:x.pedidoId, divisao:x.id, parte:x.parteId, destino:x.destinoId, obrigacao:x.obrigacao, lancamentos:x.vinculos.lancamentos.concat(x.vinculos.pelaParte), acerto:x.acertoId}; };
  partes.forEach(function(x){
    var st = x.situacao, ids = idsDe(x);
    // 1) vínculo ausente
    if(st.codigo === "sem_vinculo") add("vinculo_ausente", x.livro === "ff" ? "familia" : "negociacoes", ids, x.valorCent, ["divisão do livro "+x.livro+" sem lançamento com origem "+x.id, "etapa da parte: "+ETAPAS[st.etapa]].concat(st.etapa === 3 ? ["confirmado sem abater a obrigação"] : ["reserva só pelo Direcionar"]), "comprovado");
    if(st.codigo === "vinculo_manual") add("vinculo_ausente", "manual_candidato", Object.assign({}, ids, {candidato:x.vinculos.manuais[0].id}), x.valorCent, x.vinculos.manuais[0].evidencias, "potencial");
    // 2) reserva / abatimento em dobro
    var mesmoId = {}; (ix.lanc[x.id] || []).forEach(function(l){ if(!l.retirado) mesmoId[l.origemPix] = (mesmoId[l.origemPix] || 0)+1; });
    if(Object.keys(mesmoId).some(function(o){ return mesmoId[o] > 1; })) add("reserva_duplicada", "mesma_origem", ids, x.lancCent-x.valorCent, ["dois lançamentos vivos com a mesma origem "+x.id], "comprovado");
    if(x.vinculos.lancamentos.length && x.vinculos.ff.length) add("reserva_duplicada", "dois_livros", ids, Math.min(x.lancCent, x.ffCent), ["a mesma divisão está em Negociações e no Financeiro familiar"], "comprovado");
    if(x.vinculos.lancamentos.length && x.vinculos.pelaParte.length) add("reserva_duplicada", "divisao_e_parte", ids, x.valorCent, ["lançamento pela divisão e outro pela parte do acerto (LF:"+x.parteId+")"], "comprovado");
    if(st.codigo === "vinculo_manual" && x.etapas.parte != null && x.etapas.parte < 3) add("reserva_duplicada", "manual_mais_reserva", Object.assign({}, ids, {candidato:x.vinculos.manuais[0].id}), x.valorCent, ["o manual já abate a obrigação e a divisão sem vínculo ainda reserva (reservaSemVinculo)"], "potencial");
    // 5) etapa diferente entre telas
    if(x.livro === "pf" || x.livro === "ff"){
      var e = x.etapas, ev = [];
      if(e.marcaLivro === true && e.parte != null && e.parte < 3) ev.push(["livro_conferido_acerto_pendente", "Financeiro conferiu o lançamento; a parte do acerto está em "+ETAPAS[e.parte]]);
      if(e.marcaLivro === false && e.parte === 3) ev.push(["acerto_conferido_marca_pendente", "parte do acerto confirmada; a marca conferido do lançamento está pendente"]);
      if(e.direcionar != null && e.parte != null && e.direcionar !== e.parte) ev.push(["pedido_x_parte", "Direcionar mostra o pedido em "+ETAPAS[e.direcionar]+"; a parte está em "+ETAPAS[e.parte]]);
      if(e.livro != null && st.etapa != null && e.livro !== st.etapa) ev.push(["resumo_x_situacao", "Resumo mostra "+ETAPAS[e.livro]+"; a situação única é "+ETAPAS[st.etapa]+" ("+st.codigo+")"]);
      if(e.abateNegociacoes && st.etapa != null && st.etapa < 3 && st.codigo !== "sem_vinculo") ev.push(["negociacoes_abate_antes", "Negociações e Contas a pagar já abatem o lançamento; a situação única é "+ETAPAS[st.etapa]]);
      ev.forEach(function(z){ add("etapa_diferente", z[0], ids, x.valorCent, [z[1]].concat(z[0] === "pedido_x_parte" ? ["etapa do pedido lida por resumo da regra da tela (etapaAuto é função da página): conferir na tela"] : []), z[0] === "resumo_x_situacao" || z[0] === "negociacoes_abate_antes" || z[0] === "pedido_x_parte" ? "potencial" : "comprovado"); });
    }
    // 6 a 8) divergências de valor, data e favorecido
    divergenciasDaParte(x).forEach(function(d){ add(d.tipo === "valor" ? "divergencia_valor" : "divergencia_favorecido", d.de, ids, d.tipo === "valor" && d.difCent != null ? Math.abs(d.difCent) : x.valorCent, [d.tipo+" difere: "+d.de+(d.difCent != null ? " ("+(d.difCent/100).toFixed(2)+")" : "")], "comprovado"); });
    if(x.obrigacao && x.lancChaves.some(function(c){ return c && c !== x.obrigacao; })) add("divergencia_data", "obrigacao", ids, x.valorCent, ["a janela escolhida no Direcionar ("+x.obrigacao+") difere da obrigação do lançamento ("+x.lancChaves.join(", ")+")"], "comprovado");
    var dPag = x.datas.pagamento || x.datas.direcionar; if(x.datas.lancamento && dPag && dias(x.datas.lancamento, dPag) > 5) add("divergencia_data", "pagamento_x_lancamento", ids, x.valorCent, ["pagamento "+dPag+" × lançamento "+x.datas.lancamento], "potencial");
    if(x.livro !== "pf" && x.livro !== "ff" && VIVO[x.status] && (x.vinculos.lancamentos.length || x.vinculos.ff.length)) add("divergencia_favorecido", "destino_fora_do_livro", ids, x.lancCent || x.ffCent, ["a divisão aponta para "+(x.livro === "propria" ? "conta da própria empresa" : x.livro)+" e existe "+(x.vinculos.lancamentos.length ? "lançamento vivo em Negociações" : "Pix no Financeiro familiar")+" com esta origem"], x.vinculos.lancamentos.length ? "comprovado" : "potencial");
    if(x.acertoConferidoParteNao && (x.livro === "pf" || x.livro === "ff")) add("etapa_diferente", "acerto_encobre_parte", ids, x.valorCent, ["o acerto inteiro está conferido e esta parte não tem a marca ok: a etapa da parte vem do acerto"], "comprovado");
    if(x.status === "cancelado" && st.abateCent > 0) add("credito_orfao", "pedido_cancelado_com_pagamento", ids, st.abateCent, ["pedido cancelado com lançamento conferido: o pagamento ocorrido não se desfaz, mas ficou sem pedido vivo"], "potencial");
  });
  // 3) crédito órfão: lançamento que abate apontando para uma origem que não existe mais (pedido, divisão ou parte do acerto)
  (pf.lancamentos || []).forEach(function(l){ if(!l || l.retirado || !l.origemPix) return; var o = baseOrigem(l.origemPix), mLF = /^LF:(.+?)(?:\|(\d+)\.(\d+)|#(\d+))$/.exec(o);
    if(mLF){ var lf = ix.lfId[mLF[1]], q = lf && (lf.linhas || [])[Number(mLF[2] != null ? mLF[2] : mLF[4])], pt = q && mLF[3] != null ? (q.partes || [])[Number(mLF[3])] : q;
      if(!lf || !pt) add("credito_orfao", !lf ? "acerto_inexistente" : "parte_inexistente", {lancamentos:[l.id], origem:l.origemPix, obrigacao:l.chave || ""}, cent(l.valor), ["lançamento vivo com origem "+l.origemPix+" sem "+(!lf ? "acerto vivo" : "essa linha/parte")], "comprovado"); return; }
    var pid = o.split("#")[0], p = ix.dp[pid], x = porId[o];
    if(!p) add("credito_orfao", "pedido_inexistente", {lancamentos:[l.id], origem:l.origemPix, obrigacao:l.chave || ""}, cent(l.valor), ["lançamento vivo com origem "+l.origemPix+": o pedido não existe"], "comprovado");
    else if(!x && VIVO[p.status]) add("credito_orfao", "divisao_inexistente", {pedido:pid, lancamentos:[l.id], origem:l.origemPix, obrigacao:l.chave || ""}, cent(l.valor), ["o pedido tem "+(p.divisoes || []).length+" divisão(ões); a origem aponta para a nº "+o.split("#")[1]], "comprovado");
    else if(!VIVO[p.status] && !(x && x.status === "cancelado" && l.conferido)) add("credito_orfao", "pedido_"+p.status, {pedido:pid, lancamentos:[l.id], origem:l.origemPix, obrigacao:l.chave || ""}, cent(l.valor), ["lançamento vivo de pedido "+p.status], "comprovado"); });
  (ff.pix || []).forEach(function(f){ if(!f || !f.origemDirecionar || /^LF:/.test(f.origemDirecionar)) return; var o = baseOrigem(f.origemDirecionar), p = ix.dp[o.split("#")[0]];
    if(!p || !porId[o]) add("credito_orfao", !p ? "pedido_inexistente" : "divisao_inexistente", {familia:["pix:"+f.id], origem:f.origemDirecionar}, cent(f.valor), ["Pix da família com origem "+f.origemDirecionar+" sem "+(!p ? "pedido" : "essa divisão")], "comprovado"); });
  // 4) pagamento repetido: o mesmo E2E (prova) ou o mesmo arquivo (indício) em operações diferentes
  var ops = operacoesDoEstado(partes), opDe = {}; ops.forEach(function(g){ g.partes.forEach(function(id){ opDe[id] = g.id; }); });
  var porE2e = {}, porArq = {};
  partes.forEach(function(x){ if(!VIVO[x.status]) return; if(x.e2e) (porE2e[x.e2e] = porE2e[x.e2e] || []).push(x); x.arquivos.forEach(function(a){ (porArq[a] = porArq[a] || []).push(x); }); });
  var repetido = function(mapa, sub, risco, txt){ Object.keys(mapa).forEach(function(k){ var xs = mapa[k], os = {}; xs.forEach(function(x){ os[opDe[x.id]] = 1; }); if(Object.keys(os).length < 2) return;
    var maior = Math.max.apply(null, xs.map(function(x){ return x.valorCent; })), soma = xs.reduce(function(t, x){ return t+x.valorCent; }, 0);
    add("pagamento_repetido", sub, {divisoes:xs.map(function(x){ return x.id; }), operacoes:Object.keys(os), chave:k}, soma-maior, [txt+" em "+Object.keys(os).length+" operações diferentes"], risco); }); };
  Object.keys(porE2e).forEach(function(k){ var xs = porE2e[k]; if(xs.length < 2) return;
    var lei = xs.reduce(function(m, x){ return x.leituraCent != null ? Math.max(m, x.leituraCent) : m; }, -1), soma = xs.reduce(function(s2, x){ return s2+x.valorCent; }, 0), maior = Math.max.apply(null, xs.map(function(x){ return x.valorCent; })), acs = {};
    xs.forEach(function(x){ acs[x.acertoId || x.pedidoId] = 1; });
    if(lei >= 0 && soma > lei) add("pagamento_repetido", "mesmo_e2e", {divisoes:xs.map(function(x){ return x.id; }), chave:k}, soma-lei, ["o mesmo identificador do Pix (E2E) cobre partes que somam "+(soma/100).toFixed(2)+"; o comprovante lido vale "+(lei/100).toFixed(2)], "comprovado");
    else if(lei < 0 && Object.keys(acs).length > 1) add("pagamento_repetido", "mesmo_e2e", {divisoes:xs.map(function(x){ return x.id; }), chave:k}, soma-maior, ["o mesmo identificador do Pix (E2E) em "+Object.keys(acs).length+" acertos diferentes, sem valor lido para conferir a soma"], "potencial"); });
  repetido(porArq, "mesmo_arquivo", "potencial", "o mesmo arquivo de comprovante (indício, não prova)");
  // total exposto SEM dupla contagem: cada unidade (divisão, ou lançamento órfão) entra uma vez, pelo maior valor entre os seus achados
  var unidade = {}, risco = {};
  achados.forEach(function(a){ var us = a.ids.divisao ? [a.ids.divisao] : a.ids.divisoes ? a.ids.divisoes.slice(1) : (a.ids.lancamentos || a.ids.familia || []).map(function(i){ return "L:"+i; }), v = a.ids.divisoes ? Math.round(a.valorCent/Math.max(1, us.length)) : a.valorCent;
    us.forEach(function(u){ unidade[u] = Math.max(unidade[u] || 0, v); if(a.risco === "comprovado") risco[u] = "comprovado"; else if(!risco[u]) risco[u] = "potencial"; }); });
  var tot = {todos:0, comprovado:0, potencial:0}; Object.keys(unidade).forEach(function(u){ tot.todos += unidade[u]; tot[risco[u]] += unidade[u]; });
  var porTipo = {}; achados.forEach(function(a){ var k = a.tipo+"/"+a.sub, t = porTipo[k] || (porTipo[k] = {n:0, valorCent:0, comprovado:0, potencial:0}); t.n++; t.valorCent += a.valorCent; t[a.risco]++; });
  return {achados:achados, porTipo:porTipo, totalExpostoCent:tot.todos, expostoComprovadoCent:tot.comprovado, expostoPotencialCent:tot.potencial, unidades:Object.keys(unidade).length, partes:partes, operacoes:ops, naoCarregado:naoCarregado};
}
// chave estável de um achado (para comparar duas fotografias do estado sem somar o mesmo problema duas vezes)
export function chaveDoAchado(a){ var i = a.ids || {}; return [a.tipo, a.sub, i.divisao || (i.divisoes || []).join("+") || (i.lancamentos || i.familia || []).join("+"), i.origem || ""].join("|"); }
// compara duas auditorias: {resolvidos, persistentes, novos} por chave estável
export function compararAuditorias(antes, depois){
  var a = {}, d = {}; (antes.achados || []).forEach(function(x){ a[chaveDoAchado(x)] = x; }); (depois.achados || []).forEach(function(x){ d[chaveDoAchado(x)] = x; });
  return {resolvidos:Object.keys(a).filter(function(k){ return !d[k]; }).map(function(k){ return a[k]; }), persistentes:Object.keys(d).filter(function(k){ return a[k]; }).map(function(k){ return d[k]; }), novos:Object.keys(d).filter(function(k){ return !a[k]; }).map(function(k){ return d[k]; })};
}
export { ETAPAS as ETAPAS_AUDITORIA, idArquivo, e2eDe };

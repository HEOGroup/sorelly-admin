// CONFERÊNCIA DE PAGAMENTOS · visão SÓCIOS (Marcus, 08/12/2026): a MESMA tabela da visão Empresa (Lancamentos.js).
// Aqui só se adaptam os dados do Financeiro familiar (domain/ff-conferencia.js) ao formato dela: o sócio é o agrupador (como FORNECEDORES),
// cada conta ou prestador é uma linha e o detalhe é a mesma subtabela de pagamentos da Pontual. SÓ CONSULTA: nada é gravado aqui.
import { e, useState } from "@/shared/react";
import { TabelaPlanilha } from "@/apps/montagem/components/tabela-planilha";
import { hojeIso } from "@/apps/montagem/domain/financeiro-familiar";
import { sociosConferencia } from "@/apps/montagem/domain/ff-conferencia";
import { brl, dbr } from "@/apps/montagem/pages/pf/ui";
import { CONTAS } from "@/apps/montagem/domain/comprovante-conferir";   // contas da empresa com numerário (cadastro oficial, só leitura)
import { contaOficial } from "@/apps/montagem/domain/conta-oficial";
import { etapaParte, lfIdDoPedido } from "@/apps/montagem/domain/rep-creditos";   // mesma leitura de acerto conferido do Direcionar (10/12/2026)
import { contaRecebePix, nomeContaEmpresa, nomeMaquininha } from "@/apps/montagem/lib/nome-conta";
import { linhasPixCiclo } from "@/apps/montagem/domain/pf-negociacao";
import { ehArquivo } from "@/apps/montagem/lib/arquivo";

var NOMES = {lucas:"Lucas Oliveira"};   // nome de exibição (o cadastro do Financeiro familiar segue "Lucas")
// SÓ NESTA TELA (Marcus, 08/12/2026, 1ª remessa): prestadores que não aparecem no Resumo de pagamentos, pelo id oficial (nada é apagado no Financeiro familiar)
var FORA_DA_TELA = {"cmsxow5wg000002l71wskgvlk":"Breno (liquidado)", "cmv6leejd000702ic02vixdwn":"Ulisses Detran (liquidado)", "seed_prest_p9":"Julia Marketing"};
// nome da conta no padrão Banco · Titular · Natureza, montado do cadastro (banco, pessoa ou prestador, PF/PJ); o nome gravado não muda
var BANCOS = [[/ita[uú]/i, "Itaú"], [/caixa/i, "Caixa Econômica"], [/sicredi/i, "Sicredi"], [/nubank/i, "Nubank"], [/santander/i, "Santander"], [/bradesco/i, "Bradesco"], [/banco do brasil/i, "Banco do Brasil"], [/c6/i, "C6 Bank"], [/\binter\b/i, "Inter"], [/mercado pago/i, "Mercado Pago"], [/safra/i, "Safra"]];
function nomesContas(ff){
  var pes = {}, pre = {}, m = {}; (ff.personas || []).forEach(function(x){ pes[x.id] = NOMES[x.id] || x.nome; }); (ff.prest || []).forEach(function(x){ pre[x.id] = x.nome; });
  (ff.contasBanc || []).forEach(function(c){ var b = BANCOS.filter(function(x){ return x[0].test(c.banco || ""); })[0], banco = b ? b[1] : (c.banco && !/definir/i.test(c.banco) ? c.banco : "Banco a definir");
    var tit = c.prestadorId && pre[c.prestadorId] ? pre[c.prestadorId] : (pes[c.personaId] || "").replace(/^Casa\/Família$/, "Família");
    m[c.nome] = /^pix rev\./i.test(c.nome) ? "Pix Revendedoras" : [banco, tit, c.tipo].filter(Boolean).join(" · "); });
  return m;
}
var r2 = function(n){ return Math.round((Number(n)||0)*100)/100; };
var num = function(v){ return typeof v==="number" ? v : 0; };

// CENTRAL DE PAGAMENTOS (Marcus, 08/12/2026, 2ª remessa). Só na tela, reversível, nada gravado:
//  - "Pix rev." é ORIGEM, não destino: o Pix vai para a conta que o Direcionar registrou; sem destino, vai para a conta PROVISÓRIA do sócio (pendente de conferência);
//  - "Sem conta definida" e conta com banco "a definir" seguem a mesma regra; destino já identificado nunca muda;
//  - Pix do Direcionar para o sócio ou prestador dele que não está no Financeiro familiar aparece como "Só no Direcionar" e NÃO entra nos totais (evita contar duas vezes).
var PROV = {marcus:[/nubank/i, "Nubank"], anamaria:[/nubank/i, "Nubank"], marco:[/ita[uú]/i, "Itaú"], anabeatriz:[/nubank/i, "Nubank"], lucas:[/nubank/i, "Nubank"]};
var semAc = function(t){ return String(t || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim(); };
var p2 = function(n){ return String(n).padStart(2, "0"); };
function diaDe(ts){ var d = new Date(ts); return d.getFullYear()+"-"+p2(d.getMonth()+1)+"-"+p2(d.getDate()); }
function linhasSocios(ff, mes, fSit, ctx){
  var out = [], nm = nomesContas(ff), nc = function(t){ return nm[t] || t; }, contas = ff.contasBanc || [];
  var ctId = {}, ctNome = {}; contas.forEach(function(c){ ctId[c.id] = c; if(c.ativo!==false) ctNome[semAc(c.nome)] = c; });
  var pixId = {}; (ff.pix || []).forEach(function(x){ pixId[x.id] = x; });
  var noFf = {}; (ff.pix || []).concat(ff.repasses || []).forEach(function(x){ if(x.origemDirecionar) noFf[x.origemDirecionar] = 1; });
  var des = {}; ((ctx && ctx.destinos) || []).forEach(function(d){ des[d.id] = d; });
  var dv = {}, extras = [];   // id estável do Direcionar = pedido#divisão (o mesmo de ff.pix.origemDirecionar e pf.lancamentos.origemPix)
  ((ctx && ctx.dp) || []).forEach(function(p){ if(!p || p.status!=="direcionado") return; (p.divisoes || []).forEach(function(d, k){ var sid = p.id+"#"+k; dv[sid] = d;
    var de = des[d.destinoId]; var soc = de && (de.personaId || de.socio); if(!soc || (de.tipo!=="FAMILIA" && de.tipo!=="PRESTADOR") || !(Number(d.valor)>0) || noFf[sid]) return;
    var dia = diaDe(p.confirmadoEm || p.recebidoEm); if(dia.slice(0, 7)===mes) extras.push({sid:sid, socio:soc, de:de, d:d, dia:dia, rev:p.revendedora || p.quem || "—"}); }); });
  var ruim = function(c){ return !c || /^pix rev\./i.test(c.nome) || /definir/i.test(c.banco || ""); };
  var etDir = etapasDirecionar(ctx), repId = {}, hoje = hojeIso(); (ff.repasses || []).forEach(function(x){ repId[x.id] = x; });
  // etapa do pagamento (10/12/2026, Marcus): 1 Direcionado, 2 Conferência, 3 Confirmado; 0 = não é pagamento (desconto ou rejeitado)
  var etapaFf = function(x){
    if(x.sit==="Desconto" || x.fora) return 0;
    var k = String(x.id).charAt(0), reg = k==="p" ? pixId[String(x.id).slice(1)] : k==="r" ? repId[String(x.id).slice(1)] : null;
    var px = k==="p" ? reg : reg && reg.origemPixLancId ? pixId[reg.origemPixLancId] : null;
    var sid = k==="x" ? String(x.id).slice(1) : (reg && reg.origemDirecionar) || (px && px.origemDirecionar) || "", d = sid ? etDir[sid] : null, comp = !!x.compKey;
    if(px && px.auditoria==="CONFIRMADO") return 3;
    if(d) return d.mao || d.et===3 ? d.et : Math.max(d.et, comp ? 2 : 1);
    if(sid) return comp ? 2 : 1;
    return k==="r" && !px ? 3 : 2; };   // repasse lançado à mão não tem passo de conferência: segue confirmado, como já contava
  sociosConferencia(ff, mes, hoje).forEach(function(s, i){
    var nome = NOMES[s.socio] || s.nome, rows = [], porId = {};
    s.filhos.forEach(function(f){ if(FORA_DA_TELA[String(f.id).replace(/^pr\|/, "")]) return; var r = Object.assign({}, f, {pags:f.pags.slice()}); rows.push(r); porId[r.id] = r; });
    var pv = PROV[s.socio], cProv = pv ? contas.filter(function(c){ return c.personaId===s.socio && c.ativo!==false && !c.prestadorId && !ruim(c) && (pv[0].test(c.banco || "") || pv[0].test(c.nome)); })[0] : null;
    var rotProv = pv ? pv[1]+" · "+nome+" · PF" : "";
    var linhaConta = function(c, prov){ var id = c ? "ct|"+s.socio+"|"+c.id : "ct|"+s.socio+"|prov";
      if(!porId[id]){ porId[id] = {id:id, tipo:"Conta", nome:c ? c.nome : rotProv, recebe:true, total:null, pago:0, falta:null, venc:"", sit:"—", pags:[]}; rows.push(porId[id]); }
      if(prov) porId[id].rotulo = rotProv; return porId[id]; };
    var alvoProv = function(){ return pv ? linhaConta(cProv, true) : null; };
    // 1) Pix sem destino real (Pix rev., sem conta, banco a definir): Direcionar identifica a conta; senão, conta provisória
    rows.filter(function(r){ return r.tipo==="Conta" && ruim(ctId[String(r.id).split("|")[2]]); }).forEach(function(r){
      var ficam = [];
      r.pags.forEach(function(x){ var px = pixId[String(x.id).slice(1)], d = px && px.origemDirecionar ? dv[px.origemDirecionar] : null, cd = d && d.conta ? ctNome[semAc(d.conta)] : null;
        var alvo = cd && !ruim(cd) ? (cd.prestadorId && porId["pr|"+cd.prestadorId] ? null : linhaConta(cd)) : alvoProv();
        if(!alvo || alvo===r){ ficam.push(x); return; }
        alvo.pags.push(Object.assign({}, x, cd && !ruim(cd) ? {conta:cd.nome, viaDir:1} : {prov:r.nome, conta:alvo.rotulo || alvo.nome}));
        if(!x.fora) alvo.pago = Math.round((alvo.pago+x.valor)*100)/100; });
      r.pags = ficam; r.pago = Math.round(ficam.reduce(function(t, x){ return t+(x.fora ? 0 : x.valor); }, 0)*100)/100; });
    // 2) Direcionar sem lançamento no Financeiro familiar: aparece, não soma
    extras.filter(function(x){ return x.socio===s.socio; }).forEach(function(x){
      var cd = x.d.conta ? ctNome[semAc(x.d.conta)] : null, prRow = x.de.tipo==="PRESTADOR" ? porId["pr|"+x.de.prestFamId] || rows.filter(function(r){ return r.tipo==="Prestador" && semAc(r.nome)===semAc(x.de.nome); })[0] : null;
      var alvo = prRow || (cd && cd.prestadorId && porId["pr|"+cd.prestadorId]) || (cd && !ruim(cd) ? linhaConta(cd) : alvoProv()); if(!alvo) return;
      alvo.pags.push({id:"x"+x.sid, data:x.dia, origem:x.rev, conta:x.d.conta || "—", valor:Number(x.d.valor), compKey:"", sit:"Só no Direcionar", extra:1}); });
    var visto = {};
    rows.forEach(function(f){
      f.pags = f.pags.filter(function(x){ if(visto[x.id]) return false; visto[x.id] = 1; return true; });   // o mesmo pagamento nunca aparece em duas linhas
      if(!f.pags.length && f.recebe) return;
      f.pags = f.pags.map(function(x){ return Object.assign({}, x, {et:etapaFf(x)}); });
      var por = function(et){ return r2(f.pags.reduce(function(t, x){ return t+(x.et===et && !x.extra ? x.valor : 0); }, 0)); };
      var vDir = por(1), vConf = por(2), vOk = por(3), desc = r2(f.pags.reduce(function(t, x){ return t+(x.sit==="Desconto" ? x.valor : 0); }, 0));
      // Pago = só confirmados; o desconto segue abatendo a Falta (não é pagamento)
      var falta = f.recebe ? null : Math.max(0, r2(f.total-desc-vOk)), sit = f.recebe ? "—" : falta>0.005 ? (f.venc && f.venc<hoje ? "Vencido" : "Aberto") : "Quitado";
      if(fSit!=="todos" && (f.recebe || (fSit==="quit" ? falta>0.005 : !(falta>0.005)))) return;
      f.pags.sort(function(a, b){ return String(b.data).localeCompare(String(a.data)); });
      out.push({id:f.id, f:f, grp:(i+1)+"|"+nome, tipo:f.tipo, forn:f.rotulo || (f.tipo==="Conta" ? nc(f.nome) : f.nome), pags:f.pags.map(function(x){ return Object.assign({}, x, {conta:nc(x.conta)}); }), fecha:f.venc ? dbr(f.venc) : "—",
        sit:f.rotulo && f.pags.some(function(x){ return x.prov; }) ? "Provisória" : f.recebe ? "Só recebe" : sit, vDir:vDir, vConf:vConf, vOk:vOk, mq:0,
        total:f.recebe ? "—" : f.total, pago:vOk, falta:f.recebe ? "—" : falta});
    });
  });
  return out;
}
var dinheiro = function(v){ return typeof v==="number" ? brl(v) : v; };
// colunas: as MESMAS da Empresa (larguras e ordem); muda só o título da 2ª e o formato dos valores que podem ser "—"
function colsSocios(colsEmpresa){
  var ovr = {forn:{t:"Conta ou prestador", render:undefined},
    total:{fmt:dinheiro}, pago:{fmt:brl, cor:function(l){ return l.pago>0 ? "text-success" : ""; }},
    falta:{fmt:dinheiro, render:undefined, cor:function(l){ return typeof l.falta==="number" && l.falta>0.005 ? "text-destructive" : ""; }},
    sit:{cor:function(l){ return l.sit==="Vencido" ? "text-destructive" : ""; }}};
  return colsEmpresa.map(function(c){ return Object.assign({}, c, ovr[c.k] || {}); });
}
// agrupador do sócio: só o nome, centralizado na largura toda (Marcus, 08/12/2026: sem os totais na linha)
function grupoSocio(v, ls, nCols){
  var nome = String(v).split("|").slice(1).join("|");
  return {span:nCols, rotulo:e("span",{className:"text-[12px] font-bold uppercase tracking-[.06em]"}, nome), resto:[]};   // padrao-ok: título do grupo igual ao FORNECEDORES da visão Empresa (08/12/2026)
}
function rodapeSocios(ls){ var sm = function(k){ return brl(r2(ls.reduce(function(t, x){ return t+num(x[k]); }, 0))); }; return ["Total", String(ls.length)+(ls.length===1 ? " linha" : " linhas"), "", "", sm("vDir"), sm("vConf"), sm("vOk"), brl(r2(ls.reduce(function(t, x){ return t+num(x.total); }, 0))), brl(r2(ls.reduce(function(t, x){ return t+num(x.pago); }, 0))), brl(r2(ls.reduce(function(t, x){ return t+num(x.falta); }, 0)))]; }

// detalhe: a mesma subtabela da Empresa (Data, Revendedora, Conta, Direcionado, Conferência, Confirmados, Situação), com a mesma classe (CLS_PAGS) e sem filtro no cabeçalho
function PagamentosSocio(p){
  var SIT = {"Aguardando":"A conferir", "—":"A conferir", "Com comprovante":"A conferir", "Sem comprovante":"A conferir"};
  var linhas = (p.pags || p.f.pags).map(function(x){ return {id:x.id, x:x, et:x.et, data:x.data ? dbr(x.data) : "—", rev:x.origem || "—", conta:x.prov ? x.conta+" · provisória (origem: "+x.prov+")" : x.conta || "—", valor:x.valor,
    sit:x.et===3 ? "Confirmado" : x.sit==="Desconto" ? "Desconto "+brl(x.valor) : x.fora ? x.sit+" "+brl(x.valor) : SIT[x.sit] || x.sit}; });
  var colEt = function(et, k, t){ return {k:k, t:t, corFundo:FUNDO_ET[et], cor:function(l){ return l.et!==et ? "" : l.x.extra ? "text-warning" : COR_ET[et]; },
    render:function(v, l){ if(l.et!==et) return ""; var tx = brl(l.valor);
      return l.x.compKey ? e("span",{role:"button", className:"cursor-pointer underline underline-offset-2", title:"Abrir o comprovante", onClick:function(ev){ ev.stopPropagation(); p.abrirComp(l.x.compKey, l.x.compNome); }}, tx) : tx; }}; };
  var cols = [{k:"data", t:"Data"}, {k:"rev", t:"Revendedora"}, {k:"conta", t:"Conta"}, colEt(1, "vDir", "Direcionado"), colEt(2, "vConf", "Conferência"), colEt(3, "vOk", "Confirmados"),
    {k:"sit", t:"Situação", cor:function(l){ return l.x.fora ? "text-destructive" : l.et===3 || l.sit.indexOf("Desconto")===0 ? "text-success" : "text-warning"; }}];
  var somaEt = function(ls, et){ return brl(r2(ls.reduce(function(t, l){ return t+(l.et===et && !l.x.extra ? l.valor : 0); }, 0))); };
  return e("div",{className:p.cls}, e(TabelaPlanilha,{cols:cols, linhas:linhas, chave:"id", grade:true, semMao:true, centro:true, semContagem:true, semLimpar:true, semFiltro:true, vazio:"Nenhum pagamento neste período.",
    totalRodape:function(ls){ var ag = ls.filter(function(l){ return !l.x.extra && (l.et===1 || l.et===2); }).length;
      return ["Total", String(ls.length)+" "+(p.unidade || "Pix"), "", somaEt(ls, 1), somaEt(ls, 2), somaEt(ls, 3), ag ? ag+" a conferir" : ""]; }}));
}
// VISÃO CNPJ = ESPELHO DO DIRECIONAR POR CONTA DE DESTINO (Marcus, 09/12/2026). Só leitura; nada é gravado. Confirmar continua só no Direcionar.
// Colunas: Direcionado → Conferência → Confirmados. Cada pagamento soma numa coluna só, pela MESMA regra da linha de cada parte no Direcionar (DirecionarPix.js, subsDe/linhaAcerto):
//   parte ok (confirmada pelo Financeiro) ou acerto conferido = Confirmados; etapa movida à mão pelo Marcus (etapaManual) vale enquanto não confirmado;
//   parte com comprovante (ou acerto antigo finalizado na etapa de comprovantes) = Conferência; senão = Direcionado. Comprovante não é exigido para Confirmados.
// Hierarquia: CNPJ (34, 46, 59, 67, Sem CNPJ) → conta Pix / maquininha por banco / link / destino não identificado → equipamento (só maquininha) → pagamentos.
// Contas Pix = cadastro de contas do Direcionar (s.saldosContas). Maquininhas e links = Link de pagamento › meios (s.lp.meios). Numerários ficam no campo num, nunca no nome.
// PILOTO (09/12/2026): Marco Itaú PJ, Maquininha Pontual — Getnet e — Cielo. Getnet e Cielo também leem as partes do Controle de pagamentos (s.lancFin) que não vieram
// de um pedido do Direcionar; a parte já ligada a uma divisão do pedido não entra de novo (id estável lançamento|linha.parte). Os demais destinos só leem o Direcionar.
// Id estável: pedido#divisão (o mesmo de pf.lancamentos.origemPix) ou, para a parte só do Controle de pagamentos, lançamento|linha.parte (o mesmo k do Direcionar).
var CNPJS = ["34", "46", "59", "67"], ROT_CNPJ = {"34":"CNPJ 34 · Sorelly", "46":"CNPJ 46 · Mayz", "59":"CNPJ 59 · Serenity", "67":"CNPJ 67 · Axis"};
var BANCO_NUM = {SICREDI:"Sicredi", SAFRA:"Safra", ITAU:"Itaú", BRADESCO:"Bradesco"}, ORD_BANCO = ["Sicredi", "Safra", "Itaú", "Bradesco"];
var ETAPAS = ["", "Direcionado", "Conferência", "Confirmado"], KET = ["", "vDir", "vConf", "vOk"];
var bancoMaq = function(m){ var n = nomeMaquininha(m); return n ? n.replace(/ Empresa\b/, "").replace(/ (34|46|59|67)$/, "") : ""; };
// acerto conferido e etapa da parte (lfConferido, etapaParte): domain/rep-creditos.js, para a tela e o domínio lerem igual (10/12/2026)
var diaPt = function(pt, q, lf){ return String(pt.dataPagamento || q.data || (lf.enviadoTs ? diaDe(lf.enviadoTs) : "") || "").slice(0, 10); };
// partes do lançamento ligadas ao pedido: as linhas do pedido interno (p.linhas) ou as do pedido da representante (pid); senão todas
var partesDe = function(p, lf){ if(!lf || !Array.isArray(lf.linhas)) return [];
  var ls = lf.linhas.map(function(q, li){ return {q:q, li:li}; }).filter(function(x){ return x.q && !x.q.isento; });
  if(p.internoId && Array.isArray(p.linhas)) ls = ls.filter(function(x){ return p.linhas.indexOf(x.li)>=0; });
  else if(p.pid && ls.some(function(x){ return x.q.pid===p.pid; })) ls = ls.filter(function(x){ return x.q.pid===p.pid; });
  return [].concat.apply([], ls.map(function(x){ return (x.q.partes || []).map(function(pt, pj){ return {pt:pt, q:x.q, k:lf.id+"|"+x.li+"."+pj}; }); })); };
// ETAPAS NA EMPRESA E NOS SÓCIOS (10/12/2026, Marcus): Direcionado → Conferência → Confirmados, com a MESMA regra da visão CNPJ (etapaParte). Só leitura; nada é gravado.
// pedido#divisão → {et, mao} (mao = etapa movida à mão no Direcionar)
function etapasDirecionar(ctx){
  var lfRep = {}, lfId = {}, out = {}, usadas = {};
  ((ctx && ctx.lancFin) || []).forEach(function(l){ if(!l || l.cancelado || l.demo) return; lfId[l.id] = l; if(l.pedidoRep) lfRep[l.pedidoRep] = l; });
  ((ctx && ctx.dp) || []).forEach(function(p){ if(!p || (p.status!=="direcionado" && p.status!=="agendamento")) return;
    var lf = (p.kitId && lfRep[p.kitId]) || lfId[lfIdDoPedido(p.id)], partes = partesDe(p, lf);
    (p.divisoes || []).forEach(function(d, k){ var v = Number(d.valor) || 0, livre = partes.filter(function(x){ return !usadas[x.k] && Math.abs((Number(x.pt.valor) || 0)-v)<0.01; });
      var mp = livre.filter(function(x){ return !d.conta || String(x.pt.descricao || "").indexOf(d.conta)>=0; })[0] || livre[0]; if(mp) usadas[mp.k] = true;
      out[p.id+"#"+k] = {et:etapaParte(mp ? mp.pt : null, lf, p), mao:!!(p.etapaManual && p.etapaManual.et>=0)}; }); });
  // Pix de representante lançado pela própria parte do acerto (origemPix "LF:acerto|linha.parte", 10/12/2026): a etapa é a da parte
  ((ctx && ctx.lancFin) || []).forEach(function(lf){ if(!lf || lf.cancelado || lf.demo || !Array.isArray(lf.linhas)) return;
    lf.linhas.forEach(function(q, li){ (q && !q.isento ? q.partes || [] : []).forEach(function(pt, pj){ out["LF:"+lf.id+"|"+li+"."+pj] = {et:etapaParte(pt, lf, null), mao:false}; }); }); });
  return out;
}
// pagamento da negociação (pf.lancamentos). Antes de novembro não havia passo de conferência: o manual sem comprovante segue contando como confirmado.
var SEM_CONFERENCIA_ANTES_DE = "2026-11-01";
function etapaLanc(l, etDir){
  if(!l || l.auto || l.conferido) return 3;
  var comp = !!(l.arqKey || l.arqId || l.arqNome || ehArquivo(l.arqData)), d = l.origemPix ? etDir[l.origemPix] : null;
  if(d) return d.mao || d.et===3 ? d.et : Math.max(d.et, comp ? 2 : 1);
  if(l.origemPix || l.aguardaComp) return comp ? 2 : 1;
  return !comp && String(l.data) < SEM_CONFERENCIA_ANTES_DE ? 3 : 2;
}
// linha que junta mais de um lançamento (Pix único): fica na etapa mais atrasada deles
var etapaLinha = function(x, etDir){ return Math.min.apply(null, (x.uniLancs || [x.l]).map(function(l){ return etapaLanc(l, etDir); })); };
// uma data de pagamento dividida nas três etapas, pelas MESMAS linhas que o detalhe mostra
function etapasDoCiclo(pf, cd, pixDp, etDir){
  var s = [0, 0, 0, 0];
  linhasPixCiclo(pf, cd, pixDp).forEach(function(x){ if(!(x.l && x.l.retirado)) s[etapaLinha(x, etDir)] += Number(x.valor) || 0; });
  return {vDir:r2(s[1]), vConf:r2(s[2]), vOk:r2(s[3])};
}
function linhasCnpj(ctx, mes){
  ctx = ctx || {};
  var des = {}, lfRep = {}, lfId = {}, top = {}, ordTop = [], eqs = {}, usadas = {};
  (ctx.destinos || []).forEach(function(d){ des[d.id] = d; });
  (ctx.lancFin || []).forEach(function(l){ if(!l || l.cancelado || l.demo) return; lfId[l.id] = l; if(l.pedidoRep) lfRep[l.pedidoRep] = l; });
  var grpDe = function(cn){ var i = CNPJS.indexOf(cn); return i>=0 ? (i+1)+"|"+ROT_CNPJ[cn] : "5|Sem CNPJ"; };
  var novaTop = function(id, cn, tipo, nome, ord, extra){ if(!top[id]){ top[id] = Object.assign({id:id, grp:grpDe(cn), cnI:CNPJS.indexOf(cn)<0 ? 9 : CNPJS.indexOf(cn), ord:ord, tipo:tipo, forn:nome, pags:[], eqs:null}, extra || {}); ordTop.push(id); } return top[id]; };
  var novoEq = function(grupo, id, nome, extra){ if(!eqs[id]){ eqs[id] = Object.assign({id:id, tipo:"Maquininha", forn:nome, pags:[]}, extra || {}); grupo.eqs = grupo.eqs || []; grupo.eqs.push(eqs[id]); } return eqs[id]; };
  // 1) contas Pix do Direcionar
  var contas = ctx.contas || [], pixPorNum = {}, pixPorNome = {};
  contas.filter(function(c){ return c && CNPJS.indexOf(String(c.bloco))>=0 && c.tipo==="PJ" && !c.bloqueada && contaRecebePix(c.nome); }).forEach(function(c, i){
    var nm = nomeContaEmpresa(c.nome, contas), r = novaTop("pix|"+c.id, String(c.bloco), "Pix", "Pix "+nm, 100+i, {num:c.numerario ? [c.numerario] : [], contaId:c.id});
    if(c.numerario) pixPorNum[c.numerario] = r; pixPorNome[semAc(String(c.bloco)+"|"+nm)] = r; });
  // 2) maquininhas por banco: a genérica da empresa (numerários de crédito/débito) e as das representantes (meios do Link de pagamento)
  var grupoMaq = function(cn, banco){ var bi = ORD_BANCO.indexOf(banco); return novaTop("maq|"+cn+"|"+banco, cn, "Maquininha", "Maquininha "+banco+" "+cn, 200+(bi<0 ? 9 : bi)); };
  CONTAS.forEach(function(c){ var cn = String(c.raiz).slice(0, 2), bk = BANCO_NUM[c.banco]; if(CNPJS.indexOf(cn)<0 || !bk || (c.tipo!=="credito" && c.tipo!=="debito")) return;
    var eq = novoEq(grupoMaq(cn, bk), "eq|emp|"+cn+"|"+bk, "Maquininha "+bk+" "+cn+" — Empresa", {num:[]}); eq.num.push(c.n); });
  var meios = ctx.meios || [], maqs = meios.filter(function(m){ return m.tipo==="MAQUININHA" && CNPJS.indexOf(String(m.cnpjId))>=0 && bancoMaq(m); });
  maqs.slice().sort(function(a, b){ return String(a.nome).localeCompare(String(b.nome)); }).forEach(function(m){ var bk = bancoMaq(m), cn = String(m.cnpjId);
    novoEq(grupoMaq(cn, bk), "eq|"+m.id, "Maquininha "+bk+" "+cn+" — "+String(m.nome).split("·").slice(1).join("·").trim(), {meioId:m.id, inativa:m.ativo===false}); });
  // 3) links de pagamento
  var links = {}; meios.filter(function(m){ return m.tipo==="LINK" && CNPJS.indexOf(String(m.cnpjId))>=0; }).forEach(function(m){ var cn = String(m.cnpjId);
    links[cn] = novaTop("link|"+m.id, cn, "Link", "Link "+(m.adquirente || "")+" "+cn, 300, {meioId:m.id, num:CONTAS.filter(function(c){ return c.n===m.id; }).map(function(c){ return c.n; }), inativa:m.ativo===false}); });
  // 4) Sem CNPJ (piloto): Marco Itaú PJ (destino ITM) e Maquininha Pontual (Getnet e Cielo, vinculadas à Pontual)
  var cItm = contas.filter(function(c){ return c.bloco==="ITM"; })[0] || {};
  var itm = novaTop("sc|itm", "", "Conta", "Marco Itaú PJ", 100, {num:cItm.numerario ? [cItm.numerario] : [], piloto:true});
  var pont = novaTop("sc|pontual", "", "Maquininha", "Maquininha Pontual", 200, {piloto:true}), pontEq = {};
  // as duas máquinas existem sempre (10/12/2026): sem o cadastro do Link de pagamento carregado, as passadas não podem sumir da tela
  [["MGETNET", "Getnet"], ["MCIELO", "Cielo"]].forEach(function(d){ var m = meios.filter(function(x){ return x.id===d[0]; })[0]; pontEq[d[1]+" · Pontual"] = novoEq(pont, "eq|"+d[0], "Maquininha Pontual — "+((m && m.nome) || d[1]), {meioId:d[0], piloto:true}); });
  // pagamento → linha
  // SEM VÍNCULO (09/12/2026): pagamento do Direcionar para fornecedor, prestador ou pessoa que ainda não está ligado a um lançamento (pf.origemPix / ff.origemDirecionar) aparece aqui, por destino, até alguém ligar.
  // representante identificada NUNCA é "Sem vínculo" (10/12/2026): ela aparece no bloco Representantes da visão Empresa, com ou sem conta
  var semVinc = function(de){ if(ctx.repDe && ctx.repDe(de.nome)) return null; return novaTop("sv|"+semAc(de.nome || "sem cadastro"), "", "Sem vínculo", de.nome || "Destino sem cadastro", 1000, {grp:"6|Sem vínculo", cnI:10}); };
  var naoIdent = function(cn){ return novaTop("nid|"+(cn || "sem"), cn, "Conta", "Destino não identificado", 900); };
  var destino = function(de, d){
    var nmq = nomeMaquininha(d.conta || ""); if(pontEq[nmq]) return pontEq[nmq];
    if(de.cnpjId==="ITM") return itm;
    var cn = de.cnpjId; if(CNPJS.indexOf(cn)<0) return null;
    var nd = semAc(d.conta), mq = nd && maqs.filter(function(m){ return nd.indexOf(semAc(m.nome))>=0; })[0]; if(mq) return eqs["eq|"+mq.id];
    if(nmq){ var bk = nmq.replace(/ Empresa\b/, "").replace(/ (34|46|59|67)$/, ""), g = grupoMaq(cn, bk); return eqs["eq|emp|"+cn+"|"+bk] || novoEq(g, "eq|nid|"+cn+"|"+bk, "Maquininha "+bk+" "+cn+" — equipamento não identificado"); }
    // via maquininha com a CONTA do CNPJ (ex.: "Sicredi Axis 67"): vai para a maquininha desse banco e CNPJ, não para o Pix da mesma conta (09/12/2026)
    var bkMq = d.via==="maquininha" && !/\blink\b/.test(nd) ? ORD_BANCO.filter(function(b){ return nd.indexOf(semAc(b))>=0; })[0] : "";
    if(bkMq){ var g2 = grupoMaq(cn, bkMq); return eqs["eq|emp|"+cn+"|"+bkMq] || novoEq(g2, "eq|nid|"+cn+"|"+bkMq, "Maquininha "+bkMq+" "+cn+" — equipamento não identificado"); }
    var co = d.conta ? contaOficial(d.conta, d.via || "pix") : null;
    if((/\blink\b/.test(nd) || d.via==="link" || (co && /^L(34|46|59)$/.test(co.numerario || ""))) && links[cn]) return links[cn];
    if(co && co.numerario && pixPorNum[co.numerario]) return pixPorNum[co.numerario];
    return pixPorNome[semAc(cn+"|"+nomeContaEmpresa(d.conta || "", contas))] || naoIdent(cn); };
  // PILOTO · MAQUININHAS PASSADAS DA PONTUAL (Marcus, 09/12/2026): a fonte da Getnet e da Cielo é o registro oficial das passadas (pf.mqPassadas, o mesmo da negociação da Pontual).
  // Cada passada é UM registro (id mq|id; a que veio do Direcionar usa o id do pedido#divisão). A etapa vem do registro ligado: pedido do Direcionar (origemPix pedido#divisão)
  // ou acerto do Controle de pagamentos (origemPix LF:acerto#linha). A parte ligada fica marcada e não entra de novo. Passada lançada à mão, sem ligação = "Manual · sem Direcionar" (decisão do Marcus pendente).
  var dpId = {}, pedUsado = {}; (ctx.dp || []).forEach(function(p){ if(p) dpId[p.id] = p; });
  var lfDoPed = function(p){ return (p.kitId && lfRep[p.kitId]) || lfId[lfIdDoPedido(p.id)]; };
  var maqMq = function(t){ return /cielo/i.test(t) ? "Cielo · Pontual" : /getnet|gentet/i.test(t) ? "Getnet · Pontual" : ""; };
  var achaParte = function(lista, v, li){ var c = lista.filter(function(x){ return !usadas[x.k] && (li==null || x.li===li); }), m = c.filter(function(x){ return Math.abs((Number(x.pt.valor) || 0)-v)<0.01; })[0] || (c.length===1 ? c[0] : null); if(m) usadas[m.k] = true; return m; };
  var partesLf = function(lf){ return !lf || !Array.isArray(lf.linhas) ? [] : [].concat.apply([], lf.linhas.map(function(q, li){ return !q || q.isento ? [] : (q.partes || []).map(function(pt, pj){ return {pt:pt, q:q, li:li, k:lf.id+"|"+li+"."+pj}; }); })); };
  // 1ª passada: TODAS as passadas ligadas (qualquer mês) marcam a parte e o pedido delas, para a parte não voltar em outro mês. Só as do mês entram na tabela.
  var semLig = [], primeiro = function(t){ return semAc(t).split(" ")[0] || ""; }, visto = {}, pidDp = {};
  (ctx.dp || []).forEach(function(p){ if(p && p.pid) pidDp[p.pid] = p; });
  var empurra = function(eq, x, idP, et, sit, comp, v){ if(String(x.data || "").slice(0, 7)!==mes) return;
    eq.pags.push({id:idP, mqId:x.id, data:String(x.data).slice(0, 10), origem:x.rev || "—", conta:x.maq, via:"maquininha", valor:v, compKey:comp, compNome:"Comprovante", et:et, sit:sit || ETAPAS[et], fonte:"Maquininhas passadas"}); };
  (ctx.mq || []).forEach(function(x){ var eq = pontEq[maqMq(x.maq)], v = r2(Number(x.valor) || 0); if(!eq || !(v>0)) return;
    var og = String(x.origemPix || ""), et = 2, idP = "mq|"+x.id, sit = "", comp = (x.comp && x.comp.url) || "", lfL = x.lf && x.lf.li!=null ? Number(x.lf.li) : null;
    if(!og){ semLig.push({x:x, eq:eq, v:v}); return; }
    var chD = [og, x.maq, v, String(x.data).slice(0, 10)].join("|"); if(visto[chD]) return; visto[chD] = true;   // mesma ligação + máquina + valor + dia = a mesma passada lançada duas vezes
    if(/^LF:/.test(og)){ var lfA = lfId[og.slice(3).split("#")[0]], liA = Number(og.split("#")[1]), mA = achaParte(partesLf(lfA), v, isNaN(liA) ? null : liA);
      var pdp = isNaN(liA) ? pidDp[og.split("#")[1]] : null, kd = -1; if(pdp) (pdp.divisoes || []).forEach(function(dv, j){ if(kd<0 && !pedUsado[pdp.id+"#"+j] && Math.abs((Number(dv.valor) || 0)-v)<0.01) kd = j; }); if(kd>=0){ pedUsado[pdp.id+"#"+kd] = true; idP = pdp.id+"#"+kd; }
      if(lfA){ et = etapaParte(mA ? mA.pt : null, lfA, kd>=0 ? pdp : null); if(mA && mA.pt.comprovante) comp = comp || mA.pt.comprovante.url || ""; } else sit = "Acerto não encontrado"; }
    else { var pid = og.split("#")[0], p = dpId[pid], lfP = p ? lfDoPed(p) : null;
      if(p && p.status!=="cancelado"){ pedUsado[og] = true; idP = og; var mP = achaParte(partesLf(lfP), v, lfL); et = etapaParte(mP ? mP.pt : null, lfP, p); if(mP && mP.pt.comprovante) comp = comp || mP.pt.comprovante.url || ""; }
      else sit = p ? "Pedido cancelado no Direcionar" : "Pedido não encontrado"; }
    empurra(eq, x, idP, et, sit, comp, v); });
  // 2ª passada: passada lançada à mão (sem ligação). Se existe no Controle de pagamentos uma parte livre da MESMA máquina, mesma revendedora (1º nome) e mesmo valor, é o mesmo
  // pagamento: entra uma vez só, com a etapa dessa parte ("passada manual"). Sem par = Confirmado (Lucas, 18/12/2026: lançada à mão vale como confirmada).
  var livresMq = []; (ctx.lancFin || []).forEach(function(lf){ if(!lf || lf.cancelado || lf.demo) return; partesLf(lf).forEach(function(z){ var mq = maqMq(String(z.pt.descricao || "")+" "+(z.q.conta || ""));
    if(mq && !usadas[z.k]) livresMq.push(Object.assign({lf:lf, mq:mq}, z)); }); });
  semLig.forEach(function(s){ var x = s.x, mq = maqMq(x.maq), m = livresMq.filter(function(z){ return !usadas[z.k] && z.mq===mq && Math.abs((Number(z.pt.valor) || 0)-s.v)<0.01 && primeiro(z.lf.nome)===primeiro(x.rev); })[0];
    if(m){ usadas[m.k] = true; var et = etapaParte(m.pt, m.lf, null); empurra(s.eq, x, "mq|"+x.id, et, ETAPAS[et]+" · passada manual", (m.pt.comprovante && m.pt.comprovante.url) || "", s.v); }
    else empurra(s.eq, x, "mq|"+x.id, 3, ETAPAS[3], (x.comp && x.comp.url) || "", s.v); });   // 18/12/2026 (Lucas): passada lançada à mão = Confirmado, igual às automáticas
  // PEDIDO SEM DIVISÃO (09/12/2026): o Direcionar tem pedido confirmado/agendado sem divisão (a direção confirmou por inteiro). O destino vem da parte do Controle de pagamentos
  // (descrição da conta, ex.: "CNPJ 59 · Serenity · Link · Link 59"). Parte sem CNPJ e sem ligação no Empresa/Sócios = Sem vínculo; sem conta informada = Destino não identificado. Dinheiro e Getnet/Cielo ficam de fora (Getnet/Cielo entram pelo laço do Controle de pagamentos).
  var cnDe = function(t){ return (String(t || "").match(/CNPJ\s*(34|46|59|67)\b/) || String(t || "").match(/\b(34|46|59|67)\b/) || [])[1] || ""; };
  var itmDe = (ctx.destinos || []).filter(function(z){ return z.cnpjId==="ITM"; })[0] || {cnpjId:"ITM"};
  var semDivisao = function(p, lf, partes, dia){ if((p.divisoes || []).length) return;
    var daqui = p.internoId && Array.isArray(p.linhas);   // sem as linhas do pedido interno, só vale a parte da linha com o mesmo pid (nunca "todas as partes" do lançamento)
    partes.forEach(function(x){ var pt = x.pt, q = x.q, v = Number(pt.valor) || 0, tx = String(pt.descricao || q.conta || ""); if(!daqui && !(q.pid && q.pid===p.pid)) return;
      if(!(v>0) || usadas[x.k] || pt.brinde || /dinheiro/i.test(tx+" "+(q.forma || "")) || pontEq[nomeMaquininha(tx+" "+(q.conta || ""))]) return;
      var cn = cnDe(tx), de = /ita[uú] marco pj/i.test(tx) ? itmDe : (cn && (ctx.destinos || []).filter(function(z){ return z.tipo==="CNPJ" && z.cnpjId===cn; })[0]) || {};
      var lig = ctx.vinc && (ctx.vinc[x.k] || (q.pid && ctx.vinc["pid:"+q.pid])), nome = tx.split("·")[0].trim();
      var alvo = (de.cnpjId ? destino(de, {conta:tx, via:q.forma==="link" ? "link" : "pix"}) : null) || (lig || !ctx.vinc ? null : (!nome || /n[aã]o informada/i.test(nome) ? naoIdent("") : semVinc({nome:nome})));
      if(!alvo) return; usadas[x.k] = true; var et = etapaParte(pt, lf, p);
      alvo.pags.push({id:x.k, parte:x.k, data:dia, origem:p.revendedora || p.quem || "—", conta:tx, via:q.forma || "", valor:r2(v), compKey:(pt.comprovante && pt.comprovante.url) || "", compNome:"Comprovante",
        et:et, sit:ETAPAS[et]+(p.status==="agendamento" ? " · agendado" : ""), fonte:"Direcionar (pedido sem divisão)"}); }); };
  (ctx.dp || []).forEach(function(p){
    if(!p || (p.status!=="direcionado" && p.status!=="agendamento")) return; var dia = diaDe(p.confirmadoEm || p.recebidoEm); if(dia.slice(0, 7)!==mes) return;
    var lf = (p.kitId && lfRep[p.kitId]) || lfId[lfIdDoPedido(p.id)], partes = partesDe(p, lf);
    (p.divisoes || []).forEach(function(d, k){ var v = Number(d.valor) || 0; if(!(v>0)) return;
      var cn = !des[d.destinoId] && (String(d.conta || "").match(/\b(34|46|59|67)\b/) || [])[1];   // sem destino no cadastro: o CNPJ sai do nome da conta
      var de = des[d.destinoId] || (cn && (ctx.destinos || []).filter(function(z){ return z.tipo==="CNPJ" && z.cnpjId===cn; })[0]) || {};
      if(pedUsado[p.id+"#"+k]) return;   // já veio pelas Maquininhas passadas: não entra de novo
      var livre = partes.filter(function(x){ return !usadas[x.k] && Math.abs((Number(x.pt.valor) || 0)-v)<0.01; });
      var mp = livre.filter(function(x){ return !d.conta || String(x.pt.descricao || "").indexOf(d.conta)>=0; })[0] || livre[0], pt = mp ? mp.pt : null;
      // divisão de maquininha SEM conta (representante, 10/12/2026): vale a máquina escrita na parte do acerto, só quando é o nome de um cadastro (sozinho ou seguido de " · CNPJ …")
      var reg = d.via==="maquininha" && !d.conta && pt ? maqs.filter(function(m){ var nm = semAc(m.nome), txt = semAc(String(pt.descricao || "")); return txt===nm || txt.indexOf(nm+" · ")===0; })[0] : null, dd = reg ? Object.assign({}, d, {conta:reg.nome}) : d;
      var alvo = destino(de, dd) || (ctx.vinc && !ctx.vinc[p.id+"#"+k] ? semVinc(de) : null); if(!alvo) return; if(mp) usadas[mp.k] = true;
      var comp = (pt && pt.comprovante && pt.comprovante.url) || (p.comprovante && (p.comprovante.url || p.comprovante.key)) || "", et = etapaParte(pt, lf, p);
      alvo.pags.push({id:p.id+"#"+k, parte:mp ? mp.k : "", data:dia, origem:p.revendedora || p.quem || "—", conta:dd.conta || "", via:d.via || "", destinoId:d.destinoId || "", valor:v, compKey:comp, compNome:"Comprovante",
        et:et, sit:ETAPAS[et]+(p.status==="agendamento" ? " · agendado" : ""), fonte:"Direcionar"}); });
    semDivisao(p, lf, partes, dia); });
  // CONFIRMADO SEM PEDIDO NO DIRECIONAR (10/12/2026, Samira 590): link já pago no acerto não vai à fila; confirmado, entra no link do CNPJ. O mesmo vale para o Pix
  // confirmado no Itaú PJ do Marco (Anny 688). Linha coberta por qualquer
  // pedido (mesmo de outro mês) fica com o Direcionar, para não contar duas vezes.
  var coberta = function(lf, q, li){ return (ctx.dp || []).some(function(p){ if(!p || p.status==="cancelado") return false;
    if(lf.internoId && p.internoId===lf.internoId) return !Array.isArray(p.linhas) || p.linhas.indexOf(li)>=0;
    if(lf.pedidoRep && p.kitId===lf.pedidoRep) return !q.pid || p.pid===q.pid;
    return !!q.pid && p.pid===q.pid; }); };
  (ctx.lancFin || []).forEach(function(lf){ if(!lf || lf.cancelado || lf.demo || !Array.isArray(lf.linhas)) return;
    lf.linhas.forEach(function(q, li){ if(!q || q.isento || (q.forma!=="link" && q.forma!=="pix") || coberta(lf, q, li)) return; (q.partes || []).forEach(function(pt, pj){ var k = lf.id+"|"+li+"."+pj, v = Number(pt.valor) || 0;
      if(usadas[k] || pt.brinde || !(v>0) || etapaParte(pt, lf, null)!==3) return; var dia = diaPt(pt, q, lf); if(dia.slice(0, 7)!==mes) return;
      var tx = String(pt.descricao || q.conta || ""), cn = cnDe(tx);
      var alvo = q.forma==="link" ? links[cn] || naoIdent(cn) : /ita[uú][\s·-]*(pj[\s·-]*marco|marco[\s·-]*pj)/i.test(tx) ? itm : null; if(!alvo) return; usadas[k] = true;
      alvo.pags.push({id:k, parte:k, data:dia, origem:lf.nome || "—", conta:tx, via:q.forma, valor:r2(v), compKey:(pt.comprovante && pt.comprovante.url) || "", compNome:"Comprovante",
        et:3, sit:ETAPAS[3], fonte:"Controle de pagamentos"}); }); }); });
  // PILOTO: partes da Getnet e da Cielo no Controle de pagamentos que não vieram de uma divisão do Direcionar (acertos antigos, maquininha lançada no acerto)
  (ctx.lancFin || []).forEach(function(lf){ if(!lf || lf.cancelado || lf.demo || !Array.isArray(lf.linhas)) return;
    lf.linhas.forEach(function(q, li){ if(!q || q.isento) return; (q.partes || []).forEach(function(pt, pj){ var k = lf.id+"|"+li+"."+pj; if(usadas[k]) return;
      var eq = pontEq[nomeMaquininha(String(pt.descricao || "")+" "+(q.conta || ""))]; if(!eq || !(Number(pt.valor)>0)) return;
      var dia = diaPt(pt, q, lf); if(dia.slice(0, 7)!==mes) return; usadas[k] = true; var et = etapaParte(pt, lf, null);
      eq.pags.push({id:k, parte:k, data:dia, origem:lf.nome || "—", conta:pt.descricao || "", via:q.forma || "", valor:r2(Number(pt.valor)), compKey:(pt.comprovante && pt.comprovante.url) || "", compNome:"Comprovante",
        et:et, sit:ETAPAS[et], fonte:"Controle de pagamentos"}); }); }); });
  // valores: cada pagamento soma em UMA coluna (a da etapa); o grupo de maquininhas soma os equipamentos (o detalhe não soma de novo)
  var soma = function(ls, et){ return r2(ls.filter(function(x){ return x.et===et; }).reduce(function(t, x){ return t+x.valor; }, 0)); };
  var fecha = function(r){ r.pags.sort(function(a, b){ return String(b.data).localeCompare(String(a.data)); }); r.vDir = soma(r.pags, 1); r.vConf = soma(r.pags, 2); r.vOk = soma(r.pags, 3); r.f = r; return r; };
  return ordTop.map(function(id){ var r = top[id];
    if(r.eqs){ r.eqs.forEach(fecha); KET.slice(1).forEach(function(c){ r[c] = r2(r.eqs.reduce(function(t, x){ return t+x[c]; }, 0)); }); r.pags = [].concat.apply([], r.eqs.map(function(x){ return x.pags; })); r.f = r; return r; }
    return fecha(r); }).sort(function(a, b){ return a.cnI-b.cnI || a.ord-b.ord; });
}
// GRADE ÚNICA (Marcus, 09/12/2026): a visão CNPJ é UMA tabela só. A conta, a maquininha, os pagamentos, o título e o total de cada bloco são linhas da mesma tabela,
// com as mesmas colunas e larguras (Tipo | Conta | Direcionado | Conferência | Confirmados); no bloco de pagamentos as duas primeiras viram Data | Revendedora.
// O pagamento mostra o valor só na coluna da etapa atual; com comprovante, o valor é o acesso ao arquivo (sublinhado); sem comprovante, valor simples.
// nivel: 0 = conta ou grupo de maquininhas; 1 = maquininha; "cab"/"pag"/"tot" = bloco de pagamentos. Só a linha de nível 0 soma no rodapé.
// CORES DAS ETAPAS nas três visões (Marcus, 10/12/2026): barra do título e valores iguais. Direcionado laranja, Conferência azul, Confirmados verde
var COR_ET = ["", "text-orange-400", "text-info", "text-success"], FUNDO_ET = ["", "#ea580c", "#2563eb", "#16a34a"];   // barras um tom mais claras (Marcus, 10/12/2026)
function colsCnpj(ab, abrir){
  var val = function(et, k){ return function(v, l, aberta){
    if(l.nivel==="cab") return ["", "", "Direcionado", "Conferência", "Confirmados"][et+1];
    if(l.nivel==="pag"){ if(l.x.et!==et) return ""; var tx = brl(l.x.valor);
      return l.x.compKey ? e("span",{role:"button", className:"cursor-pointer underline underline-offset-2", title:"Abrir o comprovante", onClick:function(ev){ ev.stopPropagation(); abrir(l.x.compKey, l.x.compNome); }}, tx) : tx; }
    var n = Number(l[k]) || 0; if(l.nivel==="tot" || !ab || !(n>0)) return brl(n);
    return e("span",{className:"cursor-pointer underline-offset-2 hover:underline"+((l.eqs ? l.gAberta : aberta) && l.etSel===et ? " underline font-bold" : ""), title:"Ver só os pagamentos em "+ETAPAS[et], onClick:function(ev){ ab(l, et, aberta, ev); }}, brl(n)); }; };
  var cor = function(et, k){ return function(l){ return l.nivel==="cab" ? "" : l.nivel==="pag" ? (l.x.et===et ? COR_ET[et] : "") : (Number(l[k])>0 ? COR_ET[et] : ""); }; };
  var txt = function(k, kc, seta){ return function(v, l, aberta){ return l.nivel==="cab" ? kc : l.nivel==="pag" || l.nivel==="tot" ? l[k] : (seta ? ((l.eqs ? l.gAberta : aberta) ? "▾ " : "▸ ") : "")+(v==null ? "" : v); }; };
  return [{k:"tipo", t:"Tipo", w:"10%", render:txt("c1", "Data", true)}, {k:"forn", t:"Conta", w:"36%", render:txt("c2", "Revendedora")},
    {k:"vDir", t:"Direcionado", w:"18%", corFundo:FUNDO_ET[1], cor:cor(1, "vDir"), render:val(1, "vDir")}, {k:"vConf", t:"Conferência", w:"18%", corFundo:FUNDO_ET[2], cor:cor(2, "vConf"), render:val(2, "vConf")},
    {k:"vOk", t:"Confirmados", w:"18%", corFundo:FUNDO_ET[3], cor:cor(3, "vOk"), render:val(3, "vOk")}];
}
var smK = function(ls, k){ return r2(ls.reduce(function(t, x){ return t+(Number(x[k]) || 0); }, 0)); };
function grupoCnpj(v){   // 09/12/2026 (Marcus): a linha do CNPJ só tem o nome, centralizado, na largura toda (sem valores)
  return {span:5, rotulo:e("span",{className:"text-[12px] font-bold uppercase tracking-[.06em]"}, String(v).split("|").slice(1).join("|")), resto:[]}; }   // padrao-ok: título do grupo igual ao das visões Empresa e Sócios (09/12/2026)
function rodapeCnpj(ls){ ls = ls.filter(function(l){ return l.nivel===0; }); return ["Total", String(ls.length)+(ls.length===1 ? " linha" : " linhas"), brl(smK(ls, "vDir")), brl(smK(ls, "vConf")), brl(smK(ls, "vOk"))]; }
// BLOCO DE PAGAMENTOS (Marcus, 09/12/2026): o MESMO mecanismo da Empresa (Lancamentos.js CLS_PAGS): detalhe com tabela interna, corpo com no máximo 15 linhas (270 px) e rolagem vertical
// só nele (barra escondida, linhas inteiras por encaixe), cabeçalho e total fixos. Só mudam as larguras das 5 colunas, iguais às da tabela principal, para as linhas verticais coincidirem.
var CLS_PAGS_CNPJ = "[&_table]:!flex [&_table]:flex-col [&_table]:w-full [&_thead]:block [&_tbody]:block [&_tfoot]:block [&_tr]:!table [&_tr]:w-full [&_tr]:table-fixed"
  +" [&_tbody]:max-h-[270px] [&_tbody]:overflow-y-auto [&_tbody]:snap-y [&_tbody]:snap-mandatory [&_tbody_tr]:snap-start [&_thead]:overflow-y-hidden [&_tfoot]:overflow-y-hidden [&_tbody]:[scrollbar-width:none]"
  +" [&_th]:!static [&_tfoot_td]:!static [&_table_tbody_td]:!h-auto [&_table_thead_th]:!h-auto [&_table_tfoot_td]:!h-auto [&_table_tr]:!h-[18px] [&_table_tr]:!max-h-[18px] [&_table_tr]:overflow-hidden [&_table_td]:!py-0 [&_table_th]:!py-0 [&_table_td]:!leading-none [&_td]:!text-[10px] [&_th]:!text-[10px] [&_td]:!whitespace-nowrap"
  +" [&_tr>*:nth-child(1)]:!w-[10%] [&_tr>*:nth-child(2)]:!w-[36%] [&_tr>*:nth-child(3)]:!w-[18%] [&_tr>*:nth-child(4)]:!w-[18%] [&_tr>*:nth-child(5)]:!w-[18%] [&_[data-sem-arrastar]]:!rounded-none [&_[data-sem-arrastar]]:!border-0 [&_td[colspan]]:!w-full [&_table_tbody_td]:!bg-[#1B2B45] [&_table_tfoot_td]:!bg-[#29456D] [&_table_tfoot_td]:!font-bold";
// pagamentos de uma conta ou maquininha (filtrados pela etapa clicada): Data | Revendedora | Direcionado | Conferência | Confirmados, mesma grade da tabela principal
function PagamentosCnpj(p){
  var pags = p.et ? p.pags.filter(function(x){ return x.et===p.et; }) : p.pags;
  var linhas = pags.map(function(x){ return {id:x.id, nivel:"pag", x:x, c1:dbr(x.data), c2:x.origem+(/^(Manual|Pedido|Acerto)|passada manual|agendado/.test(x.sit) ? " · "+x.sit.replace(/^(Direcionado|Conferência|Confirmado) · /, "") : "")}; });
  var cols = colsCnpj(null, p.abrir).map(function(c, i){ return i===0 ? Object.assign({}, c, {t:"Data"}) : i===1 ? Object.assign({}, c, {t:"Revendedora"}) : c; });
  var sm = function(et){ return r2(pags.filter(function(x){ return x.et===et; }).reduce(function(t, x){ return t+x.valor; }, 0)); };
  return e("div",{className:CLS_PAGS_CNPJ}, e(TabelaPlanilha,{cols:cols, linhas:linhas, chave:"id", grade:true, semMao:true, centro:true, semContagem:true, semLimpar:true, semFiltro:true, vazio:"Nenhum pagamento nesta etapa.",
    totalRodape:function(){ return ["Total", pags.length+(pags.length===1 ? " pagamento" : " pagamentos"), brl(sm(1)), brl(sm(2)), brl(sm(3))]; }}));
}
// MAQUININHAS DA PONTUAL (Marcus, 10/12/2026): Getnet e Cielo saíram da visão CNPJ e aparecem só na Empresa, junto da Pontual. Mesma fonte e mesmos pagamentos (linhasCnpj); muda só onde a tela mostra.
var ID_MQ_PONTUAL = "sc|pontual";
function maquininhasPontual(ctx, mes){
  var r = linhasCnpj(ctx, mes).filter(function(x){ return x.id===ID_MQ_PONTUAL; })[0];
  return ((r && r.eqs) || []).filter(function(q){ return q.pags.length; }).sort(function(a, b){ return (a.meioId==="MGETNET" ? 0 : 1)-(b.meioId==="MGETNET" ? 0 : 1); });
}
// tabela da visão CNPJ: uma conta aberta por vez; grupo de maquininhas abre as máquinas na mesma tabela e cada máquina abre os pagamentos. Só na tela; nada é gravado.
function TabelaCnpj(p){
  var st = useState({}), etSel = st[0], setEtSel = st[1], sg = useState(""), grp = sg[0], setGrp = sg[1];
  // clique no valor: fechada = abre na etapa; aberta em outra etapa = troca; aberta na mesma = fecha. No grupo de maquininhas o mesmo vale para mostrar as máquinas.
  var ab = function(l, et, aberta, ev){ var n = Object.assign({}, etSel);
    if(l.eqs){ ev.stopPropagation(); if(grp===l.id && etSel[l.id]===et){ delete n[l.id]; setGrp(""); } else { n[l.id] = et; setGrp(l.id); } setEtSel(n); return; }
    if(aberta && etSel[l.id]!==et){ ev.stopPropagation(); n[l.id] = et; } else if(aberta) delete n[l.id]; else n[l.id] = et; setEtSel(n); };
  var linhas = [];
  linhasCnpj(p.ctx, p.mes).filter(function(r){ return r.id!==ID_MQ_PONTUAL; }).forEach(function(r){ linhas.push(Object.assign(r, {nivel:0, gAberta:grp===r.id, etSel:etSel[r.id] || 0}));
    if(r.eqs && grp===r.id) r.eqs.forEach(function(x){ linhas.push(Object.assign({}, x, {grp:r.grp, nivel:1, etSel:etSel[x.id] || 0, etDef:etSel[r.id] || 0})); }); });
  var cls = function(l){ return l.nivel===1 ? "bg-[#0f1729]" : l.gAberta ? "bg-white/10 font-semibold" : ""; };
  return e("div",{className:p.clsAberta}, e(TabelaPlanilha,{cols:colsCnpj(ab, p.abrirComp), linhas:linhas, chave:"id", grade:true, semMao:true, centro:true, semContagem:true, semLimpar:true, totalRodape:rodapeCnpj, vazio:"Nenhuma conta neste período.",
    agrupar:"grp", cabPorGrupo:true, linhaGrupo:grupoCnpj, clsGrupo:p.clsGrupo, linhaCls:cls, detUnico:true,
    aoSemDetalhe:function(l){ if(l.eqs){ var n = Object.assign({}, etSel); delete n[l.id]; setEtSel(n); setGrp(grp===l.id ? "" : l.id); } },
    detalhe:function(l){ if(l.eqs) return null; return e("div",{className:"w-0 min-w-full overflow-x-auto bg-[#0f1729]", "data-sem-arrastar":"", onClick:function(ev){ ev.stopPropagation(); }}, e(PagamentosCnpj,{pags:l.pags, et:l.etSel || l.etDef || 0, abrir:p.abrirComp})); }}));
}
export { linhasSocios, colsSocios, grupoSocio, rodapeSocios, PagamentosSocio, linhasCnpj, colsCnpj, grupoCnpj, rodapeCnpj, TabelaCnpj, etapasDirecionar, etapaLanc, etapaLinha, etapasDoCiclo, COR_ET, FUNDO_ET, maquininhasPontual };

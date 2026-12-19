// Sorelly Admin · montagem — pages/ConferenciaLinks.js
// Conferência de Links 2.0 (19/12/2026, Nickolas). Feita na worktree da porta 3120 (SIMULACAO_ACERTOS=1: o banco não muda). Botões: conferir e desfazer, ligar ao acerto, devolver.
// Regras pedidas: a conferência começa DEPOIS do pagamento; duas conferências em ordem (1ª setor de links, 2ª Financeiro); 48 horas sem acerto = alerta;
// Link cliente: anexar o comprovante = 1ª; a Helen liga ao acerto (condicional, o mesmo "Descontado à mão"); o Financeiro faz a 2ª depois de descontado. Link de acerto: Helen liga, Financeiro confere. Campos gravados no link: conf1 {por, em}, conf2 {por, em}, divergencia {motivo, por, em}.
import { BlocoPainel } from "@/apps/montagem/components/bloco-painel";
import { PAGINA_CHEIA, CLS_FINA_ESPACO, BarraTabela, BuscaMini, CelulaBarra, CampoMini, refCheia } from "@/apps/montagem/components/planilha-cheia";
import { Pagina } from "@/apps/montagem/components/padrao";
import { TabelaPlanilha } from "@/apps/montagem/components/tabela-planilha";
import { ROTULO_TIPO, acertoDoLink, conf1De, origemDoLink, tipoDoLink, agoraSP, confirmacaoDoSetor, foiPago, formatarDataHora, formatarReais, meioDe, nomeMeio, temComprovante } from "@/apps/montagem/domain/link-pagamento";
import { abrirAnexo, lerAnexo } from "@/apps/montagem/lib/anexo";
import { estadoModulo, ouvirModulos } from "@/apps/montagem/lib/sync-modulos";
import { temAutorizacao } from "@/apps/montagem/domain/autorizacoes";
import { SETORES } from "@/apps/montagem/navigation/setores";
import { useLp } from "@/apps/montagem/pages/link-pagamento/visual";
import { use } from "@/apps/montagem/state/context";
import { e, useEffect, useState } from "@/shared/react";

// Ordem (Nickolas, 19/12/2026): Link cliente = 1ª (anexo do comprovante) → Helen liga ao acerto → 2ª Financeiro, depois de descontado → Concluído. Link de acerto = Helen liga → 2ª Financeiro.
var ETAPAS = [["conf1", "1ª conferência (setor de links)"], ["acerto", "Aguardando acerto (Helen liga)"], ["conf2", "2ª conferência (Financeiro)"], ["concluido", "Concluído"], ["divergencia", "Divergência"]];
var ROT_ETAPA = {}; ETAPAS.forEach(function(x){ ROT_ETAPA[x[0]] = x[1]; });
var ALERTA_HORAS = 48;
var CANAL = {app:"Aplicativo", whatsapp:"WhatsApp"};

function motivoDivergencia(x){ return x.divergencia && x.divergencia.motivo ? x.divergencia.motivo : ""; }
function etapaDe(x){
  if(motivoDivergencia(x)) return "divergencia";
  if(tipoDoLink(x)==="cliente" && !conf1De(x)) return "conf1";   // Link de acerto não tem 1ª
  if(!acertoDoLink(x)) return "acerto";
  if(!x.conf2) return "conf2";
  return "concluido";
}
var minutos = function(iso){ var t = Date.parse(String(iso || "").slice(0, 19)+"Z"); return isFinite(t) ? t/60000 : null; };
function horasSemAcerto(x, agora){ if(acertoDoLink(x)) return null; var a = minutos(x.pagoEm), b = minutos(agora); return a==null || b==null ? null : Math.max(0, Math.floor((b-a)/60)); }
var quem = function(c){ return c && c.por ? c.por+(c.em ? " · "+formatarDataHora(c.em) : "") : "Pendente"; };

function Foto(p){
  var st = useState(null), a = st[0];
  useEffect(function(){ var vivo = true; st[1](null); if(p.k) lerAnexo(p.k).then(function(r){ if(vivo) st[1](r); }, function(){}); return function(){ vivo = false; }; }, [p.k]);   // eslint-disable-line react-hooks/exhaustive-deps
  if(!p.k) return e("p",{className:"py-4 text-center"}, "Sem arquivo de comprovante.");
  if(!a) return e("p",{className:"py-4 text-center"}, "Carregando o comprovante.");
  return /^image\//.test(a.mime || "") ? e("img",{src:a.url, alt:"Comprovante do pagamento", className:"mx-auto my-1 max-h-[38vh] rounded bg-white object-contain"})
    : e("button",{type:"button", onClick:function(){ abrirAnexo(p.k); }, className:"mx-auto my-2 block rounded border border-white/40 px-2 hover:bg-white/10"}, "Abrir comprovante (PDF)");
}
function Pares(p){
  return e("div",{className:"grid grid-cols-[auto_1fr] border-white/30"}, p.itens.map(function(it, i){ return [
    e("div",{key:i+"r", className:"border-b border-r border-white/30 bg-[var(--bloco-colunas)] px-2 py-0.5 text-center font-semibold"}, it[0]),
    e("div",{key:i+"v", className:"border-b border-white/30 px-2 py-0.5 text-center "+(it[2] || "")}, it[1])]; }));
}

// telas do setor Financeiro (quem abre alguma delas faz a 2ª conferência; Nickolas, 19/12/2026: "todos que têm acesso ao Financeiro hoje")
var ABAS_FIN = (function(){ var st = SETORES.find(function(x){ return x.id==="financeiro"; }), r = []; if(!st) return r;
  (st.areas || []).forEach(function(ar){ (ar.telas || []).forEach(function(t){ if(t.aba) r.push(t.aba); }); (ar.grupos || []).forEach(function(g){ (g.telas || []).forEach(function(t){ if(t.aba) r.push(t.aba); }); }); }); return r; })();
var BT = "h-[18px] rounded border border-white/40 bg-white/10 px-2 leading-none text-white hover:bg-white/25 disabled:opacity-40";
// Botões do link selecionado. Só aparece o que a pessoa pode fazer agora; as regras de ordem ficam no domínio (lpReduz: conf_*, sol_descontar).
function Acoes(p){
  var x = p.x, L = p.L, mt = useState(""), motivo = mt[0], na = useState(""), num = na[0];
  useEffect(function(){ mt[1](""); na[1](""); }, [x.id]);   // eslint-disable-line react-hooks/exhaustive-deps
  var cliente = tipoDoLink(x)==="cliente", div = !!x.divergencia, c1 = conf1De(x), ligado = !!acertoDoLink(x), por = L.por, bt = [];
  var faz = function(op, dados){ return function(){ p.aoAgir(x.id); L.exec(op, Object.assign({id:x.id}, dados || {})); }; };
  var b = function(k, t, op){ bt.push(e("button",{key:k, type:"button", className:BT, onClick:faz(op)}, t)); };
  if(p.setor && cliente && !c1 && !div && temComprovante(x)) b("c1", "Conferir (1ª)", "conf_1");
  if(p.setor && c1 && !ligado && (!x.conf1 || x.conf1.por===por)) b("d1", "Desfazer a 1ª", "conf_1_desfazer");
  if(p.setor && x.acertoId==="manual" && !x.conf2) b("da", "Tirar do acerto", "sol_descontar_desfazer");
  if(p.fin && ligado && !x.conf2 && !div && (!cliente || (c1 && c1.por!==por))) b("c2", "Conferir (2ª)", "conf_2");
  if(p.fin && x.conf2) b("d2", "Desfazer a 2ª", "conf_2_desfazer");
  if((p.setor || p.fin) && div) b("rs", "Resolver divergência", "conf_resolver");
  var linhas = [bt.length ? e("div",{key:"b", className:"flex flex-wrap items-center justify-center gap-1"}, bt) : null];
  if(p.setor && !ligado && !div && (!cliente || c1)) linhas.push(e("div",{key:"a", className:"flex items-center justify-center gap-1"},
    e(BuscaMini,{valor:num, aoMudar:na[1], ph:"Número da condicional do acerto", rotulo:"Número da condicional do acerto", larg:"w-56"}),
    e("button",{type:"button", className:BT, disabled:!num.trim(), onClick:function(){ p.aoAgir(x.id); if(L.exec("sol_descontar", {id:x.id, condicional:num.trim()})) na[1](""); }}, "Ligar ao acerto")));
  if((p.setor || p.fin) && !div && !x.conf2) linhas.push(e("div",{key:"m", className:"flex items-center justify-center gap-1"},
    e(BuscaMini,{valor:motivo, aoMudar:mt[1], ph:"Motivo da devolução", rotulo:"Motivo da devolução", larg:"w-56"}),
    e("button",{type:"button", className:BT, disabled:!motivo.trim(), onClick:function(){ p.aoAgir(x.id); if(L.exec("conf_devolver", {id:x.id, motivo:motivo})) mt[1](""); }}, "Devolver")));
  var vis = linhas.filter(Boolean);
  return e("div",{className:"flex flex-col gap-1 border-t border-white/30 px-2 py-1"}, vis.length ? vis : e("p",{className:"text-center"}, "Nada a fazer neste link com o seu acesso."));
}

function AbaConferenciaLinks(p){
  var cx = use(), s = cx.state, lp = s.lp || {solicitacoes:[], meios:[]}, agora = agoraSP(), L = useLp();
  var perm = (p && p.abasPermitidas) || [], podeSetor = temAutorizacao("link_conf_setor", s.usuario), podeFin = temAutorizacao("link_conf_fin", s.usuario) || ABAS_FIN.some(function(k){ return perm.indexOf(k)>=0; });
  var cg = useState(0), mLp = estadoModulo("lp"), carregando = !mLp.pronto;
  useEffect(function(){ return ouvirModulos(function(){ cg[1](function(n){ return n+1; }); }); }, []);   // eslint-disable-line react-hooks/exhaustive-deps
  var et = useState("conf1"), etapa = et[0], ms = useState(agora.slice(0, 7)), mes = ms[0], sl = useState(""), selId = sl[0], tp = useState(""), tipo = tp[0];
  var pagos = (lp.solicitacoes || []).filter(function(x){ return foiPago(x) && (!mes || String(x.pagoEm || "").slice(0, 7)===mes) && (!tipo || tipoDoLink(x)===tipo); });
  var meses = {}; (lp.solicitacoes || []).forEach(function(x){ if(foiPago(x) && x.pagoEm) meses[String(x.pagoEm).slice(0, 7)] = 1; });
  var opsMes = Object.keys(meses).sort().reverse().slice(0, 12).map(function(m){ return [m, m.slice(5)+"/"+m.slice(0, 4)]; });
  var conta = {}; pagos.forEach(function(x){ var k = etapaDe(x); conta[k] = (conta[k] || 0)+1; });
  var linhas = pagos.filter(function(x){ return etapaDe(x)===etapa; }).map(function(x){
    var c = confirmacaoDoSetor(x), h = horasSemAcerto(x, agora), m = meioDe(s, x.meioId);
    return {id:x.id, tipo:ROTULO_TIPO[tipoDoLink(x)], origem:origemDoLink(x), pagoEm:x.pagoEm || "", revendedora:x.revendedora || "", representante:x.representante || "Sem representante", canal:CANAL[x.canal] || x.canal || "Não informado",
      valor:Number(x.valor) || 0, parcelas:(Number(x.parcelas) || 1)+"x", link:m ? nomeMeio(m) : "Sem meio", nsu:x.esitefNsu || "Sem NSU", autorizacao:x.autorizacao || "Sem autorização",
      comprovante:temComprovante(x) ? "Anexado" : "Falta", confirmacao:c ? c.por : "Sem confirmação", conf1:tipoDoLink(x)==="acerto" ? "Não se aplica" : quem(conf1De(x)), conf2:quem(x.conf2),
      acerto:acertoDoLink(x) || "Sem acerto", horas:h, motivo:motivoDivergencia(x) || "Nenhum", _x:x};
  });
  var sel = (lp.solicitacoes || []).find(function(x){ return x.id===selId; }) || (linhas[0] && linhas[0]._x) || null;
  var cols = [{k:"id", t:"Código"}, {k:"tipo", t:"Tipo"}, {k:"origem", t:"Origem"}, {k:"pagoEm", t:"Pago em", fmt:function(v){ return formatarDataHora(v); }}, {k:"revendedora", t:"Revendedora"}, {k:"representante", t:"Representante"},
    {k:"valor", t:"Valor", fmt:function(v){ return formatarReais(v); }, cor:function(){ return "text-success"; }}, {k:"parcelas", t:"Parcelas"},
    {k:"nsu", t:"NSU"}, {k:"autorizacao", t:"Autorização"}, {k:"comprovante", t:"Comprovante", cor:function(l){ return l.comprovante==="Falta" ? "text-destructive" : ""; }},
    {k:"confirmacao", t:"Confirmação"}, {k:"conf1", t:"1ª conferência"}, {k:"conf2", t:"2ª conferência"}, {k:"acerto", t:"Acerto"},
    {k:"horas", t:"Horas sem acerto", fmt:function(v){ return v==null ? "Descontado" : v+" h"; }, cor:function(l){ return l.horas!=null && l.horas>=ALERTA_HORAS ? "text-destructive" : ""; }},
    {k:"motivo", t:"Motivo da divergência"}];
  var rodape = function(ls){ var t = 0; ls.forEach(function(l){ t += l.valor; }); return cols.map(function(c){ return c.k==="id" ? "Total" : c.k==="revendedora" ? ls.length+(ls.length===1 ? " link" : " links") : c.k==="valor" ? formatarReais(t) : ""; }); };
  var c = sel ? confirmacaoDoSetor(sel) : null, m = sel ? meioDe(s, sel.meioId) : null, h = sel ? horasSemAcerto(sel, agora) : null;
  var resumo = sel ? [["Código", sel.id], ["Tipo", ROTULO_TIPO[tipoDoLink(sel)]+" · "+origemDoLink(sel)], ["Etapa", ROT_ETAPA[etapaDe(sel)]], ["Revendedora", sel.revendedora || "Não informada"], ["Representante", sel.representante || "Sem representante"],
    ["Valor", formatarReais(sel.valor), "text-success font-semibold"], ["Parcelas", (Number(sel.parcelas) || 1)+"x"],
    ["Acerto", acertoDoLink(sel) || "Sem acerto", acertoDoLink(sel) ? "" : "text-destructive"],
    ["Horas sem acerto", h==null ? "Descontado" : h+" h", h!=null && h>=ALERTA_HORAS ? "text-destructive font-semibold" : ""],
    ["1ª conferência", tipoDoLink(sel)==="acerto" ? "Não se aplica" : quem(conf1De(sel))], ["2ª conferência", quem(sel.conf2)]] : [];
  var pag = sel ? [["Pago em", formatarDataHora(sel.pagoEm) || "Não informado"], ["Link", m ? nomeMeio(m) : "Sem meio"], ["CNPJ", m && m.cnpjId ? "CNPJ "+m.cnpjId : "Não informado"],
    ["NSU", sel.esitefNsu || "Sem NSU"], ["Autorização", sel.autorizacao || "Sem autorização"], ["Bandeira", sel.bandeira || "Não informada"],
    ["Confirmação", c ? c.por+(c.em ? " · "+formatarDataHora(c.em) : "") : "Sem confirmação", c ? "" : "text-destructive"]] : [];
  return e(Pagina,{className:PAGINA_CHEIA+" [&_*]:!normal-case"},
    e("div",{className:"grid grid-cols-1 gap-1 lg:grid-cols-2"},
      e(BlocoPainel,{titulo:"Link selecionado", compacto:true}, sel ? [e(Pares,{key:"p", itens:resumo}), e(Acoes,{key:"a", x:sel, L:L, setor:podeSetor, fin:podeFin, aoAgir:function(id){ sl[1](id); }})] : e("p",{className:"py-4 text-center"}, "Nenhum link nesta etapa.")),
      e(BlocoPainel,{titulo:"Pagamento e comprovante", compacto:true}, sel ? e("div",{className:"grid grid-cols-1 md:grid-cols-2"}, e(Pares,{itens:pag}), e(Foto,{k:sel.comprovante && sel.comprovante.key})) : null)),
    e(BlocoPainel,{titulo:"Conferência de links", compacto:true},
      e(BarraTabela,null,
        e(CelulaBarra,{rotulo:"Etapa"}, e(CampoMini,{valor:etapa, aoMudar:function(v){ et[1](v); sl[1](""); }, rotulo:"Etapa", ops:ETAPAS.map(function(x){ return [x[0], x[1]+" ("+(conta[x[0]] || 0)+")"]; })})),
        e(CelulaBarra,{rotulo:"Tipo"}, e(CampoMini,{valor:tipo, aoMudar:function(v){ tp[1](v); sl[1](""); }, rotulo:"Tipo", ops:[["", "Todos"], ["cliente", "Link cliente"], ["acerto", "Link de acerto"]]})),
        e(CelulaBarra,{rotulo:"Mês do pagamento"}, e(CampoMini,{valor:mes, aoMudar:function(v){ ms[1](v); sl[1](""); }, rotulo:"Mês do pagamento", ops:opsMes.length ? opsMes : [[mes, mes]]}))),
      e("div",{ref:refCheia(), className:CLS_FINA_ESPACO},
        e(TabelaPlanilha,{fina:true, grade:true, semCaixaAlta:true, semContagem:true, semLimpar:true, semMao:true, cols:cols, linhas:linhas, chave:"id",
          aoClicar:function(l){ sl[1](l.id); }, linhaCls:function(l){ return sel && l.id===sel.id ? "bg-[#19263D]" : ""; },
          alturaMax:"calc(100vh - 26rem)", limite:2000, totalRodape:rodape, vazio:carregando ? (mLp.falhou ? "Não consegui carregar os links." : "Carregando os links.") : "Nenhum link nesta etapa."}))));
}
export { AbaConferenciaLinks };

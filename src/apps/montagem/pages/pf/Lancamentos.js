// Sorelly Admin · montagem — pages/pf/Lancamentos.js
// Lançamento de pagamentos (Pagamentos a Fornecedores): Pix (sem NF) do mês, uma linha por fornecedor e data de pagamento.
// Refeita no padrão do Cadastro de prestadores (20/11/2026, pedido do Marcus: "faça igual, mesma fonte, bordas, tudo parecido, sem perder nenhum dado"): bloco azul com a tabela de planilha (filtro e ordem no nome de cada coluna),
// faixa de controles em cima (só o mês) e, embaixo, o bloco da data escolhida com os Pix lançados (comprovante, conferência, estorno), os avisos de saldo e os pedidos.
// As janelas "Lançar pagamento", "Editar pagamento" e "Enviar acerto ao fornecedor" continuam as mesmas. Contas e regras ficam em domain/pf.js; aqui só o desenho.
import { Ph } from "@/apps/montagem/components/chat/chat-ui";
import { BlocoPainel, PADRAO_BLOCOS } from "@/apps/montagem/components/bloco-painel";
import { TabelaPlanilha } from "@/apps/montagem/components/tabela-planilha";
import { cartoesLancamento, conferidoDe, ehRepresentante, temComprovante, filtrarLancamentos, hojeIso, destinoSaldo, janelaPorChave, janelasDoForn, ajustaExcesso, mesAtual, mesLabel, mesMais, mesesComLanc, pagoJanela } from "@/apps/montagem/domain/pf";
import { comprovantesDosRecebidos } from "@/apps/montagem/domain/comprovantes-receber";
import { apagarArquivo, baixarArquivo, obterArquivo } from "@/apps/montagem/lib/arquivos";
import { abrirAnexo, enviarAnexo, lerArquivo as lerAnexo } from "@/apps/montagem/lib/anexo";
import { abrirVisor, abrirVisorAnexo } from "@/apps/montagem/components/visor-comprovante";   // comprovante abre num bloco com X (08/12/2026)
import { ehArquivo, mimeDoArquivo } from "@/apps/montagem/lib/arquivo";
import { copiar, msgWhatsApp, nomeArquivoExtrato, useLinkConferencia, useMesLanc } from "@/apps/montagem/pages/pf/extrato";
import { Dinheiro } from "@/apps/montagem/components/padrao";
import { COR, Campo, Modal, Sel, Txt, aviso, brl, dbr, mut, op, usePf } from "@/apps/montagem/pages/pf/ui";
import { INPUT } from "@/apps/montagem/ui/input";
import { chamar } from "@/apps/montagem/lib/api";
import { Segmentado } from "@/apps/montagem/components/padrao-fin";
import { BarraTabela, CampoMini, CelulaBarra } from "@/apps/montagem/components/planilha-cheia";
import { JanelaEditarPag } from "@/apps/montagem/pages/pf/JanelaEditarPag";
import { e, useEffect, useRef, useState } from "@/shared/react";
import { lerAlocs, pixVale, porPedidoAtivo, revDe } from "@/apps/montagem/domain/pf";
import { nomeJanela } from "@/apps/montagem/domain/pf-mes";
import { repDe, visaoRep } from "@/apps/montagem/domain/rep-creditos";   // Pix das representantes (10/12/2026)
import { dataDaCasa, pedidoDaCasa } from "@/apps/montagem/domain/producao";
import { confDe, fpLinha, fxLiberado, linhasPixCiclo, respAtual, TIPOS_DIV } from "@/apps/montagem/domain/pf-negociacao";
import { useAoAbrirEVoltar } from "@/apps/montagem/lib/aba-visivel";
import { ACESSO_FF } from "@/apps/montagem/domain/financeiro-familiar";
import { colsSocios, grupoSocio, linhasSocios, PagamentosSocio, rodapeSocios, TabelaCnpj, etapasDirecionar, avisosLanc, etapaLinha, etapasDoCiclo, COR_ET, FUNDO_ET, maquininhasPontual } from "@/apps/montagem/pages/pf/ConferenciaSocios";   // performance-ok: as duas visões são a mesma tela (Conferência de pagamentos)   // visão Sócios (08/12/2026), só consulta do Financeiro familiar
import { listaBeneficiarios, reconhecerBeneficiario, destinoEhDoDono } from "@/apps/montagem/domain/beneficiarios-pix";   // cadastro ÚNICO de beneficiários (20/12/2026): o comprovante é conferido pelo mesmo reconhecimento do Direcionar e do robô
import { normalizar } from "@/apps/montagem/domain/comprovante-conferir";
import { nomeProprio } from "@/apps/montagem/domain/agendamento";   // nomes das revendedoras em escrita normal, só na tela (Marcus, 08/12/2026: "SIRLEI" = "Sirlei")
import { BlocoPedidos, EscopoRelatorio, IdentPedidos, MarcaPedidos, ModalIdent, paraAcao } from "@/apps/montagem/pages/pf/PorPedido";   // controle por pedido (19/11/2026), só fornecedor com a opção ligada

// barra vermelha da Falta (Marcus, 10/12/2026); as cores das três etapas vêm de ConferenciaSocios (COR_ET, FUNDO_ET)
var FUNDO_FALTA = "#b91c1c";

// botão da janela (tipos: normal, forte, ok, conf, perigo): 32 px e letra de 13 px, como os botões do padrão
var BT = {normal:"bg-muted/50 hover:bg-white/15", forte:"bg-[#3B82F6] text-black hover:bg-[#FBBF24]", ok:"bg-[#22C55E]/25 text-[#4ADE80] ring-1 ring-[#22C55E]/50 hover:bg-[#22C55E]/35", conf:"bg-[#3B82F6]/25 text-[#93C5FD] ring-1 ring-[#3B82F6]/50 hover:bg-[#3B82F6]/35", perigo:"bg-destructive/20 text-destructive hover:bg-destructive/30"};
function Bt(p){ return e("button",{type:"button", onClick:p.onClick, disabled:p.disabled, title:p.titulo, className:"inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-md px-3 text-[13px] font-semibold transition "+BT[p.tipo||"normal"]+(p.disabled ? " opacity-40" : "")+" "+(p.className||"")}, p.ic && e(Ph,{n:p.ic, s:14}), p.children); }
// botãozinho de dentro da tabela (22 px, letra de 11 px), igual aos da tabela de prestadores
var BTL = "inline-flex h-[14px] items-center gap-1 whitespace-nowrap border-0 border-b bg-transparent px-0.5 text-[10px] font-medium leading-none disabled:opacity-40 ";   // padrao-ok: o que se clica é só texto com uma linha embaixo (pedido do Marcus, 20/11/2026)
var BTL_T = {normal:"border-white/50 text-white hover:text-white/80", forte:"border-primary text-primary hover:brightness-125", ok:"border-[#4ADE80]/60 text-[#4ADE80] hover:brightness-125", conf:"border-[#93C5FD]/60 text-[#93C5FD] hover:brightness-125", perigo:"border-destructive/60 text-destructive hover:brightness-125"};
function BtL(p){ return e("button",{type:"button", onClick:function(ev){ ev.stopPropagation(); if(p.onClick) p.onClick(ev); }, disabled:p.disabled, title:p.titulo, "aria-label":p.titulo || (typeof p.children==="string" ? p.children : undefined), className:BTL+BTL_T[p.tipo||"normal"]}, p.ic && e(Ph,{n:p.ic, s:10}), p.children); }
// fundo azul-marinho e linhas de 26 px / letra de 11 px: o mesmo da tabela de prestadores
var FUNDO = "!bg-[#0f1729] [&_tbody_tr:hover]:!bg-[#1e2d4c] [&_tbody_tr[aria-expanded=true]]:!bg-[#26385c] [&_tbody_tr:not([aria-expanded])>td[colspan]]:!bg-[#1a2540]";
var FINA = "[&_table_td]:!text-[10px] [&_table_th]:!text-[10px] [&_table_td]:!h-[18px] [&_table_td]:!px-1 [&_table_th]:!px-1 [&_table_td]:!py-0 [&_table_td]:!leading-none [&_table_th]:!h-[16px] [&_table_th]:!py-0 [&_table_th_button]:!h-[14px] [&_table_th_button]:!px-0 [&_table_th_button]:!gap-0.5 [&_table_th_button]:!py-0 [&_table_th_button]:!leading-none [&_table_th_button]:!tracking-normal [&_table_th_button]:!text-[10px] [&_table_th_span]:!text-[10px] [&_table_th_span]:!leading-none [&_table_th_span]:!tracking-normal [&_table_tr]:!h-[18px] [&_table_td_button]:!text-[10px] [&_table_td_a]:!text-[10px] [&_table_td_input]:!h-[14px]";   // padrao-ok: mesma fonte (10 px), linhas de 18 px e cabeçalho de 16 px da Contas a receber, pedido do Marcus (20/11/2026)
var TITULO_FINO = "";   // títulos dos blocos no tamanho padrão (13 px, negrito, barra de 28 px), igual à tela Negociações; todas as barras ficam da mesma altura (Marcus, 21/11/2026)
var COMPACTA = FUNDO+" "+FINA+" "+TITULO_FINO;
var DETALHE = FUNDO+" "+FINA+" "+TITULO_FINO;
var BTN_NAV = "grid h-[18px] w-[18px] place-items-center rounded border border-white/25 bg-white/10 text-[10px] hover:bg-white/20";   // padrao-ok: igual à faixa da Contas a receber
var BTN_MINI = "inline-flex h-[18px] items-center whitespace-nowrap rounded border px-2 text-[10px] font-medium leading-none disabled:opacity-40 ";   // padrao-ok: botão da faixa azul, 18 px e 10 px
function BotaoMini(p){ return e("button",{type:"button", onClick:p.onClick, disabled:p.desabilitado, title:p.title || (typeof p.children==="string" ? p.children : undefined), className:BTN_MINI+(p.principal ? "border-primary bg-primary/20 text-primary hover:bg-primary/30" : "border-white/25 bg-white/10 text-white hover:bg-white/20")}, p.children); }


// ───────────── janela: Editar pagamento (só enquanto não estiver conferido) ─────────────
function ModalEditar(p){
  var c = p.c, l = p.l, datas = janelasDoForn(c.pf, l.fornId);
  var st = useState({data:l.data, rev:l.revendedora||"", valor:Number(l.valor).toFixed(2), conta:l.conta==="—" ? "" : (l.conta||""), chavePix:l.chavePix||"", chave:l.chave, arq:null}), v = st[0], setV = st[1];
  var set = function(k, x){ var n = Object.assign({}, v); n[k] = x; setV(n); };
  var opcoes = datas.some(function(j){ return j.chave===l.chave; }) ? datas : [{chave:l.chave, limite:l.limite||l.chave.split("|")[1]}].concat(datas);
  var salvar = function(){
    var patch = {data:v.data, revendedora:v.rev, valor:parseFloat(v.valor), conta:v.conta, chavePix:v.chavePix, chave:v.chave};
    var gravar = function(){ op(c, "lanc_set", {id:l.id, patch:patch}); p.fechar(); };
    if(!v.arq) return gravar();
    lerAnexo(v.arq).then(function(a){ return enviarAnexo("pf", a); }).then(function(sv){ patch.arqKey = sv.key; patch.arqNome = v.arq.name; patch.arqTipo = v.arq.type; gravar(); },
      function(err){ aviso(c, ((err && err.message) ? err.message+" " : "")+"Não consegui enviar o comprovante.", "alerta"); });
  };
  return e(Modal,{t:"Editar pagamento", fechar:p.fechar, sub:e("span",null, "Lançado: ", e("b",null, brl(l.valor)), " · "+(nomeProprio(l.revendedora)||"—")+" · "+dbr(l.data))},
    e("div",{className:"grid grid-cols-1 gap-3 sm:grid-cols-2"},
      e(Campo,{rot:"Data"}, e(Txt,{type:"date", value:v.data, label:"Data", onChange:function(x){ set("data", x); }})),
      e(Campo,{rot:"Nome da revendedora"}, e(Txt,{value:v.rev, label:"Nome da revendedora", onChange:function(x){ set("rev", x); }})),
      e(Campo,{rot:"Valor (R$)"}, e(Dinheiro,{out:"ponto", value:v.valor, label:"Valor", onChange:function(x){ set("valor", x); }})),
      e(Campo,{rot:"Data de pagamento"}, e(Sel,{value:v.chave, label:"Data de pagamento", className:"w-full", onChange:function(x){ set("chave", x); }},
        opcoes.map(function(j){ return e("option",{key:j.chave, value:j.chave}, dbr(j.limite)); }))),
      e(Campo,{rot:"Conta"}, e(Txt,{value:v.conta, label:"Conta", ph:"Ex.: Pix - Bradesco Prime", onChange:function(x){ set("conta", x); }})),
      e(Campo,{rot:"Chave Pix enviada"}, e(Txt,{value:v.chavePix, label:"Chave Pix enviada", onChange:function(x){ set("chavePix", x); }}))),
    e(Campo,{rot:"Comprovante de pagamento"},
      e("div",{className:"flex flex-wrap items-center gap-3 rounded-lg bg-black/25 px-3 py-2"},
        e("label",{className:"inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-muted/50 px-3 py-1.5 text-[13px] font-bold hover:bg-white/15"}, e(Ph,{n:"paperclip", s:14}), l.arqKey || l.arqNome ? "Trocar arquivo" : "Selecionar arquivo",
          e("input",{type:"file", accept:"image/*,application/pdf", className:"hidden", onChange:function(ev){ set("arq", ev.target.files && ev.target.files[0] ? ev.target.files[0] : null); }})),
        e("span",{className:"text-[13px]"}, v.arq ? v.arq.name : (l.arqNome || "Nenhum arquivo")))),
    e("div",{className:"flex justify-end gap-2 pt-1"}, e(Bt,{onClick:p.fechar}, "Cancelar"), e(Bt,{tipo:"forte", ic:"check", onClick:salvar}, "Salvar alteração")));
}


// ───────────── comprovante de um Pix (abrir, baixar ou anexar) ─────────────
var BTN_COMP = "inline-flex !h-[14px] !min-h-0 items-center gap-1 !border-0 !border-b !border-[#38BDF8]/70 !bg-transparent !px-0.5 !py-0 !text-[10px] font-medium leading-none !text-[#7DD3FC] hover:!text-white";   // padrao-ok: link com linha embaixo, menor
function comprovanteEl(c, l){
  var comp = l.arqKey
    ? e("a",{href:"#", role:"button", title:l.arqNome, onClick:function(ev){ ev.preventDefault(); ev.stopPropagation(); abrirVisorAnexo(l.arqKey); }, className:BTN_COMP}, e(Ph,{n:"paperclip", s:10}), "Comprovante")
    : l.arqId
    ? e("a",{href:"#", role:"button", title:l.arqNome, onClick:function(ev){ ev.preventDefault(); ev.stopPropagation(); baixarArquivo(l.arqId, l.arqNome||"comprovante").catch(function(){ aviso(c, "Não achei o arquivo neste computador.", "alerta"); }); }, className:BTN_COMP}, e(Ph,{n:"paperclip", s:10}), "Comprovante")
    : ehArquivo(l.arqData)   // data URL ou link /api/arquivo/... (30/11/2026)
      ? e("a",{href:l.arqData, target:"_blank", rel:"noreferrer", title:l.arqNome, onClick:function(ev){ ev.preventDefault(); ev.stopPropagation(); abrirVisor({url:l.arqData, nome:l.arqNome}); }, className:BTN_COMP}, e(Ph,{n:"paperclip", s:10}), "Comprovante")   // 08/12/2026: abre num bloco com X, sem baixar
      : l.arqNome ? e("span",{className:"inline-flex items-center gap-1", title:l.arqNome}, e(Ph,{n:"paperclip", s:10}), "Comprovante anexado")
      : e("span",null, "Sem comprovante");
  // Pix vindo do Direcionar (17/11/2026): só conta como pago depois de anexar o comprovante
  var semArquivo = !l.arqKey && !l.arqId && !ehArquivo(l.arqData);   // só o nome, sem o arquivo: anexa de novo e sobe para o servidor
  if(l.aguardaComp || (semArquivo && c.edita)) comp = e("label",{title:l.aguardaComp ? "Pix confirmado por "+(l.direcionadoPor||"Financeiro")+" no Direcionar. Anexe o comprovante para contar como pago." : "Escolha a foto ou o PDF do comprovante: ele sobe para o servidor e abre em qualquer computador", className:BTN_COMP+" cursor-pointer !border-warning/70 !text-warning", onClick:function(ev){ ev.stopPropagation(); }}, e(Ph,{n:"paperclip", s:10}), "Anexar",
    e("input",{type:"file", accept:"image/*,application/pdf", className:"hidden", onChange:function(ev){ var arq = ev.target.files && ev.target.files[0]; if(!arq) return;
      lerAnexo(arq).then(function(a){ return enviarAnexo("pf", a); }).then(function(sv){ op(c, "lanc_comp", {id:l.id, arqNome:arq.name, arqTipo:arq.type, arqKey:sv.key}); }, function(err){ aviso(c, ((err && err.message) ? err.message+" " : "")+"Não consegui enviar o comprovante.", "alerta"); }); }}));
  return comp;
}

// abre o comprovante de um Pix (10/12/2026: o valor sublinhado é o acesso, como na visão CNPJ); null = sem arquivo para abrir
function abrirCompDe(c, l){
  if(l.arqKey) return function(){ abrirVisorAnexo(l.arqKey); };
  if(l.arqId) return function(){ baixarArquivo(l.arqId, l.arqNome||"comprovante").catch(function(){ aviso(c, "Não achei o arquivo neste computador.", "alerta"); }); };
  if(ehArquivo(l.arqData)) return function(){ abrirVisor({url:l.arqData, nome:l.arqNome}); };
  return null;
}

// ───────────── ações de um Pix lançado: editar (só antes da conferência), pedido, conferir e estornar ─────────────
function AcoesLanc(p){
  var l = p.l, c = p.c, se = useState(false), editando = se[0], setEditando = se[1], si = useState(false), porPed = porPedidoAtivo(c.pf, l.fornId) || (l.alocs || []).length>0;
  return e("span",{className:"inline-flex items-center gap-1"},
    // editar só enquanto não estiver conferido (Lucas, 18/11/2026)
    !l.auto && e(BtL,{ic:"pencil-simple", disabled:!c.edita || !!l.conferido, titulo:!c.edita ? "Só financeiro e diretoria" : l.conferido ? "Conferido: desfaça a conferência para alterar" : "Alterar este pagamento", onClick:function(){ setEditando(true); }}, "Editar"),
    // Conferir voltou (Lucas, 23/11/2026): o financeiro confere à mão se está tudo certo; dá para desfazer
    !l.auto && e(BtL,{ic:l.conferido ? "arrow-counter-clockwise" : "check", tipo:l.conferido ? "normal" : "conf", disabled:!c.edita, titulo:!c.edita ? "Só financeiro e diretoria" : l.conferido ? "Desfazer a conferência deste pagamento" : "Marcar este pagamento como conferido",
      onClick:function(){ if(l.conferido && !window.confirm("Desfazer a conferência deste pagamento de "+brl(l.valor)+"?")) return; op(c, "lanc_conferido", {id:l.id}); }}, l.conferido ? "Desfazer conferência" : "Conferir"),
    // Revisão do Financeiro (30/11/2026): Pix confirmado que ficou sem comprovante pode ter a confirmação retirada; só devolve o valor dele ao saldo
    // Revisão do Lucas (Marcus, 06/12/2026): registro sinalizado em vermelho pela auditoria; marcar não cria abatimento nem muda valor
    l.rev && typeof l.rev==="object" && e(BtL,{ic:l.rev.ok ? "arrow-counter-clockwise" : "check", tipo:l.rev.ok ? "normal" : "conf", disabled:!c.edita, titulo:!c.edita ? "Só financeiro e diretoria" : l.rev.ok ? "Reabrir a revisão deste registro" : "Marcar como revisado. Não cria abatimento nem muda o valor", onClick:function(){ op(c, "lanc_rev", {id:l.id}); }}, l.rev.ok ? "Reabrir revisão" : "Revisado"),
    l.aguardaComp && !l.retirado && !l.auto && e(BtL,{ic:"arrow-counter-clockwise", tipo:"perigo", disabled:!c.edita, titulo:c.edita ? "Retirar a confirmação: o valor volta ao saldo em aberto" : "Só financeiro e diretoria", onClick:function(){
      if(!window.confirm("Retirar a confirmação do Pix de "+brl(l.valor)+" sem comprovante? O valor volta ao saldo em aberto.")) return;
      op(c, "lanc_retirar", {id:l.id}); }}, "Retirar confirmação"),
    editando && e(JanelaEditarPag,{c:c, l:l, fechar:function(){ setEditando(false); }}),   // janela azul no padrão da Lançar recebimento, com a venda da revendedora (Marcus, 24/11/2026)
    // Estornar voltou (Lucas, 23/11/2026): apaga o Pix lançado errado, com confirmação; Pix dividido sai com todas as partes
    !l.auto && e(BtL,{ic:"trash", tipo:"perigo", disabled:!c.edita, titulo:c.edita ? "Estornar este pagamento" : "Só financeiro e diretoria", onClick:function(){
      if(!window.confirm("Estornar este pagamento de "+brl(l.valor)+" ("+(nomeProprio(l.revendedora)||"sem nome")+", "+dbr(l.data)+")?")) return;
      if(l.arqId) apagarArquivo(l.arqId);
      op(c, "lanc_del", {id:l.id}); }}, "Estornar"),
    porPed && !l.auto && e(MarcaPedidos,{c:c, l:l, abrir:function(){ si[1](true); }}),   // para qual pedido foi o dinheiro (não confere o pagamento)
    si[0] && e(ModalIdent,{c:c, l:l, fechar:function(){ si[1](false); }}),
    null);
}

// ───────────── os Pix lançados de uma data (tabela de planilha: filtro e ordem no nome de cada coluna) ─────────────
// Pix que passou do total de uma data e foi cobrir a seguinte (as linhas "Crédito" automáticas): a divisão sai em cima do ÚLTIMO Pix da data de origem (o que atravessou o total).
// Só de exibição: nada muda no banco. Origem e destino calculam igual, então os dois lados mostram o mesmo Pix cortado em partes (Marcus, 21/11/2026)
// repartirPix e as linhas da negociação foram para domain/pf-negociacao.js (08/12/2026): a página externa do fornecedor usa a mesma conta
// ORIGEM (Lucas, 23/11/2026): só Automático (veio do Direcionar ou do próprio sistema) ou Manual
function origemDe(l){ return (l.origemPix || l.auto) ? "Automático" : "Manual"; }
function sitDe(l){ var rv = revDe(l); if(rv) return rv.txt; return l.retirado ? "Confirmação retirada" : conferidoDe(l) ? "Conferido"+(l.conferidoEm ? " "+dbr(l.conferidoEm) : "") : temComprovante(l) ? "Pago · aguardando conferência" : l.aguardaComp ? "Confirmado · sem comprovante" : "Falta o comprovante"; }
// Situação do detalhe da Conferência (08/12/2026, Marcus): só "Conferido" (verde) ou "Conferir" (amarelo, clicável). Usa a mesma operação lanc_conferido,
// sempre com conferido:true (clicar duas vezes não desfaz nem duplica); a data e quem conferiu seguem gravados pelo motor.
var CP_ATUAL = null, PF_ATUAL = null;   // cadastro (cp.benef) e pf da renderização em curso: o beneficiário do comprovante é reconhecido pelo cadastro único
var ETDIR_ATUAL = {};   // etapas do Direcionar da renderização em curso (20/12/2026): serve só para sinalizar divergência de valor ou conta no detalhe
function SitConf(p){
  var l = p.l, c = p.c, bn = benefDoLanc(l), av = avisosLanc(l, ETDIR_ATUAL, bn && bn.reconhecido && !bn.dono ? [{tipo:"beneficiario", txt:"Beneficiário do comprovante ("+bn.rec.benef.nome+") pertence a "+((bn.rec.benef.dono && bn.rec.benef.dono.nome) || "outro cadastro")}] : []);
  if(av.length){ var txtAv = av.map(function(a){ return a.txt; }).join(" · "), podeAv = !conferidoDe(l) && !l.auto && c.edita;
    return e("span",{role:podeAv ? "button" : undefined, tabIndex:podeAv ? 0 : undefined, className:"text-warning"+(podeAv ? " cursor-pointer underline-offset-2 hover:underline" : ""), title:txtAv+". Confira antes de confirmar; nada foi alterado.",
      onClick:podeAv ? function(ev){ ev.stopPropagation(); if(window.confirm("Divergência: "+txtAv+".\n\nConferir este pagamento mesmo assim?")) op(c, "lanc_conferido", {id:l.id, conferido:true}); } : undefined}, (conferidoDe(l) ? "Conferido" : "Conferir")+" · revisar"); }
  if(conferidoDe(l)) return e("span",{className:"text-success"}, "Conferido");
  if(l.auto || !c.edita) return e("span",{className:"text-warning"}, "Conferir");
  var conf = function(ev){ ev.stopPropagation(); if(conferidoDe(l)) return; op(c, "lanc_conferido", {id:l.id, conferido:true}); };
  return e("span",{role:"button", tabIndex:0, className:"cursor-pointer text-warning underline-offset-2 hover:underline", title:"Marcar este pagamento como conferido", onClick:conf, onKeyDown:function(ev){ if(ev.key==="Enter" || ev.key===" "){ ev.preventDefault(); conf(ev); } }}, "Conferir");   // span: o botão global tem 18 px e deixava a linha mais alta
}
// 08/12/2026 (Marcus): detalhe de pagamentos da Conferência com 3 regiões próprias (sem sticky por cima do corpo):
// thead e tfoot em bloco, só o tbody rola (15 linhas de 18 px, encaixe no limite da linha); cada linha é uma tabela fixa com as MESMAS
// larguras por coluna; scrollbar-gutter reserva o espaço da barra nas três regiões, então as colunas não se deslocam.
var CLS_GRUPO = "!h-[24px] !bg-[#1F3358] !text-[10px] !font-bold !text-white";   // linha do agrupador (Fornecedores, Prestadores... e os sócios)
var CLS_PAGS = "[&_table]:!flex [&_table]:flex-col [&_table]:w-full [&_thead]:block [&_tbody]:block [&_tfoot]:block [&_tr]:!table [&_tr]:w-full [&_tr]:table-fixed"
  +" [&_tbody]:max-h-[270px] [&_tbody]:overflow-y-auto [&_tbody]:snap-y [&_tbody]:snap-mandatory [&_tbody_tr]:snap-start [&_thead]:overflow-y-hidden [&_tfoot]:overflow-y-hidden [&_tbody]:[scrollbar-width:none]"
  +" [&_th]:!static [&_tfoot_td]:!static [&_table_tbody_td]:!h-auto [&_table_thead_th]:!h-auto [&_table_tfoot_td]:!h-auto [&_table_tr]:!h-[18px] [&_table_tr]:!max-h-[18px] [&_table_tr]:overflow-hidden [&_table_td]:!py-0 [&_table_th]:!py-0 [&_table_td]:!leading-none [&_td]:!text-[10px] [&_th]:!text-[10px] [&_td]:!whitespace-nowrap"
  +" [&_tr>*:nth-child(1)]:!w-[8%] [&_tr>*:nth-child(2)]:!w-[20%] [&_tr>*:nth-child(3)]:!w-[17%] [&_tr>*:nth-child(4)]:!w-[9%] [&_tr>*:nth-child(5)]:!w-[9%] [&_tr>*:nth-child(6)]:!w-[9%] [&_tr>*:nth-child(7)]:!w-[28%] [&_[data-sem-arrastar]]:!rounded-none [&_[data-sem-arrastar]]:!border-0 [&_td[colspan]]:!w-full [&_table_tbody_td]:!bg-[#1B2B45] [&_table_tfoot_td]:!bg-[#29456D] [&_table_tfoot_td]:!font-bold";
// negociação aberta (08/12/2026, Marcus): linha + pagamentos num contorno de 2 px #769ACB, com 4 px de folga antes e depois (borda da cor do fundo)
var CLS_ABERTA = "[&_tr[aria-expanded=true]>td]:!pt-[8px] [&_tr[aria-expanded=true]>td]:!border-x-transparent [&_tr[aria-expanded=true]>td]:![background:linear-gradient(#769ACB,#769ACB)_0_6px/100%_2px_no-repeat,linear-gradient(#1a2540,#1a2540)_0_0/100%_6px_no-repeat,linear-gradient(rgba(255,255,255,.3),rgba(255,255,255,.3))_100%_8px/1px_100%_no-repeat,#2a3f6b]"
  +" [&_tr[aria-expanded=true]>td]:!h-[32px] [&_tr[aria-expanded=true]>td]:!text-[14px] [&_tr[aria-expanded=true]>td]:!font-bold [&_tr[aria-expanded=true]>td]:!leading-none [&_tr[aria-expanded=true]>td]:!whitespace-nowrap [&_tr[aria-expanded=true]>td_*]:!text-[14px] [&_tr[aria-expanded=true]>td_*]:!font-bold"   // padrao-ok: linha da negociação aberta em 14 px negrito, layout aprovado pelo Marcus (08/12/2026)
  +" [&_tr[aria-expanded=true]>td:first-child]:![background:linear-gradient(#769ACB,#769ACB)_0_6px/2px_100%_no-repeat,linear-gradient(#769ACB,#769ACB)_0_6px/100%_2px_no-repeat,linear-gradient(#1a2540,#1a2540)_0_0/100%_6px_no-repeat,linear-gradient(rgba(255,255,255,.3),rgba(255,255,255,.3))_100%_8px/1px_100%_no-repeat,#2a3f6b] [&_tr[aria-expanded=true]>td:last-child]:![background:linear-gradient(#769ACB,#769ACB)_100%_6px/2px_100%_no-repeat,linear-gradient(#769ACB,#769ACB)_0_6px/100%_2px_no-repeat,linear-gradient(#1a2540,#1a2540)_0_0/100%_6px_no-repeat,#2a3f6b]"
  +" [&_tr[aria-expanded=true]+tr>td]:!p-0 [&_tr[aria-expanded=true]+tr>td]:!pb-[8px] [&_tr[aria-expanded=true]+tr>td]:!relative [&_tr[aria-expanded=true]+tr>td]:!border-x-transparent [&_tr[aria-expanded=true]+tr>td]:![background:linear-gradient(#1a2540,#1a2540)_0_100%/100%_6px_no-repeat,#1a2540] [&_tr[aria-expanded=true]+tr>td]:after:content-[''] [&_tr[aria-expanded=true]+tr>td]:after:absolute [&_tr[aria-expanded=true]+tr>td]:after:inset-x-0 [&_tr[aria-expanded=true]+tr>td]:after:top-0 [&_tr[aria-expanded=true]+tr>td]:after:bottom-[6px] [&_tr[aria-expanded=true]+tr>td]:after:border-x-2 [&_tr[aria-expanded=true]+tr>td]:after:border-b-2 [&_tr[aria-expanded=true]+tr>td]:after:border-t-2 [&_tr[aria-expanded=true]+tr>td]:after:border-[#769ACB] [&_tr[aria-expanded=true]+tr>td]:after:pointer-events-none";
// AUDITORIA DE CONTAS POR IA (08/12/2026, Marcus): SÓ VISUAL. Compara a Conta do Pix com o recebedor lido no comprovante
// (leituras já guardadas; nenhuma chamada nova à IA). Nunca grava: a conta do registro fica como está.
var LEIT = {}, LEIT_PEDIU = {};
var arqLeitura = function(l){ var m = String(l.arqData||"").match(/(ar_[a-z0-9]+\.[a-z0-9]+)/i); return m ? m[1] : (/^an_/.test(l.arqKey||"") ? l.arqKey : ""); };
function useLeituras(lancs){
  var t = useState(0)[1], falta = lancs.map(arqLeitura).filter(function(a, i, v){ return a && !LEIT_PEDIU[a] && v.indexOf(a)===i; }).join(",");
  useEffect(function(){ if(!falta) return; falta.split(",").forEach(function(a){ LEIT_PEDIU[a] = 1; });
    chamar("GET", "/comprovantes/leitura?arquivos="+falta).then(function(r){ var ls = r && r.leituras || {}; Object.keys(ls).forEach(function(a){ LEIT[a] = ls[a] && ls[a].leitura; }); t(function(n){ return n+1; }); }, function(){}); }, [falta, t]);
}
var PAL_FORA = {ltda:1, me:1, epp:1, eireli:1, sa:1, s:1, a:1, de:1, da:1, "do":1, das:1, dos:1, e:1, comercio:1};
var palavrasConta = function(t){ return String(t||"").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9 ]/g, " ").split(/\s+/).filter(function(w){ return w && !PAL_FORA[w]; }); };
var bateNome = function(x, y){ return !!(x.length && y.length && (x.every(function(w){ return y.indexOf(w)>=0; }) || y.every(function(w){ return x.indexOf(w)>=0; }))); };
var docLido = function(b){ return String(b && (b.doc_digitos || b.doc) || "").replace(/\D/g, ""); };
// nome escondido no comprovante (ex.: NI*I* J. L.): o nome inteiro vem de outra leitura com o mesmo CNPJ
var nomePorDoc = function(doc){ var n = ""; if(doc.length===14) Object.keys(LEIT).forEach(function(k){ var b = LEIT[k] && LEIT[k].beneficiario; if(b && b.nome && docLido(b)===doc && b.nome.indexOf("*")<0 && b.nome.length>n.length) n = b.nome; }); return n; };
var nomeLido = function(t){ return String(t||"").toLowerCase().replace(/\s+/g, " ").trim().split(" ").map(function(w, i){ return i && /^(de|da|do|das|dos|e)$/.test(w) ? w : w.charAt(0).toUpperCase()+w.slice(1); }).join(" "); };
// O beneficiário lido no comprovante é de quem o lançamento diz? Usa o cadastro único (reconhecerBeneficiario + destinoEhDoDono), sem lista própria.
// null = sem leitura ou beneficiário ainda não cadastrado (nada a afirmar). {reconhecido, dono, ok}: ok = é do dono, vigente, sem ambiguidade e com força suficiente.
function benefDoLanc(l){
  var arq = arqLeitura(l), r = arq ? LEIT[arq] : null; if(!CP_ATUAL || !r || r.legivel===false || !r.beneficiario) return null;
  var rec = reconhecerBeneficiario(listaBeneficiarios(CP_ATUAL), normalizar(r), {data:l.data}); if(!rec) return null;
  var f = PF_ATUAL && (PF_ATUAL.fornecedores||[]).find(function(x){ return x.id===l.fornId; }), conta = l.conta && l.conta!=="—" ? l.conta : "";
  var dono = destinoEhDoDono(rec.benef, {fornId:l.fornId, descricao:[f && f.nome, conta].filter(Boolean).join(" · ")});
  return {rec:rec, reconhecido:true, dono:dono, ok:dono && !rec.ambiguo && rec.vigente && rec.suficiente};
}
function auditaConta(l){
  var conta = l.conta && l.conta!=="—" && l.conta!=="Não identificado" ? l.conta : "", arq = arqLeitura(l), r = arq ? LEIT[arq] : null, b = r && r.legivel!==false && r.beneficiario;
  var cad = "Cadastro: "+(conta || "vazio");
  if(/^dinheiro$/i.test(String(l.conta||"").trim()) || /^dinheiro$/i.test(String(l.revendedora||"").trim())) return {tx:"Dinheiro", cls:"", tip:"Pagamento em dinheiro: sem comprovante de Pix"};
  if((!b || !b.nome) && conta && l.contaOk) return {tx:conta, cls:"", tip:cad+" · Conta confirmada por "+(l.contaOk.por||"direção")+" em "+dbr(l.contaOk.em)};
  if(!b || !b.nome) return {tx:"Não identificado", cls:"text-info", tip:cad+" · Comprovante: "+(!arq ? "ausente" : r===undefined ? "ainda não lido" : "leitura inconclusiva")};
  var doc = docLido(b), nome = nomePorDoc(doc) || b.nome, achou = nomeLido(b.nome)+(doc.length===14 ? " · CNPJ "+doc.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, "$1.$2.$3/$4-$5") : "");
  var x = palavrasConta(conta), bate = bateNome(x, palavrasConta(b.nome)) || bateNome(x, palavrasConta(nome));
  if(bate) return {tx:conta, cls:"", tip:cad+" · Comprovante: "+achou};
  var bn = benefDoLanc(l);   // 20/12/2026: beneficiário cadastrado do fornecedor (ex.: conta atual da Pontual) não é "conta divergente"
  if(bn && bn.ok) return {tx:conta || (bn.rec.benef.dono && bn.rec.benef.dono.nome) || nomeLido(nome), cls:"", tip:cad+" · Comprovante: "+achou+" · Beneficiário cadastrado de "+((bn.rec.benef.dono && bn.rec.benef.dono.nome) || "este fornecedor")};
  return {tx:nomeLido(nome), cls:"text-destructive", tip:cad+" · Comprovante: "+achou+(conta ? " (conta divergente)" : " (sugestão de preenchimento)")};
}
// AUDITORIA DE VALORES POR IA (08/12/2026, Marcus): SÓ VISUAL, só fornecedores. Compara o valor lançado com o valor lido no comprovante (leituras guardadas).
// Diverge (mais de R$ 0,01) = valor do comprovante em azul, com lançado, lido e diferença na dica. Sem leitura = valor lançado com "?". Nunca grava.
function auditaValor(pf, l){
  var f = (pf.fornecedores||[]).find(function(x){ return x.id===l.fornId; }); if(!f || f.tipo==="prestador" || /^Prestador/.test(f.cat||"")) return null;
  var arq = arqLeitura(l), r = arq ? LEIT[arq] : null, lido = r && r.legivel!==false && typeof r.valor==="number" ? r.valor : null;
  if(lido===null) return {pend:true, tip:"Valor lançado: "+brl(l.valor)+" · Comprovante: "+(!arq ? "ausente" : r===undefined ? "ainda não lido" : "leitura inconclusiva")};
  // um comprovante pode pagar mais de um lançamento (ex.: Pix de R$ 1.426,40 lançado como R$ 1.424,40 + diferença de R$ 2,00): compara a SOMA dos lançamentos do mesmo comprovante
  var irmaos = (pf.lancamentos||[]).filter(function(x){ return !x.retirado && !x.auto && arqLeitura(x)===arq; }), lanc = Math.round(irmaos.reduce(function(t, x){ return t+(Number(x.valor)||0); }, 0)*100)/100;
  var dif = Math.round((lido-lanc)*100)/100; if(Math.abs(dif)<=0.01) return null;
  // 22/12/2026 (Lucas, acerto 1294): pagamento dividido com o mesmo arquivo em dois Pix. O comprovante é do Pix que tem o valor dele: nada de descontar o outro (R$ 217,37 aparecia como R$ 178,04)
  var doPag = l.lf && l.lf.pid && irmaos.length>1 && irmaos.every(function(x){ return x.lf && x.lf.pid===l.lf.pid; }) ? irmaos.filter(function(x){ return Math.abs(Number(x.valor)-lido)<=0.01; }) : [];
  if(doPag.length===1) return doPag[0].id===l.id ? null : {pend:true, tip:"Valor lançado: "+brl(l.valor)+" · O comprovante é do outro Pix deste pagamento ("+brl(lido)+")"};
  var mostra = Math.round((l.valor+dif)*100)/100;   // o valor desta linha que fecharia com o comprovante
  return {div:true, lido:mostra, tip:"Valor lançado: "+brl(l.valor)+(irmaos.length>1 ? " (comprovante de "+irmaos.length+" lançamentos, soma "+brl(lanc)+")" : "")+" · Valor no comprovante: "+brl(lido)+" · Diferença: "+brl(Math.abs(dif))+(dif<0 ? " a menos" : " a mais")};
}
// ───────────── link externo da negociação (Marcus, 08/12/2026; piloto Pontual): o fornecedor confirma ou informa divergência em /n/<código> ─────────────
// A resposta aparece na Situação do pagamento; nada muda sozinho (valor, confirmação interna). Servidor: src/server/negociacao-externa.js
var FX = {links:[], resp:{}}, fxOuv = [];
function fxCarregar(){ return chamar("GET", "/negociacao-externa").then(function(r){ FX = {links:r.links||[], resp:r.resp||{}}; fxOuv.slice().forEach(function(f){ f(); }); }, function(){}); }
function useFx(){ var forca = useState(0)[1]; useEffect(function(){ var f = function(){ forca(function(n){ return n+1; }); }; fxOuv.push(f); return function(){ fxOuv = fxOuv.filter(function(x){ return x!==f; }); }; }, [forca]); useAoAbrirEVoltar(fxCarregar, [], 60000); return FX; }   // ao abrir e ao voltar para a aba, no máximo 1 vez por minuto
function fxLinkDe(chave){ return FX.links.filter(function(x){ return x.chave===chave && !x.revogado && Date.parse(x.expira)>Date.now(); })[0] || null; }   // vale 72 horas (o servidor confere)
function SitFx(p){ var r = respAtual(FX.resp[p.chave], p.id); if(!r) return null; var cf = confDe(r, p.fp), tp = (r.tipos||[]).map(function(t){ return TIPOS_DIV[t] || t; });
  var quando = " em "+dbr(String(r.ts).slice(0, 10)), out = [];
  if(cf) out.push(e("span",{key:"c", className:"ml-1 "+(cf==="ok" ? "text-success" : "text-warning"), title:(cf==="ok" ? "Fornecedor confirmou o recebimento" : "Valor ou comprovante mudou depois da confirmação do fornecedor")+quando}, cf==="ok" ? "· Fornecedor confirmou" : "· Fornecedor: confirmar de novo"));
  if(tp.length) out.push(e("span",{key:"d", className:"ml-1 text-warning", title:"Divergência marcada pelo fornecedor"+quando}, "· Fornecedor: "+tp.join(" e ").toLowerCase()));
  return out.length ? e("span",{className:"inline-flex items-center"}, out) : null; }
function BotaoFx(p){ var tem = !!fxLinkDe(p.chave);
  return e("button",{type:"button", title:tem ? "Link do fornecedor ativo" : "Compartilhar com o fornecedor", "aria-label":"Compartilhar com o fornecedor", onClick:function(ev){ ev.stopPropagation(); p.abrir(); }, className:"ml-1 inline-flex items-center align-middle "+(tem ? "text-success" : "text-white hover:text-primary")}, e(Ph,{n:"share-fat", s:11})); }
function ModalFx(p){
  var c = p.c, sOc = useState(false), ocupado = sOc[0], setOc = sOc[1]; useFx();
  var lk = fxLinkDe(p.chave), url = lk ? window.location.origin+"/n/"+lk.codigo : "", resp = FX.resp[p.chave], nResp = resp ? Object.keys(resp.pags||{}).length : 0;
  var faz = function(corpo, msg){ setOc(true); chamar("POST", "/negociacao-externa", corpo).then(fxCarregar).then(function(){ setOc(false); aviso(c, msg); }, function(x){ setOc(false); aviso(c, (x && x.message) || "Não consegui.", "alerta"); }); };
  return e(Modal,{t:"Link do fornecedor", fechar:p.fechar, sub:p.nome},
    lk && e("div",{className:"flex gap-2"}, e("input",{readOnly:true, value:url, "aria-label":"Link do fornecedor", className:INPUT+" h-8! min-w-0 flex-1 text-[13px]!", onFocus:function(ev){ ev.target.select(); }}),
      e(Bt,{ic:"copy", onClick:function(){ copiar(url).then(function(){ aviso(c, "Link copiado."); }); }}, "Copiar"),
      e(Bt,{ic:"arrow-square-out", onClick:function(){ window.open(url, "_blank", "noopener"); }}, "Abrir")),
    lk && e("div",{className:"text-[13px]"}, "Válido até "+new Date(lk.expira).toLocaleString("pt-BR", {day:"2-digit", month:"2-digit", hour:"2-digit", minute:"2-digit"})),
    e("div",{className:"text-[13px]"}, nResp ? nResp+(nResp>1 ? " pagamentos com resposta do fornecedor" : " pagamento com resposta do fornecedor") : "Sem resposta do fornecedor"),
    e("div",{className:"flex justify-end gap-2"},
      lk ? e(Bt,{tipo:"perigo", ic:"link-break", disabled:ocupado, onClick:function(){ if(window.confirm("Desativar este link? Ele para de abrir na hora. As respostas recebidas continuam guardadas.")) faz({acao:"revogar", codigo:lk.codigo}, "Link desativado."); }}, "Desativar link")
        : null,
      e(Bt,{tipo:"forte", ic:"link", disabled:ocupado, onClick:function(){ if(!lk || window.confirm("Gerar um link novo? O link atual para de abrir na hora. As respostas recebidas continuam guardadas.")) faz({acao:"criar", chave:p.chave}, "Link criado."); }}, lk ? "Gerar novo link" : "Gerar link"),
      e(Bt,{onClick:p.fechar}, "Fechar")));
}
function ListaPagamentos(p){
  // 08/12/2026 (Marcus): p.cds = vários ciclos do mesmo fornecedor numa tabela só, com a coluna Ciclo (p.rotulo(cd)); p.cd = um ciclo, como antes
  var c = p.c, pf = c.pf, cds = p.cds || [p.cd], multi = !!p.cds, linhas = []; CP_ATUAL = (c.s && c.s.cp) || null; PF_ATUAL = pf;
  useLeituras(p.enxuto ? cds.reduce(function(t, cd){ return t.concat(cd.lancs||[]); }, []) : []);   // auditoria de contas (só no detalhe da Conferência)
  cds.forEach(function(cd){ var ini = linhas.length;
  var base = function(l){ return {l:l, data:dbr(l.data), rev:nomeProprio(l.revendedora)||"—", conta:l.conta||"—", chave:l.chavePix||"—", por:nomeProprio(p.enxuto ? (l.pagoPor || l.revendedora) : l.pagoPor) || "---", origem:origemDe(l),   // enxuto (08/12/2026): Pago por = a revendedora do acerto
    sit:sitDe(l), comp:l.arqKey || l.arqId || l.arqNome || l.aguardaComp ? "com" : "sem"}; };
  // "nome · R$ 1.000,00 · 1/2": o Pix inteiro junto do nome e a parte no fim; a coluna Valor traz só o que fecha esta data
  var nomeParte = function(l, k, n){ return (nomeProprio(l.revendedora)||"—")+(n>=2 ? " — "+brl(l.valor)+" ("+k+"/"+n+")" : ""); };   // 20/12/2026 (Marcus): "Nome — valor original (1/2)"; a coluna Valor mostra a fatia desta janela
  linhasPixCiclo(pf, cd, ((c.s && c.s.dp) || {}).pix).forEach(function(x){ linhas.push(Object.assign({id:x.id}, base(x.l), {valor:x.valor}, x.n ? {rev:nomeParte(x.l, x.k, x.n)} : {}, x.parte ? {parte:true} : {}, x.uniLancs ? {uniLancs:x.uniLancs} : {}, {fxChave:cd.chave, fxId:x.id, fxFp:fpLinha(x), et:p.etDir ? etapaLinha(x, p.etDir) : 0})); });   // mesma conta da página externa (domain/pf-negociacao.js)
  // desconto da Maquininha Banho: abatido direto na conta, entra como uma linha da lista
  if(cd.mq>0.005) linhas.push({id:"mq", l:null, data:"Desc.", rev:"Maquininha Banho · "+cd.mqRef, conta:"Abatido direto na conta", chave:"—", por:"---", origem:"Automático", valor:cd.mq, sit:"—", comp:"—",
    acao:e(BtL,{ic:"sliders", titulo:"Ajustar na aba Maquininha Banho", onClick:function(){ c.d({type:"ABA", aba:"pfmaq"}); }}, "Ajustar")});
  // o que passou de uma data para outra, o saldo, o ajuste e o pago a mais viram LINHAS da tabela (não entram no Total dos Pix); o Pix que passou de uma data para outra já tem a sua linha própria (Marcus, 21/11/2026)
  var info = function(id, rev, valor, acao){ linhas.push({id:"i-"+id, l:null, info:true, data:"—", rev:rev, conta:"—", chave:"—", por:"---", origem:"Automático", valor:valor, sit:"—", comp:"—", acao:acao || null}); };
  // 08/12/2026 (Marcus): sem as linhas "Falta pagar nesta data" e "Saldo passou para" no detalhe; o saldo fica só na coluna Falta da negociação
  cd.saldoVeio.forEach(function(x){ info("sv"+x.chave, "Saldo transferido de "+dm(x.chave), x.valor); });
  if(cd.ajuste>0.005 && !p.enxuto) info("aj", "Diferença enviada a mais · somada à dívida"+(cd.descSaiu.length ? " · descontada em "+cd.descSaiu.map(function(x){ return dm(x.chave); }).join(", ") : ""), cd.ajuste, e(BtL,{ic:"plus-circle", titulo:"Ver o ajuste nas Negociações", onClick:function(){ c.d({type:"ABA", aba:"pfneg"}); }}, "Ver ajuste"));
  // Conferência (enxuto, 08/12/2026, direção): o pago a mais não vira linha; fica como crédito verde na coluna Falta da negociação
  if(!p.enxuto) cd.descVeio.forEach(function(x){ info("dv"+x.chave, "Desconto · enviado a mais em "+dm(x.chave), -x.valor); });
  if(cd.excPix>0.005 && !p.enxuto) info("exc", "Pago a mais", cd.excPix);
  if(multi) for(var i = ini; i<linhas.length; i++){ linhas[i].id = cd.chave+"#"+linhas[i].id; linhas[i].ciclo = p.rotulo ? p.rotulo(cd) : dbr(cd.limite); }
  });
  var aguard = cds.reduce(function(t, cd){ return t+(cd.aguardando>0 ? cd.aguardando : 0); }, 0);
  var cols = (multi ? [{k:"ciclo", t:"Ciclo"}] : []).concat([{k:"data", t:"Data"}, {k:"rev", t:"Revendedora", cor:function(l){ var rv = l.l && revDe(l.l); return rv && rv.vermelho ? "text-destructive font-semibold" : ""; }}, {k:"conta", t:"Conta", render:p.enxuto ? function(v, l){ if(!l.l || l.l.auto) return v; var a = auditaConta(l.l); return e("span",{className:a.cls, title:a.tip}, a.tx); } : undefined}, {k:"chave", t:"Chave Pix"}, {k:"por", t:"Pago por"}, {k:"origem", t:"Origem"},
    {k:"comp", t:"Comprovante", render:function(v, l){ return l.l ? comprovanteEl(c, l.l) : "—"; }},
    {k:"sit", t:"Situação", render:p.enxuto ? function(v, l){ return l.l ? e("span",{className:"inline-flex items-center"}, e(SitConf,{c:c, l:l.l}), l.fxChave && e(SitFx,{chave:l.fxChave, id:l.fxId, fp:l.fxFp})) : "—"; } : undefined, cor:function(l){ var rv = l.l && revDe(l.l); return !l.l ? "" : rv && rv.vermelho ? "text-destructive font-semibold" : (conferidoDe(l.l) ? "text-success" : "text-warning"); }},
    {k:"valor", t:"Valor", fmt:brl, render:p.enxuto ? function(v, l){ var av = l.l && !l.l.auto && !l.parte ? auditaValor(pf, l.l) : null; if(!av) return brl(v);
        return av.div ? e("span",{className:"text-info", title:av.tip}, brl(av.lido)) : brl(v); } : undefined,
      cor:function(l){ var fora = l.l && !pixVale(l.l); return Number(l.valor)<0 || fora ? "text-destructive"+(fora ? " line-through" : "") : "text-success"; }},   // 08/12/2026 (Marcus): valor do comprovante (IA) em azul só quando diverge; 09/12/2026 (Lucas): o retirado aparece riscado
    {k:"acoes", t:"", render:function(v, l){ return l.parte ? null : l.l ? e(AcoesLanc,{c:c, l:l.l}) : (l.acao || null); }}]);   // a parte "2/2" não tem Editar: edita-se o Pix na linha "1/2"
  var rodape0 = function(ls){ return (multi ? ["Total", ""] : ["Total"]).concat([String(new Set(ls.filter(function(x){ return x.l && !x.l.auto; }).map(function(x){ return x.l.id; })).size)+" Pix", "", "", "", "", "", aguard>0 ? aguard+" a conferir" : "", brl(ls.filter(function(x){ return !x.info && !(x.l && !pixVale(x.l)); }).reduce(function(t, x){ return t+Number(x.valor||0); }, 0)), ""]); };   // retirado (duplicidade ou confirmação retirada) aparece na lista, mas fica fora do total
  // enxuto (08/12/2026, detalhe da Conferência): sem Chave Pix e sem a coluna de ações; linha separando os registros. Só visual: as ações seguem no código.
  // 10/12/2026 (Marcus): Data, Revendedora, Conta, Direcionado, Conferência, Confirmados, Situação. Cada pagamento tem o valor só na coluna da etapa; com comprovante, o valor sublinhado abre o arquivo
  var colEt = function(et, k, t){ return {k:k, t:t, corFundo:FUNDO_ET[et], cor:function(l){ return l.l && l.et===et ? (!pixVale(l.l) ? "text-destructive line-through" : Number(l.valor)<0 ? "text-destructive" : COR_ET[et]) : ""; },
    render:function(v, l){ if(!l.l || l.et!==et) return "";
      var av = !l.l.auto && !l.parte ? auditaValor(pf, l.l) : null, tx = brl(av && av.div ? av.lido : l.valor), abrir = abrirCompDe(c, l.l);   // valor lido no comprovante (IA) só quando diverge, com a explicação na dica
      var el = abrir ? e("span",{role:"button", className:"cursor-pointer underline underline-offset-2", title:av && (av.div || /outro Pix/.test(av.tip)) ? av.tip : "Abrir o comprovante", onClick:function(ev){ ev.stopPropagation(); abrir(); }}, tx) : e("span",{title:av && av.div ? av.tip : undefined}, tx);
      return av && av.div ? e("span",{className:"text-info"}, el) : el; }}; };
  var sitEtapa = {k:"sit", t:"Situação", render:function(v, l){
    if(!l.l) return e("span",null, (l.id==="mq" || /#mq$/.test(l.id) ? "Abatido " : "")+brl(l.valor));   // abatimento ou saldo: não é pagamento, fica fora das três etapas
    return e("span",{className:"inline-flex items-center justify-center gap-2"},
      l.et===3 && !conferidoDe(l.l) ? e("span",{className:"text-success"}, "Confirmado") : e(SitConf,{c:c, l:l.l}),
      l.fxChave && e(SitFx,{chave:l.fxChave, id:l.fxId, fp:l.fxFp}),
      !l.l.auto && !abrirCompDe(c, l.l) ? comprovanteEl(c, l.l) : null); }};
  var porCol = function(k){ return cols.filter(function(x){ return x.k===k; })[0]; };
  var colsV = p.enxuto ? (multi ? [porCol("ciclo")] : []).concat([porCol("data"), porCol("rev"), porCol("conta"), colEt(1, "vDir", "Direcionado"), colEt(2, "vConf", "Conferência"), colEt(3, "vOk", "Confirmados"), sitEtapa]) : cols;
  var rodape = !p.enxuto ? rodape0 : function(ls){
    var sm = function(et){ return brl(ls.reduce(function(t, x){ return t+(x.l && x.et===et && pixVale(x.l) ? Number(x.valor)||0 : 0); }, 0)); };
    var n = new Set(ls.filter(function(x){ return x.l && !x.l.auto && pixVale(x.l); }).map(function(x){ return x.l.id; })).size, ag = ls.filter(function(x){ return x.l && !x.l.auto && x.et<3 && pixVale(x.l); }).length;
    return (multi ? ["Total", ""] : ["Total"]).concat([n+" Pix", "", sm(1), sm(2), sm(3), ag ? ag+" a conferir" : ""]); };   // detalhe da Conferência: o retirado (duplicidade ou confirmação retirada) sai da lista e fica só no histórico (08/12/2026)
  var tab = e(TabelaPlanilha,{cols:colsV, linhas:linhas, chave:"id", grade:true, semMao:true, centro:true, semContagem:true, semLimpar:true, semFiltro:!!p.enxuto, totalRodape:rodape, vazio:multi ? "Nenhum pagamento lançado." : "Nenhum pagamento lançado nesta data."});
  // 09/12/2026 (Lucas): o retirado APARECE também no detalhe da Conferência, riscado e fora do total (vale sobre o corte de 08/12)
  return p.enxuto ? e("div",{className:CLS_PAGS}, tab) : tab;
}

// ───────────── todos os Pix do mês numa tabela só (Lucas, 02/12/2026: "filtrar tudo sem precisar ir em cada conta"; ex.: filtrar R$ 650,00 em todos os fornecedores) ─────────────
// Um Pix por linha, com o fornecedor e a data de pagamento; o filtro da coluna Valor (ou de qualquer outra) acha o Pix sem abrir cada data. Clicar abre a data embaixo.
// 02/12/2026 (Lucas: "pesquisar por todos os pix sem ir em cada fornecedor"): com p.todos, entram os Pix de TODOS os meses, direto da lista de lançamentos, com a coluna Mês
function tipoForn(f){ return f.tipoNeg || (ehRepresentante(f) ? "Representante" : f.tipo==="prestador" ? "Prestador" : "—"); }
function linhasTodosMeses(pf){
  var forn = {}, out = []; pf.fornecedores.forEach(function(f){ forn[f.id] = f; });
  pf.lancamentos.forEach(function(l){ if(l.auto) return; var fid = parseInt(String(l.chave||"").split("|")[0], 10), fx = forn[fid]; if(!fx) return;
    var j = janelaPorChave(pf, l.chave), jsMes = j ? janelasDoForn(pf, fid).filter(function(z){ return z.mes===j.mes; }) : [];
    out.push({id:l.chave, tipo:tipoForn(fx), forn:j ? nomeJanela(fx.nome, jsMes, j) : fx.nome, pag:j ? dbr(j.limite) : "—", mes:j ? j.mes : String(l.data||"").slice(0, 7), l:l}); });
  return out;
}
function ListaTodosPix(p){
  var c = p.c, linhas = [];
  var junta = function(x, l){ linhas.push({id:"x"+l.id, l:l, chaveData:x.id, mesData:x.mes||"", mes:x.mes ? mesLabel(x.mes+"-01") : "", tipo:x.tipo, forn:x.forn, pag:x.pag, data:dbr(l.data), rev:nomeProprio(l.revendedora)||"—", conta:l.conta||"—", chave:l.chavePix||"—", por:nomeProprio(l.pagoPor)||"---", origem:origemDe(l), sit:sitDe(l), valor:Number(l.valor)||0}); };
  if(p.todos) linhasTodosMeses(c.pf).forEach(function(x){ junta(x, x.l); });
  else p.linhasData.forEach(function(x){ filtrarLancamentos(x.cd.lancs, {}).lista.forEach(function(l){ if(l.auto) return;   // só Pix lançado (as linhas automáticas de crédito/saldo ficam na data)
    junta(x, l); }); });
  linhas.sort(function(a, b){ return String(b.l.data||"").localeCompare(String(a.l.data||"")) || b.l.id-a.l.id; });   // mais novos em cima
  var cols = (p.todos ? [{k:"mes", t:"Mês"}] : []).concat([{k:"data", t:"Data"}, {k:"tipo", t:"Tipo"}, {k:"forn", t:"Fornecedor"}, {k:"pag", t:"Pagamento"}, {k:"rev", t:"Revendedora", cor:function(l){ var rv = revDe(l.l); return rv && rv.vermelho ? "text-destructive font-semibold" : ""; }}, {k:"conta", t:"Conta"}, {k:"chave", t:"Chave Pix"}, {k:"por", t:"Pago por"}, {k:"origem", t:"Origem"},
    {k:"comp", t:"Comprovante", render:function(v, l){ return comprovanteEl(c, l.l); }},
    {k:"sit", t:"Situação", cor:function(l){ var rv = revDe(l.l); return rv && rv.vermelho ? "text-destructive font-semibold" : (conferidoDe(l.l) ? "text-success" : "text-warning"); }},
    {k:"valor", t:"Valor", fmt:brl, cor:function(l){ return l.valor<0 || !pixVale(l.l) ? "text-destructive"+(!pixVale(l.l) ? " line-through" : "") : "text-success"; }},
    {k:"acoes", t:"", render:function(v, l){ return e(AcoesLanc,{c:c, l:l.l}); }}]);
  var rodape = function(ls){ return (p.todos ? [""] : []).concat(["Total", "", "", "", String(ls.length)+" Pix", "", "", "", "", "", "", brl(ls.reduce(function(t, x){ return t+(!pixVale(x.l) ? 0 : x.valor); }, 0)), ""]); };
  return e(TabelaPlanilha,{cols:cols, linhas:linhas, chave:"id", grade:true, semMao:true, centro:true, semContagem:true, semLimpar:true, totalRodape:rodape, vazio:p.todos ? "Nenhum Pix lançado." : "Nenhum Pix lançado neste mês.", aoClicar:p.aoClicar, linhaCls:p.linhaCls});
}

// ───────────── avisos da data: saldo que passou para outra data, que veio de outra, pago a mais, desconto da maquininha ─────────────
function dm(chave){ var l = String(chave||"").split("|")[1]||""; return l.slice(8,10)+"/"+l.slice(5,7); }
function avisosDe(cd){
  var a = [];
  if(cd.saldoDst) a.push("Falta "+brl(cd.aberto));
  cd.passou.forEach(function(x){ a.push(brl(x.valor)+" passou para "+dm(x.chave)); });
  cd.saldoSaiu.forEach(function(x){ a.push("Saldo de "+brl(x.valor)+" passou para "+dm(x.chave)); });
  cd.saldoVeio.forEach(function(x){ a.push("Saldo de "+brl(x.valor)+" transferido de "+dm(x.chave)); });
  cd.veio.forEach(function(x){ a.push(brl(x.valor)+" veio de "+dm(x.chave)); });
  if(cd.ajuste>0.005) a.push("Diferença enviada a mais: "+brl(cd.ajuste)+" · somada à dívida"+(cd.descSaiu.length ? " · descontada em "+cd.descSaiu.map(function(x){ return dm(x.chave); }).join(", ") : ""));
  cd.descVeio.forEach(function(x){ a.push("Desc. de "+brl(x.valor)+" · enviado a mais em "+dm(x.chave)); });
  if(cd.excPix>0.005) a.push("Pago a mais: "+brl(cd.excPix));
  if(cd.mq>0.005) a.push("Desc. da maquininha "+brl(cd.mq)+" ("+cd.mqRef+")"+(cd.excesso>0.005 ? " · sobra "+brl(cd.excesso) : ""));
  return a;
}

// ───────────── janela: Lançar pagamento ─────────────
function ModalLancar(p){
  var c = p.c, sCh = useState(p.chave || ""), chave = sCh[0], escolher = !!p.escolher;   // escolher = janela completa (Marcus, 20/11/2026): o financeiro escolhe o fornecedor e em QUAL data o Pix entra
  var j = chave ? janelaPorChave(c.pf, chave) : null, f = chave ? c.pf.fornecedores.find(function(x){ return x.id===parseInt(chave.split("|")[0]); }) : null;
  var aberto = j ? Math.max(0, j.total-pagoJanela(c.pf, chave)) : 0;
  var st = useState({data:hojeIso(), rev:"", valor:aberto>0.005 ? aberto.toFixed(2) : "", conta:"", chavePix:"", pagoPor:"", arq:null, adiar:"manter"}), v = st[0], setV = st[1];
  var datasDe = function(fid){ return janelasDoForn(c.pf, fid).slice().sort(function(x, y){ return x.limite.localeCompare(y.limite); }); };
  var escolheData = function(k){ var jj = k ? janelaPorChave(c.pf, k) : null, ab = jj ? Math.max(0, jj.total-pagoJanela(c.pf, k)) : 0; sCh[1](k); setV(Object.assign({}, v, {valor:ab>0.005 ? ab.toFixed(2) : "", adiar:"manter"})); };
  var escolheForn = function(fid){ var ds = datasDe(fid), alvo = ds.find(function(x){ return pagoJanela(c.pf, x.chave)<x.total-0.005; }) || ds[ds.length-1]; escolheData(alvo ? alvo.chave : ""); };
  var porPed = !!f && porPedidoAtivo(c.pf, f.id), sAl = useState([]), alocs = sAl[0];   // "Este pagamento se refere a:" (só fornecedor com a opção ligada)
  var set = function(k, x){ var n = Object.assign({}, v); n[k] = x; setV(n); };
  // pago a mais: de novembro/2026 em diante a dívida da data sobe sozinha ("Diferença enviada a mais"); antes disso fica só o aviso
  var vNum = parseFloat(v.valor), excV = vNum>aberto+0.005 ? Math.round((vNum-aberto)*100)/100 : 0, ajusta = excV && ajustaExcesso(c.pf, chave);
  var avisoValor = !excV ? null
    : e("div",{className:"rounded-lg px-3 py-2 text-center text-[13px] "+(ajusta ? "bg-[#3B82F6]/15 ring-1 ring-[#3B82F6]/50" : "bg-destructive/15 ring-1 ring-destructive/50")},
        ajusta ? e("div",null, "Diferença enviada a mais: ", e("b",null, brl(excV)), ". A dívida desta data sobe de "+brl(j ? j.total : 0)+" para ", e("b",null, brl((j ? j.total : 0)+excV)), ".")
          : e("div",null, "Passou do total em ", e("b",null, brl(excV)), ". Fica só o aviso na linha."));
  // pagou menos do que falta: manter o saldo em aberto nesta data ou passar a diferença para a 1ª data do mês seguinte
  var difMenos = vNum>0.005 && aberto-vNum>0.005 ? Math.round((aberto-vNum)*100)/100 : 0, dst = difMenos && j && j.limite<hojeIso() ? destinoSaldo(c.pf, chave) : null;   // só depois de vencida
  var escolhaSaldo = !dst ? null
    : e("div",{className:"flex flex-col items-center gap-1.5 rounded-lg bg-black/25 px-3 py-2 text-center text-[13px]"},
        e("div",null, "Falta ", e("b",{style:{color:COR.red}}, brl(difMenos)), " nesta data"),
        e(Segmentado,{opcoes:[["manter","Manter em aberto"], ["adiar","Passar para "+dbr(dst.limite)]], atual:v.adiar, onMudar:function(x){ set("adiar", x); }}));
  var salvar = function(){
    var valor = parseFloat(v.valor);
    if(!valor || valor<=0) return aviso(c, "Informe o valor pago.", "alerta");
    if(!v.data) return aviso(c, "Informe a data do pagamento.", "alerta");
    if(!chave) return aviso(c, "Escolha o fornecedor e a data em que o Pix entra.", "alerta");
    var rev = v.rev.trim(); if(!rev) return aviso(c, "Informe o nome da revendedora (ou de quem pagou).", "alerta");
    var arq = v.arq, base = {chave:chave, data:v.data, revendedora:rev, valor:valor, conta:v.conta.trim(), chavePix:v.chavePix.trim(), pagoPor:v.pagoPor.trim(), forcar:true, adiar:!!dst && v.adiar==="adiar"};
    if(porPed && alocs.length){ var cfA = lerAlocs(c.pf, f.id, valor, paraAcao(alocs), null); if(cfA.erro) return aviso(c, cfA.erro, "alerta"); base.alocs = cfA.alocs; }   // um registro só; a divisão vai junto
    var gravar = function(arqId){
      op(c, "lanc_add", Object.assign({}, base, arq ? {arqNome:arq.name, arqTipo:arq.type, arqData:hojeIso()} : {}));
      // guarda o id do arquivo no lançamento recém-criado
      if(arqId) mut(c, function(pf){ var ls = pf.lancamentos.filter(function(l){ return l.chave===chave && !l.arqId && l.arqNome===arq.name; }); if(ls.length) ls[ls.length-1].arqId = arqId; return "Pagamento lançado — "+brl(valor)+" para "+rev+" · comprovante anexado"; });
      p.fechar(chave);
    };
    if(!arq) return gravar("");
    // o comprovante vai para o SERVIDOR (todo mundo abre, em qualquer computador); só foto ou PDF (Marcus, 16/11/2026)
    lerAnexo(arq).then(function(a){ return enviarAnexo("pf", a); }).then(function(sv){ base.arqKey = sv.key; gravar(""); }, function(err){ aviso(c, ((err && err.message) ? err.message+" " : "")+"O pagamento será lançado sem anexo.", "alerta"); arq = null; gravar(""); });
  };
  return e(Modal,{t:"Lançar pagamento", fechar:function(){ p.fechar(null); },
    sub:chave ? e("span",null, (f ? f.nome : "")+" · pagamento de ", e("b",null, dbr(chave.split("|")[1])), " · falta ", e("b",{style:{color:COR.red}}, brl(aberto)), " de "+brl(j ? j.total : 0)) : e("span",null, "Escolha o fornecedor e a data em que o Pix entra")},
    escolher && e("div",{className:"grid grid-cols-1 gap-3 sm:grid-cols-2"},
      e(Campo,{rot:"Fornecedor"}, e(Sel,{value:f ? String(f.id) : "", label:"Fornecedor", className:"w-full", onChange:function(x){ if(x) escolheForn(parseInt(x)); }}, e("option",{value:""}, "Escolha o fornecedor"), c.pf.fornecedores.map(function(x){ return e("option",{key:x.id, value:String(x.id)}, x.nome); }))),
      e(Campo,{rot:"Entra no pagamento de"}, e(Sel,{value:chave, label:"Entra no pagamento de", className:"w-full", onChange:escolheData}, e("option",{value:""}, f ? "Escolha a data" : "Escolha o fornecedor antes"), f ? datasDe(f.id).map(function(x){ var fl = Math.max(0, x.total-pagoJanela(c.pf, x.chave)); return e("option",{key:x.chave, value:x.chave}, dbr(x.limite)+" · "+(fl>0.005 ? "falta "+brl(fl) : "quitado")); }) : null))),
    e("div",{className:"grid grid-cols-1 gap-3 sm:grid-cols-2"},
      e(Campo,{rot:"Data"}, e(Txt,{type:"date", value:v.data, label:"Data", onChange:function(x){ set("data", x); }})),
      e(Campo,{rot:"Nome da revendedora"}, e(Txt,{value:v.rev, label:"Nome da revendedora", ph:"Ex.: Ana Paula de Lima", onChange:function(x){ set("rev", x); }})),
      e(Campo,{rot:"Valor (R$)"}, e(Dinheiro,{out:"ponto", value:v.valor, label:"Valor", onChange:function(x){ set("valor", x); }})),
      e(Campo,{rot:"Conta"}, e(Txt,{value:v.conta, label:"Conta", ph:"Ex.: Pix - Bradesco Prime", onChange:function(x){ set("conta", x); }})),
      e(Campo,{rot:"Chave Pix enviada"}, e(Txt,{value:v.chavePix, label:"Chave Pix enviada", ph:"Chave que recebeu o Pix", onChange:function(x){ set("chavePix", x); }})),
      escolher && e(Campo,{rot:"Pago por (de onde saiu)"}, e(Txt,{value:v.pagoPor, label:"Pago por", ph:"Ex.: Marcus PF, Lucas, revendedora", onChange:function(x){ set("pagoPor", x); }}))),
    e(Campo,{rot:"Comprovante de pagamento"},
      e("div",{className:"flex flex-wrap items-center gap-3 rounded-lg bg-black/25 px-3 py-2"},
        e("label",{className:"inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-muted/50 px-3 py-1.5 text-[13px] font-bold hover:bg-white/15"}, e(Ph,{n:"paperclip", s:14}), "Selecionar arquivo",
          e("input",{type:"file", accept:"image/*,application/pdf", className:"hidden", onChange:function(ev){ set("arq", ev.target.files && ev.target.files[0] ? ev.target.files[0] : null); }})),
        e("span",{className:"text-[13px] "+(v.arq ? "" : "text-muted-foreground")}, v.arq ? v.arq.name : "Nenhum arquivo selecionado"))),
    porPed && e(IdentPedidos,{c:c, fid:f.id, valor:v.valor, alocs:alocs, setAlocs:sAl[1], lancId:null}),
    avisoValor,
    escolhaSaldo,
    e("div",{className:"flex justify-end gap-2 pt-1"}, e(Bt,{onClick:function(){ p.fechar(null); }}, "Cancelar"), e(Bt,{tipo:"forte", ic:"check", onClick:salvar}, "Lançar pagamento")));
}

// ───────────── janela: Enviar acerto ao fornecedor ─────────────
function ModalAcerto(p){
  var c = p.c, pf = c.pf, chave = p.chave, parte = chave.split("|"), f = pf.fornecedores.find(function(x){ return x.id===parseInt(parte[0]); }), j = janelaPorChave(pf, chave);
  var cd = cartoesLancamento(pf, j ? j.mes : mesAtual()).grupos.reduce(function(a, g){ return a || g.cards.find(function(k){ return k.chave===chave; }); }, null);
  var ms = useState(""), msg = ms[0], setMsg = ms[1];
  var total = j ? j.total : 0, pago = Math.min(pagoJanela(pf, chave), total), falta = total-pago, ls = cd ? cd.lancs : [], comComp = ls.filter(function(l){ return l.arqId || l.arqKey || l.arqData; }).length;
  var lk = useLinkConferencia(pf, chave), link = lk.link;
  // "Conteúdo do relatório" (19/11/2026): só para fornecedor com a opção ligada; "Fechamento completo" continua o padrão e igual a hoje
  var porPed = !!f && porPedidoAtivo(pf, f.id), sCt = useState("completo"), sIds = useState([]);
  var escopo = porPed && e(EscopoRelatorio,{c:c, fid:f.id, fnome:f.nome, chave:chave, conteudo:sCt[0], setConteudo:sCt[1], ids:sIds[0], setIds:sIds[1]});
  if(porPed && sCt[0]!=="completo") return e(Modal,{t:"Enviar acerto ao fornecedor", fechar:p.fechar, sub:e("span",null, f.nome+" · relatório por pedido")}, escopo, e("div",{className:"flex justify-end"}, e(Bt,{onClick:p.fechar}, "Fechar")));
  // Ver e Baixar usam a MESMA página do link público (18/11/2026): o que se vê aqui é o que o fornecedor vê
  var abrir = function(){ if(!link) return aviso(c, "O link ainda está sendo gerado. Tente de novo.", "alerta"); window.open(link, "_blank", "noopener"); };
  var baixar = function(){
    if(!link) return aviso(c, "O link ainda está sendo gerado. Tente de novo.", "alerta");
    fetch(link).then(function(r){ if(!r.ok) throw new Error(); return r.text(); }).then(function(h){ var u = URL.createObjectURL(new Blob([h],{type:"text/html"})), a = document.createElement("a"); a.href = u; a.download = nomeArquivoExtrato(pf, chave); document.body.appendChild(a); a.click(); a.remove(); setTimeout(function(){ URL.revokeObjectURL(u); }, 1500); },
      function(){ aviso(c, "Não consegui baixar a página do acerto. Tente de novo.", "alerta"); });
  };
  return e(Modal,{t:"Enviar acerto ao fornecedor", fechar:p.fechar,
    sub:e("span",null, (f ? f.nome : "")+" · acerto de ", e("b",null, dbr(parte[1])), " — "+ls.length+" Pix, "+comComp+" com comprovante · ", falta>0.005 ? e("b",{style:{color:COR.red}}, brl(falta)+" ainda em aberto") : e("b",{style:{color:COR.green}}, "quitado"))},
    escopo,
    falta>0.005 && e("div",{className:"flex items-start gap-2 rounded-xl border border-[#3B82F6]/50 bg-[#3B82F6]/10 px-4 py-2.5 text-[13px] font-medium"}, e(Ph,{n:"warning", s:18}), "Este acerto ainda não está quitado — o fornecedor verá os Pix já enviados e o saldo em aberto."),
    e(Campo,{rot:"Link de conferência (somente leitura)"},
      e("div",{className:"flex gap-2"}, e("input",{readOnly:true, value:link || (lk.erro ? "Não consegui gerar o link: "+lk.erro : "Gerando o link…"), "aria-label":"Link de conferência", className:INPUT+" h-8! min-w-0 flex-1 text-[13px]!", onFocus:function(ev){ ev.target.select(); }}),
        e(Bt,{ic:"copy", onClick:function(){ copiar(link).then(function(){ aviso(c, "Link copiado"); }); }}, "Copiar"))),
    e("div",{className:"flex flex-wrap gap-2"},
      e(Bt,{ic:"eye", onClick:abrir}, "Ver como o fornecedor vê"), e(Bt,{ic:"download-simple", onClick:baixar}, "Baixar HTML"),
      e(Bt,{ic:"chat-circle-dots", onClick:function(){ setMsg(msgWhatsApp(pf, chave, link)); }}, "Gerar mensagem"),
      msg && e(Bt,{tipo:"ok", ic:"copy", onClick:function(){ copiar(msg).then(function(){ aviso(c, "Mensagem copiada"); }); }}, "Copiar mensagem")),
    msg && e("textarea",{rows:10, value:msg, "aria-label":"Mensagem de WhatsApp", className:INPUT+" h-auto! py-2 text-[13px]", onChange:function(ev){ setMsg(ev.target.value); }}),
    e("p",{className:"text-[11px] text-muted-foreground"}, "A página mostra só o fechamento desta data — total do período, cada Pix e os comprovantes. Não dá acesso a nenhuma outra informação do sistema."),
    e("div",{className:"flex justify-end"}, e(Bt,{onClick:p.fechar}, "Fechar")));
}


// ───────────── a tela ─────────────
// VISÃO DO "VER" (Lucas, 02/12/2026: opção C): a tela volta na última visão usada enquanto o sistema está aberto (troca de tela e volta). Fica na memória da página: a trava do padrão não deixa gravar no navegador; recarregar volta para "Por data de pagamento".
var VER_ULTIMO = "data";
function verSalvo(){ return VER_ULTIMO; }
var COMP_TENTADOS = {};   // id do Pix → já tentou subir o comprovante nesta sessão
function AbaPfLanc(){
  var c = usePf(), mm = useMesLanc(), mes = mm[0], setMes = mm[1];
  // PIX DAS REPRESENTANTES (Marcus, 10/12/2026): a tela lê o pf já com os confirmados delas usados nas contas (sem gravar); o que não tem conta fica em visR.soltos.
  // Quem GRAVA (efeitos abaixo, janelas de lançar e editar) continua no c.pf.
  var visR = visaoRep(c.pf, {dp:(c.s.dp && c.s.dp.pix) || [], destinos:(c.s.cp && c.s.cp.destinos) || [], lancFin:c.s.lancFin || []}), pf = visR.pf, cV = pf===c.pf ? c : Object.assign({}, c, {pf:pf});
  var sSq = useState("todos"), fSit = sSq[0], setFSit = sSq[1];   // filtro de situação ao lado do Período (Marcus, 08/12/2026): Todos, Quitados (inclui pago a mais) e Não quitados
  // Empresa | Sócios (Marcus, 08/12/2026): a visão Sócios lê o Financeiro familiar e só aparece para quem abre o Financeiro familiar (ACESSO_FF)
  var sVi = useState("empresa"), veFam = ACESSO_FF.indexOf(c.s.usuario)>=0 && !!(c.s.ff && c.s.ff.personas), visao = veFam ? sVi[0] : "empresa", setVisao = sVi[1];
  var botaoComp = function(key, nome){ return e("a",{href:"#", role:"button", title:nome || "Comprovante", onClick:function(ev){ ev.preventDefault(); ev.stopPropagation(); if(/^\/api\/|^data:/.test(String(key))) abrirVisor({url:key, nome:nome || "Comprovante"}); else abrirVisorAnexo(key); }, className:BTN_COMP}, e(Ph,{n:"paperclip", s:10}), "Comprovante"); };
  var abrirComp = function(key, nome){ if(/^\/api\/|^data:/.test(String(key))) abrirVisor({url:key, nome:nome || "Comprovante"}); else abrirVisorAnexo(key); };   // visão CNPJ (09/12/2026): o valor do pagamento abre o comprovante
  // ids do Direcionar (pedido#divisão) já ligados a um lançamento da Empresa (origemPix) ou do Financeiro familiar (origemDirecionar); lançamento retirado não conta como ligação
  var vincDir = {}; ((pf && pf.lancamentos) || []).forEach(function(l){ if(!l || l.retirado) return; if(l.origemPix) vincDir[l.origemPix] = 1; if(l.lf && l.lf.internoId!=null) vincDir["LF"+l.lf.internoId+"|"+l.lf.li+"."+l.lf.k] = 1; else if(l.lf && l.lf.pid) vincDir["pid:"+l.lf.pid] = 1; });
  ["dividas", "pix", "repasses"].forEach(function(k){ ((c.s.ff && c.s.ff[k]) || []).forEach(function(x){ if(x && x.origemDirecionar && !x.removido) vincDir[x.origemDirecionar] = 1; }); });
  var ctxDir = {vinc:vincDir, dp:(c.s.dp && c.s.dp.pix) || [], destinos:(c.s.cp && c.s.cp.destinos) || [], lancFin:c.s.lancFin || [], meios:(c.s.lp && c.s.lp.meios) || [], contas:(c.s.saldosContas && c.s.saldosContas.contas) || [], mq:(c.pf && c.pf.mqPassadas) || []};   // Direcionar: pedidos, destinos e conferência (só leitura)
  ctxDir.repDe = function(nome){ return repDe(pf, ctxDir.destinos, nome); };
  // ETAPAS (10/12/2026, Marcus): Pago = só confirmados. Falta = A pagar − desconto da maquininha − confirmados. Direcionado e em conferência não abatem.
  var etDir = etapasDirecionar(ctxDir); ETDIR_ATUAL = etDir; var pixDp = (c.s.dp && c.s.dp.pix) || [], porCiclo = {};
  var valCiclo = function(cd){ return porCiclo[cd.chave] || (porCiclo[cd.chave] = etapasDoCiclo(pf, cd, pixDp, etDir, true)); };   // 20/12/2026: Pix direcionado a esta janela que ainda não virou lançamento aparece em Direcionado ou Conferência (nunca em Confirmado; o saldo não muda)
  var credDe = function(cd){ var ds = (cd.descSaiu||[]).reduce(function(t, x){ return t+x.valor; }, 0), aj = Math.max(0, (cd.ajuste||0)-ds); return {aj:aj}; };
  var faltaDe = function(cd){ return Math.round((cd.total-credDe(cd).aj-cd.mq-valCiclo(cd).vOk)*100)/100; };   // negativo = crédito (confirmado a mais)
  var vis = "aberto";   // 08/12/2026 (Marcus): sempre uma linha por negociação; o filtro Visualização saiu
  var sFa = useState(null), fAberto = sFa[0], setFAberto = sFa[1];   // fornecedor com mais de uma negociação aberto: mostra as negociações como linhas (08/12/2026)
  var sTopo = useState(false), topoAberto = sTopo[0], setTopoAberto = sTopo[1];
  var ssel = useState(""), sel = ssel[0], setSel = ssel[1], sVer = useState(verSalvo), ver = "data";   // Referência saiu do topo (08/12/2026): sempre por data de pagamento
  var mudaVer = function(v){ VER_ULTIMO = v; sVer[1](v); };
  var sl = useState(null), modalLanc = sl[0], setModalLanc = sl[1], ss = useState(null), modalAcerto = ss[0], setModalAcerto = ss[1];
  var cart = cartoesLancamento(pf, mes), meses = mesesComLanc(pf, mes);
  var sEsc = useState(false), esc = sEsc[0];
  var sFx = useState(null), modalFx = sFx[0], setModalFx = sFx[1]; useFx();   // link do fornecedor (08/12/2026)
  var lancar = function(k){ sEsc[1](false); setModalLanc(k); };
  var lancarFaixa = function(k){ sEsc[1](true); setModalLanc(k || "novo"); };   // janela completa: escolhe fornecedor e data
  var fecharLanc = function(k){ setModalLanc(null); if(k){ setSel(k); var jj = janelaPorChave(pf, k); if(jj && jj.mes!==mes) setMes(jj.mes); } };   // depois de lançar, a data abre embaixo com os Pix
  var enviar = function(k){ setModalAcerto(k); };   // o link é pedido ao servidor dentro da janela (18/11/2026)
  // comprovantes antigos guardados SÓ neste navegador sobem para o servidor (18/11/2026), um por vez, uma vez por sessão: o link do fornecedor passa a mostrá-los
  useEffect(function(){
    if(!c.edita) return;
    var fila = c.pf.lancamentos.filter(function(l){ return l.arqId && !l.arqKey && !COMP_TENTADOS[l.id]; }); if(!fila.length) return;
    var feitos = [], p = Promise.resolve();
    fila.forEach(function(l){ COMP_TENTADOS[l.id] = true; p = p.then(function(){
      return obterArquivo(l.arqId).then(function(blob){
        if(!blob) return null;
        var arq = new File([blob], l.arqNome || "comprovante", {type:blob.type || l.arqTipo || ""});
        return lerAnexo(arq).then(function(a){ return enviarAnexo("pf", a); }).then(function(sv){ feitos.push({id:l.id, arqKey:sv.key}); });
      }).catch(function(){ return null; });
    }); });
    p.then(function(){ if(feitos.length) op(c, "lanc_comp_srv", {itens:feitos}); });
  }, [c.pf.lancamentos.length]);   // eslint-disable-line react-hooks/exhaustive-deps
  // comprovante que a funcionária anexou no ATENDIMENTO INTERNO (s.lancFin) passa sozinho para o Pix igual daqui (Marcus, 20/11/2026): mesma revendedora, mesmo valor, data até 3 dias; só liga quando o par é único (regra da Contas a receber)
  useEffect(function(){
    if(!c.edita) return;
    var tits = c.pf.lancamentos.filter(function(l){ return !l.arqKey && !l.arqId && !l.arqNome && !l.auto && !COMP_TENTADOS["a"+l.id]; }).map(function(l){ return {id:l.id, rev:l.revendedora, valor:Number(l.valor), d:l.data, forma:"pix"}; });
    if(!tits.length || !(c.s.lancFin || []).length) return;
    var mapa = comprovantesDosRecebidos(tits, c.s.lancFin).mapa, ids = Object.keys(mapa); if(!ids.length) return;
    var p = Promise.resolve();
    ids.forEach(function(id){ COMP_TENTADOS["a"+id] = true; p = p.then(function(){
      var m = mapa[id], tipo = mimeDoArquivo(m.url) || "image/jpeg";   // data URL ou link /api/arquivo/... (30/11/2026)
      return fetch(m.url).then(function(rs){ return rs.blob(); }).then(function(blob){ var arq = new File([blob], m.nome || "comprovante", {type:tipo});
        return lerAnexo(arq).then(function(a){ return enviarAnexo("pf", a); }).then(function(sv){ op(c, "lanc_comp", {id:Number(id), arqNome:arq.name, arqTipo:tipo, arqKey:sv.key}); }); }).catch(function(){ return null; });
    }); });
  }, [c.pf.lancamentos.length, (c.s.lancFin || []).length]);   // eslint-disable-line react-hooks/exhaustive-deps

  // uma linha por data de pagamento de cada fornecedor, as em aberto primeiro
  var linhas = [], ciclos = [];
  // 08/12/2026 (Marcus): o Período traz o mês e os vencidos de meses anteriores que ainda têm saldo em aberto
  var vistos = new Set(), gruposV = []; cart.grupos.forEach(function(g){ g.cards.forEach(function(cd){ vistos.add(cd.chave); }); gruposV.push(g); });
  for(var pmi = 0; pmi<36; pmi++){ var pmk = mesMais("2026-01", pmi); if(pmk>=mes) break; cartoesLancamento(pf, pmk).grupos.forEach(function(g){ var cs = g.cards.filter(function(cd){ return faltaDe(cd)>0.005 && !vistos.has(cd.chave); }); cs.forEach(function(cd){ vistos.add(cd.chave); }); if(cs.length) gruposV.push(Object.assign({}, g, {cards:cs})); }); }
  // PAGO A MAIS NA ÚLTIMA COLUNA (direção, 08/12/2026): sem linha extra; o crédito = o que passou do total e ainda não foi descontado em outra data (nunca em dobro).
  // A pagar sem esse crédito, Pago = só confirmados (10/12/2026); Falta < 0 = crédito (verde), 0 = R$ 0,00, > 0 = falta (vermelho)
  var daCasa = pedidoDaCasa(c.s.pr), ehCasa = function(g, cd){ return dataDaCasa(daCasa, ((cd.j && cd.j.itens) || []).map(function(i){ return i.pd; }), pf.pedidos.filter(function(p){ return p.fornId===g.f.id; })); };   // grupo "Produção Casa" (10/12/2026): decide por data de pagamento, pelo pedido que a Produção enviou
  gruposV.forEach(function(g){ g.cards.forEach(function(cd){ var cr = credDe(cd), v = valCiclo(cd), falta = faltaDe(cd); ciclos.push({id:cd.chave, g:g, cd:cd, tipo:ehCasa(g, cd) ? "Produção Casa" : g.f.tipoNeg || (ehRepresentante(g.f) ? "Representante" : g.f.tipo==="prestador" ? "Prestador" : "—"),   /* Representante separado do Prestador (Lucas, 02/12/2026) */forn:nomeJanela(g.f.nome, g.js, cd.j), pag:dbr(cd.limite), fecha:dbr(cd.fim),   // fornecedor com o período junto, igual ao Resumo e ao Direcionar (Marcus, 21/11/2026)
    sit:falta<=0.005 ? "Quitado" : cd.dias<0 ? "Vencido" : "Aberto", vDir:v.vDir, vConf:v.vConf, vOk:v.vOk, mq:cd.mq, total:cd.total-cr.aj, pago:v.vOk, falta:falta,
    and:Math.round(cd.pct)+"%", pix:cd.lancs.length, aviso:avisosDe(cd).join(" · ") || "—"}); }); });
  // cada fornecedor fica JUNTO (Pontual: 1 a 10, 11 a 20, 21 ao fim, sempre em ordem de data); quem tem saldo em aberto vem primeiro (Marcus, 20/11/2026)
  var ORDEM_TIPO = ["Banho", "Bruto", "Material gráfico", "Sistema", "Tintas", "Prestador", "Produção Casa", "Representante"], rk = function(t){ var i = ORDEM_TIPO.indexOf(t); return i<0 ? 99 : i; };   // por tipo: banho, bruto e os outros em seguida (Marcus, 20/11/2026)
  if(fSit!=="todos") ciclos = ciclos.filter(function(x){ return (x.sit==="Quitado")===(fSit==="quit"); });   // situação que a tela já mostra; o rodapé soma só o que ficou
  var pri = function(x){ return x.g.f.id===pf.mqFornId ? 0 : 1; };   // Pontual abre o bloco Fornecedores; Getnet e Cielo vêm logo abaixo dela e depois Ellos e os outros (Marcus, 10/12/2026)
  ciclos.sort(function(a, b){ return pri(a)-pri(b) || rk(a.tipo)-rk(b.tipo) ||String(a.g.f.nome).localeCompare(String(b.g.f.nome)) || String(a.cd.limite).localeCompare(String(b.cd.limite)); });
  // 08/12/2026 (Marcus): UMA linha por fornecedor (id oficial) com os ciclos somados e o último fechamento; os ciclos e os avisos abrem no detalhe
  var BLOCOS = {"Prestador":["2", "Prestadores"], "Produção Casa":["3", "Produção Casa"], "Representante":["4", "Representantes"]};
  ciclos.forEach(function(x){ var fid = String(x.g.f.id), casa = x.tipo==="Produção Casa", b = BLOCOS[x.tipo] || ["1", "Fornecedores"], l = linhas.filter(function(y){ return y.fid===fid && y.casa===casa; })[0];   // mesma pessoa com outra atividade = uma linha em cada grupo
    if(!l){ l = {id:linhas.some(function(y){ return y.id===fid; }) ? fid+(casa ? "+casa" : "+outro") : fid, fid:fid, casa:casa, g:x.g, tipo:x.tipo, grp:b[0]+"|"+b[1], bloco:b[1], forn:x.g.f.nome,cs:[], fimIso:"", total:0, pago:0, falta:0, vDir:0, vConf:0, vOk:0, mq:0, nConf:0}; linhas.push(l); }
    l.cs.push(x); l.total += x.total; l.pago += x.pago; l.falta += x.falta; l.vDir += x.vDir; l.vConf += x.vConf; l.vOk += x.vOk; l.mq += x.mq; l.nConf += x.cd.aguardando>0 ? x.cd.aguardando : 0;
    if(String(x.cd.fim)>l.fimIso) l.fimIso = String(x.cd.fim); });
  linhas.forEach(function(l){ l.fecha = dbr(l.fimIso); l.cd = {aguardando:l.nConf};
    l.sit = l.cs.some(function(x){ return x.sit==="Vencido"; }) ? "Vencido" : l.cs.some(function(x){ return x.sit==="Aberto"; }) ? "Aberto" : "Quitado"; });
  // 08/12/2026 (Marcus): 1º clique no fornecedor com várias negociações mostra as negociações como linhas; 2º clique (na negociação) abre os Pix
  var linhasVis = []; linhas.forEach(function(l){ var ab = vis==="aberto" && l.cs.length>1; if(!ab) linhasVis.push(l); if(l.cs.length>1 && (ab || fAberto===l.id)) l.cs.forEach(function(x, xi){ linhasVis.push({id:l.id+"#"+x.cd.chave, filho:true, solto:vis==="aberto", ultimo:xi===l.cs.length-1, g:l.g, tipo:l.tipo, grp:l.grp, bloco:l.bloco, forn:(vis==="aberto" ? "" : "↳ ")+x.forn, fecha:x.fecha, sit:x.sit, cd:x.cd, vDir:x.vDir, vConf:x.vConf, vOk:x.vOk, mq:x.mq, total:x.total, pago:x.pago, falta:x.falta, cs:[x]}); }); });
  // MAQUININHAS DA PONTUAL (Marcus, 10/12/2026): uma linha para a Getnet e uma para a Cielo, logo abaixo dos períodos da Pontual. Não são dívida: A pagar, Pago e Falta ficam "—".
  // O dinheiro das passadas já abate os períodos pelo fechamento mensal (Negociações); somar em Pago contaria o mesmo pagamento duas vezes.
  var fMq = pf.fornecedores.filter(function(f){ return f.id===pf.mqFornId; })[0];
  var linhasMq = !fMq || fSit!=="todos" ? [] : maquininhasPontual(ctxDir, mes).map(function(q){ return {id:"mqv|"+q.id, maq:q, g:{f:fMq}, tipo:"Maquininha", grp:"1|Fornecedores", bloco:"Fornecedores", forn:fMq.nome+" · "+(q.meioId==="MGETNET" ? "Getnet" : "Cielo"), fecha:"—", sit:"Só recebe", cs:[], cd:{aguardando:0}, vDir:q.vDir, vConf:q.vConf, vOk:q.vOk, mq:0, total:"—", pago:"—", falta:"—"}; });
  if(linhasMq.length){ var depois = -1, inicio = -1; linhasVis.forEach(function(x, i){ if(x.grp!=="1|Fornecedores") return; if(inicio<0) inicio = i; if(x.g.f.id===fMq.id) depois = i; }); var pos = depois>=0 ? depois+1 : Math.max(0, inicio); linhasVis.splice.apply(linhasVis, [pos, 0].concat(linhasMq)); }   // sem período da Pontual na tela, abrem o bloco
  // PIX DE REPRESENTANTE SEM CONTA (Marcus, 10/12/2026): aparece e acumula no nome dela, por etapa, até o mês escolhido. Não é dívida nem comissão: A pagar e Falta ficam "—"; Pago = só confirmados
  var soltos = {}; (fSit!=="todos" ? [] : visR.soltos).forEach(function(x){ if(x.data.slice(0,7)>mes) return;
    var g = soltos[x.chave] || (soltos[x.chave] = {id:"rsv|"+x.chave, fid:String(x.fornId==null ? x.chave : x.fornId), nome:x.nome, v:[0, 0, 0, 0], pags:[]});
    g.v[x.et] += x.valor; g.pags.push({id:x.key, data:x.data, origem:x.revendedora, conta:x.conta, via:"pix", valor:x.valor, compKey:x.comp, compNome:"Comprovante", et:x.et, sit:"—"}); });
  Object.keys(soltos).map(function(k){ return soltos[k]; }).sort(function(a, b){ return String(a.nome).localeCompare(String(b.nome)); }).forEach(function(g){
    var dela = -1; linhasVis.forEach(function(x, i){ if(x.grp==="4|Representantes" && String(x.g.f.id)===g.fid) dela = i; });
    var lin = {id:g.id, maq:{pags:g.pags}, g:{f:{id:g.fid, nome:g.nome}}, tipo:"Representante", grp:"4|Representantes", bloco:"Representantes", forn:g.nome+(dela>=0 ? " · sem conta" : ""), fecha:"—", sit:"Sem conta", cs:[], cd:{aguardando:0},
      vDir:Math.round(g.v[1]*100)/100, vConf:Math.round(g.v[2]*100)/100, vOk:Math.round(g.v[3]*100)/100, mq:0, total:"—", pago:Math.round(g.v[3]*100)/100, falta:"—"};
    var pos = dela>=0 ? dela+1 : linhasVis.length;
    if(dela<0) for(var i = 0; i<linhasVis.length; i++){ var x = linhasVis[i]; if(x.grp==="4|Representantes" && !x.filho && String(x.g.f.nome).localeCompare(String(g.nome))>0){ pos = i; break; } }
    linhasVis.splice(pos, 0, lin); });
  var abertas = ciclos.filter(function(x){ return x.cd.aberto>0.005; }).length;
  var dinheiro = function(v){ return typeof v==="number" ? brl(v) : v; }, num = function(v){ return typeof v==="number" ? v : 0; };
  var corSit = function(l){ return l.sit==="Vencido" ? "text-destructive" : ""; };   // Aberto e Quitado na mesma cor; só Vencido em vermelho
  var colEtapa = function(et, k, t){ return {k:k, t:t, w:"9%", fmt:brl, corFundo:FUNDO_ET[et], cor:function(l){ return Number(l[k])>0 ? COR_ET[et] : ""; }}; };   // cor da etapa quando diferente de zero (10/12/2026)
  var cols = [{k:"tipo", t:"Tipo", w:"8%"}, {k:"forn", t:"Fornecedor", w:"20%", render:function(v, l){ var ch = l.cs.length===1 && fxLiberado(l.g.f) ? l.cs[0].cd.chave : ""; return ch ? e("span",{className:"inline-flex items-center"}, v, e(BotaoFx,{chave:ch, abrir:function(){ setModalFx({chave:ch, nome:l.cs[0].forn+" · vencimento "+dbr(l.cs[0].cd.limite)}); }})) : v; }}, {k:"fecha", t:"Vencimento", w:"9%"}, {k:"sit", t:"Situação", w:"8%", cor:corSit},   // larguras fixas: o detalhe usa as mesmas divisões (08/12/2026)
    colEtapa(1, "vDir", "Direcionado"), colEtapa(2, "vConf", "Conferência"), colEtapa(3, "vOk", "Confirmados"),
    {k:"total", t:"A pagar", w:"10%", fmt:dinheiro}, {k:"pago", t:"Pago", w:"9%", fmt:dinheiro, cor:function(l){ return l.pago>0 ? "text-success" : ""; }},
    {k:"falta", t:"Falta", w:"9%", corFundo:FUNDO_FALTA, fmt:function(v){ return typeof v!=="number" ? v : brl(Math.abs(v)<0.005 ? 0 : Math.abs(v)); }, render:function(v, l){ if(typeof v!=="number") return v; var tx = brl(Math.abs(v)<0.005 ? 0 : Math.abs(v)); return l.mq>0.005 ? e("span",{title:"Já abatido na maquininha: "+brl(l.mq)}, tx) : tx; }, cor:function(l){ return l.falta>0.005 ? "text-destructive" : l.falta<-0.005 ? "text-success" : ""; }}];   // Avisos saiu da lista: fica no detalhe de cada ciclo (08/12/2026)
  var soma = function(ls, k){ return ls.reduce(function(t, x){ return t+num(x[k]); }, 0); };
  var rodape = function(ls){ ls = ls.filter(function(x){ return !x.filho || x.solto; }); return ["Total", "", String(ls.reduce(function(t, x){ return t+x.cs.length; }, 0))+" datas", "", brl(soma(ls, "vDir")), brl(soma(ls, "vConf")), brl(soma(ls, "vOk")), brl(soma(ls, "total")), brl(soma(ls, "pago")), brl(ls.reduce(function(t, x){ return t+Math.max(0, num(x.falta)); }, 0))]; };   // rodapé: só o que falta pagar (crédito não abate a falta de outro fornecedor)
  // quatro blocos: Fornecedores (Banho, Bruto, Material gráfico, Sistema, Tintas e outros), Prestadores, Produção Casa (10/12/2026) e Representantes; título grande, sem valores (08/12/2026, Marcus)
  var linhaTipo = function(v, ls){ var f = soma(ls, "falta"); v = String(v).split("|").slice(1).join("|"); return {span:cols.length, rotulo:e("span",{className:"text-[12px] font-bold uppercase tracking-[.06em]"}, v), resto:[]}; };   // padrao-ok: título do grupo em caixa alta e 14 px com os totais na mesma linha (Marcus, 08/12/2026)
  // detalhe do fornecedor (08/12/2026, Marcus): UMA faixa de botões e UMA tabela com os Pix de todos os ciclos (coluna Ciclo); saldo, ajuste e maquininha seguem como linhas da tabela
  var detalheForn = function(l){
    if(l.maq) return e("div",{className:"w-0 min-w-full overflow-x-auto bg-[#0f1729]", "data-sem-arrastar":"", onClick:function(ev){ ev.stopPropagation(); }}, e(PagamentosSocio,{pags:l.maq.pags, unidade:"pagamentos", cls:CLS_PAGS, abrirComp:abrirComp}));   // mesma subtabela dos períodos
    if(l.cs.length>1) return null; var cds = l.cs.map(function(x){ return x.cd; }), aberto = cds.filter(function(cd){ return cd.aberto>0.005; })[0] || cds[cds.length-1], multi = cds.length>1;
    var rot = function(cd){ var x = l.cs.filter(function(y){ return y.cd===cd; })[0]; var t = x ? String(x.forn).replace(l.g.f.nome, "").trim() : ""; return t || dbr(cd.limite); };
    return e("div",{className:"w-0 min-w-full overflow-x-auto bg-[#0f1729]", "data-sem-arrastar":"", onClick:function(ev){ ev.stopPropagation(); }},   // sem a faixa Pix/Acerto/Ciclo (08/12/2026): o "+ Lançar pagamento" fica na barra do bloco
      // 09/12/2026 (Lucas): "Enviar acerto ao fornecedor" volta no detalhe (tinha saído em 08/12 com a faixa); um botão por data quando o fornecedor tem mais de uma
      e(BarraTabela,null, e(CelulaBarra,{rotulo:"Acerto"}, e("div",{className:"flex flex-wrap justify-center gap-1"}, cds.map(function(cd){ return e(BotaoMini,{key:cd.chave, title:"Mensagem, link e extrato do acerto desta data para o fornecedor", onClick:function(){ enviar(cd.chave); }}, "Enviar acerto ao fornecedor"+(multi ? " · "+rot(cd) : "")); })))),
      e(ListaPagamentos,multi ? {cds:cds, rotulo:rot, c:cV, enxuto:true, etDir:etDir} : {cd:cds[0], c:cV, enxuto:true, etDir:etDir}),
      null); };   // 08/12/2026 (Marcus): só a tabela de pagamentos; o bloco "Pedidos deste acerto" saiu do detalhe (os vínculos seguem salvos)
  // bloco de cima = filtro PRÓPRIO (não mexe no "Pagamentos do mês"): abre com o mês atual e os 6 seguintes; a coluna Mês deixa marcar os outros (Marcus, 20/11/2026)
  var mAtual = mesAtual(), linhasResumo = [], padraoMeses = new Set();
  for(var mi = 0; mi<24; mi++){ var mk = mesMais("2026-01", mi), ct = mk===mes ? cart : cartoesLancamento(pf, mk), ab = 0, rot = mesLabel(mk+"-01")+(mk===mAtual ? " · mês atual" : "");
    var pgOk = 0, ftOk = 0; ct.grupos.forEach(function(g){ g.cards.forEach(function(x){ var f = faltaDe(x); pgOk += valCiclo(x).vOk; if(f>0.005){ ftOk += f; ab++; } }); });
    var dist = (Number(mk.slice(0,4))-Number(mAtual.slice(0,4)))*12 + Number(mk.slice(5))-Number(mAtual.slice(5));
    linhasResumo.push({id:mk, ano:mk.slice(0,4), mes:rot, total:ct.total, pago:pgOk, falta:ftOk, abertas:ab}); if(dist>=0 && dist<=6) padraoMeses.add(rot); }
  var filtroTopo = {mes:padraoMeses};
  var colsResumo = [{k:"mes", t:"Mês"}, {k:"total", t:"A pagar no mês", fmt:brl}, {k:"pago", t:"Pago", fmt:brl, cor:function(){ return "text-success"; }}, {k:"falta", t:"Falta", fmt:brl, cor:function(l){ return l.falta>0.005 ? "text-destructive" : "text-success"; }}, {k:"abertas", t:"Datas em aberto"}];
  var rodapeAno = function(ls){ return ["Total", brl(ls.reduce(function(t, x){ return t+x.total; }, 0)), brl(ls.reduce(function(t, x){ return t+x.pago; }, 0)), brl(ls.reduce(function(t, x){ return t+x.falta; }, 0)), String(ls.reduce(function(t, x){ return t+x.abertas; }, 0))]; };
  // a data escolhida na tabela
  var cdSel = null, gSel = null; gruposV.forEach(function(g){ g.cards.forEach(function(cd){ if(cd.chave===sel){ cdSel = cd; gSel = g; } }); });
  var pedidos = cdSel && porPedidoAtivo(pf, parseInt(cdSel.chave.split("|")[0]));
  var BARRA = "flex flex-wrap items-center justify-between gap-2 border-x-[4px] border-y border-[#5b74ad] bg-[#1b2a4a] px-2 py-0.5";
  // 08/12/2026 (Marcus): o Pix da data abre LOGO EMBAIXO da linha clicada (detalhe da TabelaPlanilha), não num bloco lá embaixo
  var achaCd = function(k){ var r = null; gruposV.forEach(function(g){ g.cards.forEach(function(cd){ if(cd.chave===k) r = cd; }); }); return r; };
  var detalheData = function(cd){ var pd = porPedidoAtivo(pf, parseInt(cd.chave.split("|")[0]));
    return e("div",{className:"w-0 min-w-full overflow-x-auto bg-[#0f1729] p-1", "data-sem-arrastar":"", onClick:function(ev){ ev.stopPropagation(); }},
      e(BarraTabela,null,
        c.edita && e(CelulaBarra,{rotulo:"Pix"}, e(BotaoMini,{principal:true, title:"Lançar um Pix nesta data de pagamento", onClick:function(){ lancar(cd.chave); }}, "+ Lançar pagamento")),
        e(CelulaBarra,{rotulo:"Acerto"}, e(BotaoMini,{onClick:function(){ enviar(cd.chave); }}, cd.aberto<=0.005 ? "Enviar acerto ao fornecedor" : "Link do fornecedor")),
        e(CelulaBarra,{rotulo:"Ciclo"}, e(BotaoMini,{title:"Configurar o ciclo deste fornecedor", onClick:function(){ c.d({type:"ABA", aba:"pfforn"}); }}, "Ciclo do fornecedor"))),
      e(ListaPagamentos,{cd:cd, c:cV}),
      pd && e("div",{className:"p-2"}, e(BlocoPedidos,{c:c, chave:cd.chave}))); };
  return e("div",{className:PADRAO_BLOCOS+" -mx-4 -mb-4 -mt-4 md:-mx-6 md:-mb-6 md:-mt-6 flex flex-col gap-0 [&_section]:!rounded-none [&_section]:!border-x-[4px] [&_section]:!border-y-0 [&>*_section]:!mt-px [&>*_section]:!shadow-[0_-1px_0_0_#fff] [&>section]:!mt-px [&>section]:!shadow-[0_-1px_0_0_#fff] [&>*:first-child_section]:!mt-0 [&>*:first-child_section]:!shadow-none"},
    e("div",{title:"Pix (sem NF) do mês, por fornecedor e data de acerto: o que se deve, o que já foi pago e o que falta."},
      e(BlocoPainel,{titulo:"Resumo de pagamentos", compacto:true, cls:COMPACTA,   // 08/12/2026 (Marcus): o bloco de cima recolhe e abre no botão do canto
          acao:e(BotaoMini,{title:topoAberto ? "Recolher o bloco" : "Abrir o bloco", onClick:function(){ setTopoAberto(!topoAberto); }}, topoAberto ? "▾ Fechar" : "▸ Abrir")},
        topoAberto && e(TabelaPlanilha,{cols:colsResumo, linhas:linhasResumo, chave:"id", grade:true, semMao:true, centro:true, semContagem:true, semLimpar:true, filtroInicial:filtroTopo, totalRodape:rodapeAno, vazio:"Nada neste filtro."}))),
    [
      e(BlocoPainel,{key:"lista", semBarra:true, compacto:true, cls:COMPACTA},   // sem o título "Pagamentos do mês"; filtros em células como Contas a pagar (Marcus, 08/12/2026)
        e(BarraTabela,null,
          e(CelulaBarra,{rotulo:"Período"}, e(CampoMini,{valor:mes, aoMudar:setMes, rotulo:"Período", ops:meses.map(function(m){ return [m, mesLabel(m+"-01")]; })})),
          e(CelulaBarra,{rotulo:"Situação"}, e(CampoMini,{valor:fSit, aoMudar:setFSit, rotulo:"Situação", ops:[["todos","Todos"], ["quit","Quitados"], ["nao","Não quitados"]]})),
          veFam && e(CelulaBarra,{rotulo:"Visão"}, e("div",{role:"group", className:"inline-flex gap-0.5"}, [["empresa","Empresa"], ["socios","Sócios"], ["cnpj","CNPJ"]].map(function(o){ return e(BotaoMini,{key:o[0], principal:visao===o[0], title:o[0]==="socios" ? "Pagamentos dos sócios e dos prestadores deles (Financeiro familiar)" : o[0]==="cnpj" ? "Pix do Direcionar por CNPJ e conta" : "Fornecedores, prestadores e representantes", onClick:function(){ setVisao(o[0]); }}, o[1]); }))),
          null),
        visao==="socios" ? e("div",{className:CLS_ABERTA}, e(TabelaPlanilha,{cols:colsSocios(cols), linhas:linhasSocios(c.s.ff, mes, fSit, ctxDir), chave:"id", grade:true, semMao:true, centro:true, semContagem:true, semLimpar:true, totalRodape:rodapeSocios, vazio:"Nenhuma conta ou prestador neste filtro.",   // mesma tabela da Empresa; o sócio é o agrupador (08/12/2026)
          agrupar:"grp", cabPorGrupo:true, linhaGrupo:function(v, ls){ return grupoSocio(v, ls, cols.length); }, clsGrupo:CLS_GRUPO, detUnico:true,
          detalhe:function(l){ return e("div",{className:"w-0 min-w-full overflow-x-auto bg-[#0f1729]", "data-sem-arrastar":"", onClick:function(ev){ ev.stopPropagation(); }}, e(PagamentosSocio,{f:l.f, pags:l.pags, cls:CLS_PAGS, abrirComp:abrirComp})); }})) :
        visao==="cnpj" ? e(TabelaCnpj,{ctx:ctxDir, mes:mes, botaoComp:botaoComp, abrirComp:abrirComp, clsAberta:CLS_ABERTA, clsGrupo:CLS_GRUPO, clsPags:CLS_PAGS}) :   // visão CNPJ = espelho do Direcionar por conta (09/12/2026)
        !gruposV.length && !linhasMq.length && !linhasVis.length && ver!=="todos" ? e("p",{className:"px-3 py-2 text-center text-[11px]"}, "Nenhum pagamento sem NF (Pix) em "+mesLabel(mes+"-01")+".") : ver!=="data" ? e(ListaTodosPix,{c:c, linhasData:ciclos, todos:ver==="todos",
          aoClicar:function(l){ if(l.mesData && l.mesData!==mes) setMes(l.mesData); setSel(l.chaveData); setTimeout(function(){ var el = document.getElementById("pag-detalhe"); if(el && el.scrollIntoView) el.scrollIntoView({behavior:"smooth", block:"nearest"}); }, 60); },
          linhaCls:function(l){ return l.chaveData===sel ? "!bg-[#26385c]" : ""; }}) : e("div",{className:CLS_ABERTA}, e(TabelaPlanilha,{cols:cols, linhas:linhasVis, chave:"id", grade:true, semMao:true, centro:true, semContagem:true, semLimpar:true, totalRodape:rodape, vazio:"Nenhum pagamento.", linhaCls:function(l){ var B = "[&&>td:first-child]:!border-l-2 [&&>td:first-child]:!border-l-[#769ACB] [&&>td:last-child]:!border-r-2 [&&>td:last-child]:!border-r-[#769ACB]";   // conjunto aberto com contorno azul-claro (08/12/2026)
            return l.solto ? "" : l.filho ? B+" [&&>td]:!bg-[#1a2846]"+(l.ultimo ? " [&&>td]:!border-b-2 [&&>td]:!border-b-[#769ACB]" : "") : (l.cs.length>1 && fAberto===l.id) ? B+" [&&>td]:!bg-[#2a3f6b] font-bold [&&>td]:!border-t-2 [&&>td]:!border-t-[#769ACB]" : ""; },
          agrupar:"grp", cabPorGrupo:true, linhaGrupo:linhaTipo, clsGrupo:CLS_GRUPO, detUnico:true,   // grupos por tipo com linha azul e totais; abre um fornecedor por vez (08/12/2026)
          detalhe:detalheForn, aoSemDetalhe:function(l){ setFAberto(fAberto===l.id ? null : l.id); }, detAberto:function(l){ return !!sel && (l.filho ? sel===l.cd.chave : String(sel).split("|")[0]===l.id); }}))),
      visao==="empresa" && ver!=="data" && e("div",{id:"pag-detalhe", key:"detalhe"},
        cdSel ?e(BlocoPainel,{titulo:gSel.f.nome+" · "+dbr(cdSel.limite)+" · "+gSel.f.cat+" · "+gSel.cicloTxt, compacto:true, cls:DETALHE},
          e("div",{className:"w-0 min-w-full overflow-x-auto", "data-sem-arrastar":""},
            e(BarraTabela,null,
              c.edita && e(CelulaBarra,{rotulo:"Pix"}, e(BotaoMini,{principal:true, title:"Lançar um Pix nesta data de pagamento", onClick:function(){ lancar(cdSel.chave); }}, "+ Lançar pagamento")),   // Lançar voltou (Lucas, 23/11/2026)
              e(CelulaBarra,{rotulo:"Acerto"}, e(BotaoMini,{onClick:function(){ enviar(cdSel.chave); }}, cdSel.aberto<=0.005 ? "Enviar acerto ao fornecedor" : "Link do fornecedor")),
              e(CelulaBarra,{rotulo:"Ciclo"}, e(BotaoMini,{title:"Configurar o ciclo deste fornecedor", onClick:function(){ c.d({type:"ABA", aba:"pfforn"}); }}, "Ciclo do fornecedor"))),
            e(ListaPagamentos,{cd:cdSel, c:c}),
            pedidos && e("div",{className:"p-2"}, e(BlocoPedidos,{c:c, chave:cdSel.chave})))) :
        e("p",{className:"rounded-lg border border-border bg-[#0f1729] px-3 py-1.5 text-center text-[11px]"}, "Escolha uma linha na tabela para ver os Pix lançados dela aqui."))],
    modalLanc && e(ModalLancar,{key:modalLanc+(esc ? "|e" : ""), c:c, chave:modalLanc==="novo" ? "" : modalLanc, escolher:esc, fechar:fecharLanc}),
    modalAcerto && e(ModalAcerto,{c:c, chave:modalAcerto, fechar:function(){ setModalAcerto(null); }}),
    modalFx && e(ModalFx,{c:c, chave:modalFx.chave, nome:modalFx.nome, fechar:function(){ setModalFx(null); }}));
}

export { AbaPfLanc, AcoesLanc, BotaoMini, COMPACTA };

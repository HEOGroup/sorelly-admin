"use client";
// DETALHAMENTO COMERCIAL E DOCUMENTAL (06/12/2026, Marcus): a MESMA tela cheia serve a Vendas e a Notas fiscais (antes eram DetalheVenda e DetalheNotas, dois quadros diferentes).
// Em cima, quatro blocos (18 / 22 / 25 / 35%): Revendedora (só identificação) · Admin Sorelly (composição do acerto como o Admin gravou, sem fórmula nova) · DevMaster (composição da venda) · Documentos.
// Embaixo, uma faixa para escolher o que ver (Peças da venda, cada NF, cada ORC) e UMA tabela que ocupa o resto da tela; a composição do documento (produtos, descontos, acréscimos, líquido) fica na própria faixa.
// Dados: /api/vendas-faturamento (?v=operacao ou ?v=documento = documentos com itens e dados técnicos; ?v=venda = peças da venda). Só leitura; nada de consulta nova à DevMaster.
import { BlocoPainel } from "@/apps/montagem/components/bloco-painel";
import { COMPACTA } from "@/apps/montagem/pages/pf/Lancamentos"; // performance-ok: constante de tela vizinha do mesmo setor
import { inteiro } from "@/apps/montagem/components/padrao-fin";
import { AvisoMini, CampoMini } from "@/apps/montagem/components/planilha-cheia";
import { chamar } from "@/apps/montagem/lib/api";
import { BKC, descBonita } from "@/apps/montagem/lib/format";
import { e, useEffect, useRef, useState } from "@/shared/react";
import { dia, qtd, rodapeCols, soma, tabelaQuadro } from "@/apps/montagem/pages/CondicionaisEstoque"; // performance-ok: peças da lista do mesmo setor; extrair é refatoração fora desta entrega

var TR = "—";
var rotDoc = function(d){ return d.tipo==="ORC" ? d.documento : "NF "+d.documento; };
var ehNF = function(d){ return d.tipo!=="ORC"; };
var corSit = function(l){ var s = l.situacao || ""; return /cancelad|denegad|não autorizada/i.test(s) ? "text-destructive font-semibold" : /conting/i.test(s) ? "text-warning font-semibold" : ""; };
var r2 = function(v){ return Math.round((Number(v) || 0)*100)/100; };
var pct = function(v){ return String(v).replace(".", ",")+"%"; };

// Moldura (07/12/2026, Marcus: "recuperar o azul aprovado"): SEM fundo escuro próprio. As cores são as da tabela azul de Negociações (tokens do sistema):
// células = --bloco-colunas a 38%, cabeçalho = --bloco-colunas, rodapé = --bloco-titulo; linhas de 19 px, letra de 11 px, divisões internas de 1 px e bordas principais brancas de 3,5 px.
// Estrutura: coluna flex com altura da área útil; cinco blocos e faixa na altura natural; a região de baixo (flex-1, min-h-0) recebe a tabela, que rola SÓ no corpo.
var AZ_CEL = "[&_tbody_td]:!bg-[color-mix(in_srgb,var(--bloco-colunas)_38%,transparent)] [&_.overflow-x-auto]:!bg-[color-mix(in_srgb,var(--bloco-colunas)_38%,transparent)] [&_table]:!bg-[color-mix(in_srgb,var(--bloco-colunas)_38%,transparent)] [&_table_tfoot_td]:!bg-[var(--bloco-titulo)] [&_thead_th]:!bg-[var(--bloco-colunas)] [&_section]:!bg-transparent";
var CLS_DET = "flex w-full flex-col gap-0 overflow-hidden border-x-[3.5px] border-b-[3.5px] border-white "+AZ_CEL+" [&_*]:!rounded-none [&_.overflow-x-auto]:!border-0 [&_table]:!border-collapse [&_td]:!border [&_th]:!border [&_td]:!border-white/30 [&_th]:!border-white/30 [&_tbody_td]:!h-[var(--lh,19px)] [&_tfoot_td]:!h-[var(--tf,20px)] [&_thead_th]:!h-[var(--th,22px)] [&_thead_th_button]:!h-[var(--thi,21px)] [&_thead_th_div]:!h-[var(--thi,21px)] [&_td]:!py-0 [&_th]:!py-0 [&_td]:!px-1 [&_th]:!px-1 [&_tbody_td]:!text-[11px] [&_tfoot_td]:!text-[11px] [&_thead_th]:!text-[11px] [&_td]:!leading-none [&_th]:!leading-none [&_td]:!whitespace-nowrap [&_th]:!whitespace-nowrap";
var blocoFino = function(t, filho){ return e(BlocoPainel,{titulo:t, compacto:true, cls:COMPACTA+" !rounded-none !border-0 [&>div:first-child]:!py-0 [&>div:first-child]:!min-h-[var(--tt,25px)] [&>div:first-child>h2]:!py-0"}, filho); };
var MEIO = "flex min-w-0 flex-col [&>section]:flex-1", SEP = " border-r-[3.5px] border-white";
var ALT_TOPO = "calc(36vh - 4.5rem)";   // altura máxima das tabelas de cima: passou disso, cada bloco rola por dentro (cabeçalho e total ficam presos)
var NL = 9;   // linhas dos blocos de cima (o maior, Admin Sorelly, tem 9): os cinco ficam da mesma altura
var PX_LINHA = 19, PX_CAB = 22, PX_ROD = 20;   // linha, cabeçalho e rodapé da tabela de baixo (com as bordas): servem para calcular quantas linhas cabem
var NOME_FORMA = {pix:"Pix", pix_representante:"Pix", link:"Link", credito:"Cartão de crédito", debito:"Cartão de débito", dinheiro:"Dinheiro", acerto_loja:"Acerto na loja"};
var titulo = function(t){ return String(t || "").replace(/\s+/g, " ").trim().split(" ").map(function(w){ return /\d/.test(w) || w.length<2 ? w : w.charAt(0).toUpperCase()+w.slice(1).toLowerCase(); }).join(" "); };
var pct2 = function(v){ return (Math.round(v*100)/100).toFixed(2).replace(".", ",")+"%"; };
// pagamentos que a DevMaster guardou no documento: "PIX - SICREDI - AXIS: R$ 406,40" (forma - conta: valor); vários separados por ponto e vírgula
var formasDM = function(txt){ return String(txt || "").split(/\s*[;|]\s*/).map(function(x){ var m = /^(.*?):\s*R\$\s*([\d.]+,\d{2})\s*$/.exec(x.trim()); if(!m) return null; var ps = m[1].split(/\s+-\s+/), f = ps.shift(); return {forma:titulo(f), conta:titulo(ps.join(" - ")), valor:Number(m[2].replace(/\./g, "").replace(",", "."))}; }).filter(Boolean); };

// dados técnicos de um ou mais documentos: uma coluna por documento
var tecLinhas = function(ds){
  var cond = function(d){ var o = []; (d.itens || []).forEach(function(i){ if(i.condicional && o.indexOf(i.condicional)<0) o.push(i.condicional); }); return o.join(", "); };
  var t = function(d){ return d.tec || {}; };
  var dt = function(s){ return s ? dia(s.slice(0, 10))+(s.length>10 ? " "+s.slice(11) : "") : ""; };
  var L = [
    ["Identificador interno", false, function(d){ return "Filial "+d.filial+" · série "+d.serie+" · nº "+d.numero; }],
    ["Número", false, function(d){ return d.numero; }], ["Série", false, function(d){ return d.serie; }],
    ["Modelo documental", false, function(d){ return d.tipo==="ORC" ? "Orçamento (não fiscal)" : t(d).modelo==="55" ? "NF-e (modelo 55)" : t(d).modelo ? "Modelo "+t(d).modelo : ""; }],
    ["Chave de acesso", true, function(d){ return d.chave; }], ["Protocolo de autorização", true, function(d){ return t(d).protocolo; }],
    ["Empresa emissora", true, function(d){ return d.empresa; }], ["CNPJ emissor", true, function(d){ return d.tipo==="ORC" ? "" : d.cnpjRot; }],
    ["Emissão", false, function(d){ return dia(d.emissao)+(t(d).hora ? " "+t(d).hora : ""); }], ["Autorização", true, function(d){ return dt(t(d).autorizacao); }],
    ["Natureza da operação", false, function(d){ return "TES "+(d.tes || TR)+" · "+d.origem+(d.finalidade ? " · "+d.finalidade : ""); }],
    ["Situação fiscal", false, function(d){ return d.situacao; }], ["Data do cancelamento", true, function(d){ return dt(t(d).cancelamento); }], ["Justificativa do cancelamento", true, function(d){ return t(d).justCancel; }],
    ["Venda vinculada", false, function(d){ return d.venda; }], ["Condicionais vinculados", false, cond],
    ["Valor dos produtos", false, function(d){ return BKC(t(d).produtos || 0); }], ["Descontos", false, function(d){ return BKC(t(d).desconto || 0); }],
    ["Acréscimos (frete, seguro, despesas)", false, function(d){ return BKC((t(d).frete || 0)+(t(d).seguro || 0)+(t(d).despesa || 0)); }], ["Valor total do documento", false, function(d){ return BKC(t(d).total || d.valor || 0); }],
    ["Tributos registrados", true, function(d){ return "ICMS "+BKC(t(d).icms || 0)+" · PIS "+BKC(t(d).pis || 0)+" · COFINS "+BKC(t(d).cofins || 0)+" · IPI "+BKC(t(d).ipi || 0); }]];
  var soOrc = ds.length && ds.every(function(d){ return d.tipo==="ORC"; });
  return L.filter(function(x){ return !(soOrc && x[1]); }).map(function(x, i){ var o = {id:"t"+i, campo:x[0]}; ds.forEach(function(d, j){ o["d"+j] = (d.tipo==="ORC" && x[1]) ? "" : x[2](d); }); return o; });
};

// altura da área útil: do topo da moldura até o fim da janela (medida no topo, que não muda: nada fica por cima da moldura além do título)
function useRestante(){
  var st = useState(600), h = st[0], setH = st[1], ref = useRef(null);
  useEffect(function(){
    var ajusta = function(){ var el = ref.current; if(!el) return; var v = Math.max(360, Math.floor(window.innerHeight-el.getBoundingClientRect().top)); setH(function(a){ return Math.abs(a-v)>1 ? v : a; }); };
    ajusta(); var t1 = setTimeout(ajusta, 250), t2 = setTimeout(ajusta, 900);
    window.addEventListener("resize", ajusta);
    return function(){ window.removeEventListener("resize", ajusta); clearTimeout(t1); clearTimeout(t2); };
  });
  return [ref, h];
}
// largura REAL do container do detalhamento (já sem a barra lateral do Admin): decide entre cinco blocos lado a lado e duas fileiras
function useLargura(){
  var st = useState(0), w = st[0], setW = st[1], ref = useRef(null);
  useEffect(function(){
    var el = ref.current; if(!el || typeof ResizeObserver==="undefined") return undefined;
    var ro = new ResizeObserver(function(){ var v = Math.floor(el.getBoundingClientRect().width); setW(function(a){ return a!==v ? v : a; }); });
    ro.observe(el); return function(){ ro.disconnect(); };
  }, [setW]);
  return [ref, w];
}
var LARG_5 = 2000;   // abaixo disso (largura útil do container) os blocos viram duas fileiras: 3 em cima (um terço cada) e Pagamentos 45% + Documentos 55% embaixo
// altura REAL da região de baixo (flex-1): a tabela usa exatamente esse espaço, sem somar nada por fora
function useAlturaReal(){
  var st = useState(300), h = st[0], setH = st[1], ref = useRef(null);
  useEffect(function(){
    var el = ref.current; if(!el || typeof ResizeObserver==="undefined") return undefined;
    var ro = new ResizeObserver(function(){ var v = Math.floor(el.getBoundingClientRect().height); setH(function(a){ return a!==v ? v : a; }); });
    ro.observe(el); return function(){ ro.disconnect(); };
  }, [setH]);
  return [ref, h];
}

// p.modo: "vendas" | "notas" · p.venda: código da venda ("" = documento sem venda) · p.doc0: documento de partida quando não há venda · p.vd: resumo da venda (linha de Vendas ou venda da lista de Notas)
// p.docIdInicial: documento já escolhido (vindo de Vendas ou da lista) · p.irOutra: {texto, fn(docEscolhido)} leva à outra aba (Vendas ↔ Notas fiscais)
function DetalheOperacao(p){
  var vd = p.vd || null, venda = p.venda || "", doc0 = p.doc0 || null, modo = p.modo;
  var s1 = useState(null), dados = s1[0], setDados = s1[1], s2 = useState(null), pv = s2[0], setPv = s2[1];
  var s3 = useState(p.docIdInicial || ""), sel0 = s3[0], setSel = s3[1], s4 = useState("principal"), vista = s4[0];
  var rest = useRestante(), reg = useAlturaReal(), lg = useLargura();
  var duas = lg[1]>0 && lg[1]<LARG_5, NL2 = 3;
  var chaveDoc = doc0 ? doc0.filial+"|"+doc0.serie+"|"+doc0.numero : "";
  useEffect(function(){
    var vivo = true;
    if(!venda && !chaveDoc){ setDados({docs:[]}); return undefined; }
    var pt = chaveDoc.split("|");
    var url = venda ? "/vendas-faturamento?v=operacao&venda="+encodeURIComponent(venda) : "/vendas-faturamento?v=documento&filial="+encodeURIComponent(pt[0])+"&serie="+encodeURIComponent(pt[1])+"&numero="+encodeURIComponent(pt[2]);
    chamar("GET", url).then(function(r){ if(vivo) setDados(r); }).catch(function(x){ if(vivo) setDados({erro:x.message}); });
    return function(){ vivo = false; };
  }, [venda, chaveDoc, setDados]);

  var docs = dados && dados.docs ? dados.docs : [];
  var nfs = docs.filter(ehNF), orcs = docs.filter(function(d){ return !ehNF(d); }), nfOk = nfs.filter(function(d){ return d.situacaoCod==="S"; });
  var existe = function(id){ return id==="venda" ? !!venda : id==="*" ? docs.length>1 : docs.some(function(d){ return d.id===id; }); };
  var inicial = modo==="vendas" ? "venda" : !dados ? "" : (nfOk[0] || nfs[0] || orcs[0] || {}).id || (venda ? "venda" : "");   // Notas abre na NF válida (ou no ORC); Vendas abre nas peças da venda
  var sel = sel0 && (modo==="vendas" || dados) && existe(sel0) ? sel0 : inicial;
  var dSel = sel && sel!=="venda" && sel!=="*" ? docs.find(function(d){ return d.id===sel; }) : null;
  useEffect(function(){
    if(!venda || sel!=="venda" || pv) return undefined; var vivo = true;
    chamar("GET", "/vendas-faturamento?v=venda&cod="+encodeURIComponent(venda)).then(function(r){ if(vivo) setPv(r); }).catch(function(x){ if(vivo) setPv({erro:x.message}); });
    return function(){ vivo = false; };
  }, [venda, sel, pv, setPv]);

  // ── composição do Admin (registro oficial do acerto) e da DevMaster (cabeçalho da venda e documento principal) ──
  var adm = vd && vd.adminComp ? vd.adminComp : null, av = vd && vd.adminValores ? vd.adminValores : null, dmV = vd && vd.dmValores ? vd.dmValores : null;
  var principal = nfOk[0] || orcs[0] || nfs[0] || null, tp = principal && principal.tec ? principal.tec : null;
  var dmBruto = dmV ? dmV.vendido : tp ? tp.produtos : null, dmLiq = dmV ? dmV.liquido : tp ? tp.total : null;
  var dmAcres = tp ? r2(tp.frete+tp.seguro+tp.despesa) : null;
  var dmDesc = dmBruto!=null && dmLiq!=null ? r2(dmBruto+(dmAcres || 0)-dmLiq) : tp ? tp.desconto : null;   // o que a DevMaster abateu do bruto até chegar ao líquido (valores originais, nada descontado duas vezes)
  var dmPecas = dmV && dmV.pecas!=null ? dmV.pecas : principal ? principal.pecas : null;
  // NATUREZA (07/12/2026, direção): em ACERTO de revendedora (venda da representante ou do atendimento interno, TES S001) o desconto da DevMaster É a comissão que leva do bruto ao líquido do acerto.
  // Outras naturezas (TES S006, S007, S009: funcionários, materiais e afins) e documentos sem venda NÃO entram: o desconto continua só desconto.
  var ehAcerto = !!vd && (vd.origem==="Representante" || vd.origem==="Atendimento interno") && !!principal && principal.tes==="S001" && dmDesc!=null && dmDesc>0.005 && dmBruto>0;
  var dmComis = ehAcerto ? dmDesc : null, dmPct = dmComis!=null ? pct2(dmComis/dmBruto*100) : "";   // % efetivo = comissão sobre o bruto; o % da faixa da revendedora fica no bloco do Admin
  var dmOutros = dmDesc==null ? null : ehAcerto ? 0 : dmDesc;
  var cond = (vd && vd.conds && vd.conds.length) ? vd.conds : (dados && dados.condicionais) || [];
  var moeda = function(v){ return v==null ? TR : BKC(v); };
  var colsInfo = [{k:"info", t:"Informação"}, {k:"dados", t:"Dados"}], colsVal = [{k:"info", t:"Informação"}, {k:"dados", t:"Valor"}];
  var mk = function(pre, ls){ return ls.map(function(x, i){ return {id:pre+i, info:x[0], dados:x[1] == null || x[1]==="" ? TR : x[1]}; }); };

  // Revendedora: cadastro e as três datas (acerto, conferência e faturamento são etapas diferentes)
  var bRev = mk("r", [["Nome", vd ? vd.revendedora : doc0 && doc0.nome], ["Código", vd ? vd.cliente : doc0 && doc0.cliente], ["Representante", vd && vd.representante], ["Origem", vd && vd.origem], ["Condicionais", cond.join(", ")],
    ["Data do acerto", vd && vd.dataAcerto ? dia(vd.dataAcerto) : ""], ["Data da conferência", vd && vd.dataConferencia ? dia(vd.dataConferencia) : ""], ["Data do faturamento", vd && vd.dataFat ? dia(vd.dataFat) : ""]]);
  var rodRev = function(){ return ["Situação", vd ? vd.situacao : "Sem venda"]; };
  // Admin e DevMaster: as mesmas linhas nas mesmas posições (vendido, peças, %, comissão, descontos, ajustes)
  var bAdm = mk("a", [["Valor vendido", av ? BKC(av.vendido) : ""], ["Peças", av ? inteiro(av.pecas) : ""], ["% de comissão", adm ? pct(adm.pct) : ""], ["Valor da comissão", adm ? BKC(adm.comissao) : ""], ["Descontos", adm ? BKC(adm.descontos) : ""],
    ["Outros ajustes", adm ? BKC(adm.outros) : ""], ["Brindes", adm ? BKC(adm.brindes) : ""], ["Multas", adm ? BKC(adm.multas) : ""], ["Créditos", adm ? BKC(adm.creditos) : ""]]);
  var rodAdm = function(){ return av ? ["Valor líquido do acerto", BKC(av.acerto)] : ["Sem acerto no Admin", TR]; };
  var bDm = mk("d", [["Valor vendido", moeda(dmBruto)], ["Peças", dmPecas!=null ? inteiro(dmPecas) : ""], ["% efetivo da comissão", dmPct], ["Valor da comissão", dmComis!=null ? BKC(dmComis) : ""], ["Outros descontos", moeda(dmOutros)], ["Acréscimos", moeda(dmAcres)]]);
  var rodDm = function(){ return [dmLiq!=null ? (ehAcerto ? "Valor líquido do acerto" : "Valor líquido") : "Sem venda na DevMaster", moeda(dmLiq)]; };

  // pagamentos: o que o Admin guardou no acerto (forma, conta, valor) e o que a DevMaster guardou no documento; nada vira "confirmado" aqui (a confirmação do Financeiro não vem nestes dados)
  var pagsAdm = ((vd && vd.pagAdmin) || []).map(function(x, i){ return {id:"pa"+i, forma:(NOME_FORMA[x.forma] || titulo(x.forma) || "Pagamento")+(x.forma==="credito" && x.parcelas>1 ? " "+x.parcelas+"x" : ""), conta:x.conta || "", valor:x.valor, sit:x.sit || "Admin"}; });
  var pagsDm = formasDM(tp ? tp.formas : "").map(function(x, i){ return {id:"pd"+i, forma:x.forma, conta:x.conta, valor:x.valor, sit:"DevMaster"}; });
  var linhasPag = pagsAdm.concat(pagsDm), totPag = r2(soma(pagsAdm.length ? pagsAdm : pagsDm, "valor"));
  var colsPag = [{k:"forma", t:"Forma"}, {k:"conta", t:"Conta", fmt:function(v){ return v || TR; }}, {k:"valor", t:"Valor", fmt:BKC}, {k:"sit", t:"Situação"}];
  var acimaPag = vd && vd.pagAcima > 0 ? vd.pagAcima : 0;   // pedido do Direcionar maior que o acerto (a diferença vem da origem): sinal no rodapé
  var rodPag = function(){ return [acimaPag ? "Acima do devido em "+BKC(acimaPag) : pagsAdm.length && pagsDm.length ? "Total informado (Admin)" : "Total informado", "", BKC(totPag), ""]; };

  // documentos
  var colsDoc = [{k:"documento", t:"Número", fmt:function(v, l){ return v ? rotDoc(l) : ""; }}, {k:"emp", t:"Empresa"}, {k:"emissao", t:"Emissão", fmt:dia}, {k:"situacao", t:"Situação", cor:corSit}, {k:"valor", t:"Valor", fmt:BKC}];
  var linhasDoc = docs.map(function(d){ return Object.assign({}, d, {emp:d.tipo==="ORC" ? TR : d.empresa}); });
  var rodDoc = function(){
    var vNF = soma(nfOk, "valor"), vORC = soma(orcs, "valor"), n = docs.length;
    if(!n) return ["Sem documentos emitidos", "", "", "", ""];
    return [n+(n===1 ? " documento" : " documentos"), "", "", orcs.length && nfOk.length ? "NF "+BKC(vNF) : "Total", orcs.length && nfOk.length ? "ORC "+BKC(vORC) : BKC(vNF+vORC)];   // NF e ORC separados: a NF e o ORC espelho da mesma venda não se somam
  };
  var rodSemDoc = function(){ return ["Sem documentos emitidos", "", "", "", ""]; };
  var altUm = duas ? (20+NL*18+20+6)+"px" : ALT_TOPO;
  var altSeg = (20+NL2*18+20+2)+"px";
  var mkDocs = function(nl, alt){ return !venda && !doc0 ? tabelaQuadro(colsDoc, [], rodSemDoc, "", nl, {alturaMax:alt}) : !dados ? e(AvisoMini,null, "Lendo…") : dados.erro ? e(AvisoMini,{erro:true}, dados.erro)
    : tabelaQuadro(colsDoc, linhasDoc, rodDoc, "Sem documento.", nl, {alturaMax:alt, aoClicar:function(l){ if(l.documento) setSel(l.id); }, linhaCls:function(l){ return sel===l.id ? "bg-white/20" : ""; }}); };

  // ── área de baixo: faixa de escolha + UMA tabela com cabeçalho fixo, corpo rolável e rodapé fixo, ocupando todo o espaço que sobra ──
  var esq = function(){ return "text-left"; };
  var colsPecas = [{k:"codigo", t:"Código"}, {k:"descricao", t:"Descrição", cor:esq}, {k:"condicional", t:"Condicional", fmt:function(v){ return v || TR; }}, {k:"tes", t:"TES"}, {k:"qtd", t:"Quantidade", fmt:qtd}, {k:"unit", t:"Valor unitário", fmt:BKC}, {k:"total", t:"Total", fmt:BKC}];
  var colsItens = [{k:"codigo", t:"Código"}, {k:"descricao", t:"Descrição", cor:esq}, {k:"condicional", t:"Condicional", fmt:function(v){ return v || TR; }}, {k:"tes", t:"TES"}, {k:"cfop", t:"CFOP"}, {k:"qtd", t:"Quantidade", fmt:qtd}, {k:"unit", t:"Valor unitário", fmt:BKC}, {k:"total", t:"Total", fmt:BKC}];
  var colsTecnico = [{k:"codigo", t:"Código"}, {k:"descricao", t:"Descrição", cor:esq}, {k:"unidade", t:"Unidade"}, {k:"ncm", t:"NCM"}, {k:"cst", t:"CST/CSOSN"}, {k:"qtd", t:"Quantidade", fmt:qtd}, {k:"unit", t:"Valor unitário", fmt:BKC}, {k:"desconto", t:"Desconto", fmt:BKC}, {k:"total", t:"Total", fmt:BKC},
    {k:"baseIcms", t:"Base ICMS", fmt:BKC}, {k:"aliqIcms", t:"Alíquota ICMS", fmt:function(v){ return String(v).replace(".", ",")+"%"; }}, {k:"icms", t:"ICMS", fmt:BKC}, {k:"pis", t:"PIS", fmt:BKC}, {k:"cofins", t:"COFINS", fmt:BKC}];
  var bonitas = function(ls){ return (ls || []).map(function(x){ return Object.assign({}, x, {descricao:descBonita(x.descricao)}); }); };
  var tecnico = vista==="tecnico" && sel!=="venda";
  var altReg = Math.max(120, reg[1]), disp = altReg-PX_CAB-PX_ROD, nlFit = Math.max(1, Math.floor(disp/PX_LINHA)), nReal = 0;
  // linhas vazias completam a região até o rodapé; o corpo só rola quando há mais linhas do que cabem
  var baixo = function(cols, linhas, rod, vazio, extra){ nReal = linhas.length; return tabelaQuadro(cols, linhas, rod, vazio, nlFit, Object.assign({alturaMax:altReg+"px"}, extra || {})); };
  var rodDe = function(cols, itens){ return rodComp(cols, itens); };
  // documento escolhido: a composição (produtos, descontos, acréscimos, valor final) fica no totalizador da própria tabela
  var rodComp = function(cols, itens){ return function(){ var q = soma(itens, "qtd"); return cols.map(function(x){ return x.k==="codigo" ? inteiro(itens.length)+(itens.length===1 ? " registro" : " registros") : x.k==="qtd" ? qtd(q)+(q===1 ? " unidade" : " unidades") : x.k==="total" ? BKC(soma(itens, "total")) : ""; }); }; };
  var corpo;
  if(sel==="venda"){
    var itV = pv && pv.itens ? bonitas(pv.itens.map(function(x){ return Object.assign({}, x, {unit:x.qtd ? r2(x.total/x.qtd) : 0}); })) : [];
    corpo = !venda ? e("div",{className:"flex h-full w-full flex-col items-center justify-center gap-1 text-center bg-[color-mix(in_srgb,var(--bloco-colunas)_38%,transparent)]"},
        e("span",{className:"text-[13px] font-bold text-sky-300"}, "Venda ainda não faturada na DevMaster"),
        e("span",{className:"text-[11px] text-sky-200"}, "A operação está registrada no Admin Sorelly e aguarda faturamento.")) : !pv ? e(AvisoMini,null, "Lendo as peças…") : pv.erro ? e(AvisoMini,{erro:true}, pv.erro)
      : pv.itensPendentes ? e(AvisoMini,null, "As peças desta venda ainda estão sendo sincronizadas com a DevMaster. Tente de novo em alguns minutos.") : baixo(colsPecas, itV, rodDe(colsPecas, itV), "Sem itens.");
  } else if(!dados){ corpo = e(AvisoMini,null, "Lendo os documentos…");
  } else if(dados.erro){ corpo = e(AvisoMini,{erro:true}, dados.erro);
  } else if(sel==="*"){
    var tudo = []; docs.forEach(function(d){ (d.itens || []).forEach(function(i){ tudo.push(Object.assign({}, i, {doc:rotDoc(d), descricao:descBonita(i.descricao)})); }); });
    var cT = [{k:"doc", t:"Documento"}].concat(tecnico ? colsTecnico : colsItens);
    corpo = tecnico ? baixo([{k:"campo", t:"Campo"}].concat(docs.map(function(d, j){ return {k:"d"+j, t:rotDoc(d)}; })), tecLinhas(docs), null, "", {tracoVazio:TR}) : baixo(cT, tudo, rodDe(cT, tudo, nfs.length>0 && orcs.length>0), "Sem itens.");
  } else if(dSel){
    var t = dSel.tec || {}, itD = dSel.itens ? bonitas(dSel.itens) : null, ac = r2((t.frete || 0)+(t.seguro || 0)+(t.despesa || 0)), difAviso = "";
    var comp = [BKC(t.produtos || 0), BKC(t.desconto || 0), BKC(ac), BKC(t.total || dSel.valor || 0)];
    if(itD && itD.length){ var liq = r2(soma(itD, "total")-soma(itD, "desconto")), of = t.total || dSel.valor; if(Math.abs(liq-of)>0.011) difAviso = "Itens somam "+BKC(liq)+" · diferença "+BKC(Math.abs(liq-of)); }
    var cc = tecnico ? colsTecnico : colsItens;
    corpo = tecnico ? baixo([{k:"campo", t:"Campo"}, {k:"d0", t:rotDoc(dSel)}], tecLinhas([dSel]), null, "", {tracoVazio:TR})
      : !itD ? e(AvisoMini,null, (dados.fonte==="base" ? "Itens ainda em sincronização com a DevMaster para " : "Itens indisponíveis na DevMaster para ")+rotDoc(dSel)+".")
      : baixo(cc, itD, rodComp(cc, itD), "Sem itens.");
  } else corpo = e(AvisoMini,null, "Sem documento nesta operação.");
  var lh = Math.round(disp/nlFit*100)/100;   // poucas linhas: elas se esticam um pouco (19 a 20 px) para o rodapé encostar no fim da área

  // faixa azul contínua com UM menu suspenso à esquerda (mesmo CampoMini de Contas a pagar): Venda total e cada ORC/NF da operação
  var ops = [["venda", "Venda total"]];   // sempre existe: sem venda na DevMaster o menu continua escrito "Venda total"
  docs.forEach(function(d){ ops.push([d.id, rotDoc(d)]); });
  var titSel = sel==="venda" ? "Peças vendidas" : dSel ? (ehNF(dSel) ? "Itens da NF " : "Itens do ")+dSel.documento : "Documentos";
  var faixa = e("div",{className:"grid h-[23px] shrink-0 grid-cols-[1fr_auto_1fr] items-center border-b-[3.5px] border-white bg-[var(--bloco-titulo)] pr-1.5 [&_*]:!rounded-none"},
    e("div",{className:"flex h-full items-stretch [&_*]:!m-0 [&_*]:!h-full [&_button]:!border-y-0 [&_button]:!border-l-0 [&_select]:!border-y-0 [&_select]:!border-l-0"},e(CampoMini,{valor:sel, aoMudar:setSel, rotulo:"Visualização", ops:ops})),
    e("span",{className:"whitespace-nowrap text-center text-[11px] font-bold text-white"}, titSel), e("span"));

  // texto que não coube na célula aparece inteiro ao passar o mouse
  var dica = function(ev){ var el = ev.target; if(el && el.tagName==="TD" && !el.title && el.scrollWidth>el.clientWidth+1) el.title = el.textContent; };
  return e("div",{ref:rest[0], onMouseOver:dica, className:CLS_DET+" -mt-2.5", style:{height:rest[1]+"px"}},
    e("div",{ref:lg[0], className:"grid shrink-0 items-stretch gap-0 border-y-[3.5px] border-white "+(duas ? "grid-cols-[repeat(60,minmax(0,1fr))]" : "grid-cols-[16fr_19fr_19fr_21fr_25fr]"), style:duas ? {"--lh":"18px", "--th":"20px", "--thi":"19px", "--tt":"23px", "--tf":"20px"} : undefined},
      e("div",{className:MEIO+(duas ? " col-span-20" : "")+SEP}, blocoFino("Revendedora", tabelaQuadro(colsInfo, bRev, rodRev, "", NL, {alturaMax:altUm}))),
      e("div",{className:MEIO+(duas ? " col-span-20" : "")+SEP}, blocoFino("Admin Sorelly", tabelaQuadro(colsVal, bAdm, rodAdm, "", NL, {alturaMax:altUm}))),
      e("div",{className:MEIO+(duas ? " col-span-20" : SEP)}, blocoFino("DevMaster", tabelaQuadro(colsVal, bDm, rodDm, "", NL, {alturaMax:altUm}))),
      e("div",{className:MEIO+(duas ? " col-span-27 border-t-[3.5px] border-white" : "")+SEP}, blocoFino("Pagamentos", tabelaQuadro(colsPag, linhasPag, rodPag, "Sem pagamento informado.", duas ? NL2 : NL, {alturaMax:duas ? altSeg : ALT_TOPO}))),
      e("div",{className:MEIO+(duas ? " col-span-33 border-t-[3.5px] border-white" : "")}, blocoFino("Documentos", duas ? mkDocs(NL2, altSeg) : mkDocs(NL, ALT_TOPO)))),
    faixa,
    e("div",{ref:reg[0], className:"min-h-0 flex-1 overflow-hidden [&_table_tbody_td]:!h-[var(--lhb)]", style:{"--lhb":lh+"px"}}, corpo));
}

export { DetalheOperacao, rotDoc, ehNF };

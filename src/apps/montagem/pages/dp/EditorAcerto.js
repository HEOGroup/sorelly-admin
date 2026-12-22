// Sorelly Admin · montagem — pages/dp/EditorAcerto.js
import { MenuAcoesLinha } from "@/apps/montagem/components/menu-acoes-linha";
// EDITAR ACERTO (Marcus, 08/12/2026): o botão "Editar acerto" do cabeçalho de Pagamentos do acerto troca a tabela por este bloco. Quem abre (20/12/2026): a lista individual em qualquer etapa e a equipe do setor Financeiro na Conferência, sempre com a vez do acerto (p.vez); p.bloqueio = motivo da edição bloqueada.
// Todas as linhas não confirmadas ficam editáveis de uma vez (pagamento, conta, valor, parcelas, data e comprovante), com Juntar, Separar, Adicionar e Retirar.
// EXCLUIR (10/12/2026): cada linha tem "Excluir" (vale ao Salvar, com "Desfazer" antes). p.fora = pagamentos do acerto que não são linha do lançamento (pedido solto e "já pago").
// TODOS EDITÁVEIS (Marcus, 11/12/2026): os de p.fora editam como os outros (forma, conta, valor, parcelas, data, comprovante); dinheiro é forma; acerto sem lançamento (p.lf vazio, p.dpId) também abre.
// Nada vai ao servidor até "Salvar alterações" (UMA gravação: POST /api/pagamentos/editar-acerto). "Cancelar" descarta tudo. Sem motivo: o histórico é automático.
// Não confirma, não baixa, não abate, não muda venda nem comissão. Regras e teste: domain/edicao-acerto.js e scripts/testar-edicao-acerto.mjs.
import { e, Fragment, useRef, useState } from "@/shared/react";
import { SeletorConta } from "@/apps/montagem/components/seletor-conta";
import { lerArquivo } from "@/apps/montagem/lib/anexo";
import { chamar } from "@/apps/montagem/lib/api";
import { BKC } from "@/apps/montagem/lib/format";
import { maquinaDaPontual } from "@/apps/montagem/lib/nome-conta";
import { parteEditavel, brindeEditavel } from "@/apps/montagem/domain/edicao-acerto";
import { motivoParteTravada, marcaDoAcerto } from "@/apps/montagem/domain/permissao-editar-acerto";
import { AvisoMini } from "@/apps/montagem/components/planilha-cheia";

var CEL = "flex min-h-[26px] min-w-0 items-center justify-center gap-1 bg-card px-1.5 py-0 text-center text-[13px] leading-tight";
var CAB = "flex min-h-[22px] items-center justify-center bg-[var(--bloco-colunas)] px-2 text-center text-[11px] font-semibold text-white";
var CPE = "h-6 min-w-0 rounded-md border border-[#5b7db5] bg-[#2a4272] px-1 text-center text-[13px] text-white outline-none";
var BA = "grid h-6 place-items-center whitespace-nowrap rounded-md border border-border bg-card px-2 text-[13px] leading-none hover:bg-white/10 disabled:opacity-40";
var BP = "grid h-6 place-items-center whitespace-nowrap rounded-md border border-primary bg-primary/20 px-2 text-[13px] leading-none text-primary hover:bg-primary/30 disabled:opacity-40";
var FORMAS = [["pix", "Pix"], ["credito", "Maquininha · crédito"], ["debito", "Maquininha · débito"], ["link", "Link"]];
var numBR = function(t){ var s0 = String(t==null ? "" : t).trim().replace(/[^0-9,.\-]/g, ""); if(s0.indexOf(",")>=0) s0 = s0.replace(/\./g, "").replace(",", "."); return parseFloat(s0) || 0; };
var reaisBR = function(n){ return (Number(n)||0).toFixed(2).replace(".", ","); };
var cent = function(t){ return Math.round(numBR(t)*100); };
var iso = function(t){ var m = /^\d{4}-\d{2}-\d{2}/.exec(String(t||"")); return m ? m[0] : ""; };
var hoje = function(){ try { return new Date().toLocaleDateString("sv-SE", {timeZone:"America/Sao_Paulo"}); } catch(x){ return new Date().toISOString().slice(0, 10); } };
var arqs = function(p){ return [p && p.comprovante].concat((p && p.extras) || []).filter(function(c){ return c && c.url; }).map(function(c){ return {nome:c.nome || "Comprovante", url:c.url}; }); };
var assin = function(r){ return JSON.stringify([r.de, r.sep || null, r.forma, Number(r.parcelas)||1, cent(r.valor), r.data, r.conta ? r.conta.rot : "", Object.keys(r.tira).sort(), r.novos.length]); };
var seq = 0;
var RDT = /^(\d{2})\/(\d{2})\/(\d{4})$/;   // data digitada DD/MM/AAAA

// 11/12/2026 (Marcus, "preciso editar todos"): grupo da conta de cada forma; trocar de grupo pede conta nova
var grupoF = function(f){ return f==="credito" || f==="debito" ? "maq" : f; };
function rascunho(lf, maqs, fora){
  var rows = [];
  ((lf && lf.linhas) || []).forEach(function(q, i){ if(!q || (q.tipo!=="pagamento" && q.tipo!=="brinde") || q.isento) return;   // 22/12/2026 (Lucas): a diferença do brinde também aparece e se edita
    var br = q.tipo==="brinde"; (q.partes || []).forEach(function(p, j){ if(!p) return;
      var r = {k:"o"+i+"_"+j, de:[{i:i, j:j}], sep:null, brinde:br, okP:!!p.ok, fixa:br ? !brindeEditavel(lf, i, j) : !parteEditavel(lf, i, j), motivo:motivoParteTravada(q, p), forma:String(q.forma || "pix"), parcelas:Number(q.parcelas) || 1, valor:BKC(numBR(reaisBR(p.valor))).replace(/^R\$\s*/, ""), data:iso(p.dataPagamento) || iso(q.data), contaTxt:String(p.descricao || ""), conta:null, arqs:arqs(p), hist:(p.compHist || []).slice(), tira:{}, novos:[], sel:false};
      if(["pix", "credito", "debito", "link", "dinheiro"].indexOf(r.forma)<0) r.forma = "pix";
      if(r.forma==="dinheiro") r.contaTxt = "";
      r.data0 = r.data; r.orig = assin(r); r.st = r.arqs.length ? "Conferência" : "Direcionado"; r.o0 = {forma:r.forma, par:Number(r.parcelas)||1, v:cent(r.valor), conta:r.contaTxt};
      if(!r.fixa && !r.contaTxt && (r.forma==="credito" || r.forma==="debito") && maqs && maqs.length===1) r.conta = maqs[0].conta;   // maquininha sem conta: a única máquina do cadastro da representante (fica marcada como alterada)
      rows.push(r); }); });
  // pagamentos de fora do lançamento (pedido solto e "já pago"): editam como os outros
  (fora||[]).forEach(function(it){ var f = it.forma==="getnet" || it.forma==="maquininha" ? (it.modo || "credito") : String(it.forma||"pix");
    if(["pix", "credito", "debito", "link", "dinheiro"].indexOf(f)<0) f = "pix";
    var dm = RDT.exec(String(it.dataTxt||"")), ct = f==="dinheiro" || it.contaTxt==="—" || it.contaTxt==="Destino a conferir" ? "" : String(it.contaTxt||"");
    var r = {k:"f"+it.chave, fora:it.chave, de:[], sep:null, fixa:!!it.travado, motivo:it.travado ? "Pagamento confirmado: não se edita. A direção reabre a conferência antes." : "", forma:f, parcelas:Number(it.parcelas) || 1, valor:BKC(numBR(reaisBR(it.valor))).replace(/^R\$\s*/, ""), data:dm ? dm[3]+"-"+dm[2]+"-"+dm[1] : "", contaTxt:ct, conta:null, arqs:arqs({comprovante:it.comp}), hist:[], tira:{}, novos:[], sel:false};
    r.data0 = r.data; r.orig = assin(r); r.st = it.status; r.o0 = {forma:r.forma, par:r.parcelas, v:cent(r.valor), conta:r.contaTxt};
    rows.push(r); });
  return rows;
}

export function EditorAcerto(p){
  var lf = p.lf, st = useState(function(){ return rascunho(lf, p.maqs, p.fora); }), rows = st[0], setRows = st[1];
  var sm = useState(""), msg = sm[0], setMsg = sm[1], sv = useState(false), salvando = sv[0], setSalvando = sv[1];
  var antes = useRef(null); if(antes.current==null) antes.current = rows.reduce(function(t, r){ return t+cent(r.valor); }, 0);
  var arq = useRef(null), alvoArq = useRef("");
  var baseRef = useRef(null); if(baseRef.current==null) baseRef.current = lf ? marcaDoAcerto(lf) : "";   // 20/12/2026: marca do acerto como estava ao ABRIR o editor; o servidor recusa (409) se ele mudou depois
  var muda = function(k, patch){ setMsg(""); setRows(rows.map(function(r){ return r.k===k ? Object.assign({}, r, patch) : r; })); };
  var sujo = function(r){ return !r.orig || assin(r)!==r.orig; };
  var sx = useState({}), excl = sx[0], setExcl = sx[1];
  var marcaExcl = function(k, v){ setMsg(""); var m = Object.assign({}, excl); if(v) m[k] = true; else delete m[k]; setExcl(m); };
  var excluir = function(r){ if(r.k.charAt(0)==="o" || r.fora) marcaExcl(r.k, true); else { setMsg(""); setRows(rows.filter(function(x){ return x.k!==r.k; })); } };   // linha nova (ainda não salva) só sai da lista
  var selecionadas = rows.filter(function(r){ return r.sel && !r.fixa && !excl[r.k]; });
  var agora = rows.reduce(function(t, r){ return excl[r.k] ? t : t+cent(r.valor); }, 0), dif = agora-antes.current;
  var mexeu = Object.keys(excl).length>0 || rows.some(function(r){ return !r.fixa && sujo(r); }) || rascunho(lf).filter(function(r){ return !r.fixa; }).some(function(o){ return !rows.some(function(r){ return r.de.some(function(d){ return d.i===o.de[0].i && d.j===o.de[0].j; }); }); });

  // JUNTAR (Marcus, 09/12/2026): só junta pagamentos compatíveis (mesmo tipo, mesmas parcelas, mesma conta). Com 2 ou mais comprovantes, a direção ESCOLHE qual fica como principal, vendo a prévia.
  // O que não foi escolhido sai da coluna Comprovante, mas fica no histórico do pagamento (compHist, "removido") e o arquivo original não é apagado.
  var sj = useState(null), jun = sj[0], setJun = sj[1], sh = useState(null), histAb = sh[0], setHistAb = sh[1];
  var fazJuntar = function(escUrl){ var sels = selecionadas, a = sels[0], vistos = {}, lista = [], de = [], esc = null, rot = "";
    sels.forEach(function(r, n){ de = de.concat(r.de); r.arqs.forEach(function(c){ if(!r.tira[c.url] && !vistos[c.url]){ vistos[c.url] = 1; lista.push(c); if(escUrl && c.url===escUrl){ esc = c; rot = "Comprovante do pagamento "+(n+1); } } }); });
    var tira = {}; if(esc) lista.forEach(function(c){ if(c.url!==esc.url) tira[c.url] = true; });
    var j = Object.assign({}, a, {k:"j"+(++seq), de:de, sep:null, valor:reaisBR(sels.reduce(function(t, r){ return t+cent(r.valor); }, 0)/100), arqs:lista, tira:tira, novos:[], compEsc:esc, compEscRot:rot, hist:sels.reduce(function(t, r){ return t.concat(r.hist || []); }, []).concat(lista.filter(function(c){ return tira[c.url]; }).map(function(c){ return {ts:Date.now(), por:"Marcus", acao:"removido", de:c, para:null, motivo:"Editar acerto · juntar pagamentos (ainda não salvo)"}; })), sel:false, orig:""});
    var ks = sels.map(function(r){ return r.k; }); setMsg(""); setJun(null); setRows(rows.map(function(r){ return r.k===a.k ? j : r; }).filter(function(r){ return ks.indexOf(r.k)<0 || r.k===j.k; })); };
  var juntar = function(){ if(selecionadas.length<2) return; var s0 = selecionadas[0], ctas = {}, opcoes = [], novoNaoSalvo = false;
    var incompat = selecionadas.some(function(r){ return r.forma!==s0.forma || (Number(r.parcelas)||1)!==(Number(s0.parcelas)||1); });
    if(incompat){ setMsg("Não dá para juntar pagamentos de tipo, modo ou parcelas diferentes."); return; }
    selecionadas.forEach(function(r){ var ct = r.conta ? r.conta.rot : r.contaTxt; if(ct) ctas[ct] = 1; });
    if(Object.keys(ctas).length>1){ setMsg("Não dá para juntar pagamentos de contas diferentes. Acerte a conta antes."); return; }
    selecionadas.forEach(function(r, n){ if(r.novos.length) novoNaoSalvo = true; r.arqs.forEach(function(c){ if(!r.tira[c.url] && !opcoes.some(function(o){ return o.url===c.url; })) opcoes.push({url:c.url, nome:c.nome, rotulo:"Comprovante do pagamento "+(n+1), valor:cent(r.valor)}); }); });
    if(opcoes.length+selecionadas.reduce(function(t, r){ return t+r.novos.length; }, 0)>=2){ if(novoNaoSalvo){ setMsg("Salve o comprovante novo antes de juntar, para escolher o principal."); return; } setJun({opcoes:opcoes, esc:""}); return; }
    fazJuntar(""); };
  var previa = function(c){ var u = String(c.url||""), pdf = /pdf/i.test(c.nome||"") || /\.pdf(\?|$)/i.test(u) || /^data:application\/pdf/.test(u); return pdf ? e("iframe",{src:u, title:c.nome||"Comprovante", className:"h-56 w-full rounded-sm border border-white/20 bg-white"}) : e("img",{src:u, alt:c.nome||"Comprovante", loading:"lazy", decoding:"async", className:"h-56 w-full rounded-sm border border-white/20 bg-white/5 object-contain"}); };
  var modal = function(titulo, corpo, rodape){ return e("div",{className:"fixed inset-0 z-50 grid place-items-center bg-black/60 p-4", onClick:para}, e("div",{role:"dialog", "aria-label":titulo, className:"flex max-h-[90vh] w-full max-w-3xl flex-col gap-2 overflow-auto rounded-md border border-border bg-[#16213A] p-3 text-[13px] text-white"}, e("div",{className:"text-center font-semibold"}, titulo), corpo, e("div",{className:"flex justify-center gap-2"}, rodape))); };
  var separar = function(){ if(selecionadas.length!==1) return; var a = selecionadas[0], ix = rows.indexOf(a);
    var b = {k:"s"+(++seq), de:[], sep:a.de.length ? a.de[0] : null, fixa:false, forma:a.forma, parcelas:a.parcelas, valor:"", data:a.data, contaTxt:a.conta ? a.conta.rot : a.contaTxt, conta:a.de.length ? null : a.conta, arqs:[], tira:{}, novos:[], sel:false, orig:""};
    var l = rows.slice(); l.splice(ix+1, 0, b); setMsg(""); setRows(l); };
  var adicionar = function(){ setMsg(""); setRows(rows.concat([{k:"n"+(++seq), de:[], sep:null, fixa:false, forma:"pix", parcelas:1, valor:"", data:hoje(), contaTxt:"", conta:null, arqs:[], tira:{}, novos:[], sel:false, orig:""}])); };
  var retirar = function(){ if(!selecionadas.length) return; var ks = selecionadas.map(function(r){ return r.k; }); setMsg(""); setRows(rows.filter(function(r){ return ks.indexOf(r.k)<0; })); };

  var anexar = function(k){ alvoArq.current = k; if(arq.current){ arq.current.value = ""; arq.current.click(); } };
  var escolheu = function(ev){ var f = ev.target.files && ev.target.files[0], k = alvoArq.current; if(!f || !k) return;
    lerArquivo(f).then(function(a){ setRows(function(rs){ return rs.map(function(r){ return r.k===k ? Object.assign({}, r, {novos:r.novos.concat([{nome:a.nome, url:a.url}])}) : r; }); }); }, function(err){ setMsg((err && err.message) || "Não consegui ler o arquivo."); }); };
  var tiraComp = function(r){ var t = {}; r.arqs.forEach(function(c){ t[c.url] = true; }); muda(r.k, {tira:t, novos:[]}); };

  var salvar = function(){
    var vivas = rows.filter(function(r){ return !r.fixa && !excl[r.k]; }), ed = vivas.filter(function(r){ return !r.fora; }), edFora = vivas.filter(function(r){ return r.fora && sujo(r); }), ruim = "";
    ed.concat(edFora).forEach(function(r){ if(!(cent(r.valor)>0)) ruim = ruim || "Digite o valor de todos os pagamentos."; if(!r.fora && !r.de.length && !r.sep && !r.conta && r.forma!=="dinheiro") ruim = ruim || "Escolha a conta do pagamento novo."; if(r.fora && !r.conta && r.forma!=="dinheiro" && grupoF(r.forma)!==grupoF(r.o0.forma)) ruim = ruim || "Escolha a conta do pagamento que mudou de forma."; if(r.brinde && sujo(r) && !r.conta && grupoF(r.forma)!==grupoF(r.o0.forma)) ruim = ruim || "Escolha a conta da diferença do brinde na nova forma de pagamento."; if(r.dataTxt!=null && !RDT.test(r.dataTxt)) ruim = ruim || "Digite a data como DD/MM/AAAA."; });
    if(ruim){ setMsg(ruim); return; }
    var foraEdit = edFora.map(function(r){ return {chave:r.fora, forma:r.forma, parcelas:r.forma==="credito" || r.forma==="link" ? Math.max(1, Math.floor(Number(r.parcelas)||1)) : 1, valorCent:cent(r.valor), data:r.data!==r.data0 ? r.data : "", conta:r.conta, compNovo:r.novos, compTira:Object.keys(r.tira)}; });
    var linhas = ed.map(function(r){ return !sujo(r) ? {manter:true, de:r.de} : {de:r.de, sep:r.sep, forma:r.forma, parcelas:r.forma==="credito" || r.forma==="link" ? Math.max(1, Math.floor(Number(r.parcelas)||1)) : 1, valorCent:cent(r.valor), data:r.data!==r.data0 ? r.data : "", conta:r.conta, compNovo:r.novos, compTira:Object.keys(r.tira), compPrincipal:r.compEsc ? r.compEsc.url : "", compMotivo:r.compEscRot || ""}; });
    setSalvando(true); setMsg("");
    chamar("POST", "/pagamentos/editar-acerto", {lfId:lf ? lf.id : "", dpId:p.dpId || "", vez:p.vez || "", base:baseRef.current || "", linhas:linhas, foraEdit:foraEdit, fora:rows.filter(function(r){ return r.fora && excl[r.k]; }).map(function(r){ return r.fora; })}).then(function(r){ setSalvando(false); if(r && r.itens) p.aplicar(r.itens); p.fechar(); }, function(err){ setSalvando(false); setMsg((err && err.message) || "Não consegui salvar."); });
  };

  var para = function(ev){ ev.stopPropagation(); };
  // REFINAMENTO VISUAL (Marcus, 08/12/2026): a edição é a MESMA tabela do Direcionar (mesmas colunas, células e cabeçalho, vindos da tela por p.gr/p.cel/p.cab).
  // Só os textos viram campos. A barra (ações | totais | Cancelar e Salvar) é a primeira linha da tabela, na largura inteira.
  var cel = p.cel || CEL, cab = p.cab || CAB, maqs = p.maqs || [], curta = p.curta || function(t){ return t; };   // curta: a mesma escrita da conta da tabela normal (ex.: "Safra 59")
  // 09/12/2026 (Marcus): acabamento do modo edição: tudo com 18 px de altura, borda de 1 px, cantos pouco arredondados, centrado na linha; Cancelar e Salvar com a mesma largura
  var CP2 = "h-[18px] w-full min-w-0 self-center rounded-sm border bg-[#2a4272] px-1 text-center text-[11px] leading-none text-white outline-none focus:border-white ";
  var brd = function(m){ return m ? "border-[#f5c14b]" : "border-[#5b7db5]/70"; };   // campo alterado: borda âmbar discreta
  // 20/12/2026 (rodada Direcionar): grade própria do editor (10 colunas), sem depender do texto da grade da consulta. Mínimos menores (texto de 11 px) para Status e Ações caberem ao lado do resumo desde 1366 px; a coluna Ações usa o tamanho do maior botão e os botões quebram de linha.
  var GR_EDITOR = "1.5rem minmax(5.5rem,11fr) minmax(4.5rem,8fr) minmax(6rem,21fr) minmax(5.75rem,9fr) minmax(4.25rem,9fr) minmax(5.25rem,8fr) minmax(6.5rem,18fr) minmax(5rem,10fr) minmax(min-content,max-content)";
  var BV = "inline-flex h-[18px] shrink-0 items-center justify-center whitespace-nowrap border-0 bg-transparent px-1 text-[11px] leading-none text-white underline underline-offset-2 hover:text-primary";
  var BB = "inline-flex h-[18px] min-w-[70px] shrink-0 items-center justify-center whitespace-nowrap rounded-sm border border-white/30 bg-white/15 px-2 text-[11px] font-semibold leading-none text-white hover:bg-white/25 disabled:opacity-40";
  var BS = "inline-flex h-[18px] min-w-[70px] shrink-0 items-center justify-center whitespace-nowrap rounded-sm border border-[#93C5FD]/60 bg-[#3B82F6] px-2 text-[11px] font-semibold leading-none text-white hover:bg-[#60A5FA] disabled:cursor-not-allowed disabled:opacity-50";
  var ehMaq = function(f){ return f==="credito" || f==="debito"; };
  var modM = function(r, campo){ var o = r.o0; if(!o) return false;
    if(campo==="forma") return r.forma!==o.forma; if(campo==="conta") return !!r.conta && r.conta.rot!==o.conta; if(campo==="valor") return cent(r.valor)!==o.v;
    if(campo==="parcelas") return (Number(r.parcelas)||1)!==o.par; if(campo==="data") return r.data!==r.data0; return Object.keys(r.tira).length>0 || r.novos.length>0; };
  var trocaPag = function(r, pag, modo){ var f = pag==="maq" ? (modo || (ehMaq(r.forma) ? r.forma : "credito")) : pag, trocaGrupo = grupoF(f)!==grupoF(r.forma);
    var conta = trocaGrupo ? (ehMaq(f) && maqs.length===1 ? maqs[0].conta : null) : r.conta;
    muda(r.k, {forma:f, parcelas:f==="credito" || f==="link" ? r.parcelas : 1, conta:conta, contaTxt:trocaGrupo && (!r.de.length || f==="dinheiro") ? "" : r.contaTxt}); };
  var desfazer = function(r){ var o = rascunho(lf, maqs, p.fora).filter(function(x){ return x.k===r.k; })[0]; if(o) { setMsg(""); setRows(rows.map(function(x){ return x.k===r.k ? o : x; })); } };
  var COR_ST = {"Confirmado":"var(--positivo)", "Sem comprovante":"#f5c14b", "Conferência":"#E879F9", "Direcionado":"#60A5FA", "Já pago":"var(--positivo)", "Novo":"#f5c14b"};
  var celConta = function(r){ var txt = curta(r.conta ? r.conta.rot : r.contaTxt), m = modM(r, "conta");
    if(r.fixa) return txt || "—";
    if(r.forma==="dinheiro") return "—";
    if(ehMaq(r.forma) && maqs.length===1) return e("span",{className:m ? "rounded-md border border-[#f5c14b] px-1" : undefined, title:"Máquina do cadastro da representante"}, txt || curta(maqs[0].conta.rot));
    if(ehMaq(r.forma) && maqs.length>1){ var ix = -1; maqs.forEach(function(q, n){ if(ix<0 && (r.conta ? r.conta.rot===q.conta.rot : String(r.contaTxt||"").indexOf(q.nome)>=0)) ix = n; });
      return e("select",{value:String(ix), "aria-label":"Máquina", onChange:function(ev){ var q = maqs[Number(ev.target.value)]; if(q) muda(r.k, {conta:q.conta}); }, className:CP2+brd(m)}, ix<0 ? e("option",{value:"-1"}, txt || "Escolha a máquina") : null, maqs.map(function(q, n){ return e("option",{key:n, value:String(n)}, curta(q.conta.rot)); })); }
    return e("div",{className:"w-full min-w-0 [&_button]:!h-[18px] [&_button]:!min-h-[18px] [&_button]:!text-[11px] [&_button]:!leading-none [&_button]:!rounded-sm [&_button]:!border-[#5b7db5]/70"+(m ? " rounded-sm ring-1 ring-[#f5c14b]" : "")}, e(SeletorConta,{nos:r.forma==="link" ? p.arvore("link").filter(function(g){ return /^link/i.test(g.nome); }) : p.arvore(r.forma==="pix" ? "pix" : "maquininha"), centro:true, larg:580, texto:txt || "Escolha a conta", rotulo:"Conta de destino", vazio:!txt, compacto:true, onEscolher:function(v, cta){ muda(r.k, {conta:{id:v, cta:cta || "", rot:(r.forma!=="pix" && maquinaDaPontual(cta || "")) || p.rotulo(v, cta || "")}}); }})); };
  var barra = e("div",{key:"barra", className:"col-span-full flex min-h-[24px] min-w-0 items-center justify-between gap-2 bg-[var(--bloco-colunas)] px-2 text-white", onClick:para},
    e("div",{className:"flex shrink-0 items-center gap-1"},
      e("button",{type:"button", disabled:selecionadas.length<2, onClick:juntar, title:"Junta os pagamentos marcados em um só. Os comprovantes seguem juntos", className:BB}, "Juntar"),
      e("button",{type:"button", disabled:selecionadas.length!==1, onClick:separar, title:"Separa o pagamento marcado em duas partes", className:BB}, "Separar"),
      e("button",{type:"button", disabled:!lf, onClick:adicionar, title:lf ? "Adiciona um pagamento ao acerto" : "Este acerto não tem lançamento: não dá para adicionar", className:BB}, "Adicionar"),
      e("button",{type:"button", disabled:!selecionadas.length, onClick:retirar, title:"Retira os pagamentos marcados do acerto. O histórico fica guardado", className:BB}, "Retirar")),
    msg || p.bloqueio ? e("span",{className:"min-w-0 text-center leading-tight [&>span]:!whitespace-normal", title:msg || p.bloqueio}, e(AvisoMini,{erro:true}, msg || p.bloqueio))   // 20/12/2026: p.bloqueio = motivo da edição bloqueada (sem a vez, outra pessoa no acerto, fora da Conferência)
      : e("div",{className:"min-w-0 flex-1", "data-total-original":antes.current, "data-total-atualizado":agora, "data-diferenca":dif}),   // 09/12/2026 (Marcus): Total original, Total atualizado e Diferença saem da tela; o cálculo continua
    e("div",{className:"flex shrink-0 items-center gap-1"},
      e("button",{type:"button", disabled:salvando, onClick:p.fechar, title:"Descarta tudo que não foi salvo", className:BB}, "Cancelar"),
      e("button",{type:"button", disabled:salvando || !mexeu || !!p.bloqueio, onClick:salvar, title:p.bloqueio || "Grava todas as alterações de uma vez. Não confirma nenhum pagamento", className:BS}, salvando ? "Salvando" : "Salvar")));
  var modalJun = jun ? modal("Qual comprovante deseja manter como principal?",
    e("div",{className:"grid gap-2 sm:grid-cols-2"}, jun.opcoes.map(function(o, n){ return e("label",{key:o.url, className:"flex cursor-pointer flex-col gap-1 rounded-md border p-2 "+(jun.esc===o.url ? "border-primary bg-primary/10" : "border-border")}, e("span",{className:"flex items-center gap-2 font-semibold"}, e("input",{type:"radio", name:"compPrincipal", checked:jun.esc===o.url, onChange:function(){ setJun(Object.assign({}, jun, {esc:o.url})); }}), o.rotulo, " · ", BKC(o.valor/100)), previa(o)); })),
    [e("button",{key:"c", type:"button", onClick:function(){ setJun(null); }, className:BB}, "Voltar"), e("button",{key:"o", type:"button", disabled:!jun.esc, onClick:function(){ fazJuntar(jun.esc); }, title:"O outro comprovante sai da coluna, mas fica no histórico do pagamento. O arquivo não é apagado", className:BS}, "Juntar")]) : null;
  var modalHist = histAb ? modal("Histórico dos comprovantes",
    e("div",{className:"grid gap-2"}, histAb.itens.length ? histAb.itens.map(function(h, n){ var cm = h.para || h.de; return e("div",{key:n, className:"flex flex-col gap-1 rounded-md border border-border p-2"}, e("span",{className:"text-center text-[11px]"}, new Date(h.ts).toLocaleString("pt-BR")+" · "+({adicionado:"Anexado", substituido:"Substituído", removido:"Removido", principal:"Mantido como principal", revisado:"Revisado"}[h.acao] || h.acao)+" por "+(h.por||"—")+(h.motivo ? " · "+h.motivo : "")), cm ? previa(cm) : null); }) : e("span",{className:"text-center"}, "Sem histórico.")),
    e("button",{type:"button", onClick:function(){ setHistAb(null); }, className:BB}, "Fechar")) : null;
  return e(Fragment,null, modalJun, modalHist,
    e("div",{"data-editor-acerto":"1", className:"grid min-w-[49rem] content-start self-start gap-px bg-border pb-px [contain:inline-size] [grid-template-columns:var(--gr)] @[68rem]:col-span-9 @[68rem]:!min-w-0", style:{"--gr":GR_EDITOR, gridTemplateRows:"24px 30px"}, onClick:para},
      barra,
      e("input",{ref:arq, type:"file", accept:"image/*,application/pdf", className:"hidden", onChange:escolheu}),
      ["", "Pagamento", "Modo", "Conta", "Valor", "Parcelas", "Data", "Comprovante", "Status", "Ações"].map(function(t, i){ return e("div",{key:"h"+i, className:cab+(i===0 ? " !px-0" : "")+(i===9 ? " right-0 z-10" : "")}, t); }),
      rows.map(function(r){
        var x = !!excl[r.k], f = r.fixa || x, maq = ehMaq(r.forma), vivosA = r.arqs.filter(function(c){ return !r.tira[c.url]; }).concat(r.novos), tirou = Object.keys(r.tira).length>0;
        var st = x ? "Será excluído" : f && !(r.brinde && !r.okP) ? "Confirmado" : r.forma==="link" && p.linkSetor && p.linkSetor(cent(r.valor)/100) ? (vivosA.length ? "Confirmado" : "Sem comprovante") : !r.fora && !r.de.length && !r.sep ? "Novo" : r.st || "Direcionado";
        return e(Fragment,{key:r.k},
          e("div",{className:cel+" !px-0"}, f || r.fora || r.brinde ? null : e("input",{type:"checkbox", "aria-label":"Selecionar pagamento de "+BKC(numBR(r.valor)), checked:!!r.sel, onChange:function(ev){ muda(r.k, {sel:ev.target.checked}); }})),
          e("div",{className:cel}, f ? (r.forma==="pix" ? "Pix" : r.forma==="link" ? "Link" : r.forma==="dinheiro" ? "Dinheiro" : "Maquininha") :e("select",{value:maq ? "maq" : r.forma, "aria-label":"Pagamento", onChange:function(ev){ trocaPag(r, ev.target.value); }, className:CP2+brd(modM(r, "forma") && (maq!==ehMaq(r.o0.forma) || !maq))}, e("option",{value:"pix"}, "Pix"), e("option",{value:"maq"}, "Maquininha"), e("option",{value:"link"}, "Link"), r.brinde ? null : e("option",{value:"dinheiro"}, "Dinheiro"))),
          e("div",{className:cel}, !maq ? "—" : f ? (r.forma==="debito" ? "Débito" : "Crédito") : e("select",{value:r.forma, "aria-label":"Modo", onChange:function(ev){ trocaPag(r, "maq", ev.target.value); }, className:CP2+brd(modM(r, "forma"))}, e("option",{value:"credito"}, "Crédito"), e("option",{value:"debito"}, "Débito"))),
          e("div",{className:cel}, celConta(r)),
          e("div",{className:cel+" tabular-nums"+(x ? " line-through" : "")}, f ? BKC(numBR(r.valor)) : e("input",{type:"text", inputMode:"decimal", value:"R$ "+String(r.valor).replace(/^\s*R\$\s*/, ""), placeholder:"R$ 0,00", "aria-label":"Valor do pagamento", onChange:function(ev){ muda(r.k, {valor:ev.target.value.replace(/^\s*R\$?\s*/, "").replace(/[^0-9.,]/g, "")}); }, onBlur:function(){ if(cent(r.valor)>0) muda(r.k, {valor:BKC(numBR(r.valor)).replace(/^R\$\s*/, "")}); }, className:CP2+"tabular-nums "+brd(modM(r, "valor"))})),
          e("div",{className:cel}, r.forma==="pix" || r.forma==="dinheiro" ? "—" :r.forma==="debito" ? "1x" : f ? r.parcelas+"x" : e("input",{type:"number", min:1, max:24, value:r.parcelas, "aria-label":"Parcelas", onChange:function(ev){ muda(r.k, {parcelas:ev.target.value}); }, className:CP2+brd(modM(r, "parcelas"))+" !w-12"})),
          e("div",{className:cel+" tabular-nums"}, f ? (r.data ? r.data.split("-").reverse().join("/") : "—") : e("input",{type:"text", inputMode:"numeric", maxLength:10, placeholder:"DD/MM/AAAA", value:r.dataTxt!=null ? r.dataTxt : (r.data ? r.data.split("-").reverse().join("/") : ""), "aria-label":"Data do pagamento", onChange:function(ev){ var t = ev.target.value.replace(/[^0-9\/]/g, ""), m = RDT.exec(t); muda(r.k, m ? {dataTxt:t, data:m[3]+"-"+m[2]+"-"+m[1]} : {dataTxt:t}); }, className:CP2+"tabular-nums "+brd(modM(r, "data") || (r.dataTxt!=null && !RDT.test(r.dataTxt)))})),
          e("div",{className:cel+" flex-wrap !gap-0.5 !px-0.5 py-px"+(modM(r, "comp") ? " ring-1 ring-inset ring-[#f5c14b]" : "")},
            vivosA.length ? e("button",{type:"button", onClick:function(){ if(p.ver) p.ver(vivosA); }, title:"Abre o comprovante", className:BV}, vivosA.length>1 ? "Comprovante ("+vivosA.length+")" : "Comprovante") : f ? "—" : null,
            f ? null : e("button",{type:"button", onClick:function(){ anexar(r.k); }, title:"Anexa um comprovante a este pagamento", className:BV}, "Anexar"),
            (r.hist && r.hist.length) || r.compEsc ? e("button",{type:"button", onClick:function(){ setHistAb({itens:(r.hist || []).concat(r.compEsc ? [{ts:Date.now(), por:p.por || "Você", acao:"principal", de:null, para:r.compEsc, motivo:"Escolhido ao juntar: "+r.compEscRot}] : [])}); }, title:r.compEsc ? "Escolhido ao juntar: "+r.compEscRot+". Abre o histórico" : "Abre o histórico dos comprovantes", className:BV}, "Histórico") : null,
            f || !(vivosA.length || tirou) ? null : e("button",{type:"button", onClick:function(){ if(tirou) muda(r.k, {tira:{}}); else tiraComp(r); }, title:tirou ? "Põe de volta o comprovante retirado" : "Retira o comprovante deste pagamento. O histórico fica guardado", className:BV}, tirou ? "Repor" : "Retirar")),
          e("div",{className:cel+(st==="Confirmado" ? " whitespace-nowrap" : ""), title:r.fixa && r.motivo ? r.motivo : st==="Confirmado" && r.forma==="link" ? "Confirmado pelo setor de links" : st==="Sem comprovante" ? "O setor de links registrou o pagamento, mas falta o comprovante" : undefined, style:{color:x ? "var(--negativo)" : COR_ST[st]}}, st),
          e("div",{className:cel+" right-0 z-10 flex-wrap border-l border-border py-px"}, x ? e("button",{type:"button", onClick:function(){ marcaExcl(r.k, false); }, title:"Mantém este pagamento", className:BV}, "Desfazer") : null, r.brinde && !r.fixa ? e("span",{title:"Diferença do brinde: troca forma, conta, valor, data e comprovante. Para não cobrar, use o Isentar"}, "Brinde") : null, !r.fixa && !x && !r.brinde ? e("button",{type:"button", onClick:function(){ excluir(r); }, title:"Exclui só este pagamento do acerto. Vale ao Salvar; o histórico fica guardado", className:BV}, "Excluir") : null, !f && r.o0 && (r.k.charAt(0)==="o" || r.fora) && sujo(r) ? e("button",{type:"button", onClick:function(){ desfazer(r); }, title:"Volta este pagamento como estava", className:BV}, "Desfazer") : null, p.acoes && !f && !r.fora ? (function(){ var ac = p.acoes(); return ac && (ac.itens.length || ac.perigo.length) ? e(MenuAcoesLinha,{itens:ac.itens, perigo:ac.perigo}) : null; })() : null, r.fixa ? e("span",{title:r.motivo || "Pagamento travado: não se edita"}, "Travado") : null));   // 20/12/2026: a linha travada diz por quê (dica no Status e em Travado)
      })));
}

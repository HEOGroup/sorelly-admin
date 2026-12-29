// Sorelly Admin · montagem — components/acerto-manual.js
// JANELA DO ACERTO LANÇADO À MÃO (28/12/2026, Marcus): só os campos do dinheiro, sem peças. Usada no Consolidado dos representantes para lançar, ver e corrigir.
// 29/12/2026: a revendedora sai da busca da DevMaster; as condicionais dela aparecem para marcar; antes de salvar a janela confere na DevMaster e mostra o que não bate.
// 29/12/2026 (2ª parte, Marcus): cinco modalidades e a janela muda com o tipo; pagamentos em primeiro plano (tabela com conta, parcelas, valor e comprovante);
//   as condicionais são só marcadas (Retorno e Entregue) e cada entregue diz se voltou assinada; quem lança é a conta logada (sem o campo Quem recebeu).
// Só desenha: as regras moram em domain/acerto-manual.js. As mesmas peças das outras janelas do Consolidado (JanelaFluxo, LinhaCampo, Sel).
import { Bloco, Botao, CAMPO, MSG } from "@/apps/montagem/components/ficha-base";
import { JanelaFluxo, LinhaCampo, Pe, Sel } from "@/apps/montagem/components/consolidado-fluxo";
import { BuscaRevendedora, situacaoCond } from "@/apps/montagem/components/busca-revendedora";
import { comprovanteBotao } from "@/apps/montagem/components/comprovante-botao";
import { assinaturaConferida, ehDeKit, mesmaRep, numero, numerosDe, repDasCondicionais, sugerirCondicionais } from "@/apps/montagem/domain/acerto-condicionais";
import { TIPOS_MANUAL, assDe, faltasDoManual, formDoManual, pagaParcelas, pagamentoDoManual, pedePromissoria, pedeTermo, repetidoDoManual, temAcerto, temCondNova, temOkFinanceiro, totalDoForm } from "@/apps/montagem/domain/acerto-manual";
import { escolherArquivos, prepararComprovantes } from "@/apps/montagem/lib/anexar-comprovante";
import { chamar } from "@/apps/montagem/lib/api";
import { fmtDataBR } from "@/apps/montagem/domain/comissoes";
import { BKC as BK, isoDia } from "@/apps/montagem/lib/format";
import { nomePropio } from "@/apps/montagem/lib/nome-conta";
import { MoneyInput } from "@/apps/montagem/ui/input";
import { e, useEffect, useRef, useState } from "@/shared/react";

var SEM_FORMA = ["acerto_loja"];   // "Acerto com loja" não é pagamento
var DIN = "[&&]:!h-[22px] [&&]:!w-full [&&]:!rounded [&&]:!border-white/40 [&&]:!bg-white/10 [&&]:!px-1 [&&]:!text-center [&&]:!text-[11px] [&&]:!text-white";
var XIS = "grid h-[22px] w-6 shrink-0 place-items-center rounded border border-white/40 hover:bg-white/20", CEL = "flex min-w-0 items-center justify-center border-r border-white/[.18] px-1 py-[2px] text-center text-[11px] leading-tight last:border-r-0 ";
var limpa = function(t){ return String(t||"").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim(); };
var r2 = function(n){ return Math.round((n||0)*100)/100; };
var fundo = function(i){ return i%2 ? "bg-[#1D3153]" : "bg-[#172643]"; };
var SIMNAO = [["", "Escolha"], ["sim", "Sim"], ["nao", "Não"]];
var CampoCima = function(t, ctl, cls){ return e("div",{key:t, className:"flex min-w-0 flex-col gap-[3px] px-2 py-1 "+(cls||"")}, e("span",{className:"text-center text-[#B9C6D6]"}, t), ctl); };

// Condicionais da revendedora, da DevMaster: marca a que voltou (Retorno) e a que foi entregue (Entregue) e diz se a entregue está assinada.
// Mostra as emitidas até 120 dias antes do atendimento e as já marcadas; o resto abre em "Ver todas".
function TabelaConds(p){
  var ts = useState(false), todas = ts[0], setTodas = ts[1], conds = numerosDe(p.f.conds), novas = numerosDe(p.f.novas), ac = temAcerto(p.f.tipo), nv = temCondNova(p.f.tipo), base = p.f.atendimento || isoDia(new Date());
  var corte = isoDia(new Date(new Date(base+"T12:00:00").getTime()-120*86400000)), marcada = function(c){ return conds.indexOf(c.n)>=0 || novas.indexOf(c.n)>=0; };
  var perto = p.lista.filter(function(c){ return c.emissao>=corte || marcada(c); }).sort(function(a, b){ return (marcada(b) ? 1 : 0)-(marcada(a) ? 1 : 0); }), ver = todas ? p.lista : perto.slice(0, Math.max(6, conds.length+novas.length)), sobra = p.lista.length-ver.length;
  var cols = {gridTemplateColumns:"minmax(7rem,1.6fr) 4.25rem minmax(4.6rem,1fr) "+(ac ? "minmax(4.4rem,.8fr) 3.1rem" : "")+(nv ? " 3.6rem 5.4rem" : "")};
  var marcar = function(k, n, rot){ var l = k==="conds" ? conds : novas, on = l.indexOf(n)>=0; return e("label",{className:CEL+"cursor-pointer"}, e("input",{type:"checkbox", checked:on, disabled:p.trava, "aria-label":rot+" "+n, className:"size-3.5 accent-[#E8B84B]", onChange:function(){
    var outro = k==="conds" ? "novas" : "conds", lo = k==="conds" ? novas : conds, o = {}; o[k] = (on ? l.filter(function(x){ return x!==n; }) : l.concat([n])).join(", "); if(!on) o[outro] = lo.filter(function(x){ return x!==n; }).join(", "); p.mudar(o); }})); };
  return e("div",{className:"overflow-x-auto border-b border-white/[.18] [scrollbar-width:thin]"}, e("div",{className:nv ? "min-w-[29rem]" : ""},
    e("div",{className:"grid bg-[#25437A] font-medium", style:cols}, ["Condicional", "Emissão", "Situação"].concat(ac ? ["Vendido", "Retorno"] : [], nv ? ["Entregue", "Assinada"] : []).map(function(t){ return e("span",{key:t, className:CEL+"min-h-[22px]"}, t); })),
    ver.map(function(c, i){ var outra = p.f.repCod && ehDeKit(c) && !mesmaRep(p.reps, c.rep, p.f.repCod), dada = nv && novas.indexOf(c.n)>=0, a = assDe(p.f, c.n);
      return e("div",{key:c.n, className:"grid min-h-6 border-t border-white/[.18] "+fundo(i), style:cols},
        e("span",{className:CEL+"flex-wrap gap-x-1"}, e("b",{className:"tabular-nums"}, c.n), e("span",null, c.tipo), ehDeKit(c) && (outra || !p.f.repCod) && e("span",{className:outra ? "text-warning" : ""}, "· "+c.repNome)),
        e("span",{className:CEL+"tabular-nums"}, fmtDataBR(c.emissao)), e("span",{className:CEL}, situacaoCond(c)),
        ac && e("span",{className:CEL+"whitespace-nowrap tabular-nums"}, c.st==="A" ? "—" : BK(c.vendido)), ac && marcar("conds", c.n, "Retorno da condicional"), nv && marcar("novas", c.n, "Entregue a condicional"),
        nv && e("span",{className:CEL}, !dada ? "—" : p.trava ? (a==null ? "—" : a ? "Sim" : "Não") : e(Sel,{rotulo:"Condicional "+c.n+" assinada", valor:a==null ? "" : a ? "sim" : "nao", ops:SIMNAO, aoMudar:function(v){ var m = Object.assign({}, p.f.ass); if(v==="") delete m[numero(c.n)]; else m[numero(c.n)] = v==="sim"; p.mudar({ass:m}); }}))); }),
    !p.lista.length && e("div",{className:MSG}, "Esta revendedora não tem condicional na DevMaster"),
    (sobra>0 || todas) && e("div",{className:"flex justify-center border-t border-white/[.18] bg-[#172643] py-1"}, e(Botao,{onClick:function(){ setTodas(!todas); }}, todas ? "Ver só as recentes" : "Ver todas ("+p.lista.length+")"))));
}

// PAGAMENTOS (29/12/2026, Marcus: "a informação mais importante do lançamento manual"): Forma | Conta ou destino | Parcelas | Valor | Comprovante, uma linha para cada pagamento.
// As formas e as contas são as do cadastro (Direcionar e Pagamentos). Registrar aqui não cria pedido em Pagamentos nem confirma o recebimento: quem confirma é o Financeiro.
var COLS_PG = {gridTemplateColumns:"minmax(6.5rem,1fr) minmax(8rem,1.45fr) 4rem minmax(5.6rem,.8fr) 5.6rem 1.9rem"};
function TabelaPagamentos(p){
  var f = p.f, um = f.pagamentos.length===1, es = useState(null), est = es[0], setEst = es[1];   // est = {i, lendo | erro}
  var soma = r2(f.pagamentos.reduce(function(t, x){ return t+(x.valor||0); }, 0)), total = totalDoForm(f), saldo = r2(total-soma);
  var valores = function(o){ var y = Object.assign({}, f, o); if(um) o.pagamentos = [Object.assign({}, f.pagamentos[0], {valor:totalDoForm(y)})]; p.mudar(o); };   // uma forma só = o total inteiro
  var muda = function(i, patch){ p.mudar({pagamentos:f.pagamentos.map(function(x, j){ return j===i ? Object.assign({}, x, patch) : x; })}); };
  var anexar = function(i){ escolherArquivos(function(l){ setEst({i:i, lendo:true}); prepararComprovantes(l.slice(0, 1), {local:true}).then(function(o){ if(o.prontos[0]){ setEst(null); p.anexar(i, o.prontos[0]); } else setEst({i:i, erro:(o.erros[0]||{}).msg || "Não consegui usar este arquivo"}); }); }); };
  var txt = function(v, cls){ return e("span",{className:"block min-w-0 break-words text-center "+(cls||"")}, v); };
  return e(Bloco,{t:"Pagamentos"},
    e("div",{className:"grid grid-cols-2 border-b border-white/[.18] bg-[#1F3358] sm:grid-cols-4"},
      CampoCima("Valor do acerto", p.trava ? txt(BK(f.valor), "font-semibold tabular-nums") : e(MoneyInput,{noFim:true, value:f.valor, label:"Valor do acerto", className:DIN, onChange:function(v){ valores({valor:v}); }})),
      CampoCima("Materiais e cobranças", p.trava ? txt(BK(f.cobrancas||0), "tabular-nums") : e(MoneyInput,{noFim:true, value:f.cobrancas||0, label:"Materiais e cobranças", className:DIN, onChange:function(v){ valores({cobrancas:v}); }}), "border-l border-white/[.18]"),
      CampoCima("Total informado", e("b",{className:"flex h-[22px] items-center justify-center tabular-nums text-success"}, BK(soma)), "border-l border-white/[.18]"),
      CampoCima(saldo<-0.009 ? "Passou do acerto" : "Saldo restante", e("b",{className:"flex h-[22px] items-center justify-center tabular-nums "+(Math.abs(saldo)<=0.009 ? "" : saldo>0 ? "text-warning" : "text-destructive")}, BK(Math.abs(saldo))), "border-l border-white/[.18]")),
    e("div",{className:"overflow-x-auto [scrollbar-width:thin]"}, e("div",{className:"min-w-[33rem]"},
      e("div",{className:"grid bg-[#25437A] font-medium", style:COLS_PG}, ["Forma de pagamento", "Conta ou destino", "Parcelas", "Valor", "Comprovante", ""].map(function(t, i){ return e("span",{key:i, className:CEL+"min-h-[22px]"}, t); })),
      f.pagamentos.map(function(x, i){ var fo = p.formas.find(function(y){ return y.k===x.forma; }), cs = (fo && fo.descricoes) || [], q = "do pagamento "+(i+1), an = x.anexo && x.anexo.dados;
        if(x.descricao && cs.indexOf(x.descricao)<0) cs = cs.concat([x.descricao]);
        return e("div",{key:i, className:"grid min-h-[28px] border-t border-white/[.18] "+fundo(i), style:COLS_PG},
          e("span",{className:CEL}, p.trava ? txt(fo ? fo.label : x.forma) : e(Sel,{rotulo:"Forma "+q, valor:x.forma, ops:[["", "Escolha"]].concat(p.formas.map(function(y){ return [y.k, y.label]; })), aoMudar:function(v){ var y = p.formas.find(function(z){ return z.k===v; }); muda(i, {forma:v, descricao:y && y.descricoes.length===1 ? y.descricoes[0] : "", parcelas:1}); }})),
          e("span",{className:CEL}, p.trava || !fo ? txt(x.descricao || "—") : e(Sel,{rotulo:"Conta "+q, valor:x.descricao, ops:[["", "Escolha a conta"]].concat(cs.map(function(c){ return [c, c]; })), aoMudar:function(v){ muda(i, {descricao:v}); }})),
          e("span",{className:CEL}, !pagaParcelas(x.forma) ? "—" : p.trava ? (x.parcelas||1)+"x" : e(Sel,{rotulo:"Parcelas "+q, valor:String(x.parcelas||1), ops:[1,2,3,4,5,6,7,8,9,10,11,12].map(function(n){ return [String(n), n+"x"]; }), aoMudar:function(v){ muda(i, {parcelas:Number(v)}); }})),
          e("span",{className:CEL}, p.trava ? txt(BK(x.valor), "whitespace-nowrap tabular-nums") : e(MoneyInput,{noFim:true, value:x.valor, label:"Valor "+q, className:DIN, onChange:function(v){ muda(i, {valor:v}); }})),
          e("span",{className:CEL+"gap-1"}, est && est.i===i && est.lendo ? "Lendo" : an ? [e("span",{key:"v"}, comprovanteBotao({estado:"ver", arqs:[{url:an, nome:x.anexo.nome, tipo:x.anexo.tipo}], revisar:[]}, {valor:x.valor})), !p.trava && e("button",{key:"t", type:"button", "aria-label":"Tirar o comprovante "+q, title:"Tirar o comprovante", className:"px-1 hover:text-destructive", onClick:function(){ muda(i, {anexo:null}); }}, "×")]
            : p.trava || x.forma==="dinheiro" ? "—" : e("button",{type:"button", className:"underline decoration-dotted underline-offset-2 hover:decoration-solid", onClick:function(){ anexar(i); }}, "Anexar")),
          e("span",{className:CEL}, !p.trava && !um && e("button",{type:"button", "aria-label":"Tirar o pagamento "+(i+1), title:"Tirar", className:XIS+" !w-5", onClick:function(){ p.mudar({pagamentos:f.pagamentos.filter(function(y, j){ return j!==i; })}); }}, "×"))); }))),
    est && est.erro && e("div",{role:"alert", className:MSG+" font-semibold text-destructive"}, est.erro),
    p.notas.length>0 && e("div",{className:MSG+" tabular-nums"}, "Nota na DevMaster: "+p.notas.map(function(x){ return BK(x.acerto)+" em "+fmtDataBR(x.data); }).join(" · ")),
    !p.trava && e("div",{className:"flex justify-center bg-[#172643] py-1"}, e(Botao,{onClick:function(){ p.mudar({pagamentos:f.pagamentos.concat([{forma:"", descricao:"", valor:Math.max(0, saldo)}])}); }}, "Adicionar pagamento")));
}

// p = {r (corrigir) | null, estado, usuario, pode, vc, reps:[{codigo,nome}], fechar, salvar(f, ciente), excluir}
export function JanelaAcertoManual(p){
  var hoje = isoDia(new Date());
  var fs = useState(function(){ return p.r ? formDoManual(p.r) : {data:hoje, rep:"", repCod:"", rev:"", codRev:"", atendimento:"", tipo:"acerto", conds:"", novas:"", ass:{}, divergencias:[], motivo:"", prom:"", termo:"", valor:0, cobrancas:0, pagamentos:[{forma:"", descricao:"", valor:0}]}; }), f = fs[0], setF = fs[1];
  var ts = useState(false), tentou = ts[0], setTentou = ts[1], xs = useState(false), excluir = xs[0], setExcluir = xs[1];
  var trava = !p.pode || (p.r && temOkFinanceiro(p.r)), muda = function(patch){ setF(Object.assign({}, f, patch)); }, lote = p.r && p.r.manual && p.r.manual.lote, porConferir = !!(lote && !(p.r.recebimento && p.r.recebimento.ok));
  var formas = (p.estado.formasPagamento||[]).filter(function(x){ return SEM_FORMA.indexOf(x.k)<0 && (x.descricoes||[]).length; });
  // DEVMASTER: dd = condicionais e notas da revendedora escolhida · cf = última conferência {ass, r | erro}
  var ds = useState(null), dd = ds[0], setDd = ds[1], cs = useState(null), cf = cs[0], setCf = cs[1], vs = useState(false), lendo = vs[0], setLendo = vs[1], ls = useState(0), vezLer = ls[0], setVezLer = ls[1];
  var mexeu = useRef(!!p.r), achada = useRef(""), repMao = useRef(!!p.r), assIni = useRef(p.r ? assinaturaConferida(formDoManual(p.r)) : ""), cod = numero(f.codRev);
  var lista = dd && dd.cod===cod && dd.lista ? dd.lista : null, ass = assinaturaConferida(f), semMudar = !!p.r && ass===assIni.current;
  useEffect(function(){ if(!cod) return; var vivo = true; setDd(function(x){ return x && x.cod===cod ? Object.assign({}, x, {erro:""}) : {cod:cod}; });
    chamar("GET", "/consolidado/acerto-manual?cod="+f.codRev+"&atendimento="+(f.atendimento||"")).then(function(r){ if(vivo) setDd(Object.assign({cod:cod}, r)); }).catch(function(x){ if(vivo) setDd(function(y){ return Object.assign({}, y, {cod:cod, erro:x.message || "A DevMaster não respondeu"}); }); });
    return function(){ vivo = false; }; }, [cod, f.atendimento, vezLer]);
  // sugestão pelas datas, só enquanto ninguém marcou à mão; a representante vem das condicionais, só enquanto ninguém escolheu
  useEffect(function(){ if(!lista || trava) return; setF(function(x){
    if(numero(x.codRev)!==cod) return x; var o = {}, g = sugerirCondicionais(lista, x); if(!mexeu.current && x.atendimento){ var a0 = ac ? achada.current : ""; o.conds = (a0 && g.conds.indexOf(a0)<0 ? [a0] : g.conds).join(", "); o.novas = g.novas.join(", "); }
    var y = Object.assign({}, x, o); if(!repMao.current){ var c = repDasCondicionais(lista, numerosDe(y.conds), numerosDe(y.novas), reps), q = reps.find(function(z){ return String(z.codigo)===String(c); }); o.rep = q ? q.nome : ""; o.repCod = q ? String(q.codigo) : ""; }
    return Object.keys(o).some(function(k){ return o[k]!==x[k]; }) ? Object.assign({}, x, o) : x; }); }, [lista, f.atendimento, f.tipo, f.conds, f.novas]);
  var conferir = function(x){ return chamar("GET", "/consolidado/acerto-manual?conferir="+encodeURIComponent(JSON.stringify({codRev:x.codRev, rev:x.rev, repCod:x.repCod, tipo:x.tipo, atendimento:x.atendimento, conds:numerosDe(x.conds), novas:numerosDe(x.novas), valor:x.valor})))
    .then(function(r){ return {ass:assinaturaConferida(x), r:r}; }).catch(function(z){ return {ass:assinaturaConferida(x), erro:(z && z.message) || "A DevMaster não respondeu"}; }); };
  useEffect(function(){ if(trava || !cod || semMudar || !(numerosDe(f.conds).length || numerosDe(f.novas).length)) return; var vivo = true, t = setTimeout(function(){ conferir(f).then(function(c){ if(vivo) setCf(c); }); }, 600); return function(){ vivo = false; clearTimeout(t); }; }, [ass]);
  var cfa = cf && cf.ass===ass ? cf : null, ver = semMudar ? {bloqueios:[], divergencias:f.divergencias||[], avisos:[]} : (cfa && cfa.r) || {bloqueios:[], divergencias:[], avisos:[]};
  var escolher = function(x){ mexeu.current = false; achada.current = x.st!=="A" ? x.n : ""; setCf(null); setF(Object.assign({}, f, {codRev:x.cod, rev:x.nome, conds:ac ? achada.current : "", novas:"", ass:{}, divergencias:[], motivo:""})); };   // a encerrada achada pelo número já entra; a aberta só identifica a revendedora
  var trocar = function(){ mexeu.current = false; setCf(null); setDd(null); setF(Object.assign({}, f, {codRev:"", rev:"", conds:"", novas:"", ass:{}, divergencias:[], motivo:""})); };
  var reps = p.reps.filter(function(x){ return limpa(x.nome)!=="sorelly"; }).slice().sort(function(a, b){ return a.nome.localeCompare(b.nome); });
  var ac = temAcerto(f.tipo), faltas = faltasDoManual(f, hoje), rep = trava ? null : repetidoDoManual(p.estado.acertosConsignado, f, p.r && p.r.id), paga = pagamentoDoManual(p.estado, f.rep, f.data);
  var sel = function(rot, valor, ops, fn){ return trava ? e("span",{className:"block text-center"}, (ops.find(function(o){ return String(o[0])===String(valor); })||["", "—"])[1]) : e(Sel,{rotulo:rot, valor:valor, ops:ops, aoMudar:fn}); };
  var salvar = function(){ setTentou(true); if(lendo || faltas.length || (rep && rep.bloqueia)) return;
    var vai = function(r){ if(r.bloqueios.length) return; var x = Object.assign({}, f, {pagamentos:ac ? f.pagamentos : [], divergencias:r.divergencias}); if(faltasDoManual(x, hoje).length) return; p.salvar(x, !!rep); };
    if(semMudar) return vai(ver); if(cfa && cfa.r) return vai(cfa.r);
    setLendo(true); conferir(f).then(function(c){ setLendo(false); setCf(c); if(c.r) vai(c.r); }); };   // sem a DevMaster nada é salvo; o que foi digitado continua na janela
  var semMotivo = ver.divergencias.length>0 && String(f.motivo||"").trim().length<4;
  var aviso = rep && rep.bloqueia ? rep.txt : ver.bloqueios.length ? "" : cfa && cfa.erro ? cfa.erro+". Nada foi salvo. Tente de novo" : tentou && faltas.length ? faltas[0] : tentou && semMotivo ? "Escreva o motivo da divergência" : "";
  if(excluir) return e(JanelaFluxo,{t:"Excluir lançamento", fechar:function(){ setExcluir(false); }}, e("div",{className:MSG+" font-semibold"}, nomePropio(f.rev)+" · "+fmtDataBR(f.data)+(ac ? " · "+BK(f.valor) : "")),
    Pe(e(Botao,{onClick:function(){ setExcluir(false); }}, "Voltar"), e(Botao,{principal:true, onClick:p.excluir}, "Excluir")));
  var data = function(k, rot, max){ return e("input",{type:"date", value:f[k], max:max, disabled:trava, "aria-label":rot, className:CAMPO+" [color-scheme:dark]", onChange:function(ev){ var o = {}; o[k] = ev.target.value; muda(o); }}); };
  var pronto = !!f.codRev || trava, docs = pedePromissoria(f.tipo) || pedeTermo(f.tipo), rec = (p.r && p.r.recebimento) || {}, m = (p.r && p.r.manual) || {};
  var linha = function(k, t, cls){ return e("div",{key:k, className:MSG+(cls||"")}, t); };
  var blocoConds = e(Bloco,{key:"c", t:temCondNova(f.tipo) ? (ac ? "Condicionais: retorno e entrega" : "Condicional entregue") : "Condicionais que voltaram"},
    cod && !lista && e("div",{role:"status", className:MSG+(dd && dd.erro ? " gap-2 font-semibold text-destructive" : "")}, dd && dd.erro ? [e("span",{key:"t"}, dd.erro), e(Botao,{key:"b", onClick:function(){ setVezLer(vezLer+1); }}, "Tentar de novo")] : "Buscando as condicionais"),
    lista && e(TabelaConds,{f:f, lista:lista, reps:(dd && dd.reps)||[], trava:trava, mudar:function(o){ if(!("ass" in o)) mexeu.current = true; muda(o); }}),
    ver.bloqueios.map(function(t){ return e("div",{key:t, role:"alert", className:MSG+" font-semibold text-destructive"}, t); }),
    ver.divergencias.map(function(x){ return linha(x.k, x.txt, " font-semibold text-warning"); }),
    ver.avisos.map(function(t){ return linha(t, t); }),
    ver.divergencias.length>0 && LinhaCampo("Motivo", trava ? e("span",{className:"block text-center"}, f.motivo) : e("input",{value:f.motivo, maxLength:200, "aria-label":"Motivo da divergência", className:CAMPO, onChange:function(ev){ muda({motivo:ev.target.value}); }})));
  var blocoDocs = docs && e(Bloco,{key:"d", t:"Documentos"},
    pedePromissoria(f.tipo) && LinhaCampo("Promissória", sel("Promissória", f.prom, [["", "Escolha"], ["sim", "Assinada"], ["nao", "Não assinada"]], function(v){ muda({prom:v}); })),
    pedeTermo(f.tipo) && LinhaCampo("Termo de entrega", sel("Termo de entrega", f.termo, [["", "Escolha"], ["sim", "Assinado"], ["nao", "Não assinado"]], function(v){ muda({termo:v}); })));
  var blocoHist = p.r && e(Bloco,{key:"h", t:"Histórico"},
    lote && linha("lt", "Da planilha, linha "+lote.linha+(lote.assinado ? " · anotado como "+String(lote.assinado).toLowerCase() : "")),
    m.recebeu && m.recebeu.nome && linha("rc", "Recebido na época por "+nomePropio(m.recebeu.nome)),
    lote && lote.obs && linha("lo", lote.obs),
    m.remunerado && linha("lr", "Comissão já paga pela DevMaster: "+BK(m.remunerado.valor)+(m.remunerado.vencs.length ? " em "+m.remunerado.vencs.map(function(d){ return d.split("-").reverse().join("/"); }).join(", ") : "")),
    linha("lp", (lote ? "Importado em " : "Lançado por "+nomePropio(m.por)+" em ")+new Date(m.em).toLocaleString("pt-BR", {dateStyle:"short", timeStyle:"short"})),
    rec.ok && lote && linha("cf", "Conferido por "+nomePropio(rec.quem)+" em "+new Date(rec.em).toLocaleDateString("pt-BR")),
    (m.hist||[]).map(function(h, i){ return linha("h"+i, "Corrigido por "+nomePropio(h.por)+" em "+new Date(h.em).toLocaleDateString("pt-BR")+": "+(h.mudou.length ? h.mudou.map(function(x){ return x[0]+" de "+x[1]+" para "+x[2]; }).join(" · ") : "sem mudança")); }),
    temOkFinanceiro(p.r) && linha("ok", "Com o OK do Financeiro", " font-semibold text-success"));
  return e(JanelaFluxo,{t:p.r ? "Lançamento manual" : "Lançar acerto", fechar:p.fechar, larga:"total"},
    e("div",{className:"grid grid-cols-2 border-b border-white/[.18] bg-[#1F3358] md:grid-cols-[1.25fr_1.7fr_1.35fr_1fr_1fr]"},
      CampoCima("Tipo", sel("Tipo", f.tipo, TIPOS_MANUAL, function(v){ muda({tipo:v}); })),
      CampoCima("Revendedora", pronto ? e("div",{className:"flex min-h-[22px] items-center gap-1"}, e("b",{className:"min-w-0 flex-1 text-center"}, nomePropio(f.rev)+(f.codRev ? " · "+numerosDe(f.codRev)[0] : "")), !trava && e("button",{type:"button", "aria-label":"Trocar a revendedora", title:"Trocar", onClick:trocar, className:XIS}, "×")) : e("span",{className:"flex h-[22px] items-center justify-center"}, "Busque abaixo")),
      CampoCima("Representante", sel("Representante", f.repCod, [["", "Escolha"]].concat(reps.map(function(x){ return [String(x.codigo), nomePropio(x.nome)+" · "+x.codigo]; })), function(v){ repMao.current = !!v; var x = reps.find(function(y){ return String(y.codigo)===v; }); muda({rep:x ? x.nome : "", repCod:x ? String(x.codigo) : ""}); })),
      CampoCima("Data do atendimento", data("atendimento", "Data do atendimento", f.data || hoje)),
      CampoCima("Entrega na Sorelly", data("data", "Entrega do kit na Sorelly", hoje))),
    !pronto && e(BuscaRevendedora,{rep:f.repCod, escolher:escolher}),
    !f.codRev && p.r && !trava && linha("ln", "Lançado como "+nomePropio(p.r.rev)+". Escolha no cadastro", " font-semibold text-warning"),
    porConferir && linha("pc", "Veio da planilha. Ninguém conferiu os documentos ainda", " font-semibold text-warning"),
    pronto && (ac ? e("div",{className:"grid grid-cols-1 items-stretch lg:grid-cols-[minmax(0,53fr)_minmax(0,47fr)]"},
        e("div",{className:"flex min-w-0 flex-col border-white/[.38] lg:border-r"}, e(TabelaPagamentos,{f:f, formas:formas, trava:trava, notas:(dd && dd.cod===cod && dd.notas) || [], mudar:muda, anexar:function(i, an){ setF(function(x){ return Object.assign({}, x, {pagamentos:x.pagamentos.map(function(y, j){ return j===i ? Object.assign({}, y, {anexo:an}) : y; })}); }); }}), blocoDocs),
        e("div",{className:"flex min-w-0 flex-col"}, blocoConds, blocoHist))
      : e("div",{className:"grid grid-cols-1 items-stretch lg:grid-cols-[minmax(0,60fr)_minmax(0,40fr)]"}, e("div",{className:"flex min-w-0 flex-col border-white/[.38] lg:border-r"}, blocoConds), e("div",{className:"flex min-w-0 flex-col"}, blocoDocs, blocoHist))),
    paga && linha("pg", "Comissão no pagamento de "+fmtDataBR(paga)+(paga<=hoje ? ", que já passou" : ""), paga<=hoje ? " font-semibold text-warning" : ""),
    aviso ? e("div",{role:"alert", className:MSG+" font-semibold text-destructive"}, aviso) : rep && linha("rp", rep.txt, " font-semibold text-warning"),
    e("div",{className:"sticky bottom-0 z-10 border-t border-white/[.38] bg-[#172643]"}, Pe(e(Botao,{onClick:p.fechar}, trava ? "Fechar" : "Cancelar"), !trava && p.r && e(Botao,{onClick:function(){ setExcluir(true); }}, "Excluir"),
      !trava && e(Botao,{principal:true, desabilitado:lendo, onClick:salvar}, lendo ? "Conferindo" : rep && !rep.bloqueia ? "Salvar mesmo assim" : porConferir ? "Conferi os documentos e salvar" : "Salvar"))));
}

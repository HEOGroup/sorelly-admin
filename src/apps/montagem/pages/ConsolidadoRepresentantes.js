// Sorelly Admin — pages/ConsolidadoRepresentantes.js
// Representantes & Kits › Consolidado: CONTROLE do que entrou. Tudo que a representante preenche no app (acerto, kit novo, reposição)
// aparece aqui sozinho e fica pendente até trazer na empresa: o agendamento confere e dá o OK. A comissão e as contas (Point, link…) ficam só em Comissões.
// O agendamento vê quantidades e o que precisa conferir, nunca os totais de valores (veTotais em domain/equipe.js).
// VISUAL REFEITO em 23/11/2026 (Marcus: "nas novas regras", igual a Contas a pagar): um bloco azul (BlocoPainel), barra em forma de tabela com menus suspensos
// e UMA TabelaPlanilha com filtro e ordem no nome de cada coluna. Sem blocos de números no topo: o total fica na última linha da tabela.
// As contas (linha, relogio, receber) e as ações (CONSREP_RECEBER, RETORNO_BIPAR, COMIS_TERMO) são as mesmas de antes.
import { BlocoPainel, PADRAO_BLOCOS } from "@/apps/montagem/components/bloco-painel";
import { Janela, Pagina } from "@/apps/montagem/components/padrao";
import { BarraMini, BarraTabela, CelulaBarra, BuscaMini, CLS_FINA_ESPACO, CampoMini, PAGINA_CHEIA } from "@/apps/montagem/components/planilha-cheia";
import { TabelaPlanilha } from "@/apps/montagem/components/tabela-planilha";
import { analisar, comisEfetiva, devidoDe, itensComissao, pagoDe, prazoPendente, statusDe, taxaDe, totalDividaAnterior } from "@/apps/montagem/domain/comissoes";
import { conferirBrindes, multaPendenteVale } from "@/apps/montagem/domain/consignado";
import { GRUPOS_CONTA, grupoDaConta } from "@/apps/montagem/domain/contas-grupos";
import { AGENDAMENTO, BIPADORAS, BIPA_RETORNO_PADRAO, FINANCEIRO, SUPERVISORA, nomeDe, papelDe, grupoDe, ENCOMENDAS_IDS, podeAgendar, podeBipRetorno, podeFinanceiro, veTotais } from "@/apps/montagem/domain/equipe";
import { corDaFila, podeBiparRetorno, qtdFila } from "@/apps/montagem/domain/retornos";
import { bipagemLiberada, categoriaProx, conciliacaoDe, etapaOperacional, faturamentoLiberado, setConciliacao, textoProxMes, travaProxMes } from "@/apps/montagem/domain/conciliacao-retornos";
import { BKC as BK, isoDia } from "@/apps/montagem/lib/format";
import { buscarAnexo } from "@/apps/montagem/lib/anexo";
import { pedeConta, pedidoDe, comissaoEfetiva } from "@/apps/montagem/domain/pagamento-rep";
import { acertoPorPeca, condsParaBuscar, pecasRetornadasDoAcerto, pecasVendidasDoAcerto } from "@/apps/montagem/domain/pecas-vendidas";
import { dadosDaConta } from "@/apps/montagem/lib/chave-da-parte";
import { nomePropio, rotuloContaPadrao, rotuloDestino } from "@/apps/montagem/lib/nome-conta";
import { SeletorConta } from "@/apps/montagem/components/seletor-conta";
import { dataReferencia, posicaoEm } from "@/apps/montagem/domain/saldos-contas";
import { TIPOS_DESTINO, hojeIsoCp } from "@/apps/montagem/domain/controle-pagamentos";
import { ACESSO_FF } from "@/apps/montagem/domain/financeiro-familiar";
import { use } from "@/apps/montagem/state/context";
import { Icon } from "@/apps/montagem/ui/icon";
import { MoneyInput } from "@/apps/montagem/ui/input";
import { e, useEffect, useRef, useState } from "@/shared/react";
import { ABA, Bloco, Botao, CAMPO, CEL, GradeFicha, GradeRodape, LIN, LINHA, MSG, PAR, PAR_ROT, PAR_VAL, Par, ParCad, ParFin, ROL, Rodape, VAZIO } from "@/apps/montagem/components/ficha-base";
import { Segmentado } from "@/apps/montagem/components/padrao-fin";
import { useAoAbrirEVoltar } from "@/apps/montagem/lib/aba-visivel";
import { apiAtiva, chamar } from "@/apps/montagem/lib/api";
import { BlocoEmAndamento } from "@/apps/montagem/components/consolidado-andamento";
import { ValorCorrigido, TextoCorrigidoIA } from "@/apps/montagem/components/valor-corrigido";
import { dataHora, ehPorIA } from "@/apps/montagem/domain/correcao-valor";
import { toleranciaDe, fmtDifTol } from "@/apps/montagem/domain/tolerancia-acerto";
import { PARADA_MIN, checklistPecas, donoDaEtapa, etapaDaTabela, executando, fluxoDoAcerto, podeFecharPecas, supervisionaFluxo } from "@/apps/montagem/domain/fluxo-acerto";
import { JanelaAcertoManual } from "@/apps/montagem/components/acerto-manual";
import { JanelaImportacao, useImportacao } from "@/apps/montagem/components/importacao-acertos";
import { GRUPOS_MANUAL, etapaManual, manuaisRepetidos } from "@/apps/montagem/domain/acerto-manual";
import { BarraAcao, BlocoComissao, BlocoControle, BlocoHistorico, JanelaConsulta, JanelaLancamento, JanelaSaida, JanelaTransferir, LancamentoProx, comissaoDoAcerto, doisNomes } from "@/apps/montagem/components/consolidado-fluxo";
import { comprovantesDe } from "@/apps/montagem/domain/comprovantes-pagamento";   // 29/12/2026: comprovante é da transação (busca central)
import { comprovanteBotao } from "@/apps/montagem/components/comprovante-botao";

var semAcento = function(t){ return String(t||"").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase(); };
var r2 = function(n){ return Math.round(n*100)/100; };
var nome = function(t){ return nomePropio(t||""); };   // nome de pessoa nunca em maiúsculas na tela (Marcus, 23/11/2026): "KARINE SOUZA" aparece "Karine Souza"
var fmtData = function(iso){ return iso ? iso.split("-").reverse().join("/") : ""; };
var MESES = ["Janeiro","Fevereiro","Março","Abril","Maio","Junho","Julho","Agosto","Setembro","Outubro","Novembro","Dezembro"];
var TIPOS = ["acerto","kit_novo_entrega","reposicao","reposicao_especial"];   // tudo que a representante lança no app

// Calcula as colunas derivadas de um atendimento registrado
function linha(r, c){
  var pago = pagoDe(r);   // recebido de verdade (com o dinheiro contado e sem "acerto com loja")
  var ac = r.tipo==="acerto";
  // 28/11/2026: acerto da conta única (contaUnica) usa a MESMA conta da Inadimplência (devidoDe): joias, taxa, brinde a mais, multas, tags e materiais não devolvidos.
  // Antes, o material cobrado ficava fora do "Total a pagar" e o acerto parecia pago a mais. Acerto antigo segue como sempre foi.
  var devido = r.contaUnica ? devidoDe(r) : r2((r.valorDevido!=null ? r.valorDevido : r.valorAcerto||0) + (r.excedenteBrinde||0) + (r.tagsValor||0) + (r.multas||0));   // multas: regras de 27/10/2026, somam no total a pagar
  var tol = ac ? toleranciaDe(r) : null;   // 05/12/2026 (Marcus): diferença de até R$ 10,00 no acerto completo fecha sem dívida (vigência até 31/12/2026)
  var falta = ac && !(tol && tol.aplica) ? Math.max(0, r2(devido - pago)) : 0;
  var rec = r.recebimento || {};
  var an = analisar(c, r);
  var kitNovo = r.tipo==="kit_novo_entrega", repos = r.tipo.indexOf("reposicao")===0;
  var condNec = kitNovo || (ac && an.promPrec), condOk = !condNec || !!(rec.prom && rec.prom.ok);
  var dinTot = r2((r.pagamentos||[]).filter(function(p){ return p.forma==="dinheiro"; }).reduce(function(t,p){ return t+(p.valor||0); }, 0)), din = rec.din || {};
  var repDinOk = !!(rec.rep && rec.rep.din && rec.rep.din.ok);
  var contaB = conferirBrindes(r.brindesLancados || (r.formSnapshot||{}).brindes, r.brindeNormal||0, r.brindeSelect||0, !(r.memoria && r.memoria.brindeSeparado)), tx = taxaDe(r);   // mesma função e mesma regra da calculadora (03/12/2026); só acerto gravado pela 0.21.284 segue a conta separada
  return {r:r, ac:ac, repos:repos, condNec:condNec, condOk:condOk, dinTot:dinTot, din:din, repDinOk:repDinOk, brindes:contaB, tx:tx, status:statusDe(r), pago:pago, devido:devido, falta:falta, tol:tol, rec:rec, an:an, c:c};
}

// Nome da coluna de cada conta de pagamento: forma + banco ("Pix · Safra"); o CNPJ já está na faixa de cima da coluna
var FORMA_PALAVRA = {pix:"Pix", link:"Link", credito:"Crédito", debito:"Débito", dinheiro:"Dinheiro", pix_representante:"Pix", acerto_loja:"Acerto"};
// dentro de um CNPJ o nome da empresa e o número saem (já estão na faixa de cima); fora de CNPJ (Sem faturamento, Família) ficam, para duas contas não aparecerem com o mesmo nome
var RUIDO = /^(PIX|CRÉDITO|DÉBITO|LINK|ACERTO|-)$/i, RUIDO_CNPJ = /^(SERENITY|SORELLY|MAYZ|AXIS|34|46|59|67)$/i;
function rotuloConta(conta, emCnpj){
  var resto = String(conta).split(/\s+/).filter(function(w){ return !RUIDO.test(w) && !(emCnpj && RUIDO_CNPJ.test(w)); }).map(function(w){ var m = /^(\(?)(.*)$/.exec(w); return m[1]+nomePropio(m[2]); }).join(" ");
  return resto || "—";
}
var hm = function(ts){ return new Date(ts).toLocaleTimeString("pt-BR",{hour:"2-digit", minute:"2-digit"}); };
var hmd = function(ts){ return new Date(ts).toLocaleDateString("pt-BR",{day:"2-digit", month:"2-digit"}); };
// tempo entre o atendimento (data e hora do acerto) e o recebimento na empresa
var tempoEntre = function(r, fimTs){ var a = new Date(r.data+"T"+((r.hora||"00:00").slice(0,5))+":00").getTime(), m = Math.max(0, Math.round((new Date(fimTs).getTime()-a)/60000));
  return m>=1440 ? Math.floor(m/1440)+"d "+Math.floor(m%1440/60)+"h" : m>=60 ? Math.floor(m/60)+"h "+String(m%60).padStart(2,"0")+"min" : m+" min"; };
var diasDepois = function(dataAcerto, ts){ var a = new Date(dataAcerto+"T00:00:00").getTime(), b = new Date(ts); b = new Date(b.getFullYear(), b.getMonth(), b.getDate()).getTime(); return Math.max(0, Math.round((b-a)/86400000)); };
var duracao = function(ini, fim){ var m = Math.max(0, Math.round((new Date(fim).getTime()-new Date(ini).getTime())/60000)); return m>=60 ? Math.floor(m/60)+"h"+String(m%60).padStart(2,"0") : m+" min"; };
var lancadosDe = function(r){ return r.brindesLancados || (r.formSnapshot||{}).brindes || []; };
var somaConta = function(r, k, conta){ return (r.pagamentos||[]).filter(function(pg){ return pg.forma===k && (conta==null || pg.descricao===conta); }).reduce(function(t2,pg){ return t2+pg.valor; }, 0); };
// condicional: true = assinada, false = não assinada, undefined = ainda não conferida; dado antigo sem marcação por número vale pelo check geral
var assinadaDe = function(rec, n){ return rec.condAss ? rec.condAss[n] : ((rec.prom && rec.prom.ok) ? true : undefined); };
var numsCond = function(l){ return l.rec.condNums || l.r.condicionaisSelecionadas || []; };

// Conferência (primeira coluna da tabela): o botão abre a ficha da revendedora; "Iniciar" também começa a conferência (Marcus, 23/11/2026: a tabela só mostra as linhas, a conferência é feita na ficha)
function Relogio(p){
  var rec = p.l.rec, ok = !!rec.ok, rodando = !!rec.inicioTs && !ok;
  return e("button",{type:"button", onClick:function(ev){ ev.stopPropagation(); p.onClick(); }, "aria-label":ok ? "Conferido: abrir a ficha" : rodando ? "Em conferência: abrir a ficha" : "Abrir a ficha do atendimento",
    title:ok ? "Recebido em "+new Date(rec.fimTs||rec.em).toLocaleString("pt-BR")+(rec.quem ? " · por "+rec.quem : "") : rodando ? "Conferência em andamento desde "+hm(rec.inicioTs) : "Abrir a ficha. A conferência começa no botão da ficha.",
    className:"whitespace-nowrap text-[11px] font-semibold"},
    e("span",{className:"inline-flex items-center gap-1 "+(ok ? "text-success" : rodando ? "text-white" : "underline")}, e(Icon,{n:ok ? "check" : rodando ? "play" : "clock", s:11}),
      ok ? "Conferido"+(rec.inicioTs && rec.fimTs ? " · "+duracao(rec.inicioTs, rec.fimTs) : "") : rodando ? "Em conferência" : "Abrir"));
}

// Etapa atual do atendimento, só com registros reais (Marcus, 27/11/2026): conferência (recebimento), bipagem (retorno) e faturamento (conciliação). "Com a representante" e "Em bipagem" ainda não têm registro próprio.
var COR_ETAPA = {"Finalizado":"text-green-300", "Faturado":"text-green-300", "Aguardando condicional nova":"text-orange-200", "Aguardando faturamento":"text-violet-200", "Bipagem em andamento":"text-sky-200", "Aguardando bipagem":"text-sky-200", "Em conferência":"text-orange-200", "Aguardando conferência":"text-yellow-200"};
// 22/12/2026: o próximo passo sai do fluxo único (domain/fluxo-acerto.js). "mais" = pendências além dele (só um sinal pequeno; a lista fica na dica).
function fluxoDe(l, opc){ return fluxoDoAcerto(Object.assign({}, l.r, {recebimento:l.rec}), conciliacaoDe(l.r.id), opc); }
var repMan = {lista:null, por:{}};   // 29/12/2026: condicional do lançamento manual que também está em outro acerto (calcula uma vez por lista)
function repetidoMan(r, lista){ if(lista && repMan.lista!==lista) repMan = {lista:lista, por:manuaisRepetidos(lista)}; return repMan.por[r.id] || ""; }
function etapaDe(l){
  if(l._et && l._etC===conciliacaoDe(l.r.id)) return l._et;
  var dup = l.r.manual ? repetidoMan(l.r) : ""; if(dup){ l._etC = conciliacaoDe(l.r.id); return (l._et = {txt:"Repetido", cor:"text-destructive", mais:[], dica:dup}); }
  if(l.r.manual){ var tm = etapaManual(l.c, l.r, !!(l.c && l.c.termos && l.c.termos[l.r.id])); l._etC = conciliacaoDe(l.r.id); return (l._et = {txt:tm, cor:tm==="Finalizado" ? "text-green-300" : tm==="Aguardando o Financeiro" ? "text-violet-200" : "text-orange-200", mais:[], dica:"Lançado à mão por "+nome(l.r.manual.por)}); }   // 28/12/2026: lançamento manual não tem bipagem nem peças
  var f = fluxoDe(l), t = etapaDaTabela(f), dica = f.agora ? "Agora: "+f.agora.setor+" · "+f.agora.t+(f.agora.quem ? " · "+nome(f.agora.quem) : "") : "Nada pendente";
  l._etC = conciliacaoDe(l.r.id); l._et = {txt:t.txt, cor:COR_ETAPA[t.txt] || "text-orange-200", mais:t.mais, dica:[dica].concat(f.pend.map(function(q){ return q.txt; }), f.info).join("\n")};
  return l._et;
}

// Condicional: número + menu (A conferir, Assinada, Não assinada). condEstado resume a revendedora inteira para a tabela e para a ficha.
var OPS_ASS = [["", "A conferir"], ["sim", "Assinada"], ["nao", "Não assinada"]];
function condEstado(l){
  var rec = l.rec, nums = numsCond(l), ass = nums.map(function(n){ return assinadaDe(rec, n); }), nA = ass.filter(function(a){ return a===true; }).length, nN = ass.filter(function(a){ return a===false; }).length;
  var estado = !nums.length ? "Sem número" : nA===nums.length ? "Assinada" : nN>0 ? "Não assinada" : nA>0 ? nA+" assinadas" : "A conferir";
  return {n:nums.length, estado:estado, cor:nums.length && nA===nums.length ? "text-success" : nN>0 ? "text-destructive" : "", resumo:!nums.length ? estado : (nums.length===1 ? "1 condicional" : nums.length+" condicionais")+" · "+estado};
}

// DIFERENÇAS DO RETORNO (Marcus, 26/11/2026): a bipadora registra no card o que achou de diferente ao fazer o retorno (relatório de erros de bipagem do grupo de WhatsApp, 151 relatos).
// Os tipos vêm desses relatos. Sem regra por enquanto (nada de aviso, desconto ou punição): só o registro; as regras vêm depois. Montou e bipou na saída vêm do kit; o financeiro é quem trata (não a supervisão da montagem).
var TIPOS_DIF = [
  ["Saída do kit", "A definir", ["Peça bipada e não enviada", "Peça enviada sem bipar", "Peça bipada 2 vezes", "Código trocado", "Maleta errada"]],
  ["Representante", "Representante", ["Cobrou a mais", "Cobrou a menos", "Não cobrou peça", "Cobrou brinde", "Não anotou o brinde", "Não cobrou a rifa", "Não anotou peça de próximo mês", "Valor no campo errado"]],
  ["Revendedora", "Revendedora", ["Peça não retornou", "Peça quebrada ou usada", "Maleta incompleta", "Brinde retornou na maleta"]],
  ["Sistema", "Sistema", ["Condicional de próximo mês não gerada", "Kit sem maleta no sistema"]]];
var ORIGENS_DIF = ["A definir", "Montagem", "Bipagem de saída", "Representante", "Revendedora", "Sistema"];
var DIRS_DIF = [["", "Sem valor"], ["mais", "A mais"], ["menos", "A menos"]];
function origemDoTipo(t){ var g = TIPOS_DIF.find(function(x){ return x[2].indexOf(t)>=0; }); return g ? g[1] : "A definir"; }
function kitDe(kits, r){ return (kits || []).filter(function(k){ return nome(k.rev)===nome(r.rev) && (k.montId!=null || k.bipId!=null); }).sort(function(a, b){ return String(b.retEm || b.criadoEm || "").localeCompare(String(a.retEm || a.criadoEm || "")); })[0]; }
// MENU DE ESCOLHA da ficha (Marcus, 26/11/2026): no lugar do select nativo. Lista à esquerda, grupos separados por linha, seta azul, altura máxima com rolagem e posição calculada para nunca passar da tela.
// opcoes: [valor, texto] ou ["#", título do grupo]
function MenuSel(p){
  var st = useState(null), pos = st[0], setPos = st[1], ref = useRef(null);
  useEffect(function(){
    if(!pos) return undefined;
    var fecha = function(ev){ if(ref.current && !ref.current.contains(ev.target)) setPos(null); };
    var fecha2 = function(){ setPos(null); };
    document.addEventListener("mousedown", fecha); window.addEventListener("resize", fecha2); window.addEventListener("scroll", fecha2, true);
    return function(){ document.removeEventListener("mousedown", fecha); window.removeEventListener("resize", fecha2); window.removeEventListener("scroll", fecha2, true); };
  }, [pos]);
  var abre = function(ev){ if(pos){ setPos(null); return; }
    var b = ev.currentTarget.getBoundingClientRect(), abaixo = window.innerHeight-b.bottom-8, acima = b.top-8, sobe = abaixo<160 && acima>abaixo, alt = Math.max(96, Math.min(260, sobe ? acima : abaixo));
    setPos({left:b.left, width:Math.max(b.width, 176), maxH:alt, top:sobe ? null : b.bottom+2, bottom:sobe ? window.innerHeight-b.top+2 : null}); };
  var atual = p.opcoes.filter(function(o){ return o[0]!=="#" && o[0]===p.value; })[0];
  return e("div",{ref:ref, className:"relative flex w-full min-w-0"},
    e("button",{type:"button", "aria-label":p.label, "aria-expanded":!!pos, onClick:abre, className:p.className+" flex items-center justify-between gap-1 text-left"}, e("span",{className:"whitespace-nowrap"}, atual ? atual[1] : p.vazio || ""), e("span",{"aria-hidden":"true", className:"shrink-0 text-[10px] leading-none text-info"}, "▼")),
    pos && e("div",{role:"listbox", style:{position:"fixed", left:pos.left, width:pos.width, maxHeight:pos.maxH, top:pos.top==null ? undefined : pos.top, bottom:pos.bottom==null ? undefined : pos.bottom}, className:"z-[200] overflow-y-auto rounded border border-white/40 bg-[#1f3358] text-left text-[11px] shadow-lg"},
      p.opcoes.map(function(o, i){
        if(o[0]==="#") return e("div",{key:"g"+i, className:"border-y border-white/[.18] bg-white/10 px-2 py-0.5 text-left text-[10px] font-bold first:border-t-0"}, o[1]);
        return e("button",{key:o[0]+i, type:"button", role:"option", "aria-selected":o[0]===p.value, onClick:function(){ p.onChange(o[0]); setPos(null); }, className:"block min-h-5 w-full border-b border-white/10 px-2 py-0.5 text-left hover:bg-white/20"+(o[0]===p.value ? " font-bold text-info" : "")}, o[1]); })));
}

function Diferencas(p){
  var r = p.l.r, lista = (p.l.rec.dif || []);
  var st = useState({tipo:"", cod:"", dir:"", valor:0, origem:"", obs:""}), f = st[0], setF = st[1];
  var set = function(k, v){ setF(Object.assign({}, f, (function(){ var o = {}; o[k] = v; return o; })())); };
  var kit = kitDe(p.kits, r);
  var montou = kit && kit.montId!=null ? nomeDe(kit.montId) : "Sem registro", bipou = kit && kit.bipId!=null ? nomeDe(kit.bipId) : "Sem registro";
  var origem = f.origem || (f.tipo ? origemDoTipo(f.tipo) : "A definir");
  var registra = function(){ if(!f.tipo) return;
    p.onDif({tipo:f.tipo, cod:f.cod.trim().toUpperCase(), dir:f.valor>0 ? (f.dir || "mais") : "", valor:f.valor>0 ? f.valor : 0, origem:origem, obs:f.obs.trim(), montou:montou, bipou:bipou, por:p.usuarioNome});
    setF({tipo:"", cod:"", dir:"", valor:0, origem:"", obs:""}); };
  var campo = function(t, ctl){ return e("div",{className:PAR}, e("span",{className:PAR_ROT}, t), e("div",{className:"flex items-center px-2"}, ctl)); };
  var CAMPO_E = CAMPO.replace("text-center","text-left")+" appearance-none pl-2 pr-5";   // lista à esquerda; a seta é a nossa, em azul
  return e(Bloco,{t:"Diferenças"},
    e(Par,{t:"Registradas", v:lista.length ? String(lista.length) : "Nenhuma", cor:lista.length ? "text-destructive" : ""}),
    e(Par,{t:"Bipou na saída", v:bipou}),
    lista.map(function(x){ var cor = x.dir==="mais" ? "text-success" : x.dir==="menos" ? "text-destructive" : "";
      return e("div",{key:x.id, title:(x.obs ? x.obs+" · " : "")+"Registrado por "+(x.por || "—")+" em "+new Date(x.em).toLocaleString("pt-BR"), className:"grid min-h-6 grid-cols-[minmax(0,1fr)_minmax(0,1fr)_1.5rem] items-center gap-2 break-words border-b border-white/[.18] px-2 text-center text-[11px]"},
        e("span",{className:"font-semibold"}, x.tipo+(x.cod ? " · "+x.cod : "")),
        e("span",{className:"tabular-nums"}, e("b",{className:cor}, x.valor>0 ? (x.dir==="menos" ? "−" : "+")+BK(x.valor)+" · " : ""), x.origem+(x.obs ? " · "+x.obs : "")),
        p.podeBip ? e("button",{type:"button", onClick:function(){ p.onDifTira(x.id); }, "aria-label":"Tirar a diferença "+x.tipo, title:"Tirar", className:"mx-auto grid size-5 place-items-center rounded hover:bg-white/20"}, "×") : e("span",null)); }),
    p.podeBip && campo("Tipo", e(MenuSel,{value:f.tipo, label:"Tipo da diferença", vazio:"Escolha o tipo", className:CAMPO_E, onChange:function(v){ set("tipo", v); }, opcoes:[["", "Escolha o tipo"]].concat(TIPOS_DIF.reduce(function(o, g){ return o.concat([["#", g[0]]], g[2].map(function(t){ return [t, t]; })); }, []))})),
    p.podeBip && e("div",{className:"flex items-center border-b border-white/[.18] px-2 py-1"}, e("textarea",{value:f.obs, rows:1, placeholder:"Observação", "aria-label":"Observação", className:CAMPO_E.replace("h-[22px]","min-h-7 !h-auto resize-none py-0.5")+" w-full", onChange:function(ev){ set("obs", ev.target.value); }})),
    p.podeBip && f.tipo && campo("Código da peça", e("input",{value:f.cod, placeholder:"Ex.: CL2419", "aria-label":"Código da peça", className:CAMPO, onChange:function(ev){ set("cod", ev.target.value); }})),
    p.podeBip && f.tipo && campo("Valor", e("div",{className:"grid w-full grid-cols-[6rem_1fr] gap-1"},
      e(MenuSel,{value:f.dir || DIRS_DIF[0][0], label:"Direção do valor", className:CAMPO_E, onChange:function(v){ set("dir", v); }, opcoes:DIRS_DIF}),
      e(MoneyInput,{value:f.valor, label:"Valor da diferença", className:"w-full h-[22px]! px-1! text-center! text-[11px]! bg-white/10! border-white/40!", onChange:function(v){ set("valor", v); }}))),
    p.podeBip && f.tipo && campo("Origem", e(MenuSel,{value:origem, label:"Origem da diferença", className:CAMPO_E, onChange:function(v){ set("origem", v); }, opcoes:ORIGENS_DIF.map(function(o){ return [o, o]; })})),
    p.podeBip && f.tipo && e("div",{className:LIN}, e(Botao,{principal:true, onClick:registra}, "Registrar diferença")),
    !p.podeBip && lista.length===0 && e("div",{className:MSG}, "Nenhuma diferença registrada."));
}

// FICHA DA REVENDEDORA (Marcus, 23/11/2026): o card onde se confere o acerto; as meninas da conferência usam este mesmo card. Três colunas, blocos ligados numa borda azul só:
// 1) atendimento e conferência | 2) condicionais, dinheiro, pagamentos e retorno | 3) peças, com os brindes normal e BB lado a lado (podem ser muitos), trocas e próximo mês.
var corTxt = function(c){ return function(){ return c; }; };
// ESTILO DA FICHA (Marcus, 26/11/2026: "precisão milimétrica no alinhamento das tabelas"). UM LUGAR SÓ para mexer no visual da ficha.
// Regras: (1) toda linha tem a mesma altura (min-h-6, que a FICHA_FINA transforma em 20 px) e uma borda de baixo de 1 px; (2) NADA quebra de linha dentro da célula;
// (3) a barra azul do título não tem borda de cima: a borda de baixo da linha anterior já é a linha, e assim as linhas horizontais caem na mesma altura nas colunas vizinhas;
// (4) botão e campo ficam em células sem folga vertical, para a linha não passar de 20 px.
var CAB = "bg-[#1f3358] font-bold";                                                                          // cabeçalho de tabela
var SUB = "flex items-center justify-center bg-[#19263d] font-bold "+LINHA;                                  // sub-barra dentro de um bloco
// Coluna 1: as três últimas colunas do pagamento (DevMaster, Valor, Comprovante) e a coluna do valor das linhas Par têm a MESMA largura (22 rem; o nome da DevMaster mais comprido, "Pix - Santander - Anamaria", pede 9,5 rem): a linha vertical do meio é uma só, do topo ao fim.
var VCOL = "[--c-dm:9.5rem] [--c-vl:6rem] [--c-cp:7.5rem] [--vcol:23rem]";
var COLS_PAG = "minmax(min-content,22fr) minmax(min-content,20fr) minmax(min-content,20fr) minmax(min-content,14fr) minmax(min-content,24fr)";   // Conta | DevMaster | Valor | Data | Comprovante (data do pagamento, 06/12/2026)
var COLS_BRINDE = "4rem minmax(4.4rem,1fr) 3.4rem 5.4rem";   // Conferência | Código da peça | Origem | Valor. CAUSA das linhas quebradas: cabeçalho, corpo, área vazia e rodapé são grades separadas e "minmax(min-content,1fr)" dava larguras diferentes em cada uma; agora só medidas que não dependem do conteúdo, então as 4 grades têm as mesmas colunas (e o rodapé "Sem diferença" cabe)
var COLS_COND = "minmax(min-content,16fr) minmax(min-content,16fr) minmax(min-content,10fr) minmax(min-content,20fr) minmax(min-content,16fr) minmax(min-content,22fr)";                                                       // Número | Qtd. de peças | Conferência (condicionais)
var COLS_CONF = "4.75rem minmax(min-content,1fr)";                                                           // Conferência | Código da peça (peças do próximo mês)
// abre o comprovante do pagamento (data URL ou chave de anexo) em outra aba
// mostra o comprovante NA TELA (imagem ou PDF), sem baixar nem abrir outra aba (Marcus, 27/11/2026)
function mostraComp(url, mime){
  var fundo = document.createElement("div"); fundo.style.cssText = "position:fixed;inset:0;z-index:9999;background:rgba(0,0,0,.8);display:flex;align-items:center;justify-content:center;padding:16px";
  var pdf = /pdf/i.test(mime||"") || url.indexOf("data:application/pdf")===0;
  var el = document.createElement(pdf ? "iframe" : "img"); el.src = url; el.style.cssText = pdf ? "width:min(900px,96vw);height:92vh;background:#fff;border:0" : "max-width:96vw;max-height:92vh;object-fit:contain;background:#fff";
  var fecha = function(){ fundo.remove(); document.removeEventListener("keydown", tecla); };
  var tecla = function(ev){ if(ev.key==="Escape") fecha(); };
  fundo.onclick = function(ev){ if(ev.target===fundo) fecha(); }; document.addEventListener("keydown", tecla);
  var x = document.createElement("button"); x.textContent = "Fechar"; x.style.cssText = "position:absolute;top:12px;right:16px;padding:4px 12px;border-radius:5px;background:#FACC15;color:#111;font-weight:700;font-size:13px"; x.onclick = fecha;
  fundo.appendChild(el); fundo.appendChild(x); document.body.appendChild(fundo);
}
function abreComp(u){ var c = typeof u==="string" && u.indexOf("an_")===0 ? buscarAnexo(u).then(function(r){ mostraComp(r.url, r.mime); }) : fetch(u).then(function(b){ return b.blob(); }).then(function(blob){ mostraComp(URL.createObjectURL(blob), blob.type); }); return c.catch(function(){}); }
// tabela da ficha: cabeçalho + linhas; as colunas vêm em "cols" (modelo CSS) e todas as células seguem o mesmo padrão (altura, borda, uma linha só). A última coluna não tem linha vertical.
// PÁGINA PRINCIPAL NA MESMA PALETA DA FICHA (Marcus, 01/12/2026): cabeçalho #25437A, linhas #172643 e #1D3153, total #2D5190 com texto dourado claro, dados 11 px peso 400 (negrito só no total e no que importa), linha de dia compacta.
var TAB_PAL = " [&_table_th]:!font-normal [&_table_th]:!text-[10px] [&_table_th]:!h-[22px] [&_table_td]:!text-[10px] [&_table_td]:!h-[22px] [&_tbody_td]:!font-normal [&_tbody_td_*]:!font-normal [&_tfoot_td]:!text-[10px] [&_tfoot_td]:!h-[22px] [&_tbody_tr:nth-child(n)_td[colspan]]:!font-normal [&_tbody_tr:nth-child(n)_td[colspan]]:!h-[22px] [&_tbody_tr:nth-child(n)_td[colspan]]:!text-[10px]";
// topo fixo: a caixa da tabela ocupa só a altura que sobra até o fim da janela e rola por dentro (o cabeçalho e o total ficam parados; a página não rola)
function refAj(){
  return function(el){
    if(!el) return;
    var ajusta = function(){ var sc = el.querySelector(".overflow-x-auto"); if(!sc) return; var top = sc.getBoundingClientRect().top; sc.style.maxHeight = Math.max(140, Math.floor(window.innerHeight-top-10))+"px"; };
    ajusta(); setTimeout(ajusta, 150);
    if(!el.__aj){ el.__aj = ajusta; window.addEventListener("resize", function(){ if(el.__aj) el.__aj(); }); } else el.__aj = ajusta;
  };
}
// LINHAS DA FICHA V12 (Marcus, 01/12/2026): cadastral = fundo #1F3358, rótulo 36% e valor 64% à esquerda; financeira = rótulo à esquerda e valor à direita (tabular).
var CACHE_CLI = {};   // números das condicionais do atendimento → lista de todas as condicionais da revendedora (DevMaster)
var CACHE_QTD = {};   // número da condicional → quantidade de peças (DevMaster), guardada para não buscar de novo ao abrir outra ficha
function FichaConferencia(p){
  var l = p.l, r = l.r, rec = l.rec, nums = numsCond(l), ce = condEstado(l), agenda = p.agenda, vc = p.vc;
  var vs = useState(""), v = vs[0], setV = vs[1], as = useState(false), abre = as[0], setAbre = as[1];
  var tcs = useState(null), troca = tcs[0], setTroca = tcs[1];   // troca da conta do Pix pelo Financeiro (09/12/2026): {lfId, pid, de, valor, nova, salvando, erro}
  var din = l.din, diverge = din.ok && din.contado!=null && Math.abs(din.contado-l.dinTot)>0.009, ok = !!rec.ok, rodando = !!rec.inicioTs && !ok;
  var grava = function(lista, ass){ var todas = lista.length>0 && lista.every(function(n){ return ass[n]===true; });
    p.onSet({condNums:lista, condAss:ass, prom:todas ? {ok:true, em:new Date().toISOString(), por:p.usuario} : {ok:false}}); };
  // 08/12/2026 (Leonardo): a marcação da condicional nova (aberta, fora de condNums) também fica em condAss; por isso parte de tudo o que já foi marcado
  var assAtual = function(){ var o = Object.assign({}, rec.condAss || {}); nums.forEach(function(n){ var a = assinadaDe(rec, n); if(a!==undefined) o[n] = a; }); return o; };
  var adiciona = function(){ var n = v.trim(); setV(""); setAbre(false); if(!n || nums.indexOf(n)>=0) return; grava(nums.concat([n]), assAtual()); };
  var define = function(n, val){ var o = assAtual(); if(val==="") delete o[n]; else o[n] = val==="sim"; grava(nums, o); };
  var tira = function(n){ var o = assAtual(); delete o[n]; grava(nums.filter(function(x){ return x!==n; }), o); };
  // QTD. DE PEÇAS DAS CONDICIONAIS (01/12/2026, Marcus): vem sozinha da DevMaster (dmafi › afi_qtditens, total de peças enviadas), em lote, só leitura. Falha ou número que a DevMaster não achou = "—", nunca zero.
  var qs = useState(0), qv = qs[0], setQv = qs[1], chaveQtd = nums.filter(function(n){ return /^\d{1,10}$/.test(n); }).join(",");
  useEffect(function(){
    if(!chaveQtd) return; var vivo = true, lista = chaveQtd.split(","), falta = lista.filter(function(n){ return CACHE_QTD[n]==null; });
    if(!falta.length || !apiAtiva()){ setQv(function(x){ return x+1; }); return; }
    chamar("GET", "/consolidado/qtd-condicionais?conds="+falta.join(",")).then(function(x){ Object.keys((x && x.conds) || {}).forEach(function(n){ CACHE_QTD[n] = x.conds[n].qtd; }); if(vivo) setQv(function(y){ return y+1; }); }).catch(function(){});
    return function(){ vivo = false; };
  }, [chaveQtd]);   // eslint-disable-line react-hooks/exhaustive-deps
  // TODAS AS CONDICIONAIS DA REVENDEDORA (01/12/2026, Marcus): a DevMaster devolve as condicionais do mesmo cliente das condicionais deste atendimento; só leitura. As usadas no acerto vêm do registro oficial e ficam no começo.
  var ts = useState(null), todasCond = ts[0], setTodasCond = ts[1], kitCli = (p.kits||[]).filter(function(k){ return k.id===r.kitId; })[0], codCli = String((kitCli && kitCli.codRev) || "").trim();   // código oficial da cliente na DevMaster: vem do kit DESTE acerto (por id, nunca por nome)
  useEffect(function(){
    if((!chaveQtd && !codCli) || !apiAtiva()) return; var vivo = true;
    if(CACHE_CLI[chaveQtd+"|"+codCli+"|"+r.rev]){ setTodasCond(CACHE_CLI[chaveQtd+"|"+codCli+"|"+r.rev]); return; }
    chamar("GET", "/consolidado/condicionais-revendedora?conds="+chaveQtd+"&cod="+encodeURIComponent(codCli)+"&rev="+encodeURIComponent(r.rev||"")).then(function(x){ var li = Object.assign((x && x.lista) || [], {fora:(x && x.foraDoCliente) || []}); CACHE_CLI[chaveQtd+"|"+codCli+"|"+r.rev] = li; if(vivo) setTodasCond(li); }).catch(function(){});
    return function(){ vivo = false; };
  }, [chaveQtd]);   // eslint-disable-line react-hooks/exhaustive-deps
  var itensCond = condicionaisDaFicha(nums, todasCond, todasCond && todasCond.fora), foraCond = condicionaisForaDoCliente(nums, todasCond && todasCond.fora);
  var pecasDe = function(n){ return CACHE_QTD[n]!=null ? CACHE_QTD[n] : (((r.condicionaisPecas||[]).filter(function(y){ return y.numero===n; })[0] || {}).pecas || 0); };
  var multa = vc ? partesMulta(r, l.ac ? ((r.descontoRemarcacao||{}).comissaoPct||0)+(r.atrasoPct||0) : 0, l.falta) : [];
  var kitA = kitDe(p.kits, r), montouKit = kitA && kitA.montId!=null ? nomeDe(kitA.montId) : "Sem registro";
  // COLUNA 1 (Marcus, 26/11/2026): botão da conferência no topo; Informações (revendedora, representante, montagem, status, datas); Acerto (venda, comissão, valor do acerto); Pagamento
  // 23/12/2026: a mesma etapa Recebimento do Controle do atendimento (antes usava o fim da conferência e os dois se contradiziam)
  var etRec = ((p.fluxo && p.fluxo.etapas) || []).filter(function(x){ return x.k==="receb"; })[0], tsRec = (etRec && etRec.est==="feito" && etRec.fim) || rec.fimTs, soDiaRec = /^\d{4}-\d{2}-\d{2}$/.test(String(tsRec||""));
  var recebidoTxt = tsRec ? (soDiaRec ? fmtData(tsRec) : hmd(tsRec)+" "+hm(tsRec)) : etRec && etRec.est==="feito" ? "Recebido" : "Ainda não recebido";
  // INFORMAÇÕES DO ATENDIMENTO (V12, 01/12/2026): tabela cadastral, na ordem Revendedora, Representante, Atendimento, Data da venda, Montou o kit, Recebimento na empresa
  var Indis = e("span",{className:"text-[#AAB6C7]"}, "Indisponível"), Nada = e("span",{className:"text-[#AAB6C7]"}, "—");
  var colInf = e(Bloco,{key:"inf", t:"Informações do atendimento", cresce:true},
      e(ParCad,{t:"Revendedora", v:nome(r.rev)}), e(ParCad,{t:"Representante", v:nome(r.rep)||"—"}), e(ParCad,{t:"Atendimento", v:l.status, cor:corStatus(l.status)}),
      e(ParCad,{t:"Data da venda", v:fmtData(r.data)+(r.hora ? " "+r.hora : "")}), e(ParCad,{t:"Montou o kit", v:montouKit}), e(ParCad,{t:"Recebimento na empresa", v:recebidoTxt}));
  // COMPOSIÇÃO DO ACERTO (Marcus, 01/12/2026): mesma ordem e mesmos nomes do bloco de fechamento da Calculadora de Acertos (mobile/representante.js): vendido, trocas, garantia, venda líquida, comissão, valor do acerto, cobranças uma a uma e total. Só lê o registro gravado; nada é recalculado.
  var matV = (r.memoria||{}).materiais!=null ? (r.memoria||{}).materiais : (r.materiais||0), kitApV = (r.kitApoio && r.kitApoio.valor) || 0, totalRegistro = r.totalAPagar!=null ? r.totalAPagar : l.devido;
  var cobLinhas = [["Materiais de apoio e bolsinhas", matV], ["Kit de apoio", kitApV], ["Tags danificadas", r.tagsValor||0], ["Multas e taxas", r.multas||0], ["Excedente de brinde", r.excedenteBrinde||0]].filter(function(x){ return x[1]>0.009; });
  var outras = r2(totalRegistro-(r.valorAcerto||0)-cobLinhas.reduce(function(s, x){ return s+x[1]; }, 0)), saldoC = r2(totalRegistro-l.pago);
  var comEf = comissaoEfetiva(r, saldoC);
  var acL = [];
  if(r.vendaBruta!=null) acL.push(e(ParFin,{key:"a1", t:"Valor vendido", v:BK(r.vendaBruta)}));
  if((r.trocasAjuste||0)!==0) acL.push(e(ParFin,{key:"a2", t:"Trocas", v:(r.trocasAjuste>0 ? "+ " : "− ")+BK(Math.abs(r.trocasAjuste))}));
  if((r.garantia||0)>0) acL.push(e(ParFin,{key:"a3", t:"Crédito de garantia", v:"− "+BK(r.garantia), cor:"text-success"}));
  acL.push(e(ParFin,{key:"a4", t:"Venda líquida", v:BK(r.vendaLiquida||0), cor:"font-semibold"}));
  acL.push(e(ParFin,{key:"a5", t:"Comissão · "+(r.comissaoPct||0)+"%", v:r.comissao!=null ? "− "+BK(r.comissao) : Indis}));
  acL.push(e(ParFin,{key:"a6", t:"Valor do acerto", v:BK(r.valorAcerto||0)}));
  cobLinhas.forEach(function(x, i){ acL.push(e(ParFin,{key:"cb"+i, t:x[0], v:"+ "+BK(x[1]), cor:x[0]==="Excedente de brinde" || x[0]==="Multas e taxas" ? "text-destructive" : ""})); });
  if(Math.abs(outras)>0.009) acL.push(e(ParFin,{key:"a7", t:"Outras cobranças", v:(outras>0 ? "+ " : "− ")+BK(Math.abs(outras))}));
  var totalAc = e(ParFin,{key:"a8", t:"Total final do acerto", v:BK(totalRegistro), fundo:"bg-[#2D5190] text-[#F0DFB7]", cor:"font-semibold"});
  var blocoAcerto = vc && l.ac && e(Bloco,{key:"ace", t:"Composição do acerto", cresce:true, fim:totalAc}, acL);
  var motivos = (r.remarcacoes||[]).map(function(x){ return x.motivo; }).filter(Boolean);
  // DEMONSTRATIVO DAS PENALIDADES (Marcus, 01/12/2026): quanto a revendedora perdeu, lido do registro gravado (faixa, descontoRemarcacao, atrasoPct, comissaoPct, brindes). Só aparece o que se aplica. Nada é recalculado nem gravado.
  // BLOCO EM 4 PARTES CONECTADAS (01/12/2026, Marcus): 1) remarcações cobradas | atraso (e isentas) · 2) comissão: original, aplicada, perda · 3) brindes: normal, BB, subtotal · 4) total perdido em benefícios, fixo no pé. É só explicação do que já foi aplicado: nada é somado de novo ao total do acerto.
  var pen = demonstrativoPenalidades(r);
  var mAch = function(nome){ return multa.filter(function(m){ return m.l===nome; })[0] || null; };
  var mCob = mAch("Multa por remarcação"), mIse = mAch("Remarcação isenta"), mAtr = mAch("Atraso no acerto");
  var outrasM = multa.filter(function(m){ return m!==mCob && m!==mIse && m!==mAtr; });   // jurídico, multa sobre o pendente, prazo, kit bloqueado: cobranças e regras, discriminadas à parte
  var SUB = "flex min-h-6 items-center justify-center border-b border-white/[.18] bg-[#1F3358] px-2 text-center text-[11px] font-medium text-white";
  var vm = function(t, cor){ return e("span",{className:"tabular-nums "+(cor||"")}, t); };
  var parte1 = (mCob || mAtr) ? e(GradeFicha,{key:"p1", cols:"minmax(0,1fr) minmax(0,1fr)", cab:["Remarcações cobradas", "Atraso no acerto"], linhas:[[vm(mCob ? mCob.v.split(" · ")[0] : "—", mCob ? "text-destructive" : ""), vm(mAtr ? mAtr.v : "—", mAtr ? "text-destructive" : "")]]}) : null;
  var parte2 = pen.com ? e("div",{key:"p2"}, e("div",{className:SUB}, "Comissão · redução de "+String(pen.com.pontos).replace(".", ",")+" p.p."),
    e(GradeFicha,{cols:"repeat(3,minmax(0,1fr))", cab:["Original", "Aplicada", "Perda"], linhas:[[vm(pen.com.pctOrig+"%"), vm(pen.com.pctAp+"%"), vm(String(pen.com.pontos).replace(".", ",")+" p.p.", "text-destructive")], [vm(BK(pen.com.orig)), vm(BK(pen.com.ap)), vm(BK(pen.com.perda), "text-destructive")]]})) : null;
  var parte3 = pen.br ? e("div",{key:"p3"}, e("div",{className:SUB}, "Brindes"+(pen.br.pct>0 ? " · redução de "+String(pen.br.pct).replace(".", ",")+"%" : "")),
    e(GradeFicha,{cols:"repeat(4,minmax(0,1fr))", cab:["Tipo", "Original", "Final", "Perda"], linhas:pen.br.linhas.map(function(x){ return [x.nome, vm(BK(x.orig)), vm(BK(x.fim)), vm(BK(x.perda), x.perda>0.009 ? "text-destructive" : "")]; }).concat([[e("b",null,"Subtotal"), vm(BK(r2(pen.br.linhas.reduce(function(t, x){ return t+x.orig; }, 0)))), vm(BK(r2(pen.br.linhas.reduce(function(t, x){ return t+x.fim; }, 0)))), vm(BK(pen.br.perda), "text-destructive font-semibold")]])})) : null;
  var totalPerdido = pen.total!=null ? e(ParFin,{t:"Total perdido em benefícios", v:BK(pen.total), cor:"text-destructive font-semibold", fundo:"bg-[#2D5190]", title:"Perda de comissão + redução dos brindes. Só informa; não entra no total a pagar."}) : null;
  var semMulta = !parte1 && !mIse && !outrasM.length && !parte2 && !parte3 && !(r.taxaDeslocamento>0.009);
  var blocoMulta = vc && l.ac && e(Bloco,{key:"mu", t:"Multas, atrasos e remarcações", cresce:true, fim:totalPerdido},
    semMulta ? e("div",{className:MSG}, "Sem multa, atraso ou remarcação.") : null,
    parte1, mIse ? e(ParFin,{key:"is", t:"Remarcações isentas", v:mIse.v.split(" ")[0], cor:"text-success", title:mIse.d}) : null,
    motivos.map(function(m, i){ return e("div",{key:"j"+i, className:MSG}, "Justificativa: "+m); }),
    parte2, parte3,
    outrasM.map(function(m, i){ return e(ParFin,{key:"o"+i, t:m.l, v:m.v, cor:m.c, title:m.d}); }),
    (r.taxaDeslocamento||0)>0.009 ? e(ParFin,{key:"tx", t:"Taxa de deslocamento", v:"+ "+BK(r.taxaDeslocamento), title:"Cobrada: já está no total do acerto"}) : null);
  var blocoGar = vc && l.ac && e(Bloco,{key:"gar", t:"Garantias e trocas", cresce:true}, e(ParFin,{t:"Crédito de garantia", v:BK(r.garantia||0), cor:(r.garantia||0)>0 ? "text-success" : ""}), e(ParFin,{t:"Trocas lançadas", v:(r.trocas||[]).length}), e(ParFin,{t:"Peças trocadas", v:r.pecasTrocas||0}));
  // DÍVIDA ANTERIOR E NEGOCIAÇÕES (01/12/2026): mesma fonte da Calculadora de Acertos. Dívida anterior = o que falta pagar dos acertos ANTERIORES da mesma revendedora (domain/comissoes.js › totalDividaAnterior, com a dívida lançada à mão) e o que este acerto abateu dela (abatidoDivida). Negociação = acordo gravado no acerto (parcelas com data e valor) ou a recusa de negociar. Só leitura.
  var antes = ((p.estado && p.estado.acertosConsignado) || []).filter(function(x){ return x.rev===r.rev && (x.data||"")<(r.data||""); }), dividaAnt = totalDividaAnterior(antes, r.rev, r.id);
  var acordoL = Array.isArray(r.acordo) ? r.acordo.filter(function(x){ return x && x.valor>0; }) : [];
  var blocoDiv = vc && l.ac && e(Bloco,{key:"div", t:"Dívida de mês anterior", cresce:true},
    e(ParFin,{t:"Dívida anterior", v:BK(dividaAnt), cor:dividaAnt>0.009 ? "text-destructive" : "", title:"Falta pagar hoje dos acertos anteriores desta revendedora (mesma fonte da Calculadora)"}),
    (r.abatidoDivida||0)>0.009 && e(ParFin,{t:"Abatido neste acerto", v:BK(r.abatidoDivida), cor:"text-success", title:"Parte dos pagamentos deste acerto que foi para a dívida anterior"}));
  var blocoIna = vc && l.ac && e(Bloco,{key:"ina", t:"Inadimplência e negociações", cresce:true}, e(ParFin,{t:"Falta pagar deste acerto", v:BK(Math.max(l.falta, 0)), cor:l.falta>0.009 ? "text-destructive" : ""}),
    acordoL.length>0 ? [e(ParFin,{key:"n0", t:"Negociação", v:acordoL.length+(acordoL.length===1 ? " parcela" : " parcelas")+" · "+BK(r2(acordoL.reduce(function(t, x){ return t+x.valor; }, 0)))})].concat(acordoL.map(function(x, i){ return e(ParFin,{key:"n"+(i+1), t:"Parcela "+(i+1)+(x.data ? " · "+fmtData(x.data) : ""), v:BK(x.valor)}); }))
      : e(ParFin,{t:"Negociação", v:r.recusouNegociar ? "Recusou negociar" : "Sem negociação", cor:r.recusouNegociar ? "text-destructive" : ""}));
  // SITUAÇÃO DO PAGAMENTO (Marcus, 26/11/2026): em palavras, o que a revendedora pagou, o que falta e o que a regra manda fazer (multa, prazo, kit bloqueado, parcelas, jurídico)
  var NR = r.regrasNovas || null, pzS = vc && l.ac && l.falta>0.009 ? prazoPendente(r, isoDia(new Date())) : null, nadaPago = l.pago<=0.009, pctPago = l.devido>0 ? Math.round(l.pago/l.devido*100) : 0;
  var linhasSit = [];
  if(l.falta>0.009){
    if(nadaPago) linhasSit.push("A revendedora não pagou nada deste acerto. A representante precisa cobrar e avisar a empresa.");
    if(NR){
      var semMultaR = !multaPendenteVale(r.data);   // 11/12/2026: acerto feito depois do fim da multa sobre o pendente
      if(!semMultaR || (r.multas||0)>0) linhasSit.push((semMultaR ? "Multa lançada à mão" : "Multa de "+(NR.multaPendentePct||10)+"% sobre o valor pendente")+((r.multas||0)>0 ? " ("+BK(r.multas)+"). Ela já está somada no total a pagar." : "."));
      linhasSit.push("Prazo para quitar: "+(NR.prazoQuitarDias||30)+" dias corridos e antes do próximo acerto."+(semMultaR ? "" : " Passou do prazo: +"+(NR.atrasoQuitacaoPctDia||1)+"% ao dia, até "+(NR.atrasoQuitacaoTetoPct||10)+"%."));
      linhasSit.push("Dá para negociar em até "+(NR.parcelasMax||2)+" parcelas de no mínimo "+BK(NR.parcelaMinima||200)+". Dívida abaixo de "+BK(NR.parcelaUnicaAbaixo||400)+" é parcela única.");
    }
    linhasSit.push("Kit novo: bloqueado até quitar tudo. Quem paga "+(NR && NR.kitNovoMinPct || 80)+"% ou mais e negocia o resto na hora pode levar o kit.");
    linhasSit.push("Comissão da representante: fica retida só sobre o valor pendente.");
    linhasSit.push("Pagou depois? Registre em Inadimplência › Registrar pagamento. O valor quita primeiro a dívida mais antiga.");
    linhasSit.push("Com "+((NR && NR.juridicoDias) || 60)+" dias de atraso perde comissão e brinde e vai ao Jurídico.");
  }
  var pags = r.pagamentos||[];
  var finR = r.fin || null, recFat = rec.fat || null, fatOk = !!(recFat || (finR && finR.k) || (l.an && l.an.linhas && l.an.linhas.some(function(x){ return x.fin; }))), fatSoFin = fatOk && !recFat;
  // TROCAR A CONTA DO PIX (09/12/2026, Financeiro: "a representante marcou Safra 46 e o Pix foi para o Sicredi 46"): antes de faturar, o Financeiro escolhe a conta certa.
  // Só Pix de uma parte, ainda não confirmado, para qualquer conta do cadastro de destinos (empresa, família, fornecedor, representante ou prestador). Grava no servidor (/pagamentos/trocar-conta) com conta original, conta nova, quem e quando (contaHist).
  var podeTrocar = function(pg, lnh){ var pt = lnh && (lnh.partes||[]).length===1 ? lnh.partes[0] : null; return !!(p.podeFat && apiAtiva() && !fatOk && pg.forma==="pix" && !pg.componente && pt && pt.descricao && pt.ok!==true); };
  // TODAS AS CONTAS (10/12/2026, Leonardo: "aqui tem que ter todas as contas"): a lista é a mesma do Direcionar, por grupo: Empresa (cada CNPJ com todas as contas Pix, inclusive Conta Garantida),
  // Família / sócio (contas do Financeiro familiar só para quem abre o Familiar), Fornecedor, Representante e Prestador (todos os ativos, não só quem tem valor devido). Antes só apareciam as contas da empresa.
  var nosTroca = [], destTroca = {};
  if(troca){ var cpD = ((p.estado && p.estado.cp) || {}).destinos || [], scT = p.estado && p.estado.saldosContas, refT = scT ? dataReferencia(scT, hojeIsoCp()) : null, blT = refT ? posicaoEm(scT, refT).blocos : [];
    var contasPixDe = function(cnpjId){ var b = blT.filter(function(x){ return x.id===cnpjId; })[0]; return b ? b.contas.filter(function(x){ return !x.conta.bloqueada && x.conta.tipo!=="CAIXA" && !/rotativo/i.test(x.conta.nome); }).map(function(x){ return x.conta.nome; }) : []; };   // mesma lista do Direcionar (contasPorCnpj)
    var ffT = ACESSO_FF.indexOf(p.usuario)>=0 ? ((p.estado && p.estado.ff) || {}) : {};
    var contasFam = function(d){ return d.personaId ? (ffT.contasBanc||[]).filter(function(cb){ return cb.personaId===d.personaId && cb.ativo!==false && !cb.prestadorId; }).map(function(cb){ return cb.nome; }) : []; };
    var porNomeT = function(a, b2){ return String(a.nome).localeCompare(String(b2.nome)); };
    var ativosT = cpD.filter(function(d){ return d && d.ativo && TIPOS_DESTINO[d.tipo]; }); ativosT.forEach(function(d){ destTroca[d.id] = d; });
    nosTroca = Object.keys(TIPOS_DESTINO).map(function(tp){
      var ds = ativosT.filter(function(d){ return d.tipo===tp; });
      var itens = tp==="CNPJ" ? ds.map(function(d){ var cs = contasPixDe(d.cnpjId); return cs.length ? {nome:rotuloDestino(d, ""), itens:cs.map(function(n){ return {nome:n, id:d.id, conta:n}; })} : null; }).filter(Boolean)
        : ds.map(function(d){ var cs = tp==="FAMILIA" ? contasFam(d) : []; return cs.length ? {nome:nomePropio(d.nome), itens:cs.map(function(n){ return {nome:n, id:d.id, conta:n}; })} : {nome:nomePropio(d.nome), id:d.id, conta:""}; }).sort(porNomeT);
      return {nome:tp==="CNPJ" ? "Empresa" : TIPOS_DESTINO[tp][0], itens:itens}; }).filter(function(g){ return g.itens.length; }); }
  var confirmaTroca = function(){ if(!troca || !troca.nova || troca.salvando) return; var t = troca; setTroca(Object.assign({}, t, {salvando:true, erro:""}));
    chamar("POST", "/pagamentos/trocar-conta", {lfId:t.lfId, pid:t.pid, j:0, destinoId:t.nova.id, conta:t.nova.cta}).then(function(x){
      if(x && x.itens && p.onSyncPag) p.onSyncPag(x.itens); if(p.aviso) p.aviso(x && x.igual ? "A conta já era essa" : "Conta trocada para "+t.nova.rot); setTroca(null);
    }, function(err){ setTroca(Object.assign({}, t, {salvando:false, erro:(err && err.message) || "Não consegui trocar a conta."})); }); };
  var painelTroca = troca && e("div",{key:"tc", className:"flex flex-col items-center gap-1 border-b border-white/[.18] bg-[#1F3358] px-[6px] py-1.5 text-center text-[11px] text-white"},
    e("b",{className:"text-[#F0DFB7]"}, "Trocar a conta do Pix de "+BK(troca.valor||0)),
    e("span",null, "Marcada pela representante: "+rotuloConta(troca.de, false)),
    e("div",{className:"w-[240px]"}, nosTroca.length ? e(SeletorConta,{nos:nosTroca, texto:troca.nova ? troca.nova.rot : "Escolha a conta certa", rotulo:"Conta certa do Pix", titulo:"Contas", centro:true, compacto:true, vazio:!troca.nova,
      onEscolher:function(id, cta){ var dT = destTroca[id]; if(dT && (cta || dT.tipo!=="CNPJ")) setTroca(Object.assign({}, troca, {nova:{id:id, cta:cta || "", rot:rotuloDestino(dT, cta || "")}, erro:""})); }}) : e("span",{className:"text-[#AAB6C7]"}, "Carregando as contas…")),
    troca.erro && e("span",{className:"text-destructive"}, troca.erro),
    e("div",{className:"flex items-center justify-center gap-1"}, e(Botao,{principal:true, desabilitado:!troca.nova || troca.salvando, onClick:confirmaTroca}, troca.salvando ? "Salvando…" : "Confirmar troca"), e(Botao,{desabilitado:troca.salvando, onClick:function(){ setTroca(null); }}, "Cancelar")),
    e("span",{className:"text-[#AAB6C7]"}, "Fica registrado: conta original, conta nova, quem trocou e quando."));
  // FORMAS DE PAGAMENTO (Marcus, 26/11/2026): Conta | DevMaster | Valor | Comprovante, uma linha para cada pagamento e nada quebra de linha
  // DINHEIRO NA TABELA (Marcus, 26/11/2026): a confirmação do recebimento fica na coluna Comprovante da linha Dinheiro; depois de confirmada mostra "Recebido" e o mesmo clique desfaz. As regras de recebimento (p.onDin, p.onDinDesfaz) não mudaram.
  var primDin = pags.filter(function(x){ return x.forma==="dinheiro"; })[0];
  var celDin = function(pg){
    if(pg!==primDin) return "—";
    if(!din.ok) return agenda ? e(Botao,{principal:true, onClick:function(){ p.onDin(null); }}, "Recebi") : "Falta receber";
    var txt = diverge ? "Divergente" : "✓ Recebido", cor = diverge ? "text-destructive" : "text-success", tit = (diverge ? "Contado "+BK(din.contado)+" · " : "")+"Recebido pelo agendamento";
    return agenda && !ok ? e("button",{type:"button", onClick:p.onDinDesfaz, title:tit+" · clique para desfazer", className:"whitespace-nowrap font-bold underline "+cor}, txt) : e("span",{title:tit, className:"font-bold "+cor}, txt); };
  var tabPag = pags.length>0 && e(GradeFicha,{key:"tp", apert:true, quebra:true, cols:COLS_PAG, cab:["Conta", "DevMaster", "Valor", "Data", "Comprovante"], linhas:pags.map(function(pg){
    var f = FORMA_PALAVRA[pg.forma] || pg.forma, c = pg.descricao ? (pg.forma==="link" ? rotuloContaPadrao(pg.descricao, "") : rotuloConta(pg.descricao, false)) : "", conta = c && c.toLowerCase()!==String(f).toLowerCase() ? f+" · "+c : f, conta = pg.componente ? f+" - "+pg.componente+(c ? " · "+c : "") : conta,   // junção (05/12/2026): cada componente do Pix juntado continua escrito na ficha

      dc = pg.descricao ? dadosDaConta(p.estado, pg.descricao) : null, sis = dc && dc.numerario ? dc.numerario : "—";   // DevMaster = o numerário: o que se escreve na DevMaster (Marcus, 26/11/2026: Pix Greice entra no sistema como Pix Marcus Hess)
    var an = pg.anexo, pedL = pedidoDe(p.estado && p.estado.lancFin, r.kitId), lnh = pedL && (pedL.linhas||[]).filter(function(x){ return x.pid===pg.pid; })[0],
      // 01/12/2026: a conta oficial é a do Direcionar (pedido do kit › linha deste pagamento (pid) › partes), "Destino · conta"; o texto do próprio pagamento ("PIX - Itaú Marco PJ") não casa com o cadastro de destinos. Primeiro o Direcionar, depois o texto do pagamento. Sem conta definida = "—".
      numsDir = lnh ? (lnh.partes||[]).map(function(q){ var x = q.descricao ? dadosDaConta(p.estado, q.descricao, q) : null; return x && x.numerario ? x.numerario : ""; }).filter(Boolean) : [], sis = numsDir.length ? numsDir.join(" + ") : sis,
      dtIso = (lnh ? (lnh.partes||[]).map(function(q){ return q.dataPagamento; }).filter(Boolean)[0] : "") || pg.dataPagamento || "", dtPag = /^[0-9]{4}-[0-9]{2}-[0-9]{2}/.test(dtIso) ? dtIso.slice(8,10)+"/"+dtIso.slice(5,7)+"/"+dtIso.slice(0,4) : "—",   // data em que o dinheiro saiu (comprovante ou extrato); desconhecida = traço, nunca a de hoje
      cmp = lnh ? (lnh.partes||[]).map(function(q){ return q.comprovante; }).filter(Boolean)[0] : null, u = (cmp && cmp.url) || (an && an.dados) || null,   // 16/12/2026: primeiro o do lançamento, que é o que vale depois de uma troca; comprovante anexado pela representante no admin dela (Marcus, 26/11/2026)
      // 29/12/2026: todos os arquivos do pagamento (partes, extras, outros setores), pela busca central
      rc = lnh ? comprovantesDe(p.estado, "linha", lnh) : null,
      cel = rc && rc.estado==="ver" && !pg.mesmoComp && pg.forma!=="dinheiro" && pedeConta(pg.forma) ? comprovanteBotao(rc, {cls:"font-bold text-success underline", rotVer:"Ver comprovante"}) : pg.forma==="dinheiro" ? celDin(pg) : pg.mesmoComp ? e("span",{className:"font-bold text-success", title:"Uma transferência só de "+BK(pg.transferido||0)+", ligada às duas partes"}, "Mesmo comprovante") : !pedeConta(pg.forma) ? "—" : u ? e("button",{type:"button", onClick:function(){ abreComp(u); }, className:"font-bold text-success underline"}, "Ver comprovante") : (an || cmp) ? "Anexado" : e("span",{className:"text-destructive"}, "Sem comprovante");
    // conta trocada pelo Financeiro: a ficha mostra a conta do lançamento (a certa), em dourado, com a troca na dica
    var pt1 = lnh && (lnh.partes||[]).length===1 ? lnh.partes[0] : null, hT = pt1 && pt1.contaHist && pt1.contaHist.length ? pt1.contaHist[pt1.contaHist.length-1] : null;
    if(hT && pt1.descricao){ var cT = rotuloConta(pt1.descricao, false); conta = cT && cT.toLowerCase()!==String(f).toLowerCase() ? f+" · "+cT : f; }
    var dicaT = hT ? "Conta trocada de "+rotuloConta(hT.de, false)+" para "+rotuloConta(hT.para, false)+(hT.por ? " · por "+nome(hT.por) : "")+(hT.ts ? " em "+hmd(hT.ts)+" "+hm(hT.ts) : "")+(pt1.contaOriginal && pt1.contaOriginal!==hT.de ? " · marcada pela representante: "+rotuloConta(pt1.contaOriginal, false) : "") : "";
    // CORREÇÕES DA IA (22/12/2026): só com registro real de auditoria assinado pela IA (contaHist da parte e edPag da linha); leitura e confirmação do robô não entram
    var hIA = function(arr){ return (arr||[]).filter(function(h){ return h && ehPorIA(h.por); }); }, ultIA = function(arr){ var a = hIA(arr); return a.length ? a[a.length-1] : null; };
    var hCt = pt1 ? ultIA(pt1.contaHist) : null, hFm = lnh && lnh.edPag ? ultIA(lnh.edPag.hist) : null, linhasIA = [];
    var fmtFm = function(x){ return x ? (FORMA_PALAVRA[x.forma] || x.forma || "")+(x.parcelas>1 ? " em "+x.parcelas+"x" : "") : ""; };
    if(hCt || hFm){ linhasIA.push("Corrigido pela IA");
      if(hCt){ linhasIA.push("Conta original: "+rotuloConta(hCt.de, false), "Conta corrigida: "+rotuloConta(hCt.para, false)); }
      if(hFm){ var dF1 = hFm.de || {}, pF1 = hFm.para || {};
        if(String(dF1.forma)!==String(pF1.forma)) linhasIA.push("Forma de pagamento original: "+fmtFm({forma:dF1.forma}), "Forma de pagamento corrigida: "+fmtFm({forma:pF1.forma}));
        if(Number(dF1.parcelas||1)!==Number(pF1.parcelas||1)) linhasIA.push("Parcelamento original: "+(Number(dF1.parcelas||1))+"x", "Parcelamento corrigido: "+(Number(pF1.parcelas||1))+"x"); }
      var tsIA = Math.max(hCt ? hCt.ts||0 : 0, hFm ? hFm.ts||0 : 0); if(tsIA) linhasIA.push("Corrigido em: "+dataHora(tsIA)); }
    var contaTxt = linhasIA.length ? e(TextoCorrigidoIA,{texto:conta+(hT ? " ↺" : ""), linhas:linhasIA}) : e("span",{className:hT ? "text-[#F0DFB7]" : "", title:dicaT || undefined}, conta+(hT ? " ↺" : ""));
    // botão "Editar conta" visível (22/12/2026): é a troca da conta do Pix pelo Financeiro (rota /pagamentos/trocar-conta, mesmo registro contaHist e mesmo vínculo com o Direcionar)
    var contaCel = (hT || linhasIA.length || podeTrocar(pg, lnh)) ? e("span",{className:"inline-flex flex-wrap items-center justify-center gap-x-1"}, contaTxt,
      podeTrocar(pg, lnh) && e("button",{type:"button", title:"Editar a conta deste pagamento (Financeiro)", "aria-label":"Trocar a conta deste Pix", onClick:function(){ setTroca({lfId:pedL.id, pid:pg.pid, de:pt1.descricao, valor:pg.valor}); }, className:"shrink-0 whitespace-nowrap rounded border border-white/50 px-1 text-[10px] font-semibold leading-[14px] text-white hover:bg-white/20"}, "✎ Editar")) : conta;
    return [contaCel, e("b",null, sis), pg.corr ? e("b",null, e(ValorCorrigido,{soIA:true, texto:BK(pg.valor||0), corr:pg.corr, informadoPor:(pedL && pedL.por) || "", className:"tabular-nums"})) : e("b",{className:"tabular-nums text-success"}, BK(pg.valor||0)), dtPag, cel]; })});   // corrigido (IA ou Marcus): vermelho com tooltip
  // PAGAMENTOS (V12): tabela Conta | DevMaster | Valor | Comprovante e, embaixo, total informado, total confirmado, percentual e saldo (só a linha do saldo tem fundo de destaque)
  var blocoSit = vc && l.ac && e(Bloco,{key:"sit", t:"Pagamentos"},
    pags.length===0 && e("div",{className:MSG}, "Nenhum pagamento registrado."),
    tabPag && e("div",{key:"rol", className:"max-h-[15rem] overflow-y-auto [scrollbar-width:none]"}, tabPag),
    painelTroca,
    e(ParFin,{t:"Total informado", v:BK(l.pago)}),
    l.tol && l.tol.aplica ? e(ParFin,{t:"Diferença tolerada", v:fmtDifTol(l.tol.dif), title:l.tol.regra+". Devido "+BK(l.tol.devido)+", pago "+BK(l.tol.pago)+". Nada foi criado para cobrir a diferença.", fundo:"bg-[#2D5190] text-[#F0DFB7]", cor:"font-semibold"})
      : e(ParFin,{t:saldoC>0.009 ? "Saldo pendente" : saldoC<-0.009 ? "Excedente" : "Saldo", v:BK(Math.abs(saldoC)), title:saldoC<-0.009 && rec.sobra ? "Motivo: "+rec.sobra.motivo+(rec.sobra.obs ? " · "+rec.sobra.obs : "")+(rec.sobra.quem ? " (informado por "+rec.sobra.quem+")" : "") : undefined, fundo:"bg-[#2D5190] text-[#F0DFB7]", cor:saldoC>0.009 ? "text-destructive font-semibold" : "font-semibold"}),
    saldoC<-0.009 && rec.sobra && e(ParFin,{t:"Motivo do excedente", v:rec.sobra.motivo+(rec.sobra.obs ? " · "+rec.sobra.obs : "")}),
    comEf && e(ParFin,{t:"Comissão efetiva", v:comEf.pct.toFixed(2).replace(".", ",")+"% · "+BK(comEf.v), title:"Contratual "+comEf.contrato+"% ("+BK(comEf.c)+"). Efetiva = contratual + devido − pago. A venda e a regra do contrato não mudam."}));   // 08/12/2026 (Marcus): pago diferente do devido muda só o resultado efetivo
  // prazo e regras da cobrança vão para a coluna do lado (Marcus, 26/11/2026: o bloco 2 termina nas formas de pagamento)
  var blocoRegras = vc && l.ac && l.falta>0.009 && e(Bloco,{key:"reg", t:"Prazo e cobrança", cresce:true},
    pzS && e(Par,{t:"Prazo", v:pzS.atraso>0 ? pzS.atraso+" dias de atraso · +"+pzS.pct+"%" : "dia "+pzS.dias+" de "+pzS.prazo, cor:pzS.atraso>0 ? "text-destructive" : ""}),
    linhasSit.length>0 && e("details",null, e("summary",{className:LIN+" cursor-pointer font-semibold"}, "Regras da cobrança"), linhasSit.map(function(x, i){ return e("p",{key:i, className:MSG}, x); })));
  // CONTROLE DO ATENDIMENTO (01/12/2026, Marcus): Etapa | Status | Responsável | Data/hora | Ação, uma linha por etapa e o botão da etapa na própria linha. As 3 etapas são independentes (uma não espera a outra); cada uma grava quem fez e quando. Etapa não feita = "—".
  // Conferência e bipagem gravam em recebimento.ok/bip (como antes); o faturamento grava recebimento.fat (só registro: valores e conciliação do financeiro não mudam). Faturamento que veio da conciliação do financeiro continua aparecendo como feito.
  var conc = p.conc || null, bipLib = bipagemLiberada(r, rec, conc), itensPv = usePecasCond(r), ev = useEvidencias(r, p.versaoConc), abS = useState(p.abaIni || "vendidas"), abaP = abS[0], setAbaP = abS[1];
  var ck = checklistPecas({r:r, rec:rec, conc:conc, ev:ev, vendidas:itensPv===false ? {estado:"erro"} : pecasVendidasDoAcerto(r, itensPv), retornadas:itensPv===false ? {estado:"erro"} : pecasRetornadasDoAcerto(r, itensPv), brindes:lancadosDe(r), prox:(r.pecasProxCodigos||[]).map(function(c){ return {codigo:c}; })});
  var fx = p.fluxo;
  if(ev && ev.fat && ev.fat.por) fx = Object.assign({}, fx, {etapas:fx.etapas.map(function(x){ return x.k==="fat" && x.est==="feito" && !x.quem ? Object.assign({}, x, {quem:ev.fat.por}) : x; })});
  var bipTrava = rec.bipIni && !rec.bip && !bipLib.ok && !bipLib.jaFeito ? bipLib.motivo : "", donoBip = donoDaEtapa(rec, "bip"), bipMsg = !p.podeBip && agenda && !donoBip && fx.agora && fx.agora.k==="bip" ? "Você não está na lista de quem bipa o retorno. Peça à supervisão." : bipTrava && (p.sup || (donoBip && String(donoBip.porId)===String(p.usuario))) ? "Para concluir a bipagem: "+bipTrava+"." : "";
  var ctrl = {f:fx, rec:rec, ck:ck, usuario:p.usuario, sup:p.sup, pode:{conf:agenda, bip:p.podeBip, fat:p.podeFat}, acao:p.onEtapa, terminar:function(k){ if(k==="conf") p.onRelogio(); else p.onBipar(); }, pausar:p.onPausar, transferir:p.onTransferir, faturar:p.onFatura, irProx:function(){ setAbaP("prox"); }, bipTrava:bipTrava, msg:bipMsg}, blocoConf = e(BlocoControle,Object.assign({key:"conf"}, ctrl));
  // CONDICIONAIS EM TABELA (Marcus, 26/11/2026): Número | Qtd. de peças | Conferência; o campo de nova condicional só abre depois de conferir as que já existem
  var todasOk = nums.length===0 || nums.every(function(n){ return assinadaDe(rec, n)===true; });
  var blocoCond = !(l.repos || r.tipoKit==="saiu") && e(Bloco,{key:"cond", t:"Condicionais"},
      itensCond.length===0 ? e("div",{className:MSG}, "Nenhuma condicional.") : e("div",{className:itensCond.length>7 ? "max-h-[11.5rem] overflow-y-auto [scrollbar-width:none]" : ""}, e(GradeFicha,{cols:COLS_COND, cab:["Número", "Data", "Peças", "Valor", "Situação", "Conferência"], linhas:itensCond.map(function(it){ var n = it.numero, a = it.usada ? assinadaDe(rec, n) : (rec.condAss || {})[n], c = a===true ? "text-success" : a===false ? "text-destructive" : "";
        var qt = it.usada ? (pecasDe(n)>0 ? pecasDe(n) : (it.qtd>0 ? it.qtd : "—")) : (it.qtd>0 ? it.qtd : "—");
        return [e("b",{className:"tabular-nums "+(it.usada ? c : "font-normal "+c)}, n), e("span",{className:"tabular-nums"}, dataCurta(it.data)), e("span",{className:"tabular-nums"}, qt), e("span",{className:"tabular-nums"}, it.valor!=null ? BK(it.valor) : "—"),
          e("span",{className:it.usada ? "text-[#F0DFB7]" : "text-success", title:it.usada ? "Usada neste acerto (registro oficial)" : "Aberta na DevMaster; não foi usada neste acerto"}, it.situacao),
          // 08/12/2026 (Leonardo: "acrescentar a condicional nova para marcar como assinada ou não"): a aberta também tem o menu; sem o ×, porque vem da DevMaster e não do acerto
          agenda ? e("div",{className:"flex w-full items-center justify-center gap-0.5"},
            e("div",{className:"relative flex w-[4.4rem] shrink-0"}, e("select",{value:a===true ? "sim" : a===false ? "nao" : "", "aria-label":"Assinatura da condicional "+n, className:"h-5 w-full min-w-0 cursor-pointer appearance-none rounded-[3px] border border-white/[.25] bg-transparent pl-1 pr-3 text-center text-[10px] leading-none text-white outline-none focus-visible:ring-1 focus-visible:ring-white [color-scheme:dark]", onChange:function(ev){ define(n, ev.target.value); }}, OPS_ASS.map(function(o){ return e("option",{key:o[0], value:o[0], className:"bg-[#1f3358]"}, o[1]); })), e("span",{"aria-hidden":"true", className:"pointer-events-none absolute right-1 top-1/2 -translate-y-1/2 text-[10px] leading-none text-[#AAB6C7] scale-[.7]"}, "▼")),
            it.usada ? e("button",{type:"button", onClick:function(){ tira(n); }, "aria-label":"Tirar a condicional "+n, title:"Tirar a condicional "+n, className:"grid size-4 shrink-0 place-items-center rounded text-[11px] leading-none hover:bg-white/20"}, "×") : e("span",{"aria-hidden":"true", className:"size-4 shrink-0"})) : e("span",{className:c}, a===true ? "Assinada" : a===false ? "Não assinada" : "A conferir")]; })})),
      foraCond.length>0 && e("div",{className:MSG+" !text-destructive", title:"Está gravada no acerto, mas na DevMaster pertence a outra cliente. Nada foi alterado: confira com o financeiro."}, "Inconsistência: "+foraCond.join(", ")+(foraCond.length===1 ? " está" : " estão")+" neste acerto e, na DevMaster, "+(foraCond.length===1 ? "pertence" : "pertencem")+" a outra cliente."),
      agenda && abre && e("div",{className:PAR},
        e("div",{className:CEL+" border-r border-white/[.18]"}, e("input",{value:v, placeholder:"Nº da nova condicional", "aria-label":"Número da condicional", className:CAMPO, autoFocus:true, onChange:function(ev){ setV(ev.target.value); }, onKeyDown:function(ev){ if(ev.key==="Enter") adiciona(); }})),
        e("div",{className:CEL+" gap-1"}, e(Botao,{onClick:adiciona, desabilitado:!v.trim()}, "Adicionar"), e(Botao,{onClick:function(){ setV(""); setAbre(false); }}, "Cancelar"))),
      agenda && !abre && todasOk && e("div",{className:LIN}, e("button",{type:"button", onClick:function(){ setAbre(true); }, className:"font-semibold text-white/80 underline hover:text-white"}, "+ Adicionar condicional")));
  var colP = blocoSit || e(Bloco,{key:"pag", t:"Pagamento", cresce:!l.ac}, tabPag || e("div",{className:MSG}, "Este atendimento não tem pagamento."), painelTroca);
  var donoB = donoDaEtapa(rec, "bip"), podeMarcar = p.podeBip && (ok || fx.op.retorno.feito) && (!donoB || String(donoB.porId)===String(p.usuario) || p.sup);
  var barra = e(BarraAcao,Object.assign({}, ctrl, {pecas:{pode:podeMarcar && !p.oculta, pronto:podeFecharPecas(ck, rec).ok, fim:function(){ p.onPecasFim(false, ck.total); }, reabrir:function(){ p.onPecasFim(true); }, ir:function(){ var k = ["vendidas","retornadas","trocas","brindes"].filter(function(x){ return ck.abas[x].falta>0; })[0]; if(k) setAbaP(k); }}}));
  var pm = function(){ return e(PecasMini,{l:l, ck:ck, ev:ev, itensCond:itensPv, aba:abaP, setAba:setAbaP, podeMarcar:podeMarcar, marcar:p.onPeca, fimNaBarra:!!(fx.agora && fx.agora.k==="pecas"), pecasNa:(fx.etapas.filter(function(x){ return x.k==="pecas"; })[0]||{}).est==="na", pecasFim:p.onPecasFim, preparar:p.onPreparar, oculta:p.oculta, agenda:agenda, receber:p.receber, todos:p.todos, usuario:p.usuario, podeProx:p.podeProx, podeBip:p.podeBip, trava:p.trava, recarregarConc:p.recarregarConc, conc:p.conc}); };
  var col = function(k, c){ return e("div",{key:k, className:"flex flex-1 flex-col"}, c); };   // enche a altura da coluna: lançados e resumo dos brindes ficam fixos embaixo
  var semPecas = e(Bloco,{t:"Peças e brindes"}, e("div",{className:MSG}, "Este atendimento não tem peças do acerto."));
  var vazio = function(titulo, msg){ return e(Bloco,{t:titulo}, e("div",{className:MSG}, msg)); };
  // 4 COLUNAS, cada uma da altura toda (Marcus, 26/11/2026; o bloco de dinheiro separado acabou, o dinheiro está no Pagamento):
  // 1) conferência, informações, acerto, pagamento (com o dinheiro), prazo e cobrança, multas e, no fim, as condicionais (parte do agendamento) | 2) peças do acerto e brindes | 3) retorno e diferenças | 4) peças do próximo mês e trocas
  // LAYOUT DE 30/11/2026 (Marcus, definido no ChatGPT): 3 colunas 25% | 24% | 51%. 1) conferência, informações, acerto, pagamento | 2) multas, garantias e trocas, dívida anterior, inadimplência, condicionais, diferenças | 3) resumo das peças e 6 abas (Vendidas, Retornadas, Trocas, Brindes, Próximo mês, Garantias).
  // Renovação do próximo kit e entrega do novo kit saíram do layout (decisão de 30/11/2026); os dados e os fluxos continuam gravados.
  // FAIXAS COMPARTILHADAS (V12): esquerda e centro dividem 5 linhas de uma grade só, então os cabeçalhos de cada faixa começam na mesma altura. A coluna da direita ocupa as 5 linhas.
  // Densidade por bloco (pela quantidade de linhas): normal 27 px/12 px, compacta 24 px/12 px, elevada 22 px/11 px. O cabeçalho do bloco tem sempre 26 px.
  // Janela baixa (menos de 820 px de altura) desce um nível, para a ficha caber sem rolar.
  var NIVEIS = [{"--lh":"24px", "--fs":"11px", "--py":"2px"}, {"--lh":"22px", "--fs":"11px", "--py":"2px"}, {"--lh":"22px", "--fs":"11px", "--py":"1px"}], baixa = typeof window!=="undefined" && window.innerHeight<820 ? 1 : 0;
  var dens = function(n){ return NIVEIS[Math.min(2, (n<=8 ? 0 : n<=13 ? 1 : 2)+baixa)]; };
  var sepV = function(){ return e("div",{"aria-hidden":"true", className:"pointer-events-none absolute inset-y-0 left-0 z-20 w-px bg-white/[.38]"}); };
  var COLX = ["lg:col-start-1", "lg:col-start-2"], ROWX = ["lg:row-start-1", "lg:row-start-2", "lg:row-start-3", "lg:row-start-4", "lg:row-start-5"];
  var cx = function(col, row, n, bloco, extra){ return e("div",{key:"f"+row+"_"+col, style:dens(n), className:"relative flex min-w-0 flex-col border-b border-white/[.38] bg-[#172643] "+COLX[col]+" "+ROWX[row]+(extra ? " "+extra : "")}, col>0 && sepV(), bloco || null); };
  var nPag = 6+pags.length, nMul = 4+multa.length+motivos.length, nCond = 3+nums.length;
  // 01/12/2026: a coluna da direita tem altura FIXA (a das colunas da esquerda e do centro): fica dentro da célula em posição absoluta, então nenhuma aba a estica nem empurra o modal. Mínimo de 32 rem.
  // 02/12/2026 (Marcus, "tela responsiva"): 3 colunas só a partir de 1280 px. Entre 1024 e 1279 px (notebook), esquerda e centro lado a lado e as peças embaixo, na largura toda (altura fixa de 32 rem). Abaixo disso, uma coluna.
  var direita = e("div",{key:"dir", className:"relative min-w-0 bg-[#172643] lg:min-h-[32rem] xl:min-h-0"}, sepV(),
    e("div",{className:"flex min-h-0 flex-col lg:absolute lg:inset-0"}, l.ac ? pm() : col("c3", semPecas)));
  var difs = l.ac && p.podeBip && e(Diferencas,{key:"dif", l:l, kits:p.kits, podeBip:p.podeBip, usuarioNome:p.usuarioNome, onDif:p.onDif, onDifTira:p.onDifTira});
  // 01/12/2026 (Marcus): o Controle do atendimento termina logo depois da linha do Faturamento, sem faixa vazia. "Dívida de mês anterior" sobe para baixo dele (juntos têm quase a altura do Pagamentos ao lado); Garantias e trocas fica ao lado da Inadimplência; Prazo e cobrança (só quando falta pagar) fica ao lado das Diferenças.
  var pilhaConf = blocoDiv ? e("div",{className:"flex flex-1 flex-col"}, blocoConf, blocoDiv) : blocoConf;
  var cheias = [cx(0, 0, 7, colInf), cx(1, 0, acL.length+1, blocoAcerto),
    cx(0, 1, blocoDiv ? 7 : 5, pilhaConf), cx(1, 1, nPag, l.ac ? e("div",{className:"flex flex-1 flex-col"}, colP, e(BlocoHistorico,{f:fx, rec:rec, cresce:true})) : colP),
    cx(0, 2, 4, blocoGar), cx(1, 2, 3, blocoIna),
    cx(0, 3, nMul, blocoMulta), cx(1, 3, nCond, e("div",{className:"flex flex-col"}, blocoCond, difs || null), "lg:row-span-2"),
    cx(0, 4, 4, e("div",{className:"flex flex-1 flex-col"}, blocoRegras || null, p.com && l.ac && e(BlocoComissao,{x:p.com}), !l.ac && e(BlocoHistorico,{f:fx, rec:rec, cresce:true})))];
  return e(FichaJanela,{t:"Ficha do atendimento", fechar:p.fechar, colunas:cheias, direita:direita, pe:l.ac ? barra : null});
}

// Multa lançada pela representante no app: remarcação com multa ou isenta (com o motivo), atraso do Kit 100% Prata e as regras de 27/10/2026
// (multa do valor pendente, contagem dos 15 dias, kit novo bloqueado e jurídico). Devolve as partes do texto, cada uma com a cor do estado.
// Condicionais da ficha (01/12/2026, Marcus): SÓ (1) as usadas no acerto (registro oficial) que são da própria cliente e (2) as da cliente que continuam ABERTAS na DevMaster, sem repetir. Usadas primeiro. Condicional encerrada e não usada não aparece. A do acerto que a DevMaster diz ser de OUTRA cliente (fora) NÃO entra como válida: vai separada, em condicionaisForaDoCliente.
export function condicionaisDaFicha(nums, lista, fora){
  var ls = lista || [], f = fora || [], ac = function(n){ return ls.filter(function(y){ return y.numero===n; })[0] || null; };
  var usadas = (nums||[]).filter(function(n){ return f.indexOf(n)<0; }).map(function(n){ var x = ac(n); return {numero:n, usada:true, situacao:"Utilizada", data:x ? x.data : "", qtd:x ? x.qtd : null, valor:x ? x.valor : null}; });
  var abertas = ls.filter(function(x){ return x.status==="A" && (nums||[]).indexOf(x.numero)<0; }).map(function(x){ return {numero:x.numero, usada:false, situacao:"Aberta", data:x.data, qtd:x.qtd, valor:x.valor}; });
  return usadas.concat(abertas);
}
export function condicionaisForaDoCliente(nums, fora){ return (nums||[]).filter(function(n){ return (fora||[]).indexOf(n)>=0; }); }
var dataCurta = function(iso){ var q = String(iso||"").slice(0, 10).split("-"); return q.length===3 ? q[2]+"/"+q[1]+"/"+q[0].slice(2) : "—"; };
// Demonstrativo das penalidades (01/12/2026): só lê o registro gravado (faixa, descontoRemarcacao, atrasoPct, atrasoBrindePct, comissao, brindeNormal/brindeSelect). Não recalcula o acerto e não grava nada.
export function demonstrativoPenalidades(r){
  var fx = r.faixa || null, o = {com:null, br:null, total:null}; if(!fx) return o;
  var rd = function(n){ return Math.round((Number(n)||0)*100)/100; };
  var redCom = rd(((r.descontoRemarcacao||{}).comissaoPct||0)+(r.atrasoPct||0)), vl = r.vendaLiquida||0;
  if(redCom>0.009 && r.comissao!=null){ var orig = rd(vl*fx.pct/100); o.com = {pctOrig:fx.pct, orig:orig, pctAp:r.comissaoPct||0, ap:r.comissao, pontos:redCom, perda:Math.max(0, rd(orig-r.comissao))}; }
  var redBr = rd(((r.descontoRemarcacao||{}).brindePct||0)+(r.atrasoBrindePct||0)), lin = [["Normal", fx.bn, r.brindeNormal], ["BB", fx.bb, r.brindeSelect]].filter(function(x){ return x[1]!=null && x[2]!=null; }).map(function(x){ return {nome:x[0], orig:x[1], fim:x[2], perda:Math.max(0, rd(x[1]-x[2]))}; });
  if(lin.length && lin.some(function(x){ return x.perda>0.009; })) o.br = {pct:redBr, linhas:lin, perda:rd(lin.reduce(function(t, x){ return t+x.perda; }, 0))};
  if(o.com || o.br) o.total = rd((o.com ? o.com.perda : 0)+(o.br ? o.br.perda : 0));
  return o;
}
function partesMulta(r, pct, falta){
  var rem = r.remarcacoes || [], mu = rem.filter(function(x){ return !x.isenta; }), is = rem.filter(function(x){ return x.isenta; }), atr = r.atrasoDias || 0;
  var pz = falta>0.009 ? prazoPendente(r, isoDia(new Date())) : null, multa = r.multas || 0, o = [];
  if(mu.length>0) o.push({l:"Multa por remarcação", v:mu.length+(mu.length===1 ? " multa" : " multas")+(pct>0 ? " · −"+pct+"% da comissão" : ""), t:mu.length+(mu.length===1 ? " multa" : " multas")+(pct>0 ? " −"+pct+"%" : ""), c:"text-destructive", d:"Remarcação com multa"+(pct>0 ? " · tirou "+pct+"% da comissão" : "")});
  if(is.length>0) o.push({l:"Remarcação isenta", v:is.length+(is.length===1 ? " isenta" : " isentas"), t:is.length+(is.length===1 ? " isenta" : " isentas"), c:"text-success", d:is.map(function(x){ return x.motivo || "isenta"; }).join("\n")});
  if(atr>0) o.push({l:"Atraso no acerto", v:atr+(atr===1 ? " dia" : " dias"), t:"atraso "+atr+"d", c:"text-destructive"});
  if(r.juridico) o.push({l:"Jurídico", v:"Sim", t:"jurídico", c:"text-destructive", d:"60 dias de atraso: perde comissão e brinde e vai ao jurídico"});
  if(multa>0) o.push({l:"Multa de "+(r.regrasNovas ? r.regrasNovas.multaPendentePct : 10)+"% sobre o pendente", v:BK(multa), t:"multa "+BK(multa), c:"text-destructive", d:"Multa de "+(r.regrasNovas ? r.regrasNovas.multaPendentePct : 10)+"% sobre o valor pendente"});
  var aj = r.ajustesMulta || [];
  if(aj.length>0){ var ul = aj[aj.length-1]; o.push({l:"Ajuste de multa", v:aj.length+(aj.length===1 ? " ajuste" : " ajustes")+" · "+BK(ul.de.devido)+" → "+BK(ul.para.devido), t:"ajuste de multa", c:"text-white", d:"Último ajuste por "+(ul.por||"a representante")+": "+(ul.justificativa||"sem justificativa")+(ul.credito>0 ? "\nCrédito a favor da revendedora: "+BK(ul.credito) : "")}); }
  if(pz) o.push({l:"Prazo para quitar", v:pz.atraso>0 ? pz.atraso+" dias de atraso · +"+pz.pct+"%" : "dia "+pz.dias+" de "+pz.prazo, t:pz.atraso>0 ? pz.atraso+"d de atraso" : pz.dias+"/"+pz.prazo+" dias", c:pz.atraso>0 ? "text-destructive" : "text-white", d:pz.atraso>0 ? "Prazo vencido: multa de atraso de "+pz.pct+"% sobre o pendente" : "Prazo para quitar o valor pendente"});
  if(pz) o.push({l:"Kit novo", v:"Bloqueado", t:"kit bloqueado", c:"text-destructive", d:"Próximo kit só depois de quitar o valor pendente"});
  return o;
}

// Brindes, trocas e peças do próximo mês de um atendimento. A funcionária confere peça por peça: se faltou uma peça que tinha saído como brinde, ela marca aqui que está tudo certo.
// FICHA no padrão do Consolidado (Marcus, 23/11/2026): UMA borda azul em volta, blocos ligados (barra azul de título e linhas brancas de 30%), tudo centralizado, letra de 11 px.
// VALOR RECEBIDO MAIOR QUE O ACERTO (08/12/2026, Leonardo): a conferência só termina se o agendamento disser o motivo da diferença. Sem motivo, continua travada como antes.
var MOTIVOS_SOBRA = ["Diferença de brinde", "Diferença de troca", "Multa aplicada pela representante", "Outro"];
function MotivoExcedente(p){
  var ms = useState(""), mot = ms[0], setMot = ms[1], os = useState(""), obs = os[0], setObs = os[1];
  var outro = mot==="Outro", pronto = !!mot && (!outro || obs.trim().length>=3);
  var confirma = function(){ if(pronto) p.confirmar({motivo:mot, obs:obs.trim().slice(0, 80)}); };
  return e("div",{className:"fixed inset-0 z-[60] grid place-items-center bg-[#0b1530]/85 p-2", onClick:p.fechar},
    e("div",{onClick:function(ev){ ev.stopPropagation(); }, style:{"--bloco-titulo":"#2D5190"}, className:"w-full max-w-sm [&_*]:!normal-case "+PADRAO_BLOCOS},
      e(BlocoPainel,{titulo:"Valor recebido maior que o acerto", dir:e("button",{type:"button", onClick:p.fechar, "aria-label":"Fechar", title:"Fechar", className:"grid size-6 place-items-center rounded hover:bg-white/20"}, "×")},
        e("div",{className:"border-x border-b border-white/[.38] bg-[#172643] text-[11px]"},
          e(ParFin,{t:"Valor do acerto", v:BK(p.devido)}), e(ParFin,{t:"Recebido", v:BK(p.pago)}), e(ParFin,{t:"A mais", v:BK(p.pago-p.devido), fundo:"bg-[#2D5190] text-[#F0DFB7]", cor:"font-semibold"}),
          e("p",{className:"px-2 pt-2 text-center"}, "Qual o motivo da diferença?"),
          e("div",{role:"radiogroup", "aria-label":"Motivo da diferença", className:"flex flex-col gap-1 px-3 py-2"}, MOTIVOS_SOBRA.map(function(m){
            return e("label",{key:m, className:"flex cursor-pointer items-center gap-2"}, e("input",{type:"radio", name:"motivo-sobra", checked:mot===m, onChange:function(){ setMot(m); }}), m); })),
          e("div",{className:"px-3 pb-2"}, e("input",{value:obs, maxLength:80, placeholder:outro ? "Descreva o motivo (obrigatório)" : "Observação (opcional)", "aria-label":"Observação do motivo", onChange:function(ev){ setObs(ev.target.value); }, onKeyDown:function(ev){ if(ev.key==="Enter") confirma(); },
            className:"h-6 w-full rounded-[3px] border border-white/[.25] bg-transparent px-1.5 text-[11px] text-white outline-none placeholder:text-white/50 focus-visible:ring-1 focus-visible:ring-white"})),
          e("div",{className:"flex justify-center gap-2 border-t border-white/[.18] px-2 py-2"}, e(Botao,{onClick:p.fechar}, "Cancelar"), e(Botao,{principal:true, desabilitado:!pronto, onClick:confirma}, "Terminar conferência"))))));
}
// ficha compacta como Contas a pagar (Marcus, 23/11/2026): letra de 10 px, linhas de 20 px e controles de 18 px; fundo azul-marinho do sistema, nunca preto
var FICHA_FINA = "[&_*]:!text-[length:var(--fs,12px)] [&_.text-success]:!text-[#61DB96] [&_.text-destructive]:!text-[#FF9292] [&_*]:!leading-4 [&_.min-h-6]:!min-h-[var(--lh,24px)] [&_.min-h-7]:!min-h-[var(--lh,24px)] [&_button]:!h-[22px] [&_select]:!h-[22px] [&_input]:!h-[22px] [&_button]:!leading-none [&_.font-bold]:!font-normal [&_b:not(.font-semibold)]:!font-normal [&_button]:!font-medium text-[#E5EAF1]";   // padrao-ok: ficha do atendimento em 12 px, linha de 25 px, dados em 400 e cabeçalhos em 500 (Marcus, 01/12/2026)
function FichaJanela(p){
  return e("div",{className:"fixed inset-0 z-50 grid place-items-center bg-[#0b1530]/85 p-2", onClick:p.fechar},
    e("div",{onClick:function(ev){ ev.stopPropagation(); }, style:{"--bloco-titulo":"#2D5190"}, className:"max-h-[98vh] w-[98vw] max-w-[98vw] overflow-y-auto xl:overflow-hidden max-xl:[&>section]:!overflow-visible [&_*]:!normal-case "+FICHA_FINA+" "+PADRAO_BLOCOS},
      e(BlocoPainel,{titulo:p.t, dir:e("button",{type:"button", onClick:p.fechar, "aria-label":"Fechar", title:"Fechar", className:"grid size-6 place-items-center rounded hover:bg-white/20"}, "×")},
        e("div",{className:"border-x border-b border-white/[.38] bg-[#172643]"},
          p.sub && e("p",{className:"px-2 py-1 text-center text-[11px]"}, p.sub),
          // 23/12/2026: em tela de 1280 px ou mais a janela não rola. Esquerda e centro rolam juntas, as peças têm a lista própria e a barra da próxima ação fica sempre à vista no pé.
          e("div",{className:"grid grid-cols-1 xl:grid-cols-[minmax(0,62fr)_minmax(0,38fr)] xl:grid-rows-1 "+(p.pe ? "xl:h-[calc(98vh-68px)]" : "xl:h-[calc(98vh-30px)]")},
            e("div",{className:"min-w-0 xl:min-h-0 xl:overflow-y-auto [scrollbar-color:rgba(255,255,255,.3)_transparent] [scrollbar-width:thin]"}, e("div",{className:"grid min-h-full grid-cols-1 lg:grid-cols-[minmax(0,48fr)_minmax(0,52fr)] lg:grid-rows-[auto_auto_auto_auto_1fr] [&>*]:min-w-0"}, p.colunas)),
            p.direita),
          p.pe && e("div",{className:"sticky bottom-0 z-30"}, p.pe)))));
}
// PEÇAS VENDIDAS (30/11/2026, Marcus, urgente): lista de peças de cada condicional do acerto, da DevMaster (só leitura). Guardada aqui para não buscar de novo ao abrir outra ficha.
var CACHE_PECAS = {}, CACHE_EV = {};   // CACHE_EV: provas da DevMaster por acerto (5 min)
function usePecasCond(r){
  var ci = useState(null), itensCond = ci[0], setItensCond = ci[1], chaveCond = condsParaBuscar([r]).join(",");
  useEffect(function(){
    if(!chaveCond) return; var vivo = true, nums = chaveCond.split(","), falta = nums.filter(function(n){ return !CACHE_PECAS[n]; });
    var pronto = function(){ var o = {}; nums.forEach(function(n){ o[n] = CACHE_PECAS[n] || []; }); return o; };
    if(!falta.length){ setItensCond(pronto()); return; }
    if(!apiAtiva()){ setItensCond(false); return; }
    setItensCond(null);
    chamar("GET", "/consolidado/pecas-condicionais?conds="+falta.join(",")).then(function(x){ if(!vivo) return; Object.keys((x && x.conds) || {}).forEach(function(n){ if(x.conds[n].length) CACHE_PECAS[n] = x.conds[n]; }); setItensCond(pronto()); }).catch(function(){ if(vivo) setItensCond(false); });
    return function(){ vivo = false; };
  }, [chaveCond]);   // eslint-disable-line react-hooks/exhaustive-deps
  return itensCond;
}
// provas peça por peça (venda, retorno, condicional) do acerto aberto; falha = null e a ficha segue com o que já foi conferido à mão
function useEvidencias(r, versao){
  var es = useState((CACHE_EV[r.id] || {}).x || null), ev = es[0], setEv = es[1];
  useEffect(function(){
    if(r.tipo!=="acerto" || !apiAtiva()) return; var vivo = true, g = CACHE_EV[r.id];
    if(g && Date.now()-g.em<300000){ setEv(g.x); return; }
    chamar("GET", "/consolidado/evidencias?id="+encodeURIComponent(r.id)).then(function(x){ if(!x || !x.ret) return; CACHE_EV[r.id] = {em:Date.now(), x:x}; if(vivo) setEv(x); }).catch(function(){ if(vivo) setEv(function(a){ return a || {falhou:true, ret:[]}; }); });
    return function(){ vivo = false; };
  }, [r.id, versao]);   // eslint-disable-line react-hooks/exhaustive-deps
  return ev;
}
function PecasMini(p){
  var aba = p.aba, setAba = p.setAba, ck = p.ck;   // aba aberta (Vendidas por padrão) e checklist: ficam na ficha, que também usa os dois
  var pv = useState({}), precos = pv[0], setPrecos = pv[1];
  var r = p.l.r, rec = p.l.rec, lista = lancadosDe(r), itensCond = p.itensCond;
  var anterior = (p.todos||[]).filter(function(a){ return a.tipo==="acerto" && a.rev===r.rev && a.id!==r.id && (a.data||"")<(r.data||""); }).sort(function(a,b){ return a.data<b.data ? 1 : -1; })[0],
    retiradas = anterior ? lancadosDe(anterior).filter(function(b){ return b.origem==="nova"; }) : [],
    normal = ck.abas.brindes.itens.filter(function(b){ return b.cat==="normal"; }), bb = ck.abas.brindes.itens.filter(function(b){ return b.cat==="bb"; }), prox = (r.pecasProxCodigos||[]);
  // valor de cada peça do próximo mês: preço de venda da DevMaster pelo código (mesma rota da calculadora); sem preço mostra traço
  var chaveProx = prox.join(",");
  useEffect(function(){ if(!chaveProx || !apiAtiva()) return; var vivo = true;
    chamar("GET", "/precos-pecas?codigos="+encodeURIComponent(chaveProx)).then(function(x){ if(vivo && x && x.itens) setPrecos(x.itens); }).catch(function(){});
    return function(){ vivo = false; }; }, [chaveProx]);
  var conc = p.conc || conciliacaoDe(r.id);   // conciliação com a DevMaster (Próximo mês)
  // células das tabelas de peças: Conferência (marca ✓), Código da peça, Origem e Valor, cada uma na sua coluna (Marcus, 26/11/2026: o código nunca vem junto com a origem)
  // CADA UNIDADE TEM A PRÓPRIA MARCA (22/12/2026): código repetido são duas marcas. ✓ verde = a DevMaster comprovou · ✓ claro = conferida à mão (o mesmo clique desfaz) · ○ = aguardando · ! = divergente ou não localizada
  var quemMarca = function(u){ return u.man && u.man.por ? "Conferida por "+nome(u.man.por)+(u.man.ts ? " em "+hmd(u.man.ts)+" "+hm(u.man.ts) : "") : "Conferida"; };
  var btnConf = function(u){
    if(u.est==="devmaster") return e("span",{className:"font-bold text-success", title:"Confirmada pela DevMaster"}, "✓");
    var on = u.est==="manual", ruim = u.est==="divergente" || u.est==="nao-localizada";
    return e("button",{type:"button", disabled:!p.podeMarcar, title:on ? quemMarca(u) : u.est==="nao-localizada" ? u.nota || "Não localizada na DevMaster" : u.est==="divergente" ? "Divergente" : "Conferir", onClick:function(){ p.marcar(u.ch, !on); }, "aria-label":(on ? "Desmarcar " : "Marcar como conferida ")+u.codigo+(u.n>1 ? " unidade "+u.n : ""), className:"w-full font-bold disabled:cursor-default"}, e("span",{className:on ? "text-[#F0DFB7]" : ruim ? "text-destructive" : "text-info"}, on ? "✓" : ruim ? "!" : "○")); };
  // linha agrupada por código (vendidas e retornadas): quantas unidades daquele código já estão conferidas
  var confDe = function(k, codigo, valor){ var us = ck.abas[k].itens.filter(function(u){ return u.codigo===codigo && u.valor===valor; }), feitas = us.filter(function(u){ return u.est==="devmaster" || u.est==="manual"; }).length;
    if(!us.length) return "—"; var pend = us.filter(function(u){ return u.est==="nao-localizada"; })[0], man = us.filter(function(u){ return u.est==="manual"; })[0];
    if(pend || man) return e("span",{className:"inline-flex items-center gap-1"}, btnConf(pend || man), us.length>1 && feitas+"/"+us.length);
    return feitas===us.length ? e("span",{className:"font-bold text-success", title:ck.naoVoltou && k==="vendidas" ? "Saiu e não voltou no retorno da DevMaster" : "Confirmada pela DevMaster"}, "✓"+(us.length>1 ? " "+feitas : "")) : e("span",{className:"text-[#AAB6C7]", title:"Aguardando a DevMaster"}, us.length>1 ? feitas+"/"+us.length : "○"); };
  var codPeca = function(i){ return e("b",{className:"tabular-nums"}, i.codigo); };
  var origemTxt = function(i){ return i.origem==="antiga" ? "Kit antigo" : i.origem==="nova" ? "Kit novo" : "—"; };

  // A) RESUMO (22/12/2026): peças do kit e o andamento da conferência; as quantidades de cada grupo estão nas abas
  var tk = ck.total, pctK = tk.esperado ? Math.round(tk.conferido/tk.esperado*100) : 0;
  var pecas = e(Bloco,{t:"Peças do acerto"}, e(GradeFicha,{cols:"repeat(5,minmax(min-content,1fr))", cab:["Peças do kit", "Conferidas", "Pela DevMaster", "À mão", "Faltam"],
    linhas:[[r.pecasCond, tk.conferido+"/"+tk.esperado, tk.devmaster, tk.manual, tk.falta].map(function(v, i){ return e("b",{className:"tabular-nums"+(i===4 && tk.ruim ? " text-destructive" : i===1 && tk.falta===0 && tk.esperado ? " text-success" : "")}, v==null || v==="" ? "—" : v); })]}),
    e("div",{role:"progressbar", "aria-valuenow":pctK, "aria-valuemin":0, "aria-valuemax":100, "aria-label":"Peças conferidas", className:"h-1 bg-white/10"}, e("div",{style:{width:pctK+"%"}, className:"h-full bg-[#61DB96]"})));
  // BRINDES (layout de 30/11/2026): Normal e BB numa tabela só e, embaixo, o resumo Modalidade | Direito | Lançado | Saldo. Contas de antes: lançado vem de l.brindes e o direito (permitido) do acerto; saldo = direito menos lançado; o total geral soma as duas modalidades (compensação entre elas); "a pagar a mais" é o excedente já somado no total a pagar.
  var dN = r.brindeNormal||0, dB = r.brindeSelect||0, lN = p.l.brindes.lancadoNormal||0, lB = p.l.brindes.lancadoSelect||0, maisBr = r.excedenteBrinde||0;
  var saldoTxt = function(d, lc){ var s = r2(d-lc); return e("b",{className:"tabular-nums "+(s<-0.009 ? "text-destructive" : s>0.009 ? "text-success" : "")}, BK(s)); };
  var vlBr = function(i){ return i.valor!=null ? e("span",{className:"tabular-nums"}, BK(i.valor)) : "—"; };
  // BRINDES (01/12/2026, Marcus): Normal (esquerda) e BB (direita) em tabelas independentes; título, listas e rodapés ficam numa grade só de 2 colunas, então cabeçalhos e rodapés alinham mesmo com quantidades diferentes. Embaixo, um resumo geral. Contas de antes (compensação entre as modalidades): saldo = direito menos lançado; o total soma as duas.
  var COLS_BR = "minmax(0,27fr) minmax(0,27fr) minmax(0,23fr) minmax(0,23fr)", CAB_BR = ["Conf.", "Código", "Origem", "Valor"];
  var conta = function(us){ return us.filter(function(u){ return u.est==="devmaster" || u.est==="manual"; }).length; }, feitaN = conta(normal), feitaB = conta(bb);
  var cabLado = function(t2, dir){ return e("div",{key:"t"+dir, className:"flex min-h-6 items-center justify-center border-b border-white/[.18] bg-[#25437A] text-[11px] font-medium"+(dir ? " border-l border-l-white/[.38]" : "")}, t2); };
  var listaLado = function(itens, dir){ return e("div",{key:"l"+dir, className:"min-h-0 overflow-y-auto [scrollbar-width:none]"+(dir ? " border-l border-white/[.38]" : "")}, e(GradeFicha,{cols:COLS_BR, apert:true, cab:CAB_BR, linhas:itens.map(function(i){ return [btnConf(i), codPeca(i), origemTxt(i), vlBr(i)]; })}), itens.length===0 && e("div",{className:MSG}, "Nenhum brinde lançado.")); };
  // 03/12/2026 (caso Mayara, "R$ 8 contra R$ 4"): com a compensação, o saldo de cada lado mostrava a conta separada (BB −R$ 8) enquanto o "A pagar a mais" era R$ 4.
  // Agora o BB que passou do direito BB aparece como coberto pelo Normal e entra no saldo do Normal; o saldo do Normal fecha com o "A pagar a mais". Acerto da 0.21.284 (separado) segue a conta antiga.
  var cobreN = p.l.brindes.separado ? 0 : r2(Math.max(0, lB-dB));
  var rodLado = function(feitas, n, d, lc, dir, usado){ return e("div",{key:"r"+dir, className:"border-t border-white/[.38]"+(dir ? " border-l border-l-white/[.38]" : "")},
    e(Par,{t:"Quantidade conferida", v:feitas+"/"+n, cor:n>0 && feitas===n ? "text-success" : ""}), e(Par,{t:"Direito", v:BK(d)}), e(Par,{t:"Valor lançado", v:BK(lc)}),
    cobreN>0.009 && e(Par,{t:dir ? "Coberto pelo Normal" : "BB coberto pelo Normal", v:BK(cobreN)}), e(Par,{t:"Saldo", v:saldoTxt(d, usado)})); };
  var brindes = e("div",{className:ABA},
    e("div",{className:"grid min-h-0 flex-1 grid-cols-2 grid-rows-[auto_minmax(0,1fr)_auto]"},
      cabLado("Brindes Normal", 0), cabLado("Brindes BB", 1),
      listaLado(normal, 0), listaLado(bb, 1),
      rodLado(feitaN, normal.length, dN, lN, 0, r2(lN+cobreN)), rodLado(feitaB, bb.length, dB, lB, 1, r2(lB-cobreN))),
    e("div",{className:"shrink-0 border-t border-white/[.38]"}, e(GradeFicha,{cols:"repeat(4,minmax(min-content,1fr))", cab:["Direito total", "Total lançado", "Saldo geral", "A pagar a mais"], linhas:[[e("b",null,BK(r2(dN+dB))), e("b",null,BK(r2(lN+lB))), saldoTxt(r2(dN+dB), r2(lN+lB)), e("b",{className:maisBr>0 ? "text-destructive" : ""}, BK(maisBr))]]})));
  var trocas = (r.trocas||[]).length>0 && e("div",{key:"tr", className:ABA}, e("div",{className:ROL}, e(GradeFicha,{cols:"3rem 4.5rem minmax(min-content,1fr) 5.5rem", cab:["Conf.", "Troca", "Código da peça", "Valor"], linhas:r.trocas.reduce(function(o, t, it){ var aj = t.tipo==="anterior" ? (t.novaValor||0)-(t.antigaValor||0) : (t.novaValor||0);   // cada troca vira 3 linhas: a peça que voltou, a que ficou e o ajuste
    return o.concat([[ck.abas.trocas.itens[it] ? btnConf(ck.abas.trocas.itens[it]) : "—", "Voltou", e("b",{className:"tabular-nums"}, t.antigaCod), e("span",{className:"tabular-nums"}, BK(t.antigaValor))], ["", "Ficou", e("b",{className:"tabular-nums"}, t.novaCod), e("span",{className:"tabular-nums"}, BK(t.novaValor))], ["", aj>=0 ? "Soma" : "Desconta", "—", e("b",{className:"tabular-nums"}, BK(Math.abs(aj)))]]); }, [])})),
    e(Rodape,null, e(Par,{t:"Total de trocas", v:(r.trocas||[]).length+" · "+((r.trocasAjuste||0)>=0 ? "+ " : "− ")+BK(Math.abs(r.trocasAjuste||0)), cor:"font-semibold"})));
  var tiradas = anterior && retiradas.length>0 && e(Bloco,{key:"mal", t:"Tiradas do kit novo"}, e(Par,{t:"Acerto de", v:fmtData(anterior.data)}), e(GradeFicha,{cols:"minmax(min-content,1fr) 5.5rem", cab:["Código da peça", "Valor"], linhas:retiradas.map(function(i){ return [e("b",{className:"tabular-nums"}, i.codigo), i.valor!=null ? e("span",{className:"tabular-nums"}, BK(i.valor)) : "—"]; })}));
  // valor lançado: o do acerto (ou da condicional original); sem ele, o preço de venda da DevMaster só para consulta
  var vProx = {}; ((p.ev && p.ev.prox) || []).forEach(function(x){ (vProx[x.codigo] = vProx[x.codigo] || []).push(x.valor); });
  var valorProx = function(u){ var l = vProx[String(u.codigo).toUpperCase()] || [], c0 = l[u.n-1]; if(c0!=null) return c0/100; var vl = precos[u.codigo]; return vl && vl.preco>0 ? vl.preco : null; };
  var usProx = ck.abas.prox.itens, totProx = r2(usProx.reduce(function(t2, u){ return t2+(valorProx(u)||0); }, 0));
  // 22/12/2026 (Marcus): uma tabela só; duas colunas apenas quando a lista é longa (mais de 14 peças). Nada de tabela vazia do lado.
  var ladoProx = function(us, dir){ return e(GradeFicha,{key:"px"+dir, cols:"minmax(0,20fr) minmax(0,45fr) minmax(0,35fr)", apert:true, cab:["Conf.", "Código", "Valor"], linhas:us.map(function(u){ var v = valorProx(u); return [btnConf(u), codPeca(u), v!=null ? e("span",{className:"tabular-nums"}, BK(v)) : "—"]; })}); };
  var duas = function(us, faz, lim){ var m = Math.ceil(us.length/2); return us.length>lim ? e("div",{className:"grid grid-cols-2 [&>*:last-child]:border-l [&>*:last-child]:border-white/[.38]"}, faz(us.slice(0, m), 0), faz(us.slice(m), 1)) : faz(us, 0); };
  var painelProx = prox.length>0 && e(LancamentoProx,{key:"lp"+r.id, r:r, rec:rec, conc:conc, esperado:p.ev && p.ev.prox && p.ev.prox.length ? p.ev.prox : null, codCliente:(p.ev && p.ev.codCliente) || "", usuario:p.usuario, pode:p.podeProx, receber:function(patch){ p.receber(r.id, patch); }, preparar:p.preparar, recarregar:p.recarregarConc});
  var proxCorpo = prox.length>0 && e("div",{className:ABA}, e("div",{className:ROL}, duas(usProx, ladoProx, 14), painelProx, tiradas));
  // PEÇAS VENDIDAS (30/11/2026, Marcus, urgente): código, quantidade, valor unitário e valor total de cada peça vendida do acerto GRAVADO, por categoria (semijoias, bolsinhas, materiais de apoio).
  // Conta única em domain/pecas-vendidas.js (saiu menos voltou, a mesma da bipagem). Material de apoio é cobrança à parte (não entra no total vendido); brinde e troca só ganham marca.
  var pvx = itensCond===false ? {estado:"erro"} : pecasVendidasDoAcerto(r, itensCond), vendidas;
  var msgEstado = function(x, rot){ return x.estado==="carregando" ? "Carregando as peças da DevMaster." : x.estado==="erro" ? "Não consegui buscar as peças da condicional na DevMaster. Abra a ficha de novo." : x.estado==="semItens" ? "A DevMaster não trouxe as peças da condicional "+(x.semLista||[]).join(", ")+"." : "Este acerto não tem a bipagem da devolução: só existe o total digitado"+(rot && x.pecas!=null ? " ("+x.pecas+" peças"+(x.valor!=null ? " · "+BK(x.valor) : "")+")" : "")+"."; };
  var COLS_PV = "minmax(min-content,14fr) minmax(min-content,38fr) minmax(min-content,14fr) minmax(min-content,34fr)", CAB_PV = ["Conf.", "Código", "Qtd.", "Valor"], CAB_VD = ["Conf.", "Código da peça", "Qtd.", "Valor vendido", "Valor a pagar"], COLS_VD = "minmax(0,12fr) minmax(0,30fr) minmax(0,10fr) minmax(0,24fr) minmax(0,24fr)";   // Vendidas: lista e rodapé usam a MESMA definição de colunas, para as divisórias alinharem
  // VALOR DO ACERTO POR PEÇA (01/12/2026): Valor da peça = preço unitário do atendimento; Valor do acerto = o que a Sorelly recebe pela quantidade (semijoia: com a comissão efetiva do atendimento; material: integral). Conta em acertoPorPeca (domain/pecas-vendidas.js); sem comissão gravada mostra traço.
  var apx = pvx.estado==="ok" ? acertoPorPeca(pvx, r) : null;
  var vAc = function(x){ return x!=null ? BK(x) : "—"; };
  var linhasPeca = function(l){ return [confDe("vendidas", l.codigo, l.valor), e("span",{title:(l.desc || "")+(l.conds.length>1 ? " · condicionais "+l.conds.join(", ") : " · condicional "+l.conds[0])}, e("b",{className:"tabular-nums"}, l.codigo), l.marca && e("span",{className:"ml-1"}, "· "+l.marca)), e("span",{className:"tabular-nums"}, l.qtd), e("span",{className:"tabular-nums", title:l.qtd>1 ? l.qtd+" × "+BK(l.valor) : ""}, BK(l.total)),
    e("span",{className:"tabular-nums", title:l.acerto==null ? "Sem comissão gravada neste acerto" : l.qtd+" × "+BK(l.valor)+" = "+BK(l.total)+(l.cat==="Materiais de apoio" ? " · cobrado integral, sem comissão" : " · comissão de "+((apx && apx.pct)||0)+"% → "+BK(l.acerto))}, vAc(l.acerto))]; };
  if(pvx.estado==="ok"){
    var dv = pvx.dif, partesConf = [];
    if(pvx.confere===null) partesConf.push("vendas sem total gravado"); else if(!pvx.confere) partesConf.push("vendas divergem "+(dv>0 ? "+" : "−")+BK(Math.abs(dv)));
    if(apx.confere===false) partesConf.push("acerto diverge "+(apx.dif>0 ? "+" : "−")+BK(Math.abs(apx.dif)));
    var confTxt = partesConf.length ? partesConf.join(" · ").replace(/^./, function(c){ return c.toUpperCase(); }) : "Confere com o acerto", confRuim = pvx.confere===false || apx.confere===false;
    // TABELA ÚNICA (01/12/2026, Marcus): 4 colunas, sem linha de categoria. Primeiro as peças com comissão; no fim o que é cobrado integral (material de apoio e kit de bolsinhas MP/MU). A ordem vem da classificação financeira oficial (apx.linhas x apx.materiaisLinhas, regra de ehMaterialCobrado; nos acertos gravados de 28/11 a 16/12/2026 a flanela MP0062 está como venda), nunca do prefixo.
    var todasPv = apx.linhas.concat(apx.materiaisLinhas || []), linhasV = todasPv.map(linhasPeca);
    var qTot = todasPv.reduce(function(t2, x){ return t2+x.qtd; }, 0), vTot = r2(todasPv.reduce(function(t2, x){ return t2+x.total; }, 0)), aTot = apx.disponivel ? r2(todasPv.reduce(function(t2, x){ return t2+x.acerto; }, 0)) : null;
    vendidas = e("div",{className:ABA},
      linhasV.length===0 ? VAZIO("Nenhuma peça vendida neste acerto.") : e("div",{className:ROL}, e(GradeFicha,{cols:COLS_VD, cab:CAB_VD, linhas:linhasV})),
      e(Rodape,null,
        e(GradeRodape,{cols:COLS_VD, cels:["", "Total", e("span",{className:"tabular-nums"}, qTot), e("span",{className:"tabular-nums"}, BK(vTot)), e("span",{className:"tabular-nums"}, vAc(aTot))]}),
        e("div",{className:PAR, title:(pvx.regra!=="atual" ? "Acerto gravado com a regra de material de antes de 28/11/2026. " : "")+(Math.abs(apx.ajuste)>0.009 ? "O acerto gravado inclui trocas e crédito de garantia ("+(apx.ajuste>0 ? "+" : "−")+BK(Math.abs(apx.ajuste))+" na venda líquida), que não têm valor por peça: a conferência tira esse efeito. " : "")+(confRuim ? "A diferença não tem origem por peça (ajuste do acerto sem valor por peça): veja a Composição do acerto. Nada foi rateado nem alterado." : "")}, e("span",{className:PAR_ROT}, "Conferência"), e("span",{className:PAR_VAL+" "+(confRuim ? "text-destructive" : confTxt==="Confere com o acerto" ? "text-success" : "")}, confTxt))));
  } else vendidas = VAZIO(msgEstado(pvx, true));
  // PEÇAS RETORNADAS: o que a bipagem da devolução marcou como voltou
  var rtx = itensCond===false ? {estado:"erro"} : pecasRetornadasDoAcerto(r, itensCond), retornadas;
  retornadas = rtx.estado!=="ok" ? VAZIO(msgEstado(rtx, false)) : e("div",{className:ABA},
    rtx.linhas.length===0 ? VAZIO("Nenhuma peça voltou na bipagem.") : e("div",{className:ROL}, duas(rtx.linhas, function(ls, dir){ return e(GradeFicha,{key:"rt"+dir, apert:true, cols:COLS_PV, cab:CAB_PV, linhas:ls.map(function(l){ return [confDe("retornadas", l.codigo, l.valor), e("b",{className:"tabular-nums"}, l.codigo), e("span",{className:"tabular-nums"}, l.qtd), e("span",{className:"tabular-nums", title:l.qtd>1 ? l.qtd+" × "+BK(l.valor) : ""}, BK(l.total))]; })}); }, 24)));
  // PRÓXIMO MÊS e GARANTIAS
  var proxTab = proxCorpo || VAZIO("Nenhuma peça lançada para o próximo mês.");
  var garantias = e("div",{className:ABA},
    e("div",{className:"min-h-0 flex-1"}, (r.garantia||0)>0 ? e(Par,{t:"Desconto de crédito (garantia)", v:BK(r.garantia), cor:"text-success"}) : e("div",{className:MSG}, "Nenhuma garantia neste acerto."),
      e("div",{className:MSG}, "A lista de peças em garantia ainda não tem fonte no Consolidado.")));
  var ABAS = [["vendidas", "Vendidas"], ["retornadas", "Retornadas"], ["trocas", "Trocas"], ["brindes", "Brindes"], ["prox", "Próximo mês"], ["garantias", "Garantias"]];
  // B) ABAS com o andamento de cada grupo
  var indic = function(k){ var x = ck.abas[k]; if(x.est==="na") return {t:"não se aplica", c:""}; if(x.est==="valor") return {t:BK(x.valor), c:""};
    return {t:x.conferido+"/"+x.esperado+(x.est==="ok" ? " ✓" : ""), c:x.est==="ok" ? "text-success" : x.est==="divergente" ? "text-destructive" : ""}; };
  // MODO CONSULTA: quem executa só vê a lista depois de iniciar a etapa
  var fecho = podeFecharPecas(ck, rec), partes = ABAS.map(function(a){ var x = ck.abas[a[0]]; return ["vendidas","retornadas","trocas","brindes"].indexOf(a[0])>=0 && x.falta>0 ? a[1]+" "+x.falta : ""; }).filter(Boolean), xa = ck.abas[aba];
  // D) RODAPÉ OPERACIONAL fixo: a aba aberta em cima; embaixo o que falta e o botão que encerra a conferência das peças
  // 23/12/2026: uma linha só. Total e valor já estão na linha Total da aba; os números de cada grupo, nas abas
  var naoExige = p.pecasNa && !rec.pecasFim && !p.podeMarcar;
  var rodOp = e(Rodape,null,
    e("div",{className:"flex min-h-[30px] items-center justify-between gap-2 border-t border-white/[.18] bg-[#25437A] px-2"},
      e("span",{className:"text-left "+(rec.pecasFim ? "text-success" : partes.length && !naoExige ? "text-warning" : "text-white")}, rec.pecasFim ? "Peças conferidas por "+nome(rec.pecasFim.por)+" em "+hmd(rec.pecasFim.ts)+" "+hm(rec.pecasFim.ts) : naoExige ? "Conferência das peças não exigida nesta data" : partes.length ? "Falta conferir: "+partes.join(" · ") : fecho.ok ? "Tudo conferido" : fecho.motivo),
      rec.pecasFim ? p.podeMarcar && e(Botao,{onClick:function(){ p.pecasFim(true); }}, "Desfazer") : p.podeMarcar && !p.fimNaBarra && e(Botao,{principal:true, desabilitado:!fecho.ok, onClick:function(){ p.pecasFim(false, tk); }}, "Finalizar peças")));
  var conteudo = p.oculta ? e("div",{className:"flex min-h-0 flex-1 flex-col items-center justify-center gap-2 text-[11px]"}, e("span",null, p.oculta.txt), p.oculta.fn && e(Botao,{principal:true, onClick:p.oculta.fn}, p.oculta.bt)) : aba==="vendidas" ? vendidas : aba==="retornadas" ? retornadas : aba==="trocas" ? (trocas || VAZIO("Nenhuma troca neste acerto.")) : aba==="brindes" ? brindes : aba==="prox" ? proxTab : garantias;
  // a aba "tem registro" só quando existe lançamento real no atendimento (nunca por limite, direito ou previsão)
  var temReg = {vendidas:pvx.estado==="ok" ? (pvx.linhas.length>0 || (pvx.materiaisLinhas||[]).length>0) : pvx.estado==="semBip" && (pvx.pecas||0)>0, retornadas:rtx.estado==="ok" && rtx.linhas.length>0, trocas:(r.trocas||[]).length>0, brindes:lista.length>0, prox:prox.length>0, garantias:(r.garantia||0)>0};
  return e("div",{className:"flex min-h-0 flex-1 flex-col"}, e("div",{className:"shrink-0"}, pecas),
    e("div",{role:"tablist", className:"grid shrink-0 grid-cols-3 border-b border-white/[.18]"}, ABAS.map(function(a, i){ var on = aba===a[0], tem = !!temReg[a[0]], ind = indic(a[0]);
      return e("button",{key:a[0], type:"button", role:"tab", "aria-selected":on, "data-registros":tem ? "sim" : "nao", onClick:function(){ setAba(a[0]); }, className:"min-h-6 text-[11px] "+((i%3<2 ? "border-r border-white/[.18] " : "")+(i<3 ? "border-b border-white/[.18] " : "")+(on ? "border-b-2 !border-b-primary " : ""))+(on ? "bg-[#2D5190] font-medium text-white" : tem ? "bg-[#274677] font-medium text-white hover:bg-[#315A9E]" : "bg-[#172643] text-[#9AA7BA] hover:bg-white/5")}, a[1], e("span",{className:"ml-1.5 font-normal tabular-nums "+ind.c}, ind.t)); })),
    e("div",{className:"flex min-h-0 flex-1 flex-col"}, conteudo), !p.oculta && rodOp);
}

// Passo a passo para quem atende a representante na empresa (abre pelo botão da barra)
var PASSOS = [
  ["Selecione a representante", "No campo Representante, escolha quem chegou. A tela só mostra os atendimentos dela."],
  ["Inicie a conferência", "Na coluna Conferência, clique em Iniciar em cada atendimento dela."],
  ["Confira as condicionais", "Digite o número e clique em +. Em cada uma, escolha Assinada ou Não assinada."],
  ["Confira o dinheiro", "Conte e clique em Recebi o dinheiro. Se o valor for outro, digite o que contou."],
  ["Confira os pagamentos", "Veja se cada pagamento está na conta da empresa, não na conta da representante."],
  ["A representante dá baixa no app", "Em Comissões › Entrega na empresa, ela marca o dinheiro e as condicionais."],
  ["Termine a conferência", "Clique em Terminar. Só termina com a sua baixa e a baixa dela."]];
function PassoAPasso(p){
  return e(Janela,{t:"Passo a passo", sub:"Quando chegar uma representante", fechar:p.fechar, colunas:[
    e(TabelaPlanilha,{key:"t", cols:[{k:"n", t:"Passo"}, {k:"t", t:"O que fazer"}, {k:"d", t:"Como"}], linhas:PASSOS.map(function(x, i){ return {n:i+1, t:x[0], d:x[1]}; }), chave:"n", grade:true, semFiltro:true, semContagem:true, semCaixaAlta:true, semMao:true})]});
}

var corStatus = function(t){ return t.indexOf("Acerto + kit")===0 ? "text-green-300" : t==="Acerto + saiu" ? "text-orange-200" : t.indexOf("Kit novo")===0 ? "text-sky-200" : t.indexOf("Reposi")===0 ? "text-amber-300" : ""; };
var SEMPRE = {venda:1, acerto:1, devido:1, pago:1, falta:1};   // totais que aparecem mesmo zerados; os outros só quando há valor
var somaK = function(ls, k){ return r2(ls.reduce(function(t, x){ return t+(Number(x[k]) || 0); }, 0)); };

// Seletor do Consolidado (Marcus, 01/12/2026): o select nativo abria a lista preta; este abre a lista no azul das tabelas, opções à esquerda, texto regular e a opção escolhida em destaque azul.
function SelConsolidado(p){
  var st = useState(false), ab = st[0], setAb = st[1], ref = useRef(null);
  var atual = (p.ops.find(function(o){ return o[0]===p.valor; }) || ["", ""])[1];
  var r = ab && ref.current ? ref.current.getBoundingClientRect() : null;
  return e("div",{className:"relative inline-flex"},
    e("button",{ref:ref, type:"button", "aria-haspopup":"listbox", "aria-expanded":ab, "aria-label":p.rotulo, title:p.rotulo, onClick:function(){ setAb(!ab); }, onKeyDown:function(ev){ if(ev.key==="Escape") setAb(false); }, style:{height:"18px"},
      className:"flex items-center gap-1 whitespace-nowrap rounded border border-white/25 bg-white/10 px-1.5 text-[10px] font-normal text-white outline-none focus-visible:ring-1 focus-visible:ring-white/70"}, e("span",null,atual), e("span",{"aria-hidden":"true", className:"text-[10px]"}, "▾")),
    ab && e("div",{className:"fixed inset-0 z-40", onClick:function(){ setAb(false); }}),
    ab && e("div",{role:"listbox", style:r ? {position:"fixed", left:r.left, top:r.bottom, minWidth:r.width, maxHeight:Math.max(160, window.innerHeight-r.bottom-12)} : undefined, className:"z-50 overflow-y-auto border border-white/30 bg-[var(--bloco-colunas)] shadow-lg"},
      p.ops.map(function(o){ var on = o[0]===p.valor; return e("button",{key:o[0], type:"button", role:"option", "aria-selected":on, onClick:function(){ p.aoMudar(o[0]); setAb(false); }, className:"block w-full whitespace-nowrap px-2 py-0.5 text-left text-[10px] font-normal text-white hover:bg-white/15"+(on ? " bg-[#2d5190]" : "")}, o[1]); })));
}

function LancaPelaVisao(p){
  var row = p.linhas.filter(function(x){ return x.id===p.lancar.id; })[0], pend = p.linhas.filter(function(x){ return x.proxCat!=="Condicional correta"; });
  return e(JanelaLancamento,{id:p.lancar.id, lista:pend.map(function(x){ return {id:x.id, rot:x.rev+" · "+fmtData(x.data).slice(0,5)+" · "+x.proxQtd+(x.proxQtd===1 ? " peça" : " peças")+" · "+x.proxCat}; }), aoEscolher:function(id){ p.setLancar({id:id}); }, fechar:function(){ p.setLancar(null); },
    painel:row ? e(PainelDoAcerto,Object.assign({key:row.id}, p, {l:row.l})) : null});
}
function PainelDoAcerto(p){
  var r = p.l.r, ev = useEvidencias(r, p.versao);
  return e(LancamentoProx,{r:r, rec:p.l.rec, conc:conciliacaoDe(r.id), esperado:ev && ev.prox && ev.prox.length ? ev.prox : null, codCliente:(ev && ev.codCliente) || "", usuario:p.usuario, pode:p.pode, receber:function(patch){ p.receber(r.id, patch); }, preparar:function(prep){ p.d({type:"FLUXO_PROX_PREP", id:r.id, prep:prep}); }, recarregar:p.recarregar, aoSalvar:function(){ p.setLancar(null); }});
}
function AbaConsolidadoRep(){
  var cx = use(), s = cx.state, d = cx.dispatch;
  // 22/12/2026 (Marcus): conciliação automática com a DevMaster. Carrega ao abrir e a cada 5 min (o servidor guarda o resultado 5 min e só uma consulta roda por vez).
  var cdm = useState({carregando:true, aviso:"", em:""}), concSt = cdm[0], setConcSt = cdm[1];
  var concRef = useRef(null);
  useAoAbrirEVoltar(function(){ if(!apiAtiva()) return; var vivo = true;
    var carrega = function(forcar){ chamar("GET", "/consolidado/conciliacao"+(forcar ? "?forcar=1" : "")).then(function(x){ if(!vivo || !x || !x.porAcerto) return; setConciliacao(x.porAcerto); setConcSt({carregando:false, aviso:x.aviso||"", em:x.geradoEm, n:Date.now()}); d({type:"CONCIL_DM_SET", em:x.geradoEm}); })
      .catch(function(){ if(vivo) setConcSt(function(a){ return Object.assign({}, a, {carregando:false, aviso:"DevMaster indisponível agora. Mostrando a última consulta."}); }); }); };
    concRef.current = function(f){ vivo = true; carrega(f); }; carrega(false); setTimeout(function(){ vivo = false; }, 120000); });
  var hoje = new Date();
  var mm = useState(hoje.getFullYear()+"-"+String(hoje.getMonth()+1).padStart(2,"0")), mes = mm[0], setMes = mm[1];
  var vista = "rep";                 // Atendimentos (uma linha por atendimento) ou Por representante (uma linha por representante)
  var ri = useState("__todas__"), repIni = ri[0], setRepIni = ri[1];                    // clicou numa representante na visão Por representante: a tabela abre já filtrada nela
  var pa = useState("todas"), pagModo = pa[0], setPagModo = pa[1];             // colunas das contas de pagamento: começam ABERTAS, uma coluna para cada conta (Marcus, 23/11/2026); dá para deixar só as contas com valor ou fechar
  var pe = useState("aberto"), pecasModo = pe[0], setPecasModo = pe[1];        // colunas de peças e brindes: começam abertas (Marcus, 23/11/2026)
  var ru = useState(""), revUnica = ru[0], setRevUnica = ru[1];                // o filtro das colunas deixou UMA revendedora: os pagamentos mostram só as contas com valor dela e as peças ficam abertas
  var vsS = useState("atend"), visao = vsS[0], setVisao = vsS[1];   // Atendimentos (padrão) | Próximo mês (22/12/2026)
  var cmS = useState("resumo"), colunasModo = cmS[0], setColunasModo = cmS[1];   // resumo = poucas colunas (o detalhe está no card) · completo = todas
  var kk = useState(false), knAberto = kk[0], setKnAberto = kk[1];
  var dt = useState(null), popId = dt[0], setPopId = dt[1];                    // atendimento com a janela de brindes e peças aberta
  var sbS = useState(null), sobraId = sbS[0], setSobraId = sbS[1];             // atendimento esperando o motivo do valor recebido a mais (08/12/2026)
  var aiS = useState("vendidas"), abaIni = aiS[0], setAbaIni = aiS[1], jnS = useState(null), janela = jnS[0], setJanela = jnS[1], lcS = useState(null), lancar = lcS[0], setLancar = lcS[1];   // fluxo de responsabilidades (22/12/2026): janela {t:"sair"|"transferir", k} e lançamento {id}
  var pc = useState(false), passosAberto = pc[0], setPassosAberto = pc[1];
  var ms = useState("todos"), mostra = ms[0], setMostra = ms[1];               // pend = acertos que a representante fez no app e ainda não foram conferidos na empresa (de qualquer mês) · todos = todos os do mês
  var padraoDia = ["bipadora", "kitnovo", "linkcadastro", "cadastropecas", "montadora"].indexOf(grupoDe(s.usuario))>=0 || ENCOMENDAS_IDS.indexOf(s.usuario)>=0;   // 01/12/2026 (Marcus): bipagem, cadastro de revendedoras, produção de peças novas e encomendas abrem em Geral + Por dia (pelo grupo da conta, sem nome fixo); agendamento mantém a divisão por representante
  var agS = useState(padraoDia ? "dia" : ""), agrDia = agS[0], setAgrDia = agS[1], dfS = useState(""), diaSel = dfS[0], setDiaSel = dfS[1], fcS = useState({}), diasFechados = fcS[0], setDiasFechados = fcS[1];   // atendimentos agrupados por dia (Marcus, 27/11/2026)
  useEffect(function(){ setAgrDia(padraoDia && repIni==="__todas__" ? "dia" : ""); setDiaSel(""); }, [repIni]);   // 01/12/2026 (Marcus): ao entrar em uma representante a lista abre em Todos os dias e Sem agrupar; Por dia continua disponível no campo Agrupar
  var rtS = useState("__geral__"), repTop = rtS[0], setRepTop = rtS[1];   // filtro Representante do topo: controla só a tabela-resumo (Marcus, 01/12/2026); o seletor de baixo (repIni) controla só os atendimentos
  var etS = useState(""), etapaSel = etS[0], setEtapaSel = etS[1];   // filtro Etapa no topo (Marcus, 01/12/2026)
  var br = useState(""), buscaRep = br[0], setBuscaRep = br[1];
  var bu = useState(""), busca = bu[0], setBusca = bu[1];                      // busca da revendedora (acha o atendimento e a representante)
  var filtradas = useRef(null), selRef = useRef(null);
  var selAbertoSt = useState(false), selAberto = selAbertoSt[0], setSelAberto = selAbertoSt[1];
  var digSt = useState(""), dig = digSt[0], setDig = digSt[1];   // a lista da representante está aberta (bloco amarelo com lista azul)                                              // o que está na tabela depois dos filtros das colunas (para exportar)

  var c = comisEfetiva(s), agenda = podeAgendar(s.usuario), ver = veTotais(s.usuario);
  var todos = (s.acertosConsignado||[]).filter(function(r){ return TIPOS.indexOf(r.tipo)>=0 && r.origem!=="interno"; });   // atendimento interno tem consolidado próprio
  repetidoMan({}, s.acertosConsignado);
  var mnS = useState(null), manual = mnS[0], setManual = mnS[1], podeManual = GRUPOS_MANUAL.indexOf(grupoDe(s.usuario))>=0, impS = useImportacao(podeManual), imp = impS[0], vpS = useState(false), verImp = vpS[0], setVerImp = vpS[1];   // acerto lançado à mão (28/12/2026): {id:""} = novo · {id} = corrigir
  var meses = todos.map(function(r){ return (r.data||"").slice(0,7); }).concat([mes, hoje.getFullYear()+"-"+String(hoje.getMonth()+1).padStart(2,"0")]).filter(function(m,i,a){ return m && a.indexOf(m)===i; }).sort().reverse();
  // 25/11/2026 (Marcus): a funcionária SEMPRE escolhe a representante (ou busca a revendedora) antes de ver os atendimentos. Aparecem os PENDENTES: acerto feito no app e ainda não conferido na empresa.
  var doMes = todos.filter(function(r){ return (r.data||"").slice(0,7)===mes; });
  var pendAll = todos.filter(function(r){ return !(r.recebimento && (r.recebimento.ok || r.recebimento.encDm)); });   // encDm: já encerrado no DevMaster (sincronização de 01/12/2026)
  var exigeRep = !!repIni, q = semAcento(busca).trim(), semRep = exigeRep && !repIni && !q;
  var kitsComAcerto = {}; todos.forEach(function(r){ if(r.kitId!=null && r.kitId!=="") kitsComAcerto[String(r.kitId)] = 1; var kr = "rev:"+String(r.rev||"").trim().toLowerCase(); if((r.data||"")>(kitsComAcerto[kr]||"")) kitsComAcerto[kr] = r.data||""; });   // kit com acerto registrado não é mais "em andamento"
  var TODAS = "__todas__", umaRep = !!repIni && repIni!==TODAS;   // "Todas as representantes" (Marcus, 26/11/2026)
  var daRep = function(x){ return !umaRep || nome(x.rep)===repIni; };
  var cru = (exigeRep && mostra==="pend" ? pendAll : doMes).filter(function(r){ return (!exigeRep || !umaRep || nome(r.rep)===repIni) && (!exigeRep || !q || semAcento(nome(r.rev)).indexOf(q)>=0); });
  var linhas = (semRep ? [] : cru).map(function(r){ return linha(r, c); }).sort(function(a,b2){ return (b2.r.data+(b2.r.hora||"")).localeCompare(a.r.data+(a.r.hora||"")); });
  var porRepPend = {}; pendAll.forEach(function(r){ var k = nome(r.rep) || "—", o = porRepPend[k] || (porRepPend[k] = {id:k, rep:k, qtd:0, desde:""}); o.qtd++; if(r.data && (!o.desde || r.data<o.desde)) o.desde = r.data; });
  var linhasPend = Object.keys(porRepPend).map(function(k){ return porRepPend[k]; }).sort(function(a, b2){ return b2.qtd-a.qtd || a.rep.localeCompare(b2.rep); });
  var repsOps = (mostra==="pend" ? pendAll : doMes).map(function(r){ return nome(r.rep) || "—"; }).filter(function(x, i, a){ return a.indexOf(x)===i; }).sort(function(a, b2){ return a.localeCompare(b2); })
    .map(function(x){ var n = (porRepPend[x]||{}).qtd||0; return [x, x+(n ? " · "+n+(n===1 ? " pendente" : " pendentes") : "")]; });
  if(umaRep && !repsOps.some(function(o){ return o[0]===repIni; })) repsOps.unshift([repIni, repIni]);
  var formasCol = (s.formasPagamento||[]).filter(function(f){ return f.k==="dinheiro"; }).concat((s.formasPagamento||[]).filter(function(f){ return f.k!=="dinheiro"; }));
  var somaForma = function(l, k){ return (l.r.pagamentos||[]).filter(function(p){ return p.forma===k; }).reduce(function(t,p){ return t+(p.valor||0); }, 0); };
  var kn = itensComissao(c, s, Date.now()).filter(function(i){ return i.tipo==="kitnovo" && (i.data||"").slice(0,7)===mes && daRep(i); }).sort(function(a,b2){ return b2.ts-a.ts; });

  var pessoasRecebem = BIPADORAS.concat([SUPERVISORA], AGENDAMENTO, FINANCEIRO);
  var usuarioNome = (pessoasRecebem.find(function(x){ return x.id===s.usuario; })||{}).nome || (nomeDe(s.usuario)!=="\u2014" ? nomeDe(s.usuario) : "");   // 08/12/2026: Majorry (Agendamento) fora das listas também aparece como quem conferiu   // quem confere é quem está logada (cada uma tem seu login)
  var podeBip = podeBiparRetorno(s, s.usuario, BIPA_RETORNO_PADRAO(), papelDe(s.usuario)==="supervisao" || papelDe(s.usuario)==="agendamento");   // quem bipa (Configurador geral), a diretoria e o setor Agendamento (Marcus, 08/12/2026: o agendamento recebe os kits e também bipa; substitui a regra de 26/11/2026)
  var podeFat = podeFinanceiro(s.usuario);   // registra o faturamento no Controle do atendimento: quem concilia (financeiro) e a supervisão (01/12/2026)
  var vc = true;   // 30/11/2026 (Marcus): toda quem abre o Consolidado vê o acerto inteiro (valores da linha) para conferir; os totais seguem só para quem tem "valores"
  // permissões separadas (Marcus, 26/11/2026): peças e brindes só quem bipa; recebimento (condicionais e dinheiro) só o agendamento e a supervisão; a gravação também confere
  var receber = function(id, patch){ var bipa = "pecasOk" in patch || "condNova" in patch;
    if(bipa ? !(podeBip || podeBipRetorno(s.usuario)) : !agenda) return d({type:"AVISO", txt:bipa ? "Só quem bipa o retorno confere as peças e os brindes" : "Só o agendamento e a supervisão conferem os atendimentos"}); d({type:"CONSREP_RECEBER", id:id, patch:patch}); };
  var agora = function(){ return new Date().toISOString(); };
  // conferência: 1º clique começa, 2º clique termina (grava a data de recebimento); clicar no conferido desfaz
  var relogio = function(l, sobraInfo){
    var rec = l.rec;
    if(rec.ok){ if(l.an.linhas.some(function(x){ return x.fin; }) || (l.r.fin && l.r.fin.k)) return d({type:"AVISO", txt:"Já tem conciliação do financeiro: não dá para desfazer", tom:"atencao"}); return receber(l.r.id, {ok:false, fimTs:null, sobra:null}); }
    if(!rec.inicioTs){ if(!agenda) return d({type:"AVISO", txt:"Só o agendamento e a supervisão conferem os atendimentos"}); return d({type:"FLUXO_ETAPA", id:l.r.id, k:"conf", a:"iniciou"}); }
    if(!executando(rec, "conf", s.usuario)){ var dnC = donoDaEtapa(rec, "conf"); return d({type:"AVISO", txt:dnC && dnC.pausa ? "A conferência está pausada. Retome ou assuma antes de terminar." : (dnC && dnC.por || "Outra pessoa")+" está com a conferência.", tom:"atencao"}); }
    if(l.dinTot>0 && !(rec.din && rec.din.ok)) return d({type:"AVISO", txt:"Confirme o dinheiro recebido antes de terminar a conferência", tom:"atencao"});
    // 08/12/2026 (Marcus): o agendamento só marca Recebido; a confirmação da representante no admin dela não trava mais a conferência
    if((l.r.pagamentos||[]).some(function(p){ return !(p.valor>0); })) return d({type:"AVISO", txt:"Há pagamento com valor zero neste acerto", tom:"atencao"});
    if(l.pago > l.devido + 0.009 && !sobraInfo) return setSobraId(l.r.id);   // 08/12/2026 (Leonardo): recebido maior que o acerto pede o motivo; sem motivo não termina
    var extra = l.pago > l.devido + 0.009 ? {sobra:{valor:r2(l.pago-l.devido), motivo:sobraInfo.motivo, obs:sobraInfo.obs||"", quem:usuarioNome, por:s.usuario, em:agora()}} : {};
    receber(l.r.id, Object.assign({ok:true, fimTs:agora(), quem:usuarioNome, por:s.usuario, entrega:isoDia(new Date())}, extra)); setSobraId(null); setPopId(null);   // terminou: fecha a ficha já atualizada (Marcus, 27/11/2026)
  };

  // 22/12/2026 (Marcus): o agendamento só vê a prévia mínima do acerto (representante, revendedora, data) até clicar em Iniciar; o Iniciar começa a conferência e abre a ficha. Supervisão, bipadoras e financeiro seguem vendo tudo.
  var trancado = function(l){ return papelDe(s.usuario)==="agendamento" && l.ac && !l.rec.inicioTs && !l.rec.ok && !l.rec.encDm; };
  // 22/12/2026: sem iniciar, o agendamento abre só o MODO CONSULTA (sem valores e sem peças); o Iniciar registra quem começou e libera a ficha.
  var abre = function(l, inicia, abaI){ if(inicia && agenda && !l.rec.ok && !l.rec.inicioTs) relogio(l); setAbaIni(abaI || "vendidas"); setPopId(l.r.id); };   // Iniciar = começa a conferência e abre a ficha; clicar na linha só abre
  var exportar = function(){
    var lista = (filtradas.current || []).map(function(x){ return x.l; }).filter(Boolean);
    if(!filtradas.current) lista = linhas;
    var cab = ["Data do acerto","Hora","Início da conferência","Recebido em","Representante/Interno","Revendedora","Status","Vendas","Taxa","Taxa paga","Comissão %","Valor do acerto","Valor pago","Inadimplente"].concat(formasCol.map(function(f){ return f.label; }),
      ["Condicional assinada","Nº condicionais","Peças","Vendidas","Retornadas","Peças de brinde","Próximo mês","Desc. crédito","Brinde normal","Retirado normal","Brinde select","Retirado select","Excedente","Conferido por"]);
    var rows = lista.map(function(l){ var r = l.r, rec = l.rec; return [fmtData(r.data), r.hora||"", rec.inicioTs||"", rec.fimTs||"", r.rep, r.rev, l.status,
      l.ac ? r.vendaLiquida : "", l.tx.taxa||"", l.tx.taxa>0 ? (l.tx.paga ? "Sim" : "Não") : "", l.ac ? r.comissaoPct : "", l.ac ? l.devido : "", l.pago, l.falta].concat(formasCol.map(function(f){ return somaForma(l, f.k); }),
      [l.condNec ? (l.condOk ? "Sim" : "Não") : "", numsCond(l).join(" "), r.pecasCond||"", r.pecasVendidas||"", r.pecasADevolver==null ? "" : r.pecasADevolver, r.pecasBrinde||"", (r.pecasProxCodigos||[]).length||"",
      r.garantia||"", r.brindeNormal||"", l.brindes.lancadoNormal||"", r.brindeSelect||"", l.brindes.lancadoSelect||"", r.excedenteBrinde||"", rec.quem||""]); });
    var csv = [cab].concat(rows).map(function(row){ return row.map(function(x){ return '"'+String(x==null?"":x).replace(/"/g,'""')+'"'; }).join(";"); }).join("\n");
    var a = document.createElement("a"); a.href = URL.createObjectURL(new Blob(["﻿"+csv], {type:"text/csv;charset=utf-8"})); a.download = "consolidado-representantes-"+mes+".csv"; a.click();
  };
  var nomeMes = function(m){ var p = m.split("-"); return MESES[+p[1]-1]+"/"+p[0]; };

  // ───────── colunas de pagamento: CNPJs → Sem faturamento → Família; no fim Pix representante e Acerto com loja (cada um UMA coluna) ─────────
  var pagEf = revUnica ? "usadas" : pagModo, pecasAbertas = pecasModo==="aberto" || !!revUnica, linhasUso = revUnica ? linhas.filter(function(l){ return nome(l.r.rev)===revUnica; }) : linhas;
  var usa = function(k, cn){ return pagEf==="todas" || linhasUso.some(function(l){ return somaConta(l.r, k, cn)>0; }); };
  var formasOrd = formasCol.filter(function(f){ return f.k!=="pix_representante" && f.k!=="acerto_loja" && f.k!=="dinheiro"; });   // o dinheiro tem coluna própria no começo de Pagamentos
  var estr = pagEf==="fechado" ? [] : GRUPOS_CONTA.map(function(g){
    var contas = []; formasOrd.forEach(function(f){ (f.descricoes||[]).forEach(function(cn){ if(grupoDaConta(cn)===g.id && usa(f.k, cn)) contas.push({k:f.k, conta:cn, chave:"pg|"+f.k+"|"+cn, t:(FORMA_PALAVRA[f.k] || f.label)+" · "+rotuloConta(cn, g.id!=="sem" && g.id!=="fam")}); }); });
    return {g:g, contas:contas}; }).filter(function(x){ return x.contas.length>0; });
  var fimCols = pagEf==="fechado" ? [] : [{k:"pix_representante", chave:"pg|pix_representante", t:"Pix representante"}, {k:"acerto_loja", chave:"pg|acerto_loja", t:"Acerto com loja"}]
    .filter(function(c2){ return formasCol.some(function(f){ return f.k===c2.k && (f.descricoes||[]).length>0; }) && usa(c2.k, null); });
  var contaCat = function(r, cat){ return lancadosDe(r).filter(function(b){ return b.cat===cat; }).length; };

  // ───────── linhas da tabela: tudo já calculado, um valor por coluna (o filtro e a ordem da coluna usam estes valores) ─────────
  var linhasTab = linhas.map(function(l){ var r = l.r, rec = l.rec, ac = l.ac, x = l.tx, saiu = r.tipoKit==="saiu", nums = numsCond(l), ass = nums.map(function(n){ return assinadaDe(rec, n); });
    var multaPct = ac ? ((r.descontoRemarcacao||{}).comissaoPct||0)+(r.atrasoPct||0) : 0, multa = vc ? partesMulta(r, multaPct, l.falta) : [];
    var lanc = lancadosDe(r), okp = rec.pecasOk||{}, nTr = (r.trocas||[]).length || r.pecasTrocas || 0, prox = r.pecasProxCodigos||[];
    var o = {id:r.id, l:l, multaPartes:multa,
      dif:(rec.dif||[]).length || "",
      proxCat:categoriaProx(r, conciliacaoDe(r.id)), condOrig:(conciliacaoDe(r.id) && conciliacaoDe(r.id).condOrig) || (r.condicionaisSelecionadas||[]).join(", "), condNovaN:((conciliacaoDe(r.id) && conciliacaoDe(r.id).prox && conciliacaoDe(r.id).prox.numero) || (rec.condNova && rec.condNova.numero) || ""),
      proxQtd:prox.length || "", proxValor:(conciliacaoDe(r.id) && conciliacaoDe(r.id).valorProx!=null ? conciliacaoDe(r.id).valorProx/100 : ""), confPor:rec.quem ? nome(rec.quem) : "", bipPor:rec.bip && rec.bip.por ? nome(rec.bip.por) : "",
      conf:etapaDe(l).txt, data:r.data||"", dia:"d"+String(99999999-(parseInt(String(r.data||"").replace(/-/g,""),10)||0)), hora:r.hora||"", recebido:rec.fimTs ? isoDia(new Date(rec.fimTs)) : "", rep:nome(r.rep)||"—", rev:nome(r.rev), status:l.status,
      cond:(l.repos || saiu) ? "" : !nums.length ? "Sem número" : ass.every(function(a){ return a===true; }) ? "Assinada" : ass.some(function(a){ return a===false; }) ? "Não assinada" : "A conferir",
      retorno:!rec.ok ? "Aguarda recebimento" : rec.bip ? "Bipado por "+rec.bip.por : "Falta bipar",
      garantia:vc && ac && r.garantia>0 ? r.garantia : "", venda:vc && ac && !r.manual ? (r.vendaLiquida||0) : "", comissao:vc && ac && !r.manual ? r.comissaoPct : "", acerto:vc && ac ? (r.valorAcerto||0) : "",
      taxa:vc && x.taxa>0 ? BK(x.taxa)+(x.paga ? " · paga" : " · não paga") : "", excedente:vc && ac && r.excedenteBrinde>0 ? r.excedenteBrinde : "", tags:vc && ac && r.tagsValor>0 ? r.tagsValor : "", materiais:vc && ac && (r.memoria||{}).materiais>0 ? r.memoria.materiais : "",
      devido:vc && ac ? l.devido : "", pago:vc && ac ? l.pago : "", multa:multa.map(function(m){ return m.t; }).join(" · "), falta:vc && l.falta>0.009 ? l.falta : "",
      din:l.dinTot<=0 ? "" : !l.din.ok ? "Falta receber" : (l.din.contado!=null && Math.abs(l.din.contado-l.dinTot)>0.009) ? "Divergente" : "Recebido",   // 08/12/2026 (Marcus): sem "Aguarda representante"; vale o Recebido do agendamento
      pecas:r.pecasCond||"", vendidas:r.pecasVendidas||"", trocas:r.pecasTrocas||"", qNormal:contaCat(r,"normal")||"", qBB:contaCat(r,"bb")||"",
      proxQ:ac && r.pecasProxLiberadas>0 ? prox.length+"/"+r.pecasProxLiberadas : "", retornadas:r.pecasADevolver==null ? "" : r.pecasADevolver,
      bNormal:vc && ac ? (r.brindeNormal||0) : "", bSelect:vc && ac ? (r.brindeSelect||0) : "", rNormal:vc && ac && l.brindes.lancadoNormal>0 ? l.brindes.lancadoNormal : "", rSelect:vc && ac && l.brindes.lancadoSelect>0 ? l.brindes.lancadoSelect : "",
      exced2:vc && r.excedenteBrinde>0 ? r.excedenteBrinde : "",
      brindes:!ac || lanc.length+nTr<=0 ? "" : (lanc.length>0 && lanc.every(function(b2){ return okp[b2.codigo]; })) ? "Conferido" : "Conferir",
      prox:!ac || prox.length===0 ? "" : textoProxMes(rec, conciliacaoDe(r.id)),
      dm:rec.dm ? "Lançado" : "Não lançado"};   // DEVMASTER (Leonardo, 29/12/2026): caixa de marcar = acerto já lançado na DevMaster; fica em recebimento.dm {por, porId, em}
    estr.forEach(function(g){ g.contas.forEach(function(c2){ var v = somaConta(r, c2.k, c2.conta); o[c2.chave] = vc && v>0 ? v : ""; }); });
    fimCols.forEach(function(c2){ var v = somaConta(r, c2.k, null); o[c2.chave] = vc && v>0 ? v : ""; });
    if(trancado(l)) Object.keys(o).forEach(function(k){ if(["id","l","conf","data","dia","hora","rep","rev","dm"].indexOf(k)<0) o[k] = k==="multaPartes" ? [] : ""; });   // prévia mínima até o Iniciar
    return o; });

  // ───────── colunas, em 4 grupos: Agendamento · conferência | Vendas | Pagamentos | Peças e brindes ─────────
  var reais = function(k, t, mais){ return Object.assign({k:k, t:t, din:true, fmt:function(v){ return BK(v); }}, mais||{}); };
  var qtd = function(k, t){ return {k:k, t:t, qtd:true}; };
  var g1 = (umaRep ? [] : [{k:"rep", t:"Representante"}]).concat([
    {k:"data", t:"Data", data:true, fmt:function(v){ return fmtData(v).slice(0,5); }, render:function(v, row){ return e("span",{className:"whitespace-nowrap", title:fmtData(v)+(row && row.hora ? " "+row.hora : "")}, fmtData(v).slice(0,5)); }},
    {k:"rev", t:"Revendedora", titulo:true},
    {k:"conf", t:"Etapa atual", render:function(v, row){ if(trancado(row.l)) return e("button",{type:"button", title:"Começa a conferência e abre o acerto", onClick:function(ev){ ev.stopPropagation(); abre(row.l, true); }, className:"whitespace-nowrap font-semibold text-white underline"}, "Iniciar"); var x = etapaDe(row.l); return e("button",{type:"button", title:x.dica, onClick:function(ev){ ev.stopPropagation(); abre(row.l, false); }, className:"whitespace-nowrap font-normal"}, e("span",{className:"whitespace-nowrap font-normal "+x.cor}, x.txt), x.mais.length>0 && e("span",{className:"ml-1 text-warning", "aria-label":x.mais.length+(x.mais.length===1 ? " outra pendência" : " outras pendências")}, "+"+x.mais.length)); }},
    {k:"status", t:"Tipo de atendimento", render:function(v, row){ return e("span",{className:"whitespace-nowrap font-normal "+corStatus(row.status)}, v); }},
    {k:"cond", t:"Condicional · assinatura", render:function(v, row){ if(v==="") return ""; var ce = condEstado(row.l); return e("span",{className:"font-semibold "+ce.cor}, ce.resumo); }},
    ]);   // quantas diferenças a bipadora registrou no card (26/11/2026)
  var g2 = [reais("garantia", "Desc. crédito"), reais("venda", "Vendas"), {k:"comissao", t:"Comissão", fmt:function(v){ return v+"%"; }}, reais("acerto", "Valor do acerto"),
    {k:"taxa", t:"Taxa", cor:function(row){ return row.taxa ? (row.l.tx.paga ? "text-success" : "text-destructive") : ""; }}, reais("excedente", "Brinde a mais"), reais("tags", "Tags"), reais("materiais", "Materiais"), reais("devido", "Total a pagar", {cor:function(){ return "font-semibold"; }}),
    reais("pago", "Valor pago", {cor:function(){ return "text-success font-semibold"; }}),
    {k:"multa", t:"Multa (app)", render:function(v, row){ return !row.multaPartes.length ? "" : e("span",{className:"inline-flex items-center justify-center gap-2 whitespace-nowrap font-semibold"}, row.multaPartes.map(function(m, i){ return e("span",{key:i, title:m.d, className:m.c}, m.t); })); }}];
  var g3 = [reais("falta", "Inadimplente", {cor:function(){ return "text-destructive font-semibold"; }}),
    {k:"din", t:"Dinheiro · confirmar", render:function(v, row){ if(v==="") return ""; return e("span",{className:"whitespace-nowrap"}, e("b",{className:"tabular-nums text-success"}, BK(row.l.dinTot)), " · ", e("span",{className:"font-semibold "+(v==="Recebido" ? "text-success" : v==="Divergente" ? "text-destructive" : "text-white")}, v)); }}];
  estr.forEach(function(g){ g.contas.forEach(function(c2, i){ g3.push(reais(c2.chave, c2.t, {sep:i===0, pg:true})); }); });
  fimCols.forEach(function(c2, i){ g3.push(reais(c2.chave, c2.t, {sep:i===0, pg:true})); });
  var g4 = (pecasAbertas ? [qtd("pecas", "Peças"), qtd("vendidas", "Vendidas"), qtd("trocas", "Trocas"), qtd("qNormal", "Brindes normal"), qtd("qBB", "Brindes BB"), {k:"proxQ", t:"Próximo mês"}, qtd("retornadas", "Retornadas"),
      reais("bNormal", "Brinde normal R$"), reais("bSelect", "Brinde BB R$"), reais("rNormal", "Retirado normal"), reais("rSelect", "Retirado select"), reais("exced2", "Excedente")] : []).concat([
    // Brindes e trocas: abre a janela com os brindes, as trocas e as peças do próximo mês
    {k:"brindes", t:"Brindes · trocas", cor:function(row){ return row.brindes==="Conferido" ? "text-success font-semibold" : "text-white font-semibold"; }},
    // Peças do próximo mês: quem bipa o retorno gera a condicional nova e coloca o número (sem número fica pendente)
    {k:"prox", t:"Condicional nova", cor:function(row){ return row.prox==="Pendente" ? "text-white font-semibold" : "text-success font-semibold"; }}]);
  [g2, g3, g4].forEach(function(g){ g[0] = Object.assign({}, g[0], {sep:true}); });
  // Resumo (padrão, Marcus 26/11/2026): tabela curta, o detalhe está dentro do card. Completo: todas as colunas de antes (vendas, pagamentos, peças), para o financeiro.
  var completo = colunasModo==="completo";
  // DEVMASTER (Leonardo, 29/12/2026): igual à coluna Devmaster do Resumo de pagamentos. Marcar = acerto já lançado na DevMaster; passar o mouse mostra quem marcou e quando. Não trava a linha.
  var podeDm = agenda || podeFat || podeBip;
  var mudaDm = function(row, marcado){ if(!podeDm) return d({type:"AVISO", txt:"Só o agendamento, quem bipa e o financeiro marcam a DevMaster"}); d({type:"CONSREP_RECEBER", id:row.l.r.id, patch:{dm:marcado ? {por:usuarioNome || nomeDe(s.usuario), porId:s.usuario, em:new Date().toISOString()} : null}}); };
  var colDm = {k:"dm", t:"DevMaster", render:function(v, row){ var m = row.l.rec.dm, quando = m && m.em ? new Date(m.em) : null;
    return e("label",{onClick:function(ev){ ev.stopPropagation(); }, title:m ? "Lançado na DevMaster por "+(m.por || "—")+(quando ? " em "+quando.toLocaleString("pt-BR", {day:"2-digit", month:"2-digit", year:"numeric", hour:"2-digit", minute:"2-digit"}) : "") : "Marcar como lançado na DevMaster", className:"flex w-full items-center justify-center "+(podeDm ? "cursor-pointer" : "cursor-default")},
      e("input",{type:"checkbox", checked:!!m, disabled:!podeDm, "aria-label":"DevMaster: "+row.rev, onChange:function(ev){ mudaDm(row, ev.target.checked); }, className:"size-3 cursor-[inherit] accent-[#E8B84B] focus-visible:ring-2 focus-visible:ring-primary"})); }};
  if(completo) g1.push(colDm);
  var cols = (completo ? g1.concat(g2, g3, g4) : g1.filter(function(c2){ return c2.k!=="cond"; }).concat(g2.filter(function(c2){ return c2.k==="venda" || c2.k==="comissao" || c2.k==="acerto"; }), [colDm])).filter(function(c2){ return podeBip || c2.k!=="dif"; });   // agendamento não vê Diferenças (só quem bipa)
  // VISÃO PRÓXIMO MÊS (22/12/2026, Marcus): só os acertos com peças do próximo mês, com as colunas próprias. Fica fora da visão Atendimentos.
  var colsProx = (umaRep ? [] : g1.filter(function(c2){ return c2.k==="rep"; })).concat(g1.filter(function(c2){ return c2.k==="data" || c2.k==="rev"; }), [
    {k:"proxCat", t:"Próximo mês", render:function(v, row){ var cor = v==="Condicional correta" ? "text-success" : (v==="Divergente" || v==="Duplicidade") ? "text-destructive" : v==="Sem condicional" ? "text-warning" : ""; return e("button",{type:"button", title:"Abrir a ficha na aba Próximo mês", onClick:function(ev){ ev.stopPropagation(); abre(row.l, false, "prox"); }, className:"whitespace-nowrap font-normal "+cor}, v); }},
    {k:"condOrig", t:"Condicional original"}, {k:"condNovaN", t:"Condicional nova"}, qtd("proxQtd", "Peças"), {k:"confPor", t:"Conferência"}, {k:"bipPor", t:"Bipagem", render:function(v){ return v ? e("span",{title:v}, doisNomes(v)) : ""; }},
    reais("proxValor", "Valor")]).filter(function(c2){ return podeFat || c2.k!=="proxValor"; });
  var cabAcima = [[{t:"Agendamento · conferência", span:g1.length}, {t:"Vendas", span:g2.length, sep:true}, {t:"Pagamentos", span:g3.length, sep:true}, {t:"Peças e brindes", span:g4.length, sep:true}]];
  if(estr.length) cabAcima.push([{t:"", span:g1.length+g2.length+2}].concat(estr.map(function(x){ return {t:x.g.nome, span:x.contas.length, sep:true}; }), [{t:"", span:fimCols.length+g4.length, sep:true}]));
  if(!completo) cabAcima = undefined;
  // última linha: total do que está na tabela (já com os filtros das colunas). Quantidades para todos; valores só para quem vê os totais.
  var rodape = function(ls){ return cols.map(function(c2, j){
    if(j===0) return "Total";
    if(c2.k==="rev") return ls.length+(ls.length===1 ? " atendimento" : " atendimentos");
    if(c2.qtd) return somaK(ls, c2.k) || "";
    if(!ver) return "";
    var t = c2.k==="din" ? r2(ls.reduce(function(t2, x){ return t2+x.l.dinTot; }, 0)) : c2.k==="taxa" ? r2(ls.reduce(function(t2, x){ return t2+(x.l.tx.taxa||0); }, 0)) : c2.din ? somaK(ls, c2.k) : null;
    return t===null ? "" : (t>0 || SEMPRE[c2.k]) ? BK(t) : ""; }); };

  // ───────── visão Por representante: uma linha por representante com o resultado do mês (o que antes ficava em cartões no topo) ─────────
  var METRICAS = [
    {k:"at", t:"Atendimentos", f:function(){ return 1; }},
    {k:"kit", t:"Acerto + kit", f:function(l){ return l.status.indexOf("Acerto + kit")===0 ? 1 : 0; }},
    {k:"saiu", t:"Acerto + saiu", f:function(l){ return l.status==="Acerto + saiu" ? 1 : 0; }},
    {k:"kn", t:"Kit novo", f:function(l){ return l.status.indexOf("Kit novo")===0 ? 1 : 0; }},
    {k:"conf", t:"Para conferir", f:function(l){ return l.rec.ok ? 0 : 1; }},
    {k:"tx", t:"Reposição taxas", f:function(l){ return l.tx.taxa>0 && !l.tx.paga ? 1 : 0; }}].concat(!ver ? [] : [
    {k:"vd", t:"Vendas", din:true, f:function(l){ return l.ac ? (l.r.vendaLiquida||0) : 0; }},
    {k:"dv", t:"Total a pagar", din:true, f:function(l){ return l.ac ? l.devido : 0; }},
    {k:"pg", t:"Valor pago", din:true, f:function(l){ return l.ac ? l.pago : 0; }},
    {k:"in", t:"Inadimplente", din:true, f:function(l){ return l.falta||0; }}]);
  var linhasMes = doMes.map(function(r){ return linha(r, c); });
  var porRep = {}; linhasMes.filter(function(l){ return !etapaSel || etapaDe(l).txt===etapaSel; }).forEach(function(l){ var k = nome(l.r.rep) || "—", o = porRep[k] || (porRep[k] = {id:k, rep:k}); METRICAS.forEach(function(m){ o[m.k] = r2((o[m.k]||0)+m.f(l)); }); });
  var sa0 = function(x){ return String(x||"").normalize("NFD").replace(/[̀-ͯ]/g,"").toLowerCase().trim(); };
  ((s.agend && s.agend.config && s.agend.config.representantes) || []).filter(function(r0){ return r0 && r0.codigo && r0.nome && r0.ativo!==false; }).forEach(function(r0){   // toda representante ativa aparece, mesmo com 0 atendimentos (Marcus, 27/11/2026)
    var nn = sa0(String(r0.nome).replace(/[^A-Za-zÀ-ÿ ].*$/, "").trim()), ja = Object.keys(porRep).some(function(k){ var x = sa0(k); return x && (x===nn || x.indexOf(nn+" ")===0 || nn.indexOf(x+" ")===0); });
    if(!ja){ var o0 = {id:nome(String(r0.nome).replace(/[^A-Za-zÀ-ÿ ].*$/, "").trim()), rep:nome(String(r0.nome).replace(/[^A-Za-zÀ-ÿ ].*$/, "").trim())}; METRICAS.forEach(function(m){ o0[m.k] = 0; }); porRep[o0.id] = o0; } });
  var baseNm = function(x){ return sa0(String(x||"").replace(/[^A-Za-zÀ-ÿ ].*$/, "")); };
  var codsRep = function(n){ var b = baseNm(n); if(!b) return ""; var cs = []; ((s.agend && s.agend.config && s.agend.config.representantes) || []).forEach(function(r0){ if(!r0 || !r0.codigo || r0.ativo===false) return; var x = baseNm(r0.nome); if(x && (x===b || x.indexOf(b+" ")===0 || b.indexOf(x+" ")===0) && cs.indexOf(String(r0.codigo))<0) cs.push(String(r0.codigo)); }); return cs.join(" / "); };
  Object.keys(porRep).forEach(function(k){ if(baseNm(k)==="sorelly") delete porRep[k]; });   // Sorelly = atendimento interno, fora da lista (Marcus, 27/11/2026)
  var linhasRep = Object.keys(porRep).map(function(k){ return porRep[k]; }).sort(function(a, b){ return b.at-a.at || a.rep.localeCompare(b.rep); });
  var colsRep = [{k:"rep", t:"Representante", titulo:true}, {k:"cod", t:"Código", render:function(v, row){ return codsRep(row.rep) || codDe(row.rep) || "---"; }}].concat(METRICAS.map(function(m){ return m.din ? reais(m.k, m.t) : {k:m.k, t:m.t}; }));
  var rodapeRep = function(ls){ return colsRep.map(function(c2, j){ return j===0 ? "Total" : c2.k==="cod" ? "" : c2.din ? BK(somaK(ls, c2.k)) : somaK(ls, c2.k); }); };

  // ───────── kits novos entregues: o termo assinado vem do app; sem ele, o agendamento marca aqui quando conferir o papel ─────────
  var linhasKn = kn.map(function(k){ return {id:k.id, k:k, data:k.data||"", rep:nome(k.rep), rev:nome(k.rev), status:k.status, termo:k.termoAuto ? "Assinado no app" : k.termoManual ? "Conferido por "+nomeDe(k.termoManual.por) : "Falta o termo"}; });
  var colsKn = [{k:"data", t:"Data", data:true, fmt:function(v){ return fmtData(v); }}, {k:"rep", t:"Representante"}, {k:"rev", t:"Revendedora", titulo:true}, {k:"status", t:"Status", cor:function(row){ return corStatus(row.status)+" font-semibold"; }},
    {k:"termo", t:"Termo assinado", render:function(v, row){ var k = row.k; if(k.termoAuto || (k.termoManual && k.r.manual && k.r.manual.termo)) return e("span",{className:"font-semibold text-success"}, v);
      return e("label",{className:"inline-flex cursor-pointer items-center justify-center gap-2 whitespace-nowrap"}, e("input",{type:"checkbox", checked:!!k.termoManual, disabled:!agenda, className:"size-4 accent-[#E8B84B]",
        onChange:function(ev){ d({type:"COMIS_TERMO", id:k.r.id, ok:ev.target.checked, por:s.usuario}); }}), k.termoManual ? v : "Marcar termo assinado"); }}];
  var semTermo = kn.filter(function(k){ return !k.termoOk; }).length;

  // ───────── erros de bipagem achados pela representante na conferência das peças (quem bipou o kit recebe o erro) ─────────
  var erros = (s.errosBipagem || []).filter(daRep), veDesconto = papelDe(s.usuario)==="supervisao", perda = (s.cfg||{}).perdaFalta || 0, totalErros = erros.reduce(function(t, x){ return t+x.erros; }, 0);
  var linhasErro = erros.map(function(x){ var h = new Date(x.em);
    return {id:x.id, data:x.data||"", hora:String(h.getHours()).padStart(2,"0")+":"+String(h.getMinutes()).padStart(2,"0"), rev:nome(x.rev), rep:nome(x.rep)||"—", bipadora:nome(x.bipadora), erros:x.erros, desconto:x.erros*perda,
      faltou:(x.faltas||[]).map(function(f){ return f.codigo+(f.qtd>1 ? " ×"+f.qtd : "")+" "+String(f.desc||"").toLowerCase(); }).join(" · "), sobras:(x.sobras||[]).map(function(y){ return y.codigo; }).join(", "),
      conds:(x.condicionais||[]).join(", "), conferidas:x.lidas+" de "+x.esperadas, montadora:nome(x.montadora)}; });
  var colsErro = [{k:"data", t:"Data", data:true, fmt:function(v, row){ return fmtData(v).slice(0,5)+(row && row.hora ? " "+row.hora : ""); }}, {k:"rev", t:"Revendedora", titulo:true}, {k:"rep", t:"Representante"}, {k:"bipadora", t:"Quem bipou"},
    {k:"erros", t:"Peças com erro", cor:function(){ return "text-destructive font-semibold"; }}].concat(veDesconto ? [reais("desconto", "Desconto", {cor:function(){ return "text-destructive"; }})] : [],
    [{k:"faltou", t:"Faltou"}, {k:"sobras", t:"Peça que não é do kit"}, {k:"conds", t:"Condicionais"}, {k:"conferidas", t:"Peças conferidas"}, {k:"montadora", t:"Montado por"}]);

  var fila = qtdFila(s), lp = popId ? linhas.find(function(x){ return x.r.id===popId; }) : null;
  var manAb = lp && lp.r.manual ? lp.r : null; if(manAb) lp = null;   // lançamento manual abre a janela própria, sem ficha de peças
  var rSobra = sobraId ? todos.find(function(x){ return x.id===sobraId; }) : null, ls = rSobra ? linha(rSobra, c) : null;   // janela do motivo do valor a mais
  var travaFicha = lp ? travaProxMes(Object.assign({}, lp.r, {recebimento:lp.rec}), conciliacaoDe(lp.r.id), s.usuario) : {travada:false};
  var sup = supervisionaFluxo(s.usuario), fluxoAb = lp ? fluxoDe(lp) : null, recAb = lp ? lp.rec : {};
  var minhaAberta = !lp ? "" : executando(recAb, "conf", s.usuario) ? "conf" : executando(recAb, "bip", s.usuario) && !(fluxoAb.op.retorno.feito) ? "bip" : "";
  // FECHAR COM A ETAPA ABERTA (22/12/2026): não parece conclusão. Quem está executando escolhe continuar, pausar ou transferir; com Próximo mês pendente, a saída pede justificativa. Nada disso conclui a etapa.
  var fecharFicha = function(){ if(minhaAberta) return setJanela({t:"sair", k:minhaAberta}); setJanela(null); setPopId(null); };
  var etapaAcao = function(k, a, mais){ if(k==="receb" && !agenda) return; if(k==="bip" && !podeBip) return; if(k==="conf" && !agenda) return; d(Object.assign({type:"FLUXO_ETAPA", id:lp.r.id, k:k, a:a}, mais||{})); };
  var pessoasDa = function(k){ var ids = k==="conf" ? AGENDAMENTO.map(function(x){ return x.id; }).concat([23, SUPERVISORA.id]) : BIPA_RETORNO_PADRAO().concat(AGENDAMENTO.map(function(x){ return x.id; }), [SUPERVISORA.id]);
    return ids.filter(function(x, i, a){ return a.indexOf(x)===i && nomeDe(x)!=="—"; }).map(function(x){ return {id:x, nome:nomeDe(x)}; }).sort(function(a, b2){ return a.nome.localeCompare(b2.nome); }); };
  // peças protegidas para quem executa (agendamento e bipagem): a lista aparece quando a pessoa inicia a bipagem ou quando o retorno já está feito
  var oculta = null; if(lp && lp.ac && ["agendamento","bipadora"].indexOf(papelDe(s.usuario))>=0 && !recAb.encDm && !fluxoAb.op.retorno.feito && !executando(recAb, "bip", s.usuario)){
    var dnB = donoDaEtapa(recAb, "bip"); oculta = {txt:dnB ? (String(dnB.porId)===String(s.usuario) ? "Bipagem pausada. Retome para ver as peças." : "Bipagem com "+nome(dnB.por)+".") : !fluxoAb.op.conferido ? "As peças aparecem quando a bipagem começar." : "Inicie a bipagem para ver as peças.",
      fn:!dnB && fluxoAb.op.conferido && podeBip ? function(){ etapaAcao("bip", "iniciou"); } : null, bt:"Iniciar bipagem"}; }
  // 22/12/2026: quem estava executando e atualizou a página volta para a mesma ficha (registro de menos de PARADA_MIN minutos); o aviso do navegador impede fechar a aba sem querer
  useEffect(function(){ if(popId || !concSt.em) return; var ach = todos.find(function(r){ var rc = r.recebimento || {}; return ["conf", "bip"].some(function(k){ if(!executando(rc, k, s.usuario)) return false; var dn = donoDaEtapa(rc, k); return Date.now()-new Date(dn.ult || dn.desde).getTime()<PARADA_MIN*60000; }); });
    if(ach){ setMes((ach.data||"").slice(0,7)); setRepIni(TODAS); setMostra("todos"); setPopId(ach.id); } }, [concSt.em, concSt.n]);   // eslint-disable-line react-hooks/exhaustive-deps
  // aberto pela tela de Comissões: s.abrirAcerto traz o id do acerto
  useEffect(function(){ if(!s.abrirAcerto) return; var al = todos.find(function(r){ return r.id===s.abrirAcerto; }); if(al){ setMes((al.data||"").slice(0,7)); setRepIni(TODAS); setMostra("todos"); setPopId(al.id); } d({type:"ABRIR_ACERTO", id:null}); }, [s.abrirAcerto]);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(function(){ if(!minhaAberta || typeof window==="undefined") return; var h = function(ev){ ev.preventDefault(); ev.returnValue = ""; return ""; }; window.addEventListener("beforeunload", h); return function(){ window.removeEventListener("beforeunload", h); }; }, [minhaAberta]);
  var etapaOps = [["", "Todas"]].concat(linhasTab.map(function(x){ return etapaDe(x.l).txt; }).filter(function(t, k, a){ return a.indexOf(t)===k; }).sort().map(function(t){ return [t, t]; }));
  var diasOps = [["", "Todos os dias"]].concat(linhasTab.map(function(x){ return x.data; }).filter(function(d, k, a){ return d && a.indexOf(d)===k; }).sort().reverse().map(function(d){ return [d, fmtData(d).slice(0,5)]; }));
  // 23/12/2026: a busca por representante vale nas duas visões (antes só mudava a tabela agrupada, que quase nunca está aberta)
  var semAc = function(t){ return String(t||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim(); }, achaRep = function(x){ var q = semAc(buscaRep); return !q || semAc(x.rep).indexOf(q)>=0; };
  var tabelaLista = e(TabelaPlanilha,{key:"l"+mes+repIni+etapaSel, fina:true, cols:cols, cabAcima:cabAcima, linhas:linhasTab.filter(function(x){ return achaRep(x) && (!diaSel || x.data===diaSel) && (!etapaSel || etapaDe(x.l).txt===etapaSel); }), chave:"id", agrupar:agrDia==="dia" ? "dia" : undefined, faixaFina:true, grupoEsquerda:true, grupoAberto:function(v){ return !diasFechados[v]; }, aoGrupo:function(v){ var o = Object.assign({}, diasFechados); o[v] = !o[v]; setDiasFechados(o); }, linhaGrupo:function(v, rs){ var n = rs.length, tot = linhasTab.filter(function(x){ return x.dia===v && achaRep(x) && (!diaSel || x.data===diaSel) && (!etapaSel || etapaDe(x.l).txt===etapaSel); }).length; return {span:cols.length, rotulo:(diasFechados[v] ? "▸ " : "▾ ")+fmtData(rs[0].data).slice(0,5)+" · "+tot+(tot===1 ? " atendimento" : " atendimentos")}; }, grade:true, semContagem:true, semLimpar:true, semMao:true, semCaixaAlta:true, tracoVazio:"---", limite:300, alturaMax:"100vh", aoClicar:function(row){ abre(row.l, false); }, 
    onFiltradas:function(ls){ filtradas.current = ls; setRevUnica(ls.length>0 && ls.length<linhasTab.length && ls.every(function(x){ return x.rev===ls[0].rev; }) ? ls[0].rev : ""); }, totalRodape:rodape, vazio:"Nada em "+nomeMes(mes)+". O que a representante preencher no app aparece aqui."});
  var linhasProx = linhasTab.filter(function(x){ return x.proxCat!=="Não se aplica" && achaRep(x) && (!diaSel || x.data===diaSel) && (!etapaSel || etapaDe(x.l).txt===etapaSel); });
  var rodapeProx = function(ls){ return colsProx.map(function(c2, j){ return j===0 ? "Total" : c2.k==="rev" ? ls.length+(ls.length===1 ? " acerto" : " acertos") : c2.k==="proxQtd" ? (somaK(ls, "proxQtd") || "") : (c2.k==="proxValor" && ver) ? BK(somaK(ls, "proxValor")) : ""; }); };
  var tabelaProx = e(TabelaPlanilha,{key:"px"+mes+repIni, fina:true, cols:colsProx, linhas:linhasProx, chave:"id", grade:true, semContagem:true, semLimpar:true, semMao:true, semCaixaAlta:true, tracoVazio:"---", limite:300, alturaMax:"100vh", aoClicar:function(row){ abre(row.l, false, "prox"); }, totalRodape:rodapeProx,
    vazio:"Nenhum acerto com peças do próximo mês em "+nomeMes(mes)+"."});
  var tabelaRep = e(TabelaPlanilha,{key:"r"+mes+(repIni ? "a" : ""), tracoVazio:"---", fina:true, cols:colsRep, linhas:linhasRep.filter(function(x){ if(etapaSel && !x.at) return false; if(repTop!=="__geral__" && repTop!=="__todas__" && x.rep!==repTop) return false; var q = String(buscaRep||"").normalize("NFD").replace(/[̀-ͯ]/g,"").toLowerCase().trim(); return !q || String(x.rep||"").normalize("NFD").replace(/[̀-ͯ]/g,"").toLowerCase().indexOf(q)>=0; }), chave:"id", grade:true, semContagem:true, semLimpar:true, semMao:true, semCaixaAlta:true, alturaMax:"24vh",
    aoClicar:function(row){ setRepIni(row.rep===repIni ? TODAS : row.rep); setRepTop(row.rep===repIni ? "__todas__" : row.rep); setMostra("todos"); setBusca(""); setRevUnica(""); filtradas.current = null; }, totalRodape:rodapeRep, vazio:"Nada em "+nomeMes(mes)+"."});

  // sem representante escolhida: a funcionária vê as representantes com acerto aguardando a empresa (clicar escolhe) e, embaixo, o passo a passo do que confirmar (Marcus, 25/11/2026)
  var tracoOk = "---";   // célula sem nada aparece com --- (Marcus, 25/11/2026)
  var tabelaPend = e(TabelaPlanilha,{key:"pend", fina:true, cols:[{k:"rep", t:"Representante", titulo:true}, {k:"qtd", t:"Acertos aguardando a empresa", qtd:true}, {k:"desde", t:"Mais antigo", data:true, fmt:function(v){ return fmtData(v); }}], linhas:linhasPend, chave:"id", grade:true, semFiltro:true, semContagem:true, semLimpar:true, semMao:true, semCaixaAlta:true,
    aoClicar:function(row){ setMostra("pend"); setRepIni(row.rep); }, vazio:"Nenhum acerto aguardando a empresa.", tracoVazio:tracoOk});
  var textoSel = "Selecione a representante";
  var primeiro = function(n){ return String(n||"").trim().split(/\s+/)[0] || ""; };   // só um nome: "Jessica Castro" vira "Jessica" (pedido do Marcus 25/11/2026)
  var semAc = function(t){ return String(t||"").normalize("NFD").replace(/[̀-ͯ]/g,"").toLowerCase().trim(); };
  var cadReps = ((s.agend && s.agend.config && s.agend.config.representantes) || []).filter(function(r){ return r && r.codigo && r.ativo!==false; });
  var cadDe = function(n){ var nn = semAc(n); if(!nn) return []; var achou = cadReps.filter(function(r){ return [r.nome].concat(r.apelidos||[]).map(semAc).some(function(x){ return x && (x===nn || x.indexOf(nn+" ")===0 || nn.indexOf(x+" ")===0); }); }); var exato = achou.filter(function(r){ return semAc(r.nome)===nn; }); return exato.length ? exato : achou; };   // cadastro do Agendamento (o código gravado no acerto às vezes traz o nome)
  var codDe = function(n){ return cadDe(n).map(function(r){ return String(r.codigo); }).filter(function(x, i, a){ return a.indexOf(x)===i; }).join(" / "); };   // um ou mais códigos
  var doisNomes = function(n){ var c1 = cadDe(n)[0], base = c1 && semAc(c1.nome).indexOf(semAc(n))===0 ? c1.nome : n; return String(base||"").trim().split(/\s+/).slice(0,2).map(function(w){ return w.charAt(0).toUpperCase()+w.slice(1).toLowerCase(); }).join(" "); };   // primeiro e segundo nome
  var rotuloBotao = repIni===TODAS ? "Todas as representantes" : repIni ? (codDe(repIni) ? codDe(repIni)+" · " : "")+doisNomes(repIni) : textoSel;
  var listaSel = repsOps.map(function(p){ return p[0]; }).filter(function(o){ var q = semAc(dig); return !q || semAc(doisNomes(o)).indexOf(q)>=0 || semAc(o).indexOf(q)>=0 || semAc(codDe(o))===q || semAc(codDe(o)).indexOf(q)===0; });
  var escolheRep = function(v){ setRepIni(v); setRevUnica(""); filtradas.current = null; setSelAberto(false); };
  var rectSel = selAberto && selRef.current ? selRef.current.getBoundingClientRect() : null;   // lista solta da tela (fixed): não é cortada pelo bloco e rola por dentro (Marcus, 26/11/2026)
  var seletorRep = false && e("div",{ref:selRef, className:"relative flex min-w-[220px]"},
    e("button",{type:"button", "aria-haspopup":"listbox", "aria-expanded":selAberto, "aria-label":textoSel, title:textoSel, onClick:function(){ setSelAberto(!selAberto); },
      className:"flex h-[18px] flex-1 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded border border-white/25 bg-white/10 px-1 text-[10px] font-medium text-white outline-none focus-visible:ring-2 focus-visible:ring-white"},
      e("span",{className:"whitespace-nowrap"}, rotuloBotao),
      e("span",{"aria-hidden":"true", className:"text-[11px] leading-none"}, selAberto ? "▲" : "▼")),
    selAberto && e("div",{className:"fixed inset-0 z-40", onClick:function(){ setSelAberto(false); }}),
    selAberto && e("div",{role:"listbox", style:rectSel ? {position:"fixed", left:rectSel.left, top:rectSel.bottom, width:Math.max(rectSel.width, 220), maxHeight:Math.max(160, window.innerHeight-rectSel.bottom-12)} : undefined, className:"z-50 overflow-y-auto overscroll-contain border border-white bg-[var(--bloco-titulo)] shadow-lg"},
      e("input",{type:"text", autoFocus:true, value:dig, placeholder:"Digite e aperte Enter", "aria-label":"Digitar a representante",
        onChange:function(ev){ setDig(ev.target.value); },
        onKeyDown:function(ev){ if(ev.key==="Escape"){ setSelAberto(false); } if(ev.key!=="Enter") return; ev.preventDefault(); if(!dig.trim()){ escolheRep(TODAS); setDig(""); return; } if(listaSel[0]){ escolheRep(listaSel[0]); setDig(""); } },
        className:"h-[26px] w-full border-b border-white bg-white/10 px-3 text-[12px] text-white outline-none placeholder:text-white/60"}),   // padrao-ok: campo de digitar a representante, pedido do Marcus 25/11/2026
      e("button",{key:TODAS, type:"button", role:"option", "aria-selected":repIni===TODAS, onClick:function(){ escolheRep(TODAS); setDig(""); },
        className:"w-full whitespace-nowrap border-b border-white/40 px-3 py-1.5 text-center text-[12px] font-bold text-white hover:bg-white/15"+(repIni===TODAS ? " bg-white/25" : "")}, "Todas as representantes"),   // padrao-ok: botão Todas, mesma lista de 12 px (Marcus 26/11/2026)
      listaSel.map(function(o){ var ativo = o===repIni; var cods = codDe(o); return e("button",{key:o, type:"button", role:"option", "aria-selected":ativo, onClick:function(){ escolheRep(o); setDig(""); },
        className:"grid w-full grid-cols-[minmax(3.5rem,auto)_1fr] items-center gap-2 whitespace-nowrap border-b border-white/40 px-3 py-1.5 text-[12px] text-white hover:bg-white/15"+(ativo ? " bg-white/25 font-bold" : "")},   // padrao-ok: lista da representante em 12 px, com linha entre as linhas (pedido do Marcus 25/11/2026)
        e("span",{className:"text-left font-bold tabular-nums"}, cods||"—"), e("span",{className:"text-left"}, doisNomes(o))); })));   // padrao-ok: lista da representante em 12 px, para ler melhor (pedido do Marcus 25/11/2026)

  var cadFalta = cadReps.filter(function(r){ return !repsOps.some(function(o){ return cadDe(o[0]).indexOf(r)>=0; }); }).map(function(r){ return [r.nome, r.nome]; });   // todas as representantes cadastradas e ativas, também as sem atendimento no mês
  var repOps = [["__geral__", "Geral"], ["__todas__", "Geral + Rep."]].concat(repsOps.concat(cadFalta).sort(function(a, b2){ return a[0].localeCompare(b2[0]); }).map(function(o){ return [o[0], (codDe(o[0]) ? codDe(o[0])+" · " : "")+doisNomes(o[0])]; }));
  var rotL = function(t, ctl){ return e("div",{className:"flex items-center gap-1.5 text-[11px] font-normal"}, e("span",null, t), ctl); };   // rótulo e controle na mesma linha, dentro da barra de título
  var rot = function(t, ctl){ return e("div",{className:"flex flex-col items-stretch border-r border-white/25 [&_:is(select,input,button,b)]:!text-[10px]"}, e("span",{className:"min-h-[11px] border-b border-white/25 px-2 py-0.5 text-center text-[10px] font-normal leading-none text-white"}, t), e("div",{className:"flex flex-1 items-center justify-center px-1.5 py-0.5"}, ctl)); };   // célula da barra em forma de tabela, igual à Contas a receber
  return e(Pagina,{className:PAGINA_CHEIA+" [&_*]:!normal-case [&>section:first-child_h2]:!text-[16px] [&>section:first-child_h2]:!font-bold"},   // padrao-ok: título de 16 px, pedido do Marcus (27/11/2026)
    e("div",{className:"flex min-h-0 flex-col [&_section]:!rounded-none [&_section]:!border [&_section]:!border-white/30 [&_section:not(:first-child)]:!border-t-0 [&_.rounded-lg]:!rounded-none"},
    e("div",{className:"sticky top-0 z-30 bg-[var(--fundo,#0b1220)]"},
    e(BlocoPainel,{titulo:"Consolidado dos representantes", compacto:true},
      e(BarraTabela,null, rot("Visão", e(Segmentado,{opcoes:[["atend", "Atendimentos"], ["prox", "Próximo mês"]], atual:visao, onMudar:function(v){ setVisao(v); filtradas.current = null; }})),
        rot("Mês", e(SelConsolidado,{valor:mes, aoMudar:function(m){ setMes(m); setRevUnica(""); filtradas.current = null; }, rotulo:"Mês", ops:meses.map(function(m){ return [m, nomeMes(m)]; })})),
        rot("Representante", e(SelConsolidado,{valor:repTop, aoMudar:function(v){ setRepTop(v); setRepIni(v==="__geral__" || v==="__todas__" ? TODAS : v); setRevUnica(""); filtradas.current = null; }, rotulo:"Representante", ops:repOps})),
        rot("Buscar representante", e(BuscaMini,{valor:buscaRep, aoMudar:setBuscaRep, rotulo:"Buscar representante", ph:"Buscar representante", larg:"w-56"})),
        rot("Dia", e(SelConsolidado,{valor:diaSel, aoMudar:setDiaSel, rotulo:"Dia", ops:diasOps})),
        rot("Agrupar", e(SelConsolidado,{valor:agrDia, aoMudar:setAgrDia, rotulo:"Agrupar", ops:[["dia", "Por dia"], ["", "Sem agrupar"]]})),
        rot("Etapa", e(SelConsolidado,{valor:etapaSel, aoMudar:setEtapaSel, rotulo:"Etapa", ops:etapaOps})),
        rot("DevMaster", e("span",{className:"px-1 text-[11px] "+(concSt.aviso ? "font-semibold text-warning" : ""), title:"Retornos e condicionais do próximo mês conferidos automaticamente com a DevMaster"}, concSt.carregando ? "Consultando" : concSt.aviso || "Sincronizado às "+new Date(concSt.em).toLocaleTimeString("pt-BR",{hour:"2-digit", minute:"2-digit"})))),
      repTop!=="__geral__" && e("div",{className:CLS_FINA_ESPACO+TAB_PAL+" [&_.overflow-x-auto]:!max-h-[30vh]", style:{"--lh":"22px"}}, tabelaRep))),
    e(BlocoPainel,{titulo:(visao==="prox" ? "Próximo mês · " : "Atendimentos · ")+(umaRep ? repIni : "geral"), compacto:true, acao:visao==="prox" && podeBipRetorno(s.usuario) ? e("button",{type:"button", onClick:function(){ setLancar({id:""}); }, className:"h-[18px] whitespace-nowrap rounded border border-white/45 bg-white/10 px-2 text-[10px] font-semibold leading-none text-white hover:bg-white/20"}, "Lançar condicional") : visao!=="prox" && podeManual ? e("span",{className:"inline-flex items-center gap-1"}, [["Lançar acerto", function(){ setManual({id:""}); }], imp && ["Planilha", function(){ setVerImp(true); }]].filter(Boolean).map(function(b){ return e("button",{key:b[0], type:"button", onClick:b[1], className:"h-[18px] whitespace-nowrap rounded border border-white/45 bg-white/10 px-2 text-[10px] font-semibold leading-none text-white hover:bg-white/20"}, b[0]); })) : null},
      e("div",{ref:refAj(), className:CLS_FINA_ESPACO+TAB_PAL+" max-xl:[&_table_tbody_td]:!px-[2px] max-xl:[&_table_thead_th]:!px-[2px] max-xl:[&_table_tfoot_td]:!px-[2px]", style:{"--lh":"22px"}}, visao==="prox" ? tabelaProx : tabelaLista))),
    e(BlocoEmAndamento,{rep:umaRep ? repIni : "", finalizados:kitsComAcerto}),   // 05/12/2026: o que a representante já lançou e ainda não finalizou (provisório, fora dos totais)
    (vista==="rep" || !!repIni) && kn.length>0 && e(BlocoPainel,{titulo:"Kits novos · termo assinado · "+kn.length, compacto:true, aoTitulo:function(){ setKnAberto(!knAberto); }, fechado:!knAberto, dir:semTermo>0 ? e("span",{className:"text-[11px] text-white"}, semTermo+" sem termo") : null},
      e("div",{className:CLS_FINA_ESPACO+TAB_PAL}, e(TabelaPlanilha,{fina:true, cols:colsKn, linhas:linhasKn, chave:"id", grade:true, semContagem:true, semLimpar:true, semMao:true, semCaixaAlta:true, tracoVazio:"---", vazio:"Nenhum kit novo neste mês."}))),
    (vista==="rep" || !!repIni) && erros.length>0 && e(BlocoPainel,{titulo:"Erros de bipagem · conferência da representante", compacto:true, dir:e("span",{className:"text-[11px]"}, totalErros+(totalErros===1 ? " peça com erro" : " peças com erro"))},
      e("div",{className:CLS_FINA_ESPACO+TAB_PAL}, e(TabelaPlanilha,{fina:true, cols:colsErro, linhas:linhasErro, chave:"id", grade:true, semContagem:true, semLimpar:true, semMao:true, semCaixaAlta:true, tracoVazio:"---"}))),
    // janela por cima de tudo: brindes, trocas e peças do próximo mês do atendimento escolhido
    lp && trancado(lp) && e(JanelaConsulta,{l:lp, f:fluxoAb, fechar:function(){ setPopId(null); }, podeIniciar:agenda, iniciar:function(){ relogio(lp); }}),
    lp && janela && janela.t==="sair" && e(JanelaSaida,{k:janela.k, prox:janela.k==="bip" && travaFicha.travada, falta:fluxoAb.pend.filter(function(q){ return q.k===janela.k || (janela.k==="bip" && (q.k==="prox" || q.k==="pecas")); }).map(function(q){ return q.txt; }), fechar:function(){ setJanela(null); },
      pausar:function(m){ etapaAcao(janela.k, "pausou", {motivo:m}); setJanela(null); setPopId(null); }, transferir:function(){ setJanela({t:"transferir", k:janela.k}); },
      justificar:function(m, o){ d({type:"FLUXO_PROX_PEND", id:lp.r.id, motivo:m, obs:o}); setJanela(null); setPopId(null); }}),
    lp && janela && janela.t==="transferir" && e(JanelaTransferir,{k:janela.k, dono:donoDaEtapa(recAb, janela.k), pessoas:pessoasDa(janela.k), fechar:function(){ setJanela(null); }, confirmar:function(id, nm, m){ etapaAcao(janela.k, "transferiu", {paraId:id, para:nm, motivo:m}); setJanela(null); setPopId(null); }}),
    lp && !trancado(lp) && e(FichaConferencia,{key:lp.r.id, fluxo:fluxoAb, sup:sup, oculta:oculta, abaIni:abaIni, versaoConc:concSt.em, com:podeFinanceiro(s.usuario) && lp.ac ? comissaoDoAcerto(c, s, Object.assign({}, lp.r, {recebimento:lp.rec}), Date.now()) : null,
      onEtapa:etapaAcao, onPausar:function(k){ etapaAcao(k, "pausou", {motivo:"Pausa"}); }, onTransferir:function(k){ setJanela({t:"transferir", k:k}); },
      onPeca:function(ch, on){ d({type:"FLUXO_PECA", id:lp.r.id, ch:ch, on:on}); }, onPecasFim:function(desfaz, tk){ d({type:"FLUXO_PECAS_FIM", id:lp.r.id, desfazer:!!desfaz, resumo:tk || null}); }, onPreparar:function(prep){ d({type:"FLUXO_PROX_PREP", id:lp.r.id, prep:prep}); }, estado:s, l:lp, agenda:agenda, vc:vc, usuario:s.usuario, podeBip:podeBip, podeProx:podeBipRetorno(s.usuario), todos:todos, receber:receber, fechar:fecharFicha, trava:travaFicha, recarregarConc:function(){ if(concRef.current) concRef.current(true); },
      onRelogio:function(){ relogio(lp); }, onSet:function(patch){ receber(lp.r.id, patch); },
      onDin:function(contado){ receber(lp.r.id, {din:{ok:true, contado:contado, ts:agora(), por:s.usuario}}); }, onDinDesfaz:function(){ receber(lp.r.id, {din:{ok:false}}); },
      kits:s.kits||[], usuarioNome:usuarioNome, onDif:function(item){ d({type:"RETORNO_DIF", id:lp.r.id, item:item}); }, onDifTira:function(id){ d({type:"RETORNO_DIF", id:lp.r.id, remover:id}); },
      conc:conciliacaoDe(lp.r.id),
      onBipar:function(){ if(!podeBip) return d({type:"AVISO", txt:"Só quem bipa o retorno registra a bipagem"}); var cl = conciliacaoDe(lp.r.id);
        if(lp.rec.bip) return d({type:"RETORNO_BIPAR", id:lp.r.id, desfazer:true});
        if(lp.rec.bipIni && !executando(lp.rec, "bip", s.usuario)){ var dnX = donoDaEtapa(lp.rec, "bip"); return d({type:"AVISO", txt:dnX && dnX.pausa ? "A bipagem está pausada. Retome ou assuma antes de concluir." : (dnX && dnX.por || "Outra pessoa")+" está com a bipagem.", tom:"atencao"}); }
        if(!lp.rec.bipIni){ if(!lp.rec.ok) return d({type:"AVISO", txt:"Termine a conferência antes de bipar o retorno", tom:"atencao"}); return d({type:"RETORNO_BIPAR_INICIAR", id:lp.r.id, por:nomeDe(s.usuario), porId:s.usuario}); }
        var lib = bipagemLiberada(lp.r, lp.rec, cl); if(!lib.ok) return d({type:"AVISO", txt:lib.motivo, tom:"atencao"});
        d({type:"RETORNO_BIPAR", id:lp.r.id, por:nomeDe(s.usuario), porId:s.usuario}); },
      onSyncPag:function(itens){ d({type:"SYNC_MODULO", chave:"pag", conteudo:itens}); }, aviso:function(txt){ d({type:"AVISO", txt:txt}); },   // troca da conta do Pix (09/12/2026)
      podeFat:podeFat, onFatura:function(){ if(!podeFat) return d({type:"AVISO", txt:"Só o financeiro e a supervisão registram o faturamento"}); if(lp.rec.fat) d({type:"RETORNO_FATURAR", id:lp.r.id, desfazer:true}); else if(!faturamentoLiberado(Object.assign({}, lp.r, {recebimento:lp.rec}), conciliacaoDe(lp.r.id)).ok) d({type:"AVISO", txt:faturamentoLiberado(Object.assign({}, lp.r, {recebimento:lp.rec}), conciliacaoDe(lp.r.id)).motivo, tom:"atencao"}); else d({type:"RETORNO_FATURAR", id:lp.r.id, por:nomeDe(s.usuario), porId:s.usuario}); }}),
    // lançamento da condicional pela visão Próximo mês (22/12/2026): mesmo painel da ficha
    lancar && e(LancaPelaVisao,{lancar:lancar, setLancar:setLancar, linhas:linhasProx, usuario:s.usuario, pode:podeBipRetorno(s.usuario), versao:concSt.em, receber:receber, d:d, recarregar:function(){ if(concRef.current) concRef.current(true); }}),
    verImp && imp && e(JanelaImportacao,{imp:imp, setImp:impS[1], registros:s.acertosConsignado||[], fechar:function(){ setVerImp(false); }, abrir:function(id){ var r = (s.acertosConsignado||[]).find(function(x){ return String(x.id)===String(id); }); if(r){ setMes(r.data.slice(0,7)); setPopId(r.id); setVerImp(false); } }}),
    (manual || manAb) && e(JanelaAcertoManual,{key:"man"+(manAb ? manAb.id : "novo"), r:manAb, estado:s, usuario:s.usuario, pode:podeManual, vc:vc, reps:cadReps, fechar:function(){ setManual(null); setPopId(null); },
      salvar:function(f, ciente){ d({type:"ACERTO_MANUAL_SALVAR", id:manAb ? manAb.id : null, f:f, ciente:ciente}); setMes(f.data.slice(0,7)); setManual(null); setPopId(null); }, excluir:function(){ d({type:"ACERTO_MANUAL_EXCLUIR", id:manAb.id}); setPopId(null); }}),
    ls && e(MotivoExcedente,{key:"sobra_"+ls.r.id, devido:ls.devido, pago:ls.pago, fechar:function(){ setSobraId(null); }, confirmar:function(info){ relogio(ls, info); }}));
}

export { AbaConsolidadoRep };

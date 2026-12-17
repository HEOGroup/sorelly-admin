// Sorelly Admin · montagem — mobile/ordem-separacao.js
// ORDEM DE SEPARAÇÃO DA MONTADORA (04/12/2026, Montagem inteligente; visual igual ao da tela inicial da montadora: estilo único em mobile/estilo-montagem.js).
// Topo preto com ondas douradas (nome, modalidade, VALOR DO KIT, peças previstas e separadas, progresso, botão Iniciar montagem), depois as categorias em sequência vertical na ordem operacional.
// TODAS as categorias pendentes começam ABERTAS (várias ao mesmo tempo, sem acordeão exclusivo); as concluídas começam fechadas. O estado de abertura guarda só o que a pessoa tocou.
// Cada cartão mostra só o que existe: A Separar (faixa) · B distribuição (anéis: metais e tamanhos) · C priorizar (só venda comprovada) · D preferências (só se ela respondeu) · E quantidade colocada e conclusão.
// Antes de iniciar, os controles de concluir ficam desabilitados e sem texto explicativo. Concluir REGISTRA a quantidade (não é bipagem) e fecha SÓ aquele cartão depois que o dado gravado no kit confirma; sem confirmação em 1,5 s aparece o erro.
// Montagem 3.1 (04/12/2026): topo compacto, sem barra e sem rodapé fixo (o progresso é só o texto "N de M categorias concluídas"); bloco Observações organizado logo após o topo; QUANTIDADE COLOCADA começa em 0
// (máximo trava o "+"; o mínimo só vale ao concluir: abaixo dele abre a exceção com mínimo, colocadas e diferença); fotos reais em duas colunas dentro da categoria; prioridades só em frases úteis de venda comprovada.
// Peça só de DESENHO: faixas, distribuição de anéis e prioridades vêm de domain/composicao-kit.js (ordemSeparacao); quem grava é pages/fila-montagem/Montar.js. Sem R$ por categoria, sem relatório de vendas, sem disponibilidade de estoque.
// Propriedades: voltar, cheia, nome, linha, valorKit (número | null), ordem | null, semOrdem (texto), lendoPreco, recarregar, avisos,
//   feitos {"t:tipo": número (quantidade separada) | true (registro antigo)} = o que está GRAVADO no kit, exc {tipo:{falta, qtd}} (falta = quantas faltaram para o MÍNIMO, qtd = quantas foram colocadas; categoria concluída com falta, sem autorização: 07/12/2026), separa(chave, quantidade | null, {min, max}),
//   podeFalta, registrarFalta(tipo, n, qtd), devolver (função | null: devolve o kit para a fila), prefsDe(tipo) → [{k, titulo, x, ehAneis, aneis, pedidos}], outras (mesmo formato), obs,
//   iniciado, tempo, iniciar, conferindo, erro, concluir, livre (sem kit da listagem: não trava), children (janelas).
import { BT_PRINCIPAL, CARTAO, FUNDO, MARROM, OURO, SUAVE, TEXTO, ondasDoCabecalho } from "@/apps/montagem/mobile/estilo-montagem";
import { situacaoCategoria } from "@/apps/montagem/domain/composicao-kit";
import { observacoesLiterais } from "@/apps/montagem/domain/observacoes-kit";
import { e, useState, useEffect, useMemo } from "@/shared/react";

var VERDE = "#15803D", VERM = "#B91C1C", PRATA = "#B8C0CC";
var ETIQ = "inline-flex min-h-8 items-center gap-1 rounded-md bg-[#FBF7EC] px-2 py-0.5 text-[15px] font-medium leading-tight text-[#111827] ring-1 ring-[#DCC99A]";
var BT = "flex h-10 min-w-0 items-center justify-center rounded-lg px-3 text-[15px] font-semibold outline-none ";
var BT_PASSO = "size-10 rounded-lg bg-white transition-transform duration-75 active:scale-90 active:bg-[#F0E7D0] text-[20px] font-semibold text-[#5B4410] outline-none ring-1 ring-[#BFA064] disabled:opacity-40";
var LINK = "h-11 px-1 text-[15px] font-semibold underline outline-none";
var ORDEM = ["brincos", "select", "aneis", "colares", "pulseiras", "conjuntos", "trios", "infantil", "masculino", "tornozeleiras", "flanela"];   // ordem operacional da separação (Marcus, 04/12/2026); o que não estiver aqui vai para o fim
var brl = function(n){ return "R$ "+Number(n || 0).toLocaleString("pt-BR", {minimumFractionDigits:2, maximumFractionDigits:2}); };
var faixaTxt = function(min, max){ return min===max ? String(min) : min+"–"+max; };
// 08/12/2026 (direção): Brincos = uma categoria principal com o total previsto e, logo abaixo, as duas partes: Brincos comuns e Brincos Select (BB).
// Cada parte continua um cartão próprio (faixa, preferências, observações, fotos e contagem oficial); o total é só a soma das faixas e não conta peça duas vezes.
function cartoesComBrincos(tipos, cartao, solta){
  var iB = -1, iS = -1;
  tipos.forEach(function(t, n){ if(t.id==="brincos") iB = n; if(t.id==="select") iS = n; });
  if(iB<0 || iS<0) return tipos.map(cartao);
  var b = tipos[iB], s = tipos[iS], fora = [];
  tipos.forEach(function(t, n){
    if(n===iS) return;
    if(n!==iB){ fora.push(cartao(t, n)); return; }
    fora.push(e("div",{key:"g-brincos", className:"flex flex-col gap-1.5"},
      e("h2",{className:"flex items-center justify-between gap-3 rounded-xl bg-[#0B0B0D] px-3 py-2"},
        e("span",{className:"text-[17px] font-bold leading-tight text-[#E8B84B]"}, "Brincos"),
        // montagem avulsa (10/12/2026, Marcus): a barra preta só nomeia; a quantidade aparece uma vez, na barra bege de cada parte
        !solta && b.max+s.max>0 && e("span",{className:"text-[15px] font-semibold tabular-nums text-white"}, "Total previsto ", e("b",{className:"text-[17px] text-[#E8B84B]"}, faixaTxt(b.min+s.min, b.max+s.max)))),
      e("div",{className:"flex flex-col gap-1.5 border-l-[3px] border-[#C9A13B] pl-2"},
        cartao(Object.assign({}, b, {nome:"Brincos comuns"}), iB),
        cartao(s, iS))));
  });
  return fora;
}
var corMetal = function(m){ var s = String(m || "").toLowerCase(); return s.indexOf("ouro")>=0 && s.indexOf("prata")>=0 ? "#F0E7D0" : s.indexOf("ouro")>=0 ? "#FBEFC9" : s.indexOf("prata")>=0 ? "#E7EBF0" : "#FBF7EC"; };

function Metal(p){ var o = Math.max(0, Math.min(100, Math.round(Number(p.ouro) || 0)));
  return e("div",{className:"flex items-center gap-2"}, e("span",{className:"shrink-0 text-[15px] font-semibold tabular-nums", style:{color:"#7A5C0C"}}, "Ouro "+o+"%"),
    e("div",{className:"flex h-2 min-w-0 flex-1 overflow-hidden rounded-full", style:{background:PRATA}, role:"img", "aria-label":"Ouro "+o+"%, prata "+(100-o)+"%"}, e("i",{className:"block h-full", style:{width:o+"%", background:OURO}})),
    e("span",{className:"shrink-0 text-[15px] font-semibold tabular-nums", style:{color:"#3E4958"}}, "Prata "+(100-o)+"%")); }
// foto da revendedora: grade de duas colunas, quadrada, sem deformar; carrega só quando chega perto (lazy); link quebrado some em vez de mostrar ícone feio; toque amplia
function Miniatura(p){
  var s = useState(false);
  if(s[0]) return e("div",{role:"img", "aria-label":"Foto "+(p.i+1)+" indisponível", className:"grid aspect-square w-full place-items-center rounded-[10px] bg-[#F6F1E4] px-2 text-center text-[14px] font-semibold leading-snug ring-1 ring-[#DCC99A]", style:{color:"#5B4410"}}, "Foto indisponível");   // 08/12/2026: a referência existe e a imagem falhou; avisa, nunca troca por outra foto
  return e("button",{type:"button", "aria-label":"Ampliar foto "+(p.i+1)+" de "+p.n, onClick:function(ev){ p.abrir(ev.currentTarget, p.i); }, className:"block aspect-square w-full overflow-hidden rounded-[10px] bg-[#F0E7D0] outline-none ring-1 ring-[#DCC99A]"},
    e("img",{src:p.url, alt:"Foto "+(p.i+1)+" enviada pela revendedora", loading:"lazy", decoding:"async", onError:function(){ s[1](true); }, className:"size-full object-cover"}));
}
function GradeFotos(p){ return e("div",{className:"grid w-full grid-cols-2 gap-2"}, p.urls.map(function(u, i){ return e(Miniatura,{key:u+i, url:u, i:i, n:p.urls.length, abrir:function(el, k){ p.abrirFotos(p.urls, el, k); }}); })); }

// preferências de um bloco: barra de metal, etiquetas por metal (filhos, letras: o metal aparece UMA vez por grupo), escolhas em etiquetas, linhas simples e o botão das fotos (a imagem só carrega no modal).
function Pref(p){
  var b = p.b, x = b.x, pedidos = (b.pedidos || []).map(function(v){ return String(Number(v)); }), cs = [], ss = useState(-1), sel = ss[0], fotos = (x.imagens || []).filter(function(u){ return typeof u==="string" && u; });
  if(x.ouroPct!=null && !p.semBarra) cs.push(e(Metal,{key:"m", ouro:x.ouroPct}));
  var ordenados = pedidos.map(Number).sort(function(m, n){ return m-n; }), seguidos = ordenados.length>=5 && ordenados.every(function(n, i){ return i===0 || n===ordenados[i-1]+1; });   // ela marcou uma sequência inteira: "11 a 25" diz o mesmo que 15 quadrados
  if(b.ehAneis && seguidos) cs.push(e("p",{key:"an", className:"text-[15px]", style:{color:TEXTO}}, "Tamanhos pedidos: ", e("b",{className:"font-semibold tabular-nums"}, ordenados[0]+" a "+ordenados[ordenados.length-1])));
  else if(b.ehAneis && pedidos.length) cs.push(e("div",{key:"an", className:"flex flex-wrap items-center gap-1"}, e("span",{className:"text-[15px]", style:{color:TEXTO}}, "Tamanhos pedidos"),
    pedidos.slice().sort(function(m, n){ return Number(m)-Number(n); }).map(function(v){ return e("span",{key:v, className:"inline-flex h-8 min-w-8 items-center justify-center rounded-md bg-white px-2 text-[15px] font-semibold tabular-nums ring-1 ring-[#DCC99A]", style:{color:TEXTO}}, v); })));
  var simples = [], etiquetas = [];
  x.linhas.forEach(function(l, i){
    if(b.ehAneis && /tamanho/i.test(l.rotulo) && l.valores.length) return;
    if(l.tag){ etiquetas.push(l); return; }
    if(l.valores.length){ cs.push(e("div",{key:"l"+i, className:"flex flex-wrap items-center gap-1"}, e("span",{className:"text-[15px]", style:{color:SUAVE}}, l.rotulo.split(" (selecione")[0]),
      l.valores.map(function(v, j){ var hex = l.hex && l.hex[j]; return e("span",{key:j, className:ETIQ}, hex && e("i",{className:"block size-2.5 rounded-full ring-1 ring-black/10", style:{background:hex}}), v); }))); return; }
    simples.push({r:l.rotulo, v:l.vende!=null ? (l.vende ? (l.metal || "Vende") : "Não vende") : (l.metal || ""), cor:l.vende===false ? VERM : /ouro/i.test(String(l.metal || "")) && !/prata/i.test(String(l.metal || "")) ? "#7A5C0C" : TEXTO});
  });
  if(etiquetas.length){
    var grupos = [], cur = sel>=0 && sel<etiquetas.length ? etiquetas[sel] : null;
    // 08/12/2026 (direção): um grupo por resposta de metal, na ordem Ouro, Prata, Ouro + Prata. Ouro + Prata é UMA escolha (não vira duas peças).
    // O subtítulo fica na própria linha (nunca quebrado em três); letras em quadrados iguais; combinações (filhos) em etiquetas que quebram linha inteira.
    var chaveMetal = function(m){ var s = String(m || "").toLowerCase(), o = s.indexOf("ouro")>=0, pr = s.indexOf("prata")>=0; return o && pr ? 2 : o ? 0 : pr ? 1 : 3; };
    var nomeMetal = function(m){ var k = chaveMetal(m); return k===2 ? "Ouro + Prata" : k===0 ? "Ouro" : k===1 ? "Prata" : String(m || ""); };
    etiquetas.forEach(function(l, i){ var m = nomeMetal(l.metal), g = grupos.find(function(a){ return a.m===m; }); if(!g){ g = {m:m, k:chaveMetal(l.metal), ls:[]}; grupos.push(g); } g.ls.push({l:l, i:i}); });
    grupos.sort(function(a, c){ return a.k-c.k; });
    cs.push(e("div",{key:"et", className:"flex flex-col gap-2"}, grupos.map(function(g){
      var letra = g.ls.every(function(a){ return String(a.l.rotulo).trim().length<=2; });
      return e("div",{key:g.m || "-", className:"flex flex-col gap-1"}, g.m && e("span",{className:"text-[14px] font-semibold leading-tight", style:{color:g.k===1 ? "#3E4958" : "#7A5C0C"}}, g.m),
        e("div",{className:"flex flex-wrap gap-1.5"}, g.ls.map(function(a){ return e("button",{key:a.l.rotulo, type:"button", "aria-pressed":sel===a.i, onClick:function(){ ss[1](sel===a.i ? -1 : a.i); }, className:(letra ? "grid size-9 place-items-center " : "inline-flex min-h-9 items-center px-2.5 ")+"rounded-md text-[15px] font-semibold leading-tight outline-none ring-1 "+(sel===a.i ? "ring-2 ring-[#111827]" : "ring-[#DCC99A]"), style:{background:corMetal(a.l.metal), color:TEXTO}}, a.l.rotulo); })));
    }), cur && e("p",{className:"rounded-lg bg-[#FBF7EC] px-2.5 py-1.5 text-[15px] leading-snug ring-1 ring-[#DCC99A]", style:{color:TEXTO}}, e("b",null, cur.rotulo), cur.metal ? ": "+cur.metal : "")));
  }
  if(simples.length) cs.push(e("div",{key:"s"}, simples.map(function(l, i){ return e("div",{key:i, className:"flex min-w-0 items-baseline justify-between gap-3 border-b border-[#EFE6CC] py-1 text-[15px] leading-snug last:border-b-0"}, e("span",{className:"min-w-0 break-words", style:{color:TEXTO}}, l.r), e("b",{className:"shrink-0 text-right font-semibold", style:{color:l.cor}}, l.v)); })));
  if(fotos.length && !p.semFotos) cs.push(e("div",{key:"f", className:"flex flex-col gap-1.5"}, p.nota && e("p",{className:"rounded-lg bg-[#FBF7EC] px-2.5 py-1.5 text-[15px] leading-snug ring-1 ring-[#DCC99A]", style:{color:TEXTO}}, e("b",null, "Observação dela: "), p.nota), e(GradeFotos,{urls:fotos, abrirFotos:p.abrirFotos})));   // semFotos: na categoria, as fotos vão todas juntas no fim (fotosPorCat)
  if(!cs.length) return null;
  return e("div",{className:"flex flex-col gap-1.5"+(p.titulo ? " rounded-lg bg-[#FFFDF7] px-2.5 py-2 ring-1 ring-[#EADFC0]" : "")}, p.titulo && e("p",{className:"break-words text-[15px] font-semibold leading-tight", style:{color:MARROM}}, b.titulo), cs);   // um quadro por assunto (ex.: Colar filhos, Colar de letras)
}

// bloco de preferência sem nada para mostrar (ex.: flanela): a seção inteira some
function prefVazia(b, semBarra){ var x = b.x, pedidos = (b.pedidos || []).length>0 && b.ehAneis;
  return !(x.ouroPct!=null && !semBarra) && !pedidos && !(x.linhas || []).some(function(l){ return l.valores.length || l.tag || l.vende!=null || l.metal || l.rotulo; }) && !(x.imagens || []).some(function(u){ return typeof u==="string" && u; }); }

// OBSERVAÇÕES (07/12/2026, Marcus): o texto EXATO que a revendedora escreveu (observacoesLiterais), sem reescrita e sem complemento do sistema. O trecho de uma categoria aparece dentro dela (ObsCategoria);
// aqui ficam só os gerais. A barra lateral é só desenho: escura quando o trecho tem restrição ("não", "somente", "atenção"). Sem observação geral, o bloco nem existe.
function TrechoObs(p){ return e("p",{className:"whitespace-pre-wrap break-words border-l-[3px] pl-2 text-[15px] leading-snug "+(p.it.destaque ? "border-[#B45309] font-semibold" : "border-[#C9A13B]"), style:{color:TEXTO}}, p.it.texto); }
function Observacoes(p){
  return e("section",{className:CARTAO},
    e("h2",{className:"flex items-center gap-2 bg-[#F0E7D0] px-3 py-1.5 text-[17px] font-semibold leading-tight", style:{color:MARROM}},
      e("svg",{viewBox:"0 0 20 20", width:18, height:18, "aria-hidden":true, fill:"none", stroke:"currentColor", strokeWidth:1.6}, e("path",{d:"M3 4h14v9H8l-4 3.5V13H3z"}), e("path",{d:"M6.5 7.5h7M6.5 10h4.5"})), p.titulo || "Observações gerais"),
    e("div",{className:"flex flex-col gap-1.5 px-3 py-2"}, p.itens.map(function(it){ return e(TrechoObs,{key:it.id, it:it}); })));
}

// observação da revendedora DENTRO da categoria dela: o trecho exato que ela escreveu; observação não é pedido confirmado
function ObsCategoria(p){
  if(!p.itens || !p.itens.length) return null;
  return e("div",null, e("p",{className:"text-[14px] font-semibold", style:{color:MARROM}}, p.titulo || "Observações"),
    e("div",{className:"mt-0.5 flex flex-col gap-1"}, p.itens.map(function(it){ return e(TrechoObs,{key:it.id, it:it}); })));
}

// foto ampliada: a imagem só é pedida aqui; Esc e o botão fecham; anterior e próxima quando há mais de uma
function FotosModal(p){
  var n = p.urls.length, i = Math.max(0, Math.min(n-1, p.i));
  useEffect(function(){ var f = function(ev){ if(ev.key==="Escape") p.fechar(); else if(ev.key==="ArrowRight" && i<n-1) p.ir(i+1); else if(ev.key==="ArrowLeft" && i>0) p.ir(i-1); }; window.addEventListener("keydown", f); return function(){ window.removeEventListener("keydown", f); }; }, [i, n]);   // eslint-disable-line react-hooks/exhaustive-deps -- p.fechar e p.ir são estáveis na prática
  var seta = function(rot, dir, ok){ return e("button",{type:"button", "aria-label":rot, disabled:!ok, onClick:function(){ p.ir(i+dir); }, className:"flex size-12 shrink-0 items-center justify-center rounded-full bg-white text-[20px] font-semibold text-[#111827] outline-none disabled:opacity-30"}, dir<0 ? "‹" : "›"); };
  return e("div",{role:"dialog", "aria-modal":true, "aria-label":"Fotos da preferência", className:"fixed inset-0 z-[90] flex flex-col bg-black/90 p-3"},
    e("div",{className:"flex items-center justify-between gap-2 text-white"}, e("span",{className:"text-[15px] font-semibold tabular-nums"}, (i+1)+" de "+n),
      e("button",{type:"button", autoFocus:true, onClick:p.fechar, className:"flex h-11 items-center justify-center rounded-lg bg-white px-4 text-[15px] font-semibold text-[#111827] outline-none"}, "Fechar")),
    e("div",{className:"flex min-h-0 flex-1 items-center justify-center gap-2", onClick:function(ev){ if(ev.target===ev.currentTarget) p.fechar(); }},
      n>1 && seta("Foto anterior", -1, i>0),
      e("img",{src:p.urls[i], alt:"Foto "+(i+1)+" enviada pela revendedora", loading:"lazy", decoding:"async", style:{maxWidth:n>1 ? "calc(100% - 7rem)" : "100%", maxHeight:"100%", objectFit:"contain"}}),
      n>1 && seta("Próxima foto", 1, i<n-1)));
}

function OrdemSeparacao(p){
  var sf = useState(null), falta = sf[0], sx = useState({}), abertos = sx[0], sq = useState({}), qtds = sq[0], ssv = useState({}), sv = ssv[0], srb = useState(null), reabre = srb[0], smn = useState(null), menuId = smn[0], sdv = useState(null), devolve = sdv[0], sfz = useState(null), foto = sfz[0];   // falta = {id, n} · abertos = só o que a pessoa tocou · qtds = quantidade ainda não confirmada · sv = {tipo: "salvando"|"erro"} · reabre = tipo esperando confirmação · foto = {urls, i}
  var ref = useState(function(){ return {}; })[0];   // guarda o dado gravado mais recente e o botão que abriu a foto (para devolver o foco)
  // CRONÔMETRO (04/12/2026, Marcus): duração = agora − início GRAVADO no kit (p.inicioMs) − pausas. O estado só serve para redesenhar a cada segundo; a verdade é o início gravado, então recarregar ou voltar à tela continua do tempo certo.
  // Um intervalo só, limpo ao sair; sem gravação no servidor. Pausado: o tempo congela em pausadoEm.
  var sn = useState(Date.now()), agora = sn[0];
  useEffect(function(){ if(!p.inicioMs || p.pausadoEm) return undefined; sn[1](Date.now()); var t = setInterval(function(){ sn[1](Date.now()); }, 1000); return function(){ clearInterval(t); }; }, [p.inicioMs, p.pausadoEm]);   // eslint-disable-line react-hooks/exhaustive-deps -- sn é estado fixo · performance-ok: cronômetro na tela, só redesenha; não busca dado nem grava
  var duracaoTxt = ""; if(p.inicioMs){ var ms = Math.max(0, (p.pausadoEm || agora)-p.inicioMs-(p.pausaMs || 0)), tt = Math.floor(ms/1000), p2 = function(n){ return String(n).padStart(2, "0"); }; duracaoTxt = p2(Math.floor(tt/3600))+":"+p2(Math.floor(tt%3600/60))+":"+p2(tt%60); }
  var o = p.ordem || null, feitos = p.feitos || {}, exc = p.exc || {}, est = {};
  ref.feitos = feitos;
  var tipos = o ? o.tipos.slice().sort(function(a, b){ var i = ORDEM.indexOf(a.id), j = ORDEM.indexOf(b.id); return (i<0 ? 99 : i)-(j<0 ? 99 : j); }) : [];
  // situação de cada categoria diante da faixa ATUAL (domain/composicao-kit.js, situacaoCategoria): "falta" = concluída com falta (não espera autorização) · "rever" = a faixa mudou (valor do kit alterado nas Listagens)
  // e a quantidade já gravada ficou fora dela: nada é apagado, o contador abre na quantidade gravada e a montadora conclui de novo.
  // MONTAGEM LIVRE (10/12/2026): p.solta = {qtd:{tipo:n}, ok:{tipo:quando}, travada, estado, somar(tipo, d), confirmar(tipo, sim), concluida, concluir(), reabrir(), nova()}. Quantidade sem limite; a sugestão só orienta; o OK é a confirmação manual dela.
  var solta = p.solta || null;
  var sit = {}; tipos.forEach(function(t){ sit[t.id] = solta ? {st:solta.ok && solta.ok[t.id] ? "ok" : "aberta", qtd:Number(solta.qtd[t.id]) || 0, falta:0} : situacaoCategoria(t, feitos["t:"+t.id], exc[t.id]); est[t.id] = sit[t.id].st; });
  ref.est = est;
  var feita = function(t){ return sit[t.id].qtd; };
  var joias = tipos.filter(function(t){ return !t.fixo; }), separadas = joias.reduce(function(n, t){ return n+feita(t); }, 0);
  var prevMin = joias.reduce(function(n, t){ return n+t.min; }, 0), prevMax = joias.reduce(function(n, t){ return n+t.max; }, 0);
  var prontas = tipos.filter(function(t){ return est[t.id]==="ok" || est[t.id]==="falta"; }).length, completo = tipos.length>0 && prontas===tipos.length, comFaltas = tipos.some(function(t){ return est[t.id]==="falta"; });
  var livre = !!p.livre, liberada = livre || !!(o && o.liberada), temValor = !!o && o.valor!==null && o.valor!==undefined;   // temValor só decide o aviso
  var estaAberto = function(t){ return abertos[t.id]!==undefined ? abertos[t.id] : !(est[t.id]==="ok" || est[t.id]==="falta"); };   // pendente = aberta; concluída = fechada, até a pessoa mexer
  var abrir = function(id, v){ sx[1](function(a0){ var q = Object.assign({}, a0); q[id] = v; return q; }); };

  // fotos por categoria (só as do kit aberto) e observações organizadas: o organizador roda UMA vez por texto (useMemo), nunca a cada toque, abertura ou quantidade.
  var fotosPorCat = {};
  tipos.forEach(function(t){ var us = []; ((p.prefsDe ? p.prefsDe(t.id) : null) || []).forEach(function(b){ (b.x.imagens || []).forEach(function(u){ if(typeof u==="string" && u && us.indexOf(u)<0) us.push(u); }); }); if(us.length) fotosPorCat[t.id] = us; });
  // p.obs = texto da revendedora (preferências); p.obsRep = observação que a representante escreveu na listagem para a Montagem (07/12/2026: antes só aparecia na janela do computador). Trecho igual nas duas aparece uma vez.
  var trechos = useMemo(function(){
    var a = p.obs ? observacoesLiterais(p.obs).trechos : [], vistos = {}; a.forEach(function(x){ vistos[x.texto] = 1; });
    var b = p.obsRep ? observacoesLiterais(p.obsRep).trechos.filter(function(x){ return !vistos[x.texto] && !/^\s*vendas?\s*:?\s*(r\$)?\s*[\d.,]+\s*$/i.test(x.texto); }).map(function(x){ return Object.assign({}, x, {id:"r"+x.id, rep:true}); }) : [];
    return a.concat(b); }, [p.obs, p.obsRep]);
  var nomeCat = {}; tipos.forEach(function(t){ nomeCat[t.id] = t.nome; });
  var obsPorCat = {}, obsGerais = [], obsGeraisRep = [];   // cada trecho aparece UMA vez: na categoria dela, ou nas gerais quando não há categoria (ou a categoria não está neste kit)
  trechos.forEach(function(it){ if(it.categoriaId && nomeCat[it.categoriaId]) (obsPorCat[it.categoriaId] = obsPorCat[it.categoriaId] || []).push(it); else (it.rep ? obsGeraisRep : obsGerais).push(it); });

  // salvamento: a categoria só conclui quando o dado GRAVADO no kit mostra a quantidade. Sem isso em 1,5 s, o cartão avisa o erro e nada fica marcado.
  var salvandoIds = Object.keys(sv).filter(function(k){ return sv[k]==="salvando"; });
  useEffect(function(){
    var ok = salvandoIds.filter(function(id){ return est[id]==="ok"; });
    if(!ok.length) return;
    ssv[1](function(a0){ var q = Object.assign({}, a0); ok.forEach(function(id){ delete q[id]; }); return q; });
    sx[1](function(a0){ var q = Object.assign({}, a0); ok.forEach(function(id){ q[id] = false; }); return q; });   // fecha SÓ a categoria concluída; as outras ficam como estavam
  }, [feitos, sv]);   // eslint-disable-line react-hooks/exhaustive-deps -- ssv e sx são estados fixos; salvandoIds deriva de sv
  useEffect(function(){
    if(!salvandoIds.length) return undefined;
    var t = setTimeout(function(){ ssv[1](function(a0){ var q = Object.assign({}, a0); Object.keys(q).forEach(function(id){ if(q[id]==="salvando" && ref.est[id]!=="ok") q[id] = "erro"; }); return q; }); }, 1500);
    return function(){ clearTimeout(t); };
  }, [sv]);   // eslint-disable-line react-hooks/exhaustive-deps -- depende só de sv: o relógio de 1 s da tela pai não pode reiniciar o prazo

  var abrirFotos = function(urls, el, i){ ref.gatilho = el; sfz[1]({urls:urls, i:i || 0}); };
  var fecharFotos = function(){ sfz[1](null); var g = ref.gatilho; if(g && g.focus) setTimeout(function(){ try { g.focus({preventScroll:true}); } catch(er) { /* sem foco */ } }, 0); };   // volta ao mesmo ponto: o modal não mexe na rolagem

  // ---------- 1. topo preto com ondas douradas (o mesmo da tela inicial) ----------
  // topo: fundo escuro uniforme (as ondas douradas só enfeitam a faixa de cima, longe dos números); 1) Voltar pequeno + nome 19 px 2) linha dourada 3) valor do kit 23 px 4) três indicadores numa faixa 5) montagem iniciada
  var podeDevolver = !!p.iniciado && typeof p.devolver==="function";   // 07/12/2026: a própria montadora devolve o kit que está montando (ação discreta, com confirmação)
  var ind = function(rot, val){ return e("div",{className:"min-w-0 flex-1 px-1 text-center"}, e("p",{className:"text-[13px] leading-tight text-white/80"}, rot), e("b",{className:"block whitespace-nowrap text-[17px] leading-tight tabular-nums text-white"}, val)); };
  // limite comercial: peças colocadas acima do teto da faixa. O mesmo aviso fica no topo e junto do total. Só avisa.
  var junto = function(v){ return brl(v).replace(/\s/g, "\u00a0"); };   // R$ e número na mesma linha
  var avisoPecas = function(){ return solta && solta.limite && solta.limite.pecas>0 ? e("p",{role:"alert", className:"relative z-10 mt-1.5 rounded-lg bg-[#FEF2F2] px-2.5 py-1.5 text-[14px] font-semibold leading-snug text-[#B91C1C] ring-1 ring-[#FCA5A5]"}, "Peças colocadas: cerca de "+junto(solta.limite.pecas)+". Passa do limite comercial de "+junto(solta.limite.teto)+".") : null; };
  var topo = e("header",{className:"relative "+(p.cheia ? "-mx-2.5 pt-2.5" : "-mx-4 -mt-2 pt-1.5")+" rounded-b-[26px] bg-[#0B0B0D] px-4 pb-2"}, e("div",{className:"pointer-events-none absolute inset-x-0 top-0 h-10 overflow-hidden rounded-t-none opacity-50", "aria-hidden":true}, ondasDoCabecalho()),
    e("div",{className:"relative z-10 flex items-center justify-between gap-2"},
      e("button",{type:"button", onClick:p.voltar, "aria-label":solta ? "Voltar" : "Voltar para as listagens",className:"flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-white/[0.06] px-3.5 text-[14px] font-semibold leading-none text-white outline-none ring-1 ring-white/25 active:bg-white/15"}, e("span",{"aria-hidden":true,className:"text-[17px] leading-none"}, "‹"), "Voltar"),
      podeDevolver && e("button",{type:"button", "aria-label":"Opções do kit", "aria-expanded":!!devolve, onClick:function(){ sdv[1](devolve ? null : "menu"); }, className:"mr-auto grid size-10 shrink-0 place-items-center rounded-lg bg-white/[0.06] text-[18px] font-bold leading-none text-white outline-none ring-1 ring-white/25 active:bg-white/15"}, "⋯"),
      e("img",{src:"/logo-sorelly.png", alt:"Sorelly", draggable:false, loading:"lazy", decoding:"async", className:"h-8 w-auto shrink-0 select-none"})),   // símbolo oficial (o mesmo arquivo da tela inicial), canto superior direito; o nome ganha a linha inteira (sem quebra)
    podeDevolver && devolve==="menu" && e("div",{className:"relative z-10 mt-1.5"}, e("button",{type:"button", onClick:function(){ sdv[1]("confirma"); }, className:"flex h-10 items-center rounded-lg bg-white/[0.06] px-3.5 text-[14px] font-semibold text-white outline-none ring-1 ring-white/25 active:bg-white/15"}, "Devolver para a fila")),
    podeDevolver && devolve==="confirma" && e("div",{role:"alertdialog", "aria-label":"Devolver este kit para a fila?", className:"relative z-10 mt-1.5 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white/[0.07] px-3 py-2 ring-1 ring-white/20"},
      e("p",{className:"text-[14px] font-semibold text-white"}, "Devolver este kit para a fila?"),
      e("div",{className:"flex items-center gap-1.5"},
        e("button",{type:"button", onClick:function(){ sdv[1](null); }, className:"flex h-10 items-center rounded-lg bg-white/[0.06] px-3 text-[14px] font-semibold text-white outline-none ring-1 ring-white/25"}, "Cancelar"),
        e("button",{type:"button", onClick:function(){ sdv[1](null); p.devolver(); }, className:"flex h-10 items-center rounded-lg bg-[#E8B84B] px-3 text-[14px] font-bold text-[#111] outline-none"}, "Devolver"))),
    e("h1",{className:"relative z-10 mt-1.5 break-words text-[19px] font-semibold leading-tight text-white"}, p.nome),
    e("p",{className:"relative z-10 mt-0.5 text-[14px] leading-snug text-[#E8CF7A]"}, p.linha),
    // CABEÇALHO ENXUTO (15/12/2026, Marcus): o valor do kit aparece uma vez só; a explicação do motor fica na simulação da diretoria. Daqui para baixo só o que pede ação: cálculo em andamento, motor fora do ar e limite.
    p.valorKit>0 && e("div",{className:"relative z-10 mt-0.5 flex items-baseline justify-between gap-3"}, e("span",{className:"text-[14px] font-semibold text-white/85"}, solta ? solta.rotuloValor : "Valor do kit"), e("b",{className:"whitespace-nowrap text-[23px] leading-tight tabular-nums", style:{color:OURO}}, brl(p.valorKit))),   // padrao-ok: valor do kit em 23 px, pedido do Marcus no refinamento do topo (04/12/2026)
    solta && solta.origem && e("p",{className:"relative z-10 mt-0.5 text-[13px] leading-snug text-white/80"}, solta.origem),
    solta && solta.robo && e("div",{role:"status", className:"relative z-10 mt-1.5 rounded-lg bg-white/[0.07] px-2.5 py-1.5 text-[13px] leading-snug text-white ring-1 ring-[#E8B84B]/60"},
      solta.robo.lendo ? e("p",{className:"font-semibold text-[#E8CF7A]"}, "Calculando a sugestão…")
      : e("div",{className:"flex items-center justify-between gap-2"}, e("p",{className:"min-w-0"}, solta.robo.tabela), solta.robo.deNovo && e("button",{type:"button", onClick:solta.robo.deNovo, className:"flex h-9 shrink-0 items-center rounded-lg bg-white/[0.06] px-3 text-[14px] font-semibold text-white outline-none ring-1 ring-white/25"}, "Ler de novo"))),
    solta && solta.limite && solta.limite.valor && e("p",{role:"alert", className:"relative z-10 mt-1.5 rounded-lg bg-[#FEF2F2] px-2.5 py-1.5 text-[14px] font-semibold leading-snug text-[#B91C1C]"}, "O valor do kit passa do limite comercial de "+junto(solta.limite.teto)+"."+" As peças sugeridas foram calculadas no limite."),
    avisoPecas(),
    solta && solta.campo,
    o && e("div",{className:"relative z-10 mt-1.5 flex items-stretch divide-x divide-white/20 rounded-lg bg-white/[0.07] py-1"}, solta && solta.media && ind("Média de vendas", solta.media), ind(solta ? "Sugeridas" : "Previstas", solta && !(prevMax>0) ? "—" : faixaTxt(prevMin, prevMax)), ind(solta ? "Colocadas" : "Separadas", separadas)),
    solta ? solta.estado && e("p",{role:"status", className:"relative z-10 mt-1.5 text-center text-[13px] font-semibold leading-snug text-[#4ADE80]"}, solta.estado) : o && e("div",{className:"relative z-10 mt-1.5"}, p.leitura ?e("p",{className:"text-center text-[14px] font-semibold leading-snug text-amber-200"}, p.leitura) : p.iniciado ? e("p",{className:"flex items-center justify-center gap-1.5 whitespace-nowrap text-[13px] font-semibold tabular-nums text-[#4ADE80] min-[360px]:text-[14px]"}, e("i",{className:"block size-2 rounded-full", style:{background:"#4ADE80"}}), (p.pausadoEm ? "Montagem pausada" : "Montagem em andamento")+(duracaoTxt || p.tempo ? " · "+(duracaoTxt || p.tempo) : ""))
      : e("button",{type:"button", onClick:p.iniciar, disabled:!!p.conferindo || !liberada, className:BT_PRINCIPAL.replace("h-12", "h-11")}, p.conferindo ? "Conferindo…" : "Iniciar montagem")),
    p.erro && e("p",{role:"alert", className:"relative z-10 mt-2 text-[15px] font-semibold leading-snug text-[#FCA5A5]"}, p.erro));

  // ---------- 2. uma categoria: cabeçalho bege compacto e conteúdo só com o que existe ----------
  var rotulo = function(t){ return e("p",{className:"text-[14px] font-semibold", style:{color:MARROM}}, t); };   // subtítulo 14 px / 600 (refinamento de 04/12/2026)
  var cartao = function(t, n){
    var st = est[t.id], x = exc[t.id], aberto = estaAberto(t), aFalta = !!falta && falta.id===t.id, chave = "t:"+t.id, feitaV = feitos[chave], faixa = {min:t.min, max:t.max}, saving = sv[t.id]==="salvando", erroSv = sv[t.id]==="erro";
    var rever = st==="rever", base0 = rever ? Math.max(0, Math.min(t.max, sit[t.id].qtd)) : 0;   // rever: o contador abre na quantidade já gravada (limitada ao máximo novo)
    var qtd = qtds[t.id]!=null ? Math.max(0, Math.min(t.max, qtds[t.id])) : base0;   // a contagem começa em 0 (ou na quantidade gravada, ao rever); o máximo trava o "+", o mínimo só vale ao concluir
    var pronta = st==="ok";
    var direita = st==="ok" ? [feita(t)+" separadas", VERDE] : st==="falta" ? [feita(t)+" separadas", MARROM] : null;
    var muda = function(v){ sq[1](function(a0){ var q = Object.assign({}, a0); q[t.id] = Math.max(0, Math.min(t.max, v)); return q; }); };
    var mudaPor = function(d){
      var agoraMs = Date.now(); if(ref.ultToque && agoraMs-ref.ultToque<60) return; ref.ultToque = agoraMs;   // toque e clique juntos contam uma vez só
      try { if(typeof navigator!=="undefined" && typeof navigator.vibrate==="function") navigator.vibrate(10); } catch(er) { /* sem vibração: segue normal */ }   // resposta tátil curta, só no toque
      sq[1](function(a0){ var q = Object.assign({}, a0), at = a0[t.id]!=null ? a0[t.id] : base0; q[t.id] = Math.max(0, Math.min(t.max, at+d)); return q; }); };   // relativo ao valor mais recente: toque rápido não perde contagem
    // concluir: dentro da faixa grava. Abaixo do mínimo (07/12/2026, Marcus): registra sozinho a quantidade colocada e a falta, sem pedir autorização, e a montadora segue.
    // Só com ZERO peças a tela pergunta antes (toque sem contar): "Voltar e contar" ou "Concluir com falta".
    var confirma = function(){ if(saving || !p.iniciado) return;
      if(qtd<t.min){ if(qtd>0 && p.podeFalta){ p.registrarFalta(t.id, t.min-qtd, qtd); return; } sf[1]({id:t.id, n:t.min-qtd, qtd:qtd}); return; }
      if(x && p.podeFalta) p.registrarFalta(t.id, 0);   // a falta antiga deixou de existir com a faixa nova: sai o registro e entra a quantidade
      ssv[1](function(a0){ var q = Object.assign({}, a0); q[t.id] = "salvando"; return q; }); p.separa(chave, qtd, faixa); };
    var prefs0 = (p.prefsDe ? p.prefsDe(t.id) : null) || [], prio = t.prioridades || [], acao = null, extra = null, bloqueado = !p.iniciado || saving || !!p.leitura;   // somente leitura (07/12/2026): nenhum controle grava
    // com o motor, o metal dos anéis em cima é o calculado; a barra de ouro e prata que ela declarou aparece nas preferências. Sem o motor, o de cima já é o declarado: não repete
    var ehAneis = t.id==="aneis", dist = t.dist || null, barraRepetida = ehAneis && !!dist && !!dist.metais && !t.mi, prefs = prefs0.filter(function(b){ return !prefVazia(b, barraRepetida); });
    var linhasOk = t.linhas.reduce(function(a, l){ return a+l.min; }, 0)===t.min && t.linhas.reduce(function(a, l){ return a+l.max; }, 0)===t.max;   // distribuição só aparece quando as partes fecham com o total
    var mostraLinhas = !ehAneis && linhasOk && (t.linhas.length>1 || (t.linhas[0] && t.linhas[0].rotulo!==t.nome));
    var metais = mostraLinhas ? t.linhas.filter(function(l){ return l.rotulo==="Ouro" || l.rotulo==="Prata"; }) : [], demais = mostraLinhas ? t.linhas.filter(function(l){ return l.rotulo!=="Ouro" && l.rotulo!=="Prata"; }) : [];
    var cxMetais = function(lista){ return e("div",{className:"mt-1 grid grid-cols-2 gap-2"}, lista.map(function(l){ return e("div",{key:l.nome || l.rotulo, className:"rounded-lg px-2.5 py-1.5 text-center ring-1 ring-[#DCC99A]", style:{background:l.rotulo==="Ouro" ? "#FBEFC9" : "#E7EBF0"}}, e("p",{className:"text-[14px] font-semibold", style:{color:l.rotulo==="Ouro" ? "#7A5C0C" : "#3E4958"}}, l.rotulo), e("p",{className:"text-[16px] font-bold tabular-nums", style:{color:l.rotulo==="Ouro" ? "#8A6A12" : TEXTO}}, faixaTxt(l.min, l.max))); })); };
    var linhaVal = function(r, mn, mx, k){ return e("div",{key:k || r, className:"flex items-baseline justify-between gap-3 border-b border-[#EADFC0] py-1 text-[15px] font-medium leading-snug last:border-b-0"}, e("span",{className:"min-w-0 break-words", style:{color:TEXTO}}, r), e("b",{className:"shrink-0 text-[16px] font-bold tabular-nums", style:{color:"#8A6A12"}}, faixaTxt(mn, mx))); };   // número da distribuição: dourado escuro, 16 px / 700
    // 08/12/2026 (direção): a montadora não vê "Vendeu por metal" nem percentual de venda. O dado (t.metal.vendas) continua no cálculo e nas telas da supervisão.
    var fotosCat = fotosPorCat[t.id] || [], obsCat = obsPorCat[t.id] || [], obsDela = obsCat.filter(function(it){ return !it.rep; }), obsRepCat = obsCat.filter(function(it){ return it.rep; });
    var temOrienta = !!t.mi || (ehAneis && !!dist && ((dist.metais || []).length>0 || (dist.maisVendidos || []).length>0)) || mostraLinhas || prio.length>0, temPref = prefs.length>0 || obsDela.length>0 || fotosCat.length>0;
    var tituloBloco = function(tx){ return e("h3",{className:"text-[15px] font-bold leading-tight", style:{color:TEXTO}}, tx); };
    var caixaLinhas = function(filhos){ return e("div",{className:"mt-0.5 rounded-lg bg-[#FBF6E6] px-2.5"}, filhos); };   // fundo bege muito claro, sem borda: uma caixa só por bloco
    if(solta){
      var nS = sit[t.id].qtd, somar = function(d){ var ms = Date.now(); if(ref.ultToque && ms-ref.ultToque<60) return; ref.ultToque = ms; solta.somar(t.id, d); };
      // rodapé compacto (10/12/2026, Marcus): Referência · [−] n [+] · OK. O OK recolhe a etapa; tocar de novo desfaz.
      acao = e("div",{className:"flex items-center justify-between gap-2"},
        e("p",{className:"min-w-0 text-[13px] font-semibold leading-tight", style:{color:MARROM}}, t.mi ? "Sugestão" : t.max>0 ? "Referência" : solta.robo && solta.robo.lendo ? "Calculando…" : "Sem referência", (t.mi || t.max>0) && e("b",{className:"block whitespace-nowrap text-[16px] font-bold tabular-nums", style:{color:"#8A6A12"}}, faixaTxt(t.min, t.max))),
        e("div",{className:"flex shrink-0 items-center gap-1.5"},
          e("button",{type:"button", "aria-label":"Menos uma peça em "+t.nome, disabled:solta.travada || nS<=0, onClick:function(){ somar(-1); }, className:BT_PASSO}, "−"),
          e("b",{className:"min-w-9 text-center text-[24px] font-bold tabular-nums", "aria-live":"polite", style:{color:"#0F1B33"}}, nS),   // padrao-ok: mesma quantidade em 24 px da Montagem 3.1 (04/12/2026)
          e("button",{type:"button", "aria-label":"Mais uma peça em "+t.nome, disabled:solta.travada, onClick:function(){ somar(1); }, className:BT_PASSO}, "+")),
        e("button",{type:"button", "aria-pressed":pronta, "aria-label":(pronta ? "Desfazer o OK de " : "Dar OK em ")+t.nome, disabled:solta.travada, onClick:function(){ solta.confirmar(t.id, !pronta); abrir(t.id, pronta); }, className:"flex h-10 min-w-[3.75rem] shrink-0 items-center justify-center rounded-lg px-2 text-[15px] font-bold outline-none disabled:opacity-60 "+(pronta ? "bg-[#15803D] text-white" : "bg-[#E8B84B] text-[#111]")}, pronta ? "✓ OK" : "OK")); }
    else if(st==="falta"){
      // um indicador só no rodapé; corrigir (registro por engano) fica num menu "⋯" discreto. Ninguém autoriza: a falta é ocorrência e segue com o kit.
      var qF = feita(t);
      acao = e("div",{className:"flex items-center justify-between gap-2"},
        e("p",{className:"min-w-0 text-[14px] font-semibold leading-snug", style:{color:"#9B3B3B"}}, "Concluída com "+qF+(qF===1 ? " peça" : " peças")+" · falta de "+sit[t.id].falta),
        p.podeFalta && e("button",{type:"button", "aria-label":"Opções da falta", "aria-expanded":menuId===t.id, onClick:function(){ smn[1](menuId===t.id ? null : t.id); }, className:"grid size-9 shrink-0 place-items-center rounded-lg bg-white text-[18px] font-bold leading-none text-[#5B4410] outline-none ring-1 ring-[#DCC99A] active:bg-[#F0E7D0]"}, "⋯"));
      extra = p.podeFalta && menuId===t.id ? e("button",{type:"button", onClick:function(){ smn[1](null); muda(qF); p.registrarFalta(t.id, 0); abrir(t.id, true); }, className:BT+"w-full bg-white text-[#5B4410] ring-1 ring-[#BFA064]"}, "Reabrir para corrigir") : null; }
    else if(st==="ok"){
      acao = e("p",{className:"text-[15px] font-semibold", style:{color:VERDE}}, typeof feitaV==="number" ? "✓ Separação confirmada: "+feitaV+" peças" : "✓ Separação confirmada");
      extra = reabre===t.id ? e("div",{className:"flex w-full flex-col gap-1.5 rounded-lg bg-[#FBF7EC] px-2.5 py-2 ring-1 ring-[#DCC99A]"}, e("p",{className:"text-[15px] leading-snug", style:{color:TEXTO}}, "Reabrir apaga a quantidade confirmada desta categoria."),
          e("div",{className:"flex items-center justify-end gap-1.5"}, e("button",{type:"button", onClick:function(){ srb[1](null); }, className:BT+"bg-white text-[#5B4410] ring-1 ring-[#BFA064]"}, "Cancelar"),
            e("button",{type:"button", onClick:function(){ srb[1](null); if(typeof feitaV==="number") muda(feitaV); p.separa(chave, null, faixa); abrir(t.id, true); }, className:BT+"bg-[#0B0B0D] text-white"}, "Reabrir")))   // reabrir devolve a contagem que já estava gravada (não volta a zero)
        : p.leitura ? null : e("button",{type:"button", onClick:function(){ srb[1](t.id); }, className:LINK, style:{color:MARROM}}, "Reabrir para corrigir"); }
    else { acao = e("div",{className:"flex flex-col gap-1.5"},
        rever && e("p",{role:"alert", className:"text-[14px] font-semibold leading-snug", style:{color:"#92400E"}}, "Faixa atualizada: "+faixaTxt(t.min, t.max)+". Você tinha "+sit[t.id].qtd+". Confira e conclua de novo."),
        // duas colunas na mesma linha (04/12/2026, Marcus): à esquerda o botão dourado Concluir separação; à direita "Peças colocadas" em cima e [ − ] 0 [ + ] embaixo
        e("div",{className:"grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3"},
          e("button",{type:"button", disabled:bloqueado, onClick:confirma, className:"flex h-11 w-full min-w-0 items-center justify-center rounded-xl bg-[#E8B84B] px-2 text-center text-[15px] font-bold leading-tight text-[#111] outline-none active:brightness-95 disabled:opacity-60"}, saving ? "Salvando…" : "Concluir separação"),
          e("div",{className:"flex flex-col items-center gap-0.5"}, rotulo("Peças colocadas"),
            e("div",{className:"flex items-center gap-1.5"},
              e("button",{type:"button", "aria-label":"Menos uma peça", disabled:bloqueado || qtd<=0, onClick:function(){ mudaPor(-1); }, className:BT_PASSO}, "−"),
              e("b",{className:"min-w-9 text-center text-[24px] font-bold tabular-nums", "aria-live":"polite", style:{color:"#0F1B33"}}, qtd),   // padrao-ok: quantidade colocada em 24 px, pedido do Marcus na Montagem 3.1 (04/12/2026)
              e("button",{type:"button", "aria-label":"Mais uma peça", disabled:bloqueado || qtd>=t.max, onClick:function(){ mudaPor(1); }, className:BT_PASSO}, "+")))),
        erroSv && e("p",{role:"alert", className:"text-[15px] font-semibold leading-snug", style:{color:VERM}}, "Não foi possível salvar. Nada foi marcado. Toque em Concluir separação de novo.")); }
    return e("section",{key:t.id, className:CARTAO},
      e("button",{type:"button", "aria-expanded":aberto, onClick:function(){ abrir(t.id, !aberto); }, className:"flex w-full items-center px-3 text-left outline-none "+(solta ? "min-h-11 gap-2 py-1 " : "min-h-12 gap-2.5 py-1.5 ")+(st==="falta" ? "bg-[#FBE3E3]" : rever ? "bg-[#FEF3C7]" : "bg-[#F0E7D0]")},
        e("span",{className:"grid size-7 shrink-0 place-items-center rounded-full text-[15px] font-bold tabular-nums "+(pronta ? "bg-[#15803D] text-white" : "bg-[#0B0B0D] text-[#E8B84B]")}, pronta && !solta ? "✓" : n+1),
        e("span",{className:"min-w-0 flex-1 break-words text-[17px] font-bold leading-tight", style:{color:MARROM}}, t.nome),
        solta ? e("span",{className:"flex shrink-0 items-baseline gap-2"}, e("span",{className:"text-[13px] font-semibold tabular-nums", style:{color:MARROM}}, e("b",{className:"text-[17px]"}, sit[t.id].qtd), sit[t.id].qtd===1 ? " peça" : " peças"), pronta && e("b",{className:"whitespace-nowrap text-[15px] font-bold", style:{color:VERDE}}, "· ✓ OK"))
          : direita ? e("span",{className:"shrink-0 text-[15px] font-bold tabular-nums", style:{color:direita[1]}}, direita[0]) : e("span",{className:"shrink-0 text-[17px] font-bold tabular-nums", style:{color:MARROM}}, faixaTxt(t.min, t.max)),
        st==="falta" && e("span",{className:"shrink-0 text-[15px] font-semibold", style:{color:VERM}}, "Falta"),
        rever && e("span",{className:"shrink-0 text-[15px] font-semibold", style:{color:"#92400E"}}, "Conferir"),
        !(solta && pronta && !aberto) && e("span",{"aria-hidden":true, className:"shrink-0 text-[15px]", style:{color:MARROM}}, aberto ? "▴" : "▾")),   // etapa com OK e recolhida: só nome, quantidade e ✓ OK
      aberto && e("div",{className:"flex flex-col px-3 "+(solta ? "gap-1 pb-2 pt-1" : "gap-1.5 pb-2.5 pt-1.5")},
        // DOIS BLOCOS (15/12/2026, Marcus): em cima só o que o sistema calculou; embaixo, depois da linha, só o que a revendedora declarou. Nunca misturar.
        temOrienta && tituloBloco("Orientações de montagem"),
        // por que o motor sugere esta quantidade: decisão e motivo em frase curta. Último kit e tabela ficam só na simulação da diretoria (15/12/2026, Marcus). Só orienta: a montadora coloca quanto quiser.
        t.mi && e("div",{className:"rounded-lg bg-[#FBF7EC] px-2.5 py-1.5 ring-1 ring-[#DCC99A]"},
          e("p",{className:"text-[14px] font-semibold leading-snug", style:{color:t.mi.decisao==="aumentar" ? VERDE : t.mi.decisao==="reduzir" || t.mi.decisao==="suspender" ? VERM : MARROM}}, t.mi.rotulo),
          e("p",{className:"text-[14px] leading-snug", style:{color:TEXTO}}, t.mi.motivo)),
        t.mi && t.mi.sub && e("div",null, rotulo("Por modelo"), caixaLinhas(t.mi.sub.map(function(l){ return linhaVal(l.nome, l.q, l.q); }))),
        ehAneis && dist && dist.metais && dist.metais.length>0 && e("div",null, rotulo("Metais"), cxMetais(dist.metais)),
        // quanto ela VENDEU de cada tamanho (não é quanto colocar): por isso a palavra "vendidos" em cada um
        ehAneis && dist && dist.maisVendidos && dist.maisVendidos.length>0 && e("div",null, rotulo("Tamanhos mais vendidos"), e("div",{className:"mt-0.5 grid grid-cols-3 gap-1.5"}, dist.maisVendidos.map(function(x){ return e("div",{key:x.tam, className:"rounded-lg bg-[#FBF6E6] px-1.5 py-1 text-center"}, e("b",{className:"block text-[17px] leading-tight tabular-nums", style:{color:TEXTO}}, x.tam), e("span",{className:"whitespace-nowrap text-[13px] leading-tight tabular-nums", style:{color:MARROM}}, x.qtd+(x.qtd===1 ? " vendido" : " vendidos"))); }))),
        mostraLinhas && e("div",null, rotulo(solta ? "Distribuição sugerida" : "Distribuição"),metais.length>0 && cxMetais(metais), demais.length>0 && caixaLinhas(demais.map(function(l){ return linhaVal(l.rotulo, l.min, l.max, l.nome); }))),
        prio.length>0 && e("div",null, rotulo("Priorizar"), e("ul",{className:"mt-0.5 flex flex-col gap-1"}, prio.map(function(tx, i){ return e("li",{key:i, className:"border-l-[3px] border-[#C9A13B] pl-2 text-[15px] font-medium leading-snug", style:{color:TEXTO}}, tx); }))),   // marcador lateral dourado no lugar da bolinha
        obsRepCat.length>0 && e(ObsCategoria,{itens:obsRepCat, titulo:"Observações da representante"}),
        temPref && e("div",{className:(temOrienta || obsRepCat.length ? "mt-1.5 border-t-2 border-[#C9A13B] pt-1.5" : "")}, tituloBloco("Preferências do app")),
        prefs.length>0 && e("div",{className:"flex flex-col gap-2"}, prefs.map(function(b){ return e(Pref,{key:b.k, b:b, abrirFotos:abrirFotos, semFotos:true, titulo:prefs.length>1, semBarra:barraRepetida}); })),
        e(ObsCategoria,{itens:obsDela, titulo:"Ela escreveu"}),
        fotosCat.length>0 && e("div",{className:"flex flex-col gap-1"}, rotulo(fotosCat.length===1 ? "Foto de referência" : "Fotos de referência · "+fotosCat.length), e(GradeFotos,{urls:fotosCat, abrirFotos:abrirFotos})),   // 08/12/2026: TODAS as fotos da categoria no fim das preferências, duas por linha, antes da separação
        aFalta ? e("div",{className:"flex flex-col gap-2 rounded-lg bg-[#FBF7EC] px-2.5 py-2 ring-1 ring-[#DCC99A]"},
          e("p",{role:"alert", className:"text-[17px] font-semibold leading-tight", style:{color:VERM}}, "Abaixo do mínimo"),
          e("div",{className:"grid grid-cols-3 divide-x divide-[#DCC99A] text-center"}, [["Mínimo", t.min, TEXTO], ["Colocadas", falta.qtd, TEXTO], ["Faltam", falta.n, VERM]].map(function(c){
            return e("div",{key:c[0], className:"px-1"}, e("p",{className:"text-[15px]", style:{color:SUAVE}}, c[0]), e("b",{className:"text-[20px] tabular-nums", style:{color:c[2]}}, c[1])); })),
          !p.podeFalta && e("p",{className:"text-[15px] leading-snug", style:{color:TEXTO}}, "Complete o mínimo para concluir esta categoria."),
          e("div",{className:"flex items-center justify-end gap-1.5"},
            e("button",{type:"button", onClick:function(){ sf[1](null); }, className:BT+"bg-white text-[#5B4410] ring-1 ring-[#BFA064]"}, "Voltar e contar"),
            p.podeFalta && e("button",{type:"button", onClick:function(){ p.registrarFalta(t.id, falta.n, falta.qtd); sf[1](null); }, className:BT+"bg-[#0B0B0D] text-white"}, "Concluir com falta")))
          : e("div",{className:"flex flex-col gap-1 border-t border-[#EFE6CC] "+(solta ? "pt-1.5" : "pt-2")}, acao,extra && e("div",{className:"flex w-full justify-end"}, extra))));
  };
  var bloco = function(titulo, corpo){ return e("section",{className:CARTAO}, e("h2",{className:"bg-[#F0E7D0] px-3 py-2 text-[17px] font-semibold leading-tight", style:{color:MARROM}}, titulo), e("div",{className:"flex flex-col gap-2 px-3 py-2.5"}, corpo)); };

  // ---------- 3. rodapé só depois de iniciar: progresso e conclusão geral ----------
  // sem rodapé fixo e sem progresso repetido: o progresso mora só no topo; a conclusão da montagem fica no fim da lista, no fluxo da página (nunca cobre botão)
  var fim = solta ? e("section",{className:CARTAO}, e("div",{className:"flex flex-col gap-2 px-3 py-2.5"},
      e("p",{className:"flex items-baseline justify-between gap-3 text-[17px] font-semibold", style:{color:MARROM}}, "Total da montagem", e("b",{className:"text-[20px] tabular-nums", style:{color:TEXTO}}, separadas+(separadas===1 ? " peça" : " peças"))),
      avisoPecas(),
      solta.concluida ? (solta.reabrir && e("button",{type:"button", onClick:solta.reabrir, className:BT+"bg-white text-[#5B4410] ring-1 ring-[#BFA064]"}, "Reabrir para corrigir"))
        : !solta.travada && e("button",{type:"button", onClick:solta.concluir, disabled:!(separadas>0), className:BT_PRINCIPAL}, "Concluir montagem"),
      solta.nova && e("button",{type:"button", onClick:solta.nova, className:BT+"bg-white text-[#5B4410] ring-1 ring-[#BFA064]"}, "Nova montagem desta revendedora")))
    : !p.leitura && p.iniciado && o && e("button",{type:"button", onClick:p.concluir, disabled:!livre && !completo, className:BT_PRINCIPAL}, comFaltas ? "Concluir separação com falta" : "Concluir montagem");

  var outras = (p.outras || []).filter(function(b){ return !prefVazia(b, false); });   // bloco sem resposta para mostrar não abre um cartão vazio
  var avisos = (p.avisos || []).filter(function(a, i, l){ return a && l.indexOf(a)===i; });
  return e("div",{className:(p.cheia ? "-mb-2 -mt-2 px-2.5 " : "px-4 ")+(solta ? "gap-2 " : "gap-2.5 ")+"flex min-h-[calc(100dvh-5rem)] shrink-0 flex-col overflow-x-hidden pb-8 pt-2 font-['Plus_Jakarta_Sans',Inter,sans-serif] [&>*]:shrink-0 [&_*]:!normal-case", style:{background:FUNDO}},   // shrink-0: dentro de um painel de altura fixa os cartões não podem encolher
    topo,
    avisos.map(function(a, i){ return e("p",{key:i, className:"rounded-lg bg-[#FEF3C7] px-3 py-2 text-[15px] leading-snug ring-1 ring-[#E8CF7A]", style:{color:TEXTO}}, a); }),
    !o && e("section",{role:"alert", className:"rounded-xl bg-[#FEF2F2] px-3 py-2.5 ring-1 ring-[#FCA5A5]"}, e("p",{className:"text-[17px] font-semibold", style:{color:VERM}}, "Sem ordem de separação"), e("p",{className:"text-[15px] leading-snug", style:{color:TEXTO}}, p.semOrdem || "Kit sem valor aprovado.")),
    o && !liberada && e("section",{role:"alert", className:"flex items-center justify-between gap-3 rounded-xl bg-[#FEF2F2] px-3 py-2.5 ring-1 ring-[#FCA5A5]"},
      e("div",{className:"min-w-0"}, e("p",{className:"text-[17px] font-semibold", style:{color:VERM}}, p.lendoPreco ? "Conferindo a ordem…" : "Ordem não liberada"),
        !p.lendoPreco && e("p",{className:"text-[15px] leading-snug", style:{color:TEXTO}}, !temValor ? "A conferência do kit não foi lida. Sem ela, a montagem não inicia. Avise a supervisão." : "A ordem não cabe no valor autorizado. Avise a supervisão.")),
      !p.lendoPreco && !temValor && p.recarregar && e("button",{type:"button", onClick:p.recarregar, className:BT+"bg-white text-[#5B4410] ring-1 ring-[#BFA064]"}, "Ler de novo")),
    // 07/12/2026 (direção): referência do kit novo de R$ 7.000 e materiais; só orienta (a separação real continua nos botões de cada tipo)
    p.referencia && bloco(String(p.referencia.titulo).replace(/\s*·\s*R\$.*$/, ""), [   // 08/12/2026: sem valor em reais na tela da montadora
      e("dl",{key:"i", className:"grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-[15px] leading-snug", style:{color:TEXTO}}, p.referencia.itens.map(function(x){ return [e("dt",{key:x[0]+"t", className:"font-semibold"}, x[0]), e("dd",{key:x[0]+"d"}, x[1])]; })),
      e("p",{key:"v", className:"text-[15px] leading-snug", style:{color:TEXTO}}, p.referencia.variedade),
      e("p",{key:"m", className:"text-[15px] leading-snug", style:{color:TEXTO}}, e("span",{className:"font-semibold"}, "Materiais: "), p.referencia.materiais.map(function(x){ return x[0]+" ("+x[1]+")"; }).join(" · "))]),
    obsGerais.length>0 && e(Observacoes,{itens:obsGerais}),
    obsGeraisRep.length>0 && e(Observacoes,{itens:obsGeraisRep, titulo:"Observações da representante"}),
    cartoesComBrincos(tipos, cartao, !!solta),
    outras.length>0 && bloco("Outras preferências", outras.map(function(b){ return e(Pref,{key:b.k, b:b, abrirFotos:abrirFotos, titulo:true}); })),
    fim,
    foto && e(FotosModal,{urls:foto.urls, i:foto.i, ir:function(i){ sfz[1]({urls:foto.urls, i:i}); }, fechar:fecharFotos}),
    p.children);
}

export { OrdemSeparacao };

// Sorelly Admin — mobile/conf-devolucao.js
// Bipagem das peças que VOLTAM no acerto. TELA REFEITA em 28/11/2026 (Marcus): sem seleção de condicionais (vêm da calculadora, p.numeros), sem botão Continuar
// e sem valores de venda, comissão e acerto. Fica fixo: nome da revendedora, contadores (Todas, Não devolvidas, Devolvidas), câmera de 190 px (mobile/bip-comum.js, a mesma das outras bipagens) e a linha Código/Bipar/colunas.
// A lista rola no meio e "Concluir bipagem" fica no rodapé fixo. A conferência é gravada no acerto (acertoForm.devolucaoBip) a cada peça: voltar não perde nada.
// As condicionais selecionadas formam UM kit só. O que não voltou foi vendido. Nada é gravado como erro de ninguém: peça de fora só fica registrada.
import { bipar, descBonita, ehMaterialCobrado, ehMaterialVendido, itensDe, rotuloUnidade, totaisKit, unidadesDe, unidadesLinhas, unir } from "@/apps/montagem/domain/conferencia-pecas";
import { chamar } from "@/apps/montagem/lib/api";
import { AvisoBip, avisoUnidades, CameraBipagem, conhecido, indexar, ModalRepetida, useNomes, useRepetida } from "@/apps/montagem/mobile/bip-comum";
import { marcarDigitado } from "@/apps/montagem/lib/metricas-bip";
import { bipeOk, bipeErro } from "@/apps/montagem/mobile/leitor-camera";
var MONO = "tabular-nums";   // 30/11/2026 (Marcus): números na mesma fonte do resto, sem monoespaçada
import { e, useEffect, useState } from "@/shared/react";
import React from "react";

var BR = function(n){ return "R$ "+Number(n||0).toLocaleString("pt-BR",{minimumFractionDigits:2, maximumFractionDigits:2}); };
var BTN = "h-12 w-full rounded-2xl bg-[#C9A13B] text-[14px] font-bold txt-branco disabled:opacity-40";
var BT = "flex h-8 w-full min-w-0 items-center justify-center gap-2 rounded-lg text-center text-[13px] font-semibold disabled:bg-[#E5E7EB] disabled:text-[#9CA3AF]";

function ConfDevolucao(p){
  var es = useState(p.pre ? {est:"ok", msg:"", todas:p.pre, conds:[]} : {est:"carregando", msg:"", conds:[]}), carga = es[0], setCarga = es[1];
  var cf = useState(function(){ return Object.assign({}, p.inicial || {}, {confirmou:true}); }), conf = cf[0], setConf = cf[1];   // sem etapa de confirmar condicionais: já nasce confirmada
  var cd = useState(""), codigo = cd[0], setCodigo = cd[1];
  var cfm = useState(false), confirma = cfm[0], setConfirma = cfm[1], jaFim = React.useRef(false);   // confirmação de Concluir bipagem e trava de conclusão dupla
  var rz = useState(false), reinicia = rz[0], setReinicia = rz[1];   // confirmação de Reiniciar bipagem
  var nt = useState(0), tentativa = nt[0], setTentativa = nt[1];
  var fl = useState("todas"), fil = fl[0], setFil = fl[1];   // filtro: todas | vendidas (Não devolvidas) | devolvidas
  var fc = useState({}), fechados = fc[0], setFechados = fc[1];   // categorias recolhidas
  var listaRef = React.useRef(null);
  useEffect(function(){ if(listaRef.current) listaRef.current.scrollTop = 0; }, [fil]);   // trocar o filtro volta ao início da lista
  var cl = useState(1), colunas = cl[0], setColunas = cl[1];   // 1 ou 2 peças por linha: sempre abre com uma
  var dc = useState(""), descAberta = dc[0], setDescAberta = dc[1];   // peça da lista com a descrição aberta
  useEffect(function(){
    if(p.pre && !tentativa) return;   // já veio carregada pela calculadora: não consulta de novo
    var vivo = true; setCarga({est:"carregando", msg:"", conds:[]});
    chamar("GET", "/representante/condicionais?cod="+encodeURIComponent(p.cod)).then(function(r){
      if(!vivo) return;
      setCarga({est:"ok", msg:"", todas:r.condicionais || [], conds:[], daBase:r.daBase || null});   // daBase: a DevMaster não respondeu e as peças vieram da cópia (04/12/2026)
    }).catch(function(x){ if(vivo) setCarga({est:"erro", msg:(x && x.message) || "Não consegui buscar as peças na DevMaster.", conds:[]}); });
    return function(){ vivo = false; };
  }, [p.cod, tentativa]);   // eslint-disable-line react-hooks/exhaustive-deps
  // mesma peça em duas linhas vira um item só (unir). A seleção das condicionais vem do acerto (p.numeros): fonte única.
  var conds = React.useMemo(function(){ return (carga.todas||[]).filter(function(c){ return (p.numeros||[]).indexOf(c.numero)>=0; }).map(unir); }, [carga.todas, (p.numeros||[]).join(",")]), tot = totaisKit(conds);   // eslint-disable-line react-hooks/exhaustive-deps
  // 28/11/2026 (Marcus): a etiqueta traz o número de barras (00033139); a tela mostra sempre o código comercial (COL0088). Todas as condicionais dela entram no índice, não só as marcadas.
  React.useMemo(function(){ indexar(carga.todas); }, [carga.todas]);
  var nome = useNomes(), rep = useRepetida(), lerRef = React.useRef(null);
  var lido =function(c, i){ return Math.min(i.qtd, (conf.lidos||{})[c.numero+"|"+i.codigo]||0); };
  var voltaram = conds.reduce(function(t, c){ return t+itensDe(c).reduce(function(x, i){ return x+lido(c, i); }, 0); }, 0);
  // 28/11/2026 (Marcus, definição final): material sujeito a cobrança (MP, MU, maleta, bolsa, expositor, kit de apoio) é conferido pela BIPAGEM. Não bipado = não devolvido = cobrado inteiro, sem comissão e sem desconto.
  var cobrado = function(c, i){ return i.qtd-lido(c, i); };
  var vendidas = conds.reduce(function(t, c){ return t+itensDe(c).reduce(function(x, i){ return x+cobrado(c, i); }, 0); }, 0);
  var valorVendido = conds.reduce(function(t, c){ return t+itensDe(c).reduce(function(x, i){ return x+cobrado(c, i)*i.valor; }, 0); }, 0);
  // Materiais MP (Suporte, grupo 08) e MU (Material de uso geral, grupo 14) não geram comissão nem desconto: o que é cobrado entra inteiro e soma ao acerto. (Os valores só alimentam o acerto; não aparecem aqui.)
  var ehMat = function(i){ return ehMaterialCobrado(i.codigo); };
  var valorMat = conds.reduce(function(t, c){ return t+itensDe(c).reduce(function(x, i){ return x+(ehMat(i) ? cobrado(c, i)*i.valor : 0); }, 0); }, 0), valorSemi = valorVendido-valorMat;
  // confRef: o estado MAIS NOVO da conferência, atualizado na hora (antes de o React redesenhar). Leitura da câmera e toque logo depois de guardar ou reiniciar nunca usam o estado velho (04/12/2026, P0).
  var confRef = React.useRef(conf); confRef.current = conf;
  var guardar = function(novo){ novo = Object.assign({}, novo, {confirmou:true}); confRef.current = novo; setConf(novo); p.aoSalvar({lidos:novo.lidos||{}, erros:novo.erros||[], hist:novo.hist||[], maleta:!!novo.maleta, confirmou:true, ultimo:null}); };
  // REINICIAR BIPAGEM (04/12/2026, P0): zera a contagem local, o formulário do acerto (lidos, resumo da conclusão, venda e peças vendidas derivadas) e carimba o reinício,
  // para nenhum rascunho antigo (aparelho ou servidor) ressuscitar as peças bipadas. Não mexe em pagamentos, brindes, comissões nem condicionais escolhidas.
  var reiniciar = function(){ var novo = {lidos:{}, erros:[], hist:[], maleta:false, ultimo:null, confirmou:true};
    jaFim.current = false; setReinicia(false); setConfirma(false); setFil("todas"); setDescAberta(""); setCodigo(""); confRef.current = novo; setConf(novo);
    p.aoSalvar({lidos:{}, erros:[], hist:[], maleta:false, confirmou:true, ultimo:null, resumo:null, reinicio:Date.now()}); };
  // 14/12/2026 (Leonardo, "às vezes bipa 2x a mesma peça"): código que JÁ foi bipado (ainda com unidade sobrando, ou já na lista de fora) não conta sozinho:
  // abre "Essa peça já foi bipada" e só conta com "Bipar mesmo assim". forcar = veio do "+1 igual" ou do "Bipar mesmo assim".
  var ler = function(c0, forcar){
    if(!conds.length || (!forcar && rep.aberta())) return;   // pergunta aberta: a câmera não registra nada até ela responder
    var c1 = String(c0||"").trim().toUpperCase().replace(/\s+/g, ""), sei = conhecido(c1), cod = sei && sei.codigo ? sei.codigo : c1;
    var cf0 = confRef.current;
    if(!forcar && cod){
      var un0 = unidadesDe(conds, cf0, cod), jaFora = !un0.total && (cf0.erros||[]).some(function(x){ return x.codigo===cod || x.codigo===c1; });
      if((un0.lidas>0 && un0.lidas<un0.total) || jaFora){
        rep.pedir({codigo:cod, texto:jaFora ? "Ela já está na lista de peças fora destas condicionais. Se for outra peça igual, toque em Bipar mesmo assim." : "Já bipada "+un0.lidas+" de "+un0.total+". Se for outra peça igual, toque em Bipar mesmo assim.", aoSim:function(){ lerRef.current(c0, true); }});
        return;
      }
    }
    var antes = JSON.stringify((cf0.lidos)||{}), novo = bipar(conds, cf0, cod);
    if(JSON.stringify(novo.lidos||{})!==antes){   // contou uma peça nova: guarda a chave dela para o "Desfazer"
      var chave = Object.keys(novo.lidos).find(function(k){ return (novo.lidos[k]||0)!==((cf0.lidos||{})[k]||0); });
      novo = Object.assign({}, novo, {hist:(cf0.hist||[]).concat([chave])});
    }
    if(novo===cf0) return;
    if(novo.ultimo && novo.ultimo.tipo==="ok") bipeOk(); else bipeErro();   // bip de sucesso só quando a peça é reconhecida e registrada
    guardar(novo);
  };
  lerRef.current = ler;
  if(carga.est==="carregando") return null;   // sem banner: a calculadora já espera os dados antes de abrir esta tela
  if(carga.est!=="ok") return e("div",{className:"flex flex-col gap-2.5"},
    e("p",{className:"rounded-xl bg-[#FEE2E2] px-3 py-2 text-[13px] font-bold text-[#991B1B]"}, carga.msg),
    e("button",{onClick:function(){ setTentativa(tentativa+1); }, className:BTN},"Tentar de novo"),
    e("button",{onClick:p.aoVoltar, className:"h-10 rounded-xl bg-[#F3F4F6] text-[13px] font-semibold text-[#374151]"},"Voltar ao acerto"));
  if(!(p.numeros||[]).length) return e("div",{className:"flex flex-col gap-2.5"},
    e("p",{className:"border border-[#C9A13B]/60 bg-[#F8F3E8] px-3 py-2 text-center text-[13px] font-semibold text-[#5B4410]"}, "Selecione as condicionais na calculadora."),
    e("button",{onClick:p.aoVoltar, className:BTN},"Voltar ao acerto"));
  // 28/11/2026: o material cobrado vai para o acerto item a item (código, descrição, quantidade e valor), para a calculadora mostrar de onde vem a cobrança.
  var matItens = []; conds.forEach(function(c){ itensDe(c).forEach(function(i){ var q = cobrado(c, i); if(ehMat(i) && q>0) matItens.push({codigo:i.codigo, desc:descBonita(i.desc)||"", qtd:q, valor:i.valor, cond:c.numero}); }); });
  var vendaItens = []; conds.forEach(function(c){ itensDe(c).forEach(function(i){ var q = cobrado(c, i); if(ehMaterialVendido(i.codigo) && q>0) vendaItens.push({codigo:i.codigo, desc:descBonita(i.desc)||"", qtd:q, valor:i.valor, cond:c.numero}); }); });   // flanela não devolvida: já está em valorVendido (Vendas)
  var vendidasItens = []; conds.forEach(function(c){ itensDe(c).forEach(function(i){ var q = cobrado(c, i); if(!ehMat(i) && q>0) vendidasItens.push({codigo:i.codigo, qtd:q, valor:i.valor, cond:c.numero}); }); });   // 07/12/2026: peças VENDIDAS (não voltaram e não são material cobrado), para o resumo do acerto listar uma por linha; soma = valorVendido
  var concluir = function(){ if(jaFim.current) return; jaFim.current = true;   // uma conclusão só: toque duplo não grava duas vezes
    try{ p.aoSalvar({lidos:conf.lidos||{}, erros:(conf.erros||[]).map(function(x){ var c = conhecido(x.codigo); return c && c.codigo ? Object.assign({}, x, {codigo:c.codigo, barras:x.codigo}) : x; }), hist:conf.hist||[], maleta:!!conf.maleta, confirmou:true, ultimo:null, resumo:{voltaram:voltaram, saiu:tot.pecas, vendidas:vendidas, valorVendido:Math.round(valorSemi*100)/100, materiais:Math.round(valorMat*100)/100, materiaisItens:matItens, vendaItens:vendaItens, vendidasItens:vendidasItens, conds:conds.map(function(c){ return c.numero; }), em:Date.now()}}); p.aoVoltar(); }catch(x){ jaFim.current = false; setConfirma(false); } };
  var pares = function(a, n){ var m = n===1 ? 1 : 2, o = []; for(var k = 0; k<a.length; k += m) o.push(a.slice(k, k+m)); return o; };
  // UMA UNIDADE POR LINHA (03/12/2026, Marcus): tocar na linha muda só aquela unidade (devolvida ↔ não devolvida); a contagem continua em condicional|código.
  var alternar = function(i, ok, l, ch){ var cf1 = confRef.current, lid = Object.assign({}, cf1.lidos), h = (cf1.hist||[]).slice();
    if(ok){ var n = l-1; if(n>0) lid[ch] = n; else delete lid[ch]; var ix = h.lastIndexOf(ch); if(ix>=0) h.splice(ix, 1); }
    else if(l<i.qtd){ lid[ch] = l+1; h.push(ch); }
    guardar(Object.assign({}, cf1, {lidos:lid, hist:h, ultimo:null})); };
  // Lista unificada (só apresentação): cada categoria aparece uma vez; cada peça guarda a condicional de origem (chave numero|codigo).
  var cats = [], ixc = {};
  conds.forEach(function(c){ c.grupos.forEach(function(g){ if(!(g.cod in ixc)){ ixc[g.cod] = cats.length; cats.push({cod:g.cod, nome:g.nome, its:[]}); } g.itens.forEach(function(i){ cats[ixc[g.cod]].its.push({c:c, i:i}); }); }); });
  // Suporte (08) e Material de uso geral (14), códigos oficiais da DevMaster, vão para o fim; o resto mantém a ordem recebida
  cats = cats.map(function(g, k){ return {g:g, k:k+((g.cod==="08" || g.cod==="14") ? 1000 : 0)}; }).sort(function(a, b){ return a.k-b.k; }).map(function(x){ return x.g; });
  // uma linha por unidade: cada unidade do mesmo código é uma linha própria (03/12/2026)
  var vis = cats.map(function(g){ var linhas = []; g.its.forEach(function(x){ unidadesLinhas(x.i, lido(x.c, x.i)).forEach(function(u){ linhas.push({c:x.c, i:x.i, u:u.u, n:u.n, ok:u.ok}); }); });
    return {cod:g.cod, nome:g.nome, all:g.its, its:linhas.filter(function(x){ return fil==="devolvidas" ? x.ok : fil==="vendidas" ? !x.ok : true; })}; }).filter(function(g){ return g.its.length; });
  var ult = conf.ultimo;
  return e("div",{className:"flex h-full min-h-0 flex-col gap-1"},
    // TOPO FIXO: nome, contadores, câmera (125 px) e linha Código/Bipar/colunas
    e("div",{className:"flex shrink-0 flex-col gap-1"},
      e("div",{className:"flex flex-col border border-[#C9A13B]/60 bg-white"},
        e("p",{className:"flex min-h-8 items-center justify-center bg-[#F8F3E8] px-3 text-center text-[18px] font-semibold text-[#5B4410]"}, p.rev || ""),
        // 07/12/2026 (Marcus): mesmo desenho do cabeçalho da calculadora: 3 colunas iguais, nome em cima e número embaixo (antes ficava na mesma linha e cortava)
        e("div",{className:"grid grid-cols-3 gap-px border-t border-[#E4D3A3] bg-[#E4D3A3]"}, [["todas","Todas",tot.pecas],["vendidas","Não devolvidas",vendidas],["devolvidas","Devolvidas",voltaram]].map(function(o){ var on = fil===o[0];
          return e("button",{key:o[0], type:"button", "aria-pressed":on, onClick:function(){ setFil(o[0]); }, className:"flex min-w-0 flex-col items-center justify-center py-1 text-center "+(on ? "bg-[#C9A13B] text-[#1F1B0E]" : "bg-white text-[#374151]")}, e("span",{className:"text-[11px]"},o[1]), e("b",{className:"text-[13px] font-semibold "+(on ? "" : "text-[#111827]")}, String(o[2]))); })),
        // só para ver (30/11/2026, Marcus): venda prévia e acerto prévio enquanto bipa; vêm da mesma conta da calculadora
        (function(){ var d0 = null; try{ if(p.calcFin) d0 = p.calcFin(Math.round(valorSemi*100)/100, Math.round(valorMat*100)/100); }catch(x){} if(!d0) return null; var liq = d0.vendaEfetiva!=null ? d0.vendaEfetiva : valorSemi;   // venda líquida = bruta bipada + ajuste das trocas, pelo motor oficial
          // 03/12/2026 (maleta não bipada): a venda não tem o material, mas o acerto já cobra; agora a célula Materiais mostra a diferença na hora
          var cel = [["Venda prévia", liq, ""], ["Materiais", Math.round(valorMat*100)/100, ""], ["Acerto prévio", d0.totalAPagar||0, "text-[#8A6A12]"]];   // 07/12/2026: sempre 3 colunas iguais, como na calculadora
          return e("div",{className:"grid grid-cols-3 gap-px border-t border-[#E4D3A3] bg-[#E4D3A3]"}, cel.map(function(o){
            return e("div",{key:o[0], className:"flex min-w-0 flex-col items-center justify-center bg-white py-1 text-center"}, e("span",{className:"text-[11px] text-[#374151]"},o[0]), e("b",{className:"whitespace-nowrap text-[13px] font-semibold "+(o[2] || "text-[#111827]")}, BR(o[1]))); })); })()),
      carga.daBase && e("p",{className:"border border-[#F59E0B]/60 bg-[#FEF3C7] px-3 py-1 text-center text-[13px] font-semibold text-[#92400E]"}, "A DevMaster não respondeu: peças da cópia das "+new Date(carga.daBase).toTimeString().slice(0,5)+"."),
      e(CameraBipagem,{aoLer:ler, onde:"devolucao"}),
      e(ModalRepetida,{r:rep}),
      e("form",{onSubmit:function(ev){ ev.preventDefault(); if(codigo.trim()){ marcarDigitado("devolucao"); ler(codigo); } setCodigo(""); setTimeout(function(){ var el = document.getElementById("conf-dev-codigo"); if(el) el.focus(); }, 0); }, className:"grid gap-[6px]", style:{gridTemplateColumns:"minmax(0, 3fr) repeat(2, minmax(0, 1fr))"}},
        e("input",{id:"conf-dev-codigo", enterKeyHint:"go", autoComplete:"off", inputMode:"text", value:codigo, onChange:function(ev){ setCodigo(ev.target.value); }, placeholder:"Código da peça", autoCapitalize:"characters", className:"h-8 w-full min-w-0 rounded-lg bg-white px-3 text-left text-[13px] text-[#111827] outline-none border border-[#C9A13B]/70"}),
        e("button",{type:"submit", className:BT+" bg-[#C9A13B] text-[#1F1B0E]"},"Bipar"),
        e("button",{type:"button", onClick:function(){ setColunas(colunas===1 ? 2 : 1); }, className:BT+" border border-[#C9A13B] bg-white text-[#3B2F0B]"}, colunas===1 ? "2 colunas" : "1 coluna")),
      (function(u){ if(!u) return null;
        // código com 2 ou mais unidades (na mesma condicional ou em condicionais diferentes): mostra "1 de 2" e o botão da outra unidade (28/11/2026)
        var un = unidadesDe(conds, conf, u.codigo);
        if(u.tipo==="ok"){ var au = avisoUnidades(un, descBonita(u.desc) || "Sem descrição", function(){ ler(u.codigo, true); }); return e(AvisoBip,{aviso:{tipo:"ok", codigo:u.codigo, valor:u.valor, texto:au.texto, acao:au.acao}}); }
        if(u.tipo==="repetida") return e(AvisoBip,{aviso:{tipo:"repetida", codigo:u.codigo, texto:un.total>1 ? "As "+un.total+" unidades já foram bipadas" : "Peça já bipada"}});
        var n = nome(u.codigo);
        return e(AvisoBip,{aviso: n.achou===null ? {tipo:"buscando", codigo:u.codigo, texto:"Identificando a peça"} : n.achou ? {tipo:"fora", codigo:n.codigo, texto:"Peça fora destas condicionais"} : {tipo:"nao", codigo:u.codigo, texto:"Código não localizado no cadastro"}}); })(ult)),
    // LISTA: rola sozinha entre o topo e o rodapé
    e("div",{ref:listaRef, className:"flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto border border-[#C9A13B]/60 p-1", style:{overscrollBehavior:"contain"}},
      vis.map(function(g){ var gf = g.all.reduce(function(t, x){ return t+lido(x.c, x.i); }, 0), gt = g.all.reduce(function(t, x){ return t+x.i.qtd; }, 0), fech = !!fechados[g.cod];
        return e("div",{key:g.cod, className:"flex shrink-0 flex-col border border-[#C9A13B]/50 bg-white"},
          e("button",{type:"button", "aria-expanded":!fech, onClick:function(){ setFechados(function(o){ var n = Object.assign({}, o); if(n[g.cod]) delete n[g.cod]; else n[g.cod] = true; return n; }); }, className:"flex h-8 w-full items-center justify-between bg-[#F3EAD3] px-3 text-[13px] font-semibold text-[#8A6A12]"}, e("span",null,g.nome), e("span",{className:gf===gt ? "text-[#15803D]" : ""}, gf+"/"+gt)),
          !fech && pares(g.its, colunas).map(function(par, pi){ var aberto = par.filter(function(x){ return descAberta===x.c.numero+"|"+x.i.codigo+"|"+x.u; })[0];
            return e("div",{key:"p"+pi, className:"flex flex-col border-t border-[#E8DCC0]"},
              e("div",{className:"grid divide-[#E8DCC0] "+(colunas===2 ? "grid-cols-1 min-[360px]:grid-cols-2 min-[360px]:divide-x" : "grid-cols-1")}, par.map(function(x){ var c = x.c, i = x.i, l = lido(c, i), ok = x.ok, ch = c.numero+"|"+i.codigo, chu = ch+"|"+x.u, sel = descAberta===chu;
                return e("div",{key:chu, role:"button", tabIndex:0, "aria-expanded":sel, onClick:function(){ setDescAberta(function(a){ return a===chu ? "" : chu; }); }, className:"flex h-10 min-w-0 cursor-pointer touch-manipulation select-none items-center gap-2 px-3 text-left outline-none "+(sel ? "relative z-10 ring-2 ring-inset ring-[#C9A13B] "+(ok ? "bg-[#E5E7EB]" : "bg-[#F8F4EA]") : ok ? "bg-[#E5E7EB]" : "bg-white")},
                  e("button",{type:"button", "aria-pressed":!ok, "aria-label":ok ? "Marcar peça como não devolvida" : "Marcar peça como devolvida", onClick:function(ev){ ev.stopPropagation(); marcarDigitado("devolucao", "toque_lista"); alternar(i, ok, l, ch); }, className:"-m-2 grid size-8 shrink-0 place-items-center outline-none"}, e("span",{className:"grid size-4 place-items-center rounded-full text-[11px] font-bold "+(ok ? "bg-[#9CA3AF]" : "bg-[#16A34A] text-white")}, ok ? "" : "✓")),
                  e("span",{className:"flex min-w-0 items-center gap-1.5 text-[13px] "+(ok ? "text-[#6B7280]" : "text-[#111827]")}, i.codigo+(i.qtd>1 ? "  "+rotuloUnidade(x) : "")),
                  e("span",{className:"ml-auto whitespace-nowrap text-[13px] "+(ok ? "text-[#6B7280]" : "text-[#111827]")}, BR(i.valor))); })),
              aberto && (function(x){ var i = x.i;
                return e("div",{className:"flex flex-col gap-1 border-t border-[#C9A13B]/60 bg-[#F8F4EA] px-3 py-2"},
                  e("div",{className:"flex items-center justify-between gap-2 text-[13px] font-semibold text-[#8A6A12]"}, e("span",null, i.codigo), e("span",null, BR(i.valor))),
                  e("span",{className:"text-[13px] leading-snug text-[#374151]"}, descBonita(i.desc) || "Sem descrição")); })(aberto)); })); }),
      (conf.erros||[]).length>0 && e("div",{className:"flex shrink-0 flex-col gap-1 border border-[#DC2626]/50 bg-[#FEF2F2] px-3 py-1.5"},
        e("b",{className:"text-[13px] font-semibold text-[#991B1B]"},"Peças fora destas condicionais ("+conf.erros.length+")"), e("span",{className:MONO+" text-[13px] text-[#991B1B]"}, conf.erros.map(function(x){ return nome(x.codigo).codigo; }).join(", ")))),
    // RODAPÉ FIXO: Concluir bipagem (a lista termina acima dele, sem sobrepor)
    e("div",{className:"flex shrink-0 flex-col gap-1 border-t border-[#C9A13B]/60 bg-[#F0F1F3] pt-1"},
      confirma && e("div",{className:"flex flex-col gap-1.5 border border-[#C9A13B] bg-[#FBF7EC] px-3 py-2 text-[13px] text-[#3B2F0B]", role:"alertdialog"},
        e("b",{className:"font-semibold"}, "Confira as peças antes de concluir."),
        e("div",{className:"flex items-center justify-between gap-2"}, e("span",null, "Devolvidas"), e("b",{className:"font-semibold text-[#8A6A12]"}, String(voltaram))),
        e("div",{className:"flex items-center justify-between gap-2"}, e("span",null, "Não devolvidas"), e("b",{className:"font-semibold text-[#8A6A12]"}, String(vendidas))),
        // 03/12/2026 (maleta não bipada): material não bipado é cobrado inteiro (regra de 28/11/2026). Mostra qual é e o valor, para ela bipar se a maleta voltou.
        matItens.length>0 && e("div",{className:"flex flex-col gap-0.5 border border-[#DC2626]/50 bg-[#FEF2F2] px-2 py-1.5 text-[#991B1B]"},
          e("b",{className:"font-semibold"}, "Material não bipado: cobrado inteiro no acerto"),
          matItens.map(function(m){ return e("div",{key:m.cond+"|"+m.codigo, className:"flex items-center justify-between gap-2"}, e("span",{className:"min-w-0 break-words"}, m.codigo+(m.desc ? " · "+m.desc : "")+(m.qtd>1 ? " ("+m.qtd+")" : "")), e("b",{className:"whitespace-nowrap font-semibold"}, BR(m.valor*m.qtd))); }),
          e("span",null, "Se a maleta ou o material voltou, bipe antes de concluir.")),
        e("div",{className:"grid grid-cols-2 gap-[6px]"},
          e("button",{type:"button", onClick:function(){ setConfirma(false); setFil("todas"); }, className:"h-10 rounded-lg border border-[#C9A13B] bg-white text-[13px] font-semibold"}, "Voltar à bipagem"),
          e("button",{type:"button", onClick:concluir, className:"h-10 rounded-lg bg-[#C9A13B] text-[13px] font-semibold text-[#1F1B0E]"}, "Confirmar e concluir"))),
      // 04/12/2026 (Marcus, pedido urgente): "Reiniciar bipagem" zera as peças lidas e as de fora para recomeçar do zero; pede confirmação antes
      !confirma && reinicia && e("div",{className:"flex flex-col gap-1.5 border border-[#DC2626]/60 bg-[#FEF2F2] px-3 py-2 text-[13px] text-[#991B1B]", role:"alertdialog"},
        e("b",{className:"font-semibold"}, "Apagar todas as peças bipadas e começar de novo?"),
        e("div",{className:"grid grid-cols-2 gap-[6px]"},
          e("button",{type:"button", onClick:function(){ setReinicia(false); }, className:"h-10 rounded-lg border border-[#C9A13B] bg-white text-[13px] font-semibold text-[#3B2F0B]"}, "Não"),
          e("button",{type:"button", onClick:reiniciar, className:"h-10 rounded-lg bg-[#DC2626] text-[13px] font-semibold text-white"}, "Sim, reiniciar"))),
      !confirma && !reinicia && e("div",{className:"grid grid-cols-2 gap-[6px]"},
        e("button",{type:"button", onClick:function(){ setReinicia(true); }, className:BT+" border border-[#DC2626] bg-white text-[#991B1B]"}, "Reiniciar bipagem"),
        e("button",{type:"button", onClick:function(){ setConfirma(true); }, className:BT+" border border-[#C9A13B] bg-[#F3E9D0] text-[#3B2F0B]"}, "Concluir bipagem"))));
}

export { ConfDevolucao };

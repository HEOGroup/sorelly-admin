// Sorelly Admin · montagem — pages/CadastroPessoas.js
// Financeiro › Cadastro › Pessoas e empresas (CENTRAL DE CADASTROS, 10/12/2026; interface 2.0 em 15/12/2026, Marcus).
// Listagem enxuta em oito blocos; o clique na linha abre a ficha numa janela central com duas abas, Cadastro e Histórico (components/ficha-cadastro.js). A lista não desmonta: rolagem, filtros, ordem e blocos ficam como estavam.
// As fontes oficiais continuam nos módulos de hoje. Leitura em domain/cadastro-fontes.js, junção em domain/cadastro-central.js, o que aparece em domain/cadastro-ficha.js.
// EDIÇÃO DA CHAVE PIX pela operação do cadastro dono do dado (func_set, chave_set, prest_set, cb_set, forn_set): a Central não guarda chave própria.
// Aparência do "Resumo de pagamentos" (pages/pf/Lancamentos.js): fundo #0f1729, faixa de grupo #1F3358 de 24 px, linha ao passar #1e2d4c.
import { Pagina } from "@/apps/montagem/components/padrao";
import { BlocoPainel } from "@/apps/montagem/components/bloco-painel";
import { PAGINA_CHEIA, CLS_FINA_ESPACO, BarraTabela, CelulaBarra, CampoMini, BuscaMini, AvisoMini, refCheia } from "@/apps/montagem/components/planilha-cheia";
import { TabelaPlanilha } from "@/apps/montagem/components/tabela-planilha";
import { MenuMulti } from "@/apps/montagem/components/padrao-fin";
import { BOTAO_MINI, FichaCadastro, JanelaCentral } from "@/apps/montagem/components/ficha-cadastro";
import { JanelaVincularBeneficiario, donosDasFichas } from "@/apps/montagem/components/beneficiario-vincular";
import { beneficiariosPendentes, donoSugerido, mostrarDoc } from "@/apps/montagem/domain/beneficiarios-pix-cadastro";
import { BKC } from "@/apps/montagem/lib/format";
import { montarCentral, filtrarFichas, formatarDoc } from "@/apps/montagem/domain/cadastro-central";
import { indiceDoEstado, projetarFicha } from "@/apps/montagem/domain/cadastro-ficha";
import { fontesDoEstado, CATEGORIAS } from "@/apps/montagem/domain/cadastro-fontes";
import { temAutorizacao } from "@/apps/montagem/domain/autorizacoes";
import { DIRETORIA, nomeDe } from "@/apps/montagem/domain/equipe";
import { pessoaCasa } from "@/apps/montagem/domain/producao";
import { NUMERARIO_PRODUCAO } from "@/apps/montagem/lib/numerarios";
import { estadoModulo, ouvirModulos, recarregarModulos } from "@/apps/montagem/lib/sync-modulos";
import { abasDaConta, apiAtiva, chamar, ehAdmin, repCodDaConta } from "@/apps/montagem/lib/api";
import { use } from "@/apps/montagem/state/context";
import { e, useCallback, useEffect, useMemo, useRef, useState } from "@/shared/react";

// "Produção Casa" (domain/cadastro-fontes.js) junta produção interna e externa; quem tem RH vira Funcionários antes (menor ordem), então só a externa sobra aqui (15/12/2026, Rodada 5).
var ROTULO_CATEGORIA = {"Produção Casa":"Produção externa"};
var rotuloCategoria = function(c){ return ROTULO_CATEGORIA[c] || c; };
// ORDEM DOS BLOCOS (Marcus, 15/12/2026, Rodada 5): cada ficha entra só no bloco da categoria PRINCIPAL; os outros papéis continuam na ficha, na busca e no filtro de categoria.
var ORDEM_BLOCOS = ["Empresas do grupo", "Sócios e familiares", "Funcionários", "Representantes", "Fornecedores", "Prestadores de serviço", "Produção Casa", "Prestadores familiares"];
var nomeBloco = function(v){ return rotuloCategoria(String(v).slice(String(v).indexOf("|")+1)); };

var linhaDe = function(l){
  var f = l.f;
  return {id:f.id, l:l, catBloco:Math.max(0, ORDEM_BLOCOS.indexOf(f.categorias[0]))+"|"+f.categorias[0], nome:f.nomeCompleto, doc:f.doc ? formatarDoc(f.doc) : f.docRestrito ? "Restrito" : "—", categoria:rotuloCategoria(f.categorias[0])+(f.categorias.length>1 ? " · mais "+(f.categorias.length-1) : ""),
    vinculo:l.txVinculos, banco:l.txBanco, contas:l.txContas, chave:l.txChaves, numerario:l.txNumerario, situacao:l.situacao+(l.conferir ? " · conferir" : ""), pendencias:l.txPendencias};
};
var ESQ = function(){ return "!text-left"; };
var COLUNAS = [
  {k:"nome", t:"Nome", fixaSempre:true, cor:ESQ, render:function(v){ return e("button",{type:"button", title:v, className:"cursor-pointer whitespace-nowrap font-semibold"}, v); }},   // botão para abrir também pelo teclado; o clique sobe para a linha
  {k:"doc", t:"CPF/CNPJ"}, {k:"categoria", t:"Categoria", cor:ESQ}, {k:"vinculo", t:"Vínculos", cor:ESQ}, {k:"banco", t:"Banco"}, {k:"contas", t:"Contas"},
  {k:"chave", t:"Chaves Pix", cor:function(l){ return l.chave==="Pendente" ? "text-warning" : ""; }}, {k:"numerario", t:"Numerário"},
  {k:"situacao", t:"Situação", render:function(v, l){ return l.l.conferir ? e("span",null, l.l.situacao, e("span",{className:"text-warning"}, " · conferir")) : v; }},
  {k:"pendencias", t:"Pendências", cor:function(l){ return "!text-left"+(l.pendencias==="—" ? "" : " text-warning"); }}];
var PADRAO = ["doc", "vinculo", "banco", "chave", "numerario", "situacao"];   // Categoria, Contas e Pendências começam escondidas
// as colunas escolhidas são preferência da tela: ficam no navegador, por usuário, nunca no cadastro (autorizado pelo Marcus em 17/12/2026; exceção só desta linha em scripts/padrao-regras.mjs)
var chavePref = function(u){ return "sorelly_cadastro_pessoas_colunas_"+u; };
var lerPref = function(u){ try{ var l = JSON.parse(localStorage.getItem(chavePref(u)) || "null"); return Array.isArray(l) ? l.filter(function(k){ return COLUNAS.some(function(c){ return c.k===k; }); }) : PADRAO; }catch(x){ return PADRAO; } };

var CLS_GRUPO = "!h-[24px] !bg-[#1F3358] !text-[10px] !font-bold !text-white";   // a mesma faixa dos blocos do Resumo de pagamentos
var CLS_LISTA = CLS_FINA_ESPACO+" [&_.overflow-x-auto]:!bg-[#0f1729] [&_tbody_tr>td]:!bg-transparent [&_tbody_tr:hover]:!bg-[#1e2d4c] [&_tbody_tr]:!cursor-pointer [&_tbody_tr>td]:!cursor-pointer [&_tbody_tr>td[colspan]]:!h-[24px] [&_tbody_tr>td[colspan]]:!bg-[#1F3358] [&_th:first-child]:!w-[26%] [&_th:first-child_button]:!justify-start [&_th_button[title*=Categoria]]:!justify-start [&_th_button[title*=nculos]]:!justify-start [&_th_button[title*=ncias]]:!justify-start [&_tbody_td_button]:!justify-start [&_tbody_td_button]:!bg-transparent [&_tbody_td_button]:!text-inherit [&_tfoot_td:first-child]:!text-left";

// ── EDIÇÃO DA CHAVE (11/12/2026): cada alvo diz qual cadastro é o dono da chave; a gravação usa a operação que esse cadastro já tem. Os consumidores (Direcionar, Chaves Pix, Produção, Família) leem o mesmo dado.
export function acoesDaChave(alvo, tipo, valor, eu){
  var pt = {chave:valor, chaveTipo:tipo, chaveEm:Date.now(), chavePor:eu};
  if(alvo.op==="func_set") return [{type:"CP", op:"func_set", nome:alvo.nome, colabId:alvo.colabId || undefined, por:eu, patch:pt}];
  if(alvo.op==="chave_set") return [{type:"CP", op:"chave_set", id:alvo.id, por:eu, base:alvo.base || {}, patch:pt}];
  if(alvo.op==="prest_set") return [{type:"FF", op:"prest_set", id:alvo.id, por:eu, patch:{chavePix:valor, chavePixTipo:tipo}}];
  if(alvo.op==="cb_set") return [{type:"FF", op:"cb_set", id:alvo.id, por:eu, patch:{chavePix:valor, chavePixTipo:tipo}}];
  if(alvo.op==="forn_set") return [{type:"PF", op:"forn_set", id:alvo.id, por:eu, patch:{chavePix:valor}}];
  if(alvo.op==="externo"){   // produtora externa (sem ficha no RH): a chave fica numa ficha de Chaves Pix › Prestadores de serviço, apontada pelo destino e pela Produção
    var ref = alvo.chaveRef || "prest|"+alvo.nome;
    return [{type:"CP", op:"chave_set", id:ref, por:eu, base:{grupo:"prest", nome:alvo.nome, banco:"", servico:"Produção de peças (externa)"}, patch:pt}]
      .concat(alvo.destinoId ? [{type:"CP", op:"destino_set", id:alvo.destinoId, por:eu, patch:{chaveRef:ref}}] : [], [{type:"PR", op:"casa_pessoa_set", id:alvo.casaId, por:eu, chaveRef:ref}]);
  }
  return [];
}

var LEITURAS = null;   // leituras de comprovante já feitas (GET /comprovantes/leitura?todas=1, sem custo): só para a visão Beneficiários pendentes
var OPS_VISAO = [["cadastros", "Cadastros"], ["pendentes", "Beneficiários pendentes"]];
var diaBr = function(t){ var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(t || "")); return m ? m[3]+"/"+m[2]+"/"+m[1] : ""; };
var CATALOGO = null;   // cópia dos numerários já guardada no servidor (leitura pura, ?copia=1)
var OPS_SITUACAO = [["ativo", "Ativos"], ["inativo", "Inativos"], ["naoinformada", "Não informados"], ["", "Todas"]];
var OPS_PENDENCIA = [["", "Todas"], ["com", "Com pendência"], ["chave", "Chave Pix pendente"], ["dados", "Dado ausente"], ["conferir", "Conferir"], ["sem", "Sem pendência"]];
var passaPendencia = function(l, q){ return !q || (q==="com" ? l.pendencias.length>0 : q==="sem" ? !l.pendencias.length : q==="conferir" ? l.conferir : q==="chave" ? l.pendencias.some(function(x){ return /sem chave Pix|Chave Pix pendente/.test(x.texto); }) : l.pendencias.some(function(x){ return x.grupo===q; })); };
var NOMES_FONTE = {cp:"Chaves Pix e destinos", pf:"Negociações", px:"Chaves das contas", sc:"Contas bancárias", rh:"RH", pr:"Produção", ff:"Financeiro familiar"};
var veAba = function(aba){ var l = abasDaConta(); return !apiAtiva() || ehAdmin() || !l || l.indexOf(aba)>=0 || l.indexOf("set_financeiro")>=0; };   // valor e atalho só para quem abre a tela dona

export function AbaCadastroPessoas(){
  var cx = use(), s = cx.state;
  var viewFam = temAutorizacao("financeiro_familia", s.usuario), verCpf = s.usuario===29 || DIRETORIA.some(function(x){ return x.id===s.usuario; });   // a mesma regra de CPF da tela de Funcionários
  var sb = useState(""), busca = sb[0], sc = useState(""), cat = sc[0], ss = useState("ativo"), sit = ss[0], spd = useState(""), pend = spd[0], st = useState(0), tick = st[0], setTick = st[1], sn = useState(CATALOGO), catalogo = sn[0], setCatalogo = sn[1];
  var sv = useState(0), versaoPref = sv[0], visiveis = useMemo(function(){ return lerPref(s.usuario); }, [s.usuario, versaoPref]);   // eslint-disable-line react-hooks/exhaustive-deps
  var guardar = function(l){ try{ if(l) localStorage.setItem(chavePref(s.usuario), JSON.stringify(l)); else localStorage.removeItem(chavePref(s.usuario)); }catch(x){} sv[1](versaoPref+1); };   // performance-ok: só a preferência de colunas da tela, por usuário (aprovado pelo Marcus em 17/12/2026); nenhum dado da empresa
  var sf = useState({}), fechados = sf[0], setFechados = sf[1];   // blocos recolhidos; abertos por padrão
  var sab = useState(""), abertaId = sab[0], abrir = sab[1], sjn = useState(false), janelaNova = sjn[0];
  var servidor = apiAtiva(), eu = nomeDe(s.usuario), podeEditar = verCpf, sx = useState(""), nomeExt = sx[0], sxm = useState(""), msgExt = sxm[0];   // edita quem já vê o CPF (diretoria e financeiro)
  // PRODUTORA EXTERNA NOVA (11/12/2026): pessoa da produção em casa SEM ficha no RH. Nasce na Produção (pr.pessoasCasa) com o destino no Direcionar; a chave entra depois, pela ficha.
  var novaExterna = function(){
    var nm = nomeExt.trim(); if(!nm) return;
    if(pessoaCasa(s.pr, nm)){ sxm[1]("Já existe na produção em casa."); return; }
    var base = Date.now().toString(36), casaId = "pc"+base, destinoId = "d"+base+"x";
    cx.dispatch({type:"CP", op:"destino_add", id:destinoId, nome:nm, tipo:"PRESTADOR", por:eu, numerario:NUMERARIO_PRODUCAO.cod, numerarioNome:NUMERARIO_PRODUCAO.nome, ligacao:{casaId:casaId}});
    cx.dispatch({type:"PR", op:"casa_pessoa_set", id:casaId, nome:nm, tipo:"externo", destinoId:destinoId, por:eu});
    sx[1](""); sxm[1]("Cadastrada: "+nm+". Chave Pix pendente.");
  };
  // BENEFICIÁRIOS PIX (20/12/2026): toda a equipe do Financeiro cadastra e altera (o servidor confere: src/server/trava-beneficiarios.js). O módulo cp só chega para o Financeiro e a Diretoria.
  var svs = useState("cadastros"), visao = svs[0], slt = useState(LEITURAS), leituras = slt[0], setLeituras = slt[1], slf = useState(false), leitFalhou = slf[0], svi = useState(null), vincular = svi[0];
  var podeBenef = !repCodDaConta() && (!servidor || ehAdmin() || !!estadoModulo("cp").em);
  useEffect(function(){
    if(visao!=="pendentes" || leituras || !servidor) return undefined;
    var vivo = true; slf[1](false);
    chamar("GET", "/comprovantes/leitura?todas=1").then(function(r){ LEITURAS = (r && r.leituras) || {}; if(vivo) setLeituras(LEITURAS); }).catch(function(){ if(vivo) slf[1](true); });
    return function(){ vivo = false; };
  }, [visao, leituras, servidor, setLeituras]);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(function(){ return ouvirModulos(function(){ setTick(function(n){ return n+1; }); }); }, [setTick]);
  useEffect(function(){
    if(CATALOGO || !servidor) return undefined;
    var vivo = true;
    chamar("GET", "/numerarios?copia=1").then(function(j){ CATALOGO = j && j.linhas && j.linhas.length ? j.linhas : null; if(vivo) setCatalogo(CATALOGO); }).catch(function(){});   // sem a cópia, vale o nome guardado no destino
    return function(){ vivo = false; };
  }, [servidor, setCatalogo]);

  var precisa = ["cp", "pf", "px", "sc", "rh", "pr"].concat(viewFam ? ["ff"] : []);
  var estados = precisa.map(function(m){ return {m:m, x:estadoModulo(m)}; });
  var falhou = estados.filter(function(y){ return y.x.falhou; }), lendo = estados.filter(function(y){ return !y.x.pronto && !y.x.falhou; });
  // `em` = o módulo veio do banco para esta pessoa. Sem ele, a fonte fica de fora (o conteúdo do navegador seria o padrão, não dado real).
  var temMod = {}; precisa.forEach(function(m){ temMod[m] = !servidor || !!estadoModulo(m).em; });
  var semFonte = !lendo.length && !falhou.length ? precisa.filter(function(m){ return !temMod[m]; }) : [];
  var pronto = !lendo.length;

  var fichas = useMemo(function(){
    if(!pronto) return [];
    var f = fontesDoEstado(s, {viewFam:viewFam, verCpf:verCpf, catalogo:catalogo, tem:function(m){ return !!temMod[m]; }});
    return montarCentral(f.registros, f.ligacoes);
  }, [pronto, s.cp, s.pf, s.px, s.saldosContas, s.ff, s.rh, s.pr, s.cnpjs, catalogo, viewFam, verCpf, precisa.map(function(m){ return temMod[m] ? 1 : 0; }).join("")]);   // eslint-disable-line react-hooks/exhaustive-deps
  var ix = useMemo(function(){ return indiceDoEstado(s); }, [s.cp, s.pf, s.px, s.saldosContas, s.ff, s.rh, s.pr]);   // eslint-disable-line react-hooks/exhaustive-deps
  var projetadas = useMemo(function(){ var m = {}; fichas.forEach(function(f){ m[f.id] = projetarFicha(f, ix); }); return m; }, [fichas, ix]);
  var linhas = useMemo(function(){
    return filtrarFichas(fichas, {busca:busca, categoria:cat, situacao:sit}).map(function(f){ return projetadas[f.id]; }).filter(function(l){ return passaPendencia(l, pend); }).map(linhaDe).sort(function(a, b){ return a.nome.localeCompare(b.nome, "pt-BR"); });
  }, [fichas, projetadas, busca, cat, sit, pend]);
  var cols = useMemo(function(){ return COLUNAS.filter(function(c){ return c.fixaSempre || visiveis.indexOf(c.k)>=0; }); }, [visiveis]);
  var rodape = function(ls){ return cols.map(function(c, j){ return j===0 ? ls.length+(ls.length===1 ? " cadastro" : " cadastros") : ""; }); };
  var escolhiveis = COLUNAS.filter(function(c){ return !c.fixaSempre; });
  // mede a altura uma vez por caixa: abrir a ficha não mexe na rolagem da lista
  var refLista = useRef(null), caixa = useCallback(function(el){ if(!el){ refLista.current = null; return; } if(refLista.current!==el){ refLista.current = el; refCheia({"Situação":"Ativo ou inativo conforme a origem. Conferir = possível duplicidade, divergência ou vínculo incompleto"})(el); } }, []);
  var aberta = abertaId ? projetadas[abertaId] : null;
  // ── Beneficiários pendentes: quem recebeu Pix (leitura do comprovante) sem vínculo reconhecido. Uma linha por beneficiário; vincular resolve todos os pagamentos dele.
  var donos = useMemo(function(){ return visao==="pendentes" ? donosDasFichas(fichas) : []; }, [visao, fichas]);
  var pendentes = useMemo(function(){
    if(visao!=="pendentes" || !pronto) return [];
    return beneficiariosPendentes(s.lancFin, leituras || {}, s.cp).map(function(g){ var d = donoSugerido(donos, g.destino, g.donoSugerido), dg = String(g.doc || "");
      return {id:g.id, g:g, dono:d, nome:g.nome, doc:!dg ? "—" : dg.length===11 ? (verCpf ? mostrarDoc(dg) : "•••."+dg.slice(3, 6)+"."+dg.slice(6, 9)+"-••") : dg.length===14 ? mostrarDoc(dg) : "•••"+dg+"••• (mascarado)", banco:g.bancos.join(" · ") || "—", qtd:g.qtd, total:g.total, periodo:g.de===g.ate ? diaBr(g.de) || "—" : diaBr(g.de)+" a "+diaBr(g.ate),
        destino:(g.destino || "—")+(g.destinos.length>1 ? " e mais "+(g.destinos.length-1)+(g.destinos.length===2 ? " destino" : " destinos") : ""), sugerido:d ? d.nome : "Sem sugestão", obs:g.motivo || "Sem vínculo"}; });
  }, [visao, pronto, s.lancFin, leituras, s.cp, donos, verCpf]);
  var colsPend = useMemo(function(){ return [{k:"nome", t:"Beneficiário", cor:ESQ}, {k:"doc", t:"CPF/CNPJ"}, {k:"qtd", t:"Pagamentos"}, {k:"total", t:"Total", fmt:BKC}, {k:"periodo", t:"Período"}, {k:"destino", t:"Destino no Admin", cor:ESQ},
    {k:"sugerido", t:"Cadastro sugerido", cor:function(l){ return "!text-left"+(l.dono ? "" : " text-warning"); }},
    {k:"acao", t:"Ação", semFiltro:true, render:function(v, l){ return podeBenef ? e("button",{type:"button", className:BOTAO_MINI, title:"Vincular "+l.nome+" a um cadastro"}, "Vincular") : "—"; }},
    {k:"banco", t:"Banco", cor:ESQ}, {k:"obs", t:"Situação", cor:function(){ return "!text-left text-warning"; }}]; }, [podeBenef]);   // banco e situação por último: são os textos longos, e a decisão (cadastro sugerido e Vincular) fica à vista sem rolar
  var rodapePend = function(ls){ return colsPend.map(function(c){ return c.k==="nome" ? ls.length+(ls.length===1 ? " beneficiário" : " beneficiários") : c.k==="qtd" ? ls.reduce(function(t, l){ return t+l.qtd; }, 0) : c.k==="total" ? BKC(ls.reduce(function(t, l){ return t+l.total; }, 0)) : ""; }); };
  var abrirVinculo = function(l){ if(!podeBenef) return; svi[1]({sugestao:{nome:l.g.nome, doc:l.g.doc, banco:l.g.banco, data:""}, dono:l.dono, exemplos:l.g.exemplos}); };

  return e(Pagina,{className:PAGINA_CHEIA, "data-tick":tick},
    e(BlocoPainel,{titulo:"Pessoas e empresas", compacto:true},
      visao==="pendentes" ? e(BarraTabela,null, e(CelulaBarra,{rotulo:"Visão"}, e(CampoMini,{valor:visao, aoMudar:svs[1], rotulo:"Visão", ops:OPS_VISAO}))) : e(BarraTabela,null,
        e(CelulaBarra,{rotulo:"Visão"}, e(CampoMini,{valor:visao, aoMudar:svs[1], rotulo:"Visão", ops:OPS_VISAO})),
        e(CelulaBarra,{rotulo:"Buscar"}, e(BuscaMini,{valor:busca, aoMudar:sb[1], adiar:250, ph:"Nome, CPF/CNPJ, banco, chave", rotulo:"Buscar nos cadastros"})),
        e(CelulaBarra,{rotulo:"Categoria"}, e(CampoMini,{valor:cat, aoMudar:sc[1], rotulo:"Categoria", ops:[["", "Todas"]].concat(CATEGORIAS.filter(function(c){ return c!=="Sem categoria"; }).map(function(c){ return [c, rotuloCategoria(c)]; }))})),
        e(CelulaBarra,{rotulo:"Situação"}, e(CampoMini,{valor:sit, aoMudar:ss[1], rotulo:"Situação", ops:OPS_SITUACAO})),
        e(CelulaBarra,{rotulo:"Pendências"}, e(CampoMini,{valor:pend, aoMudar:spd[1], rotulo:"Pendências", ops:OPS_PENDENCIA})),
        e(CelulaBarra,{rotulo:"Colunas"}, e(MenuMulti,{cls:"w-24 [&>button]:h-[18px] [&>button]:px-1", rodape:{rotulo:"Voltar ao padrão", onClick:function(){ guardar(null); }}, opcoes:escolhiveis.map(function(c){ return [c.k, c.t]; }),
          valor:visiveis, onChange:guardar, rotFn:function(l){ return (l.length+1)+" colunas"; }})),
        podeEditar && temMod.pr && temMod.cp ? e(CelulaBarra,{rotulo:"Cadastrar"}, e("button",{type:"button", className:BOTAO_MINI, onClick:function(){ sx[1](""); sxm[1](""); sjn[1](true); }}, "Nova produtora externa")) : null),
      falhou.length ? e("div",{className:"flex items-center justify-center gap-2 py-1 text-center text-[11px] text-warning"}, "Não consegui ler: "+falhou.map(function(y){ return NOMES_FONTE[y.m]; }).join(", ")+".",
        e("button",{type:"button", className:BOTAO_MINI, onClick:function(){ recarregarModulos(falhou.map(function(y){ return y.m; })); }}, "Tentar novamente")) : null,
      semFonte.length ? e("div",{className:"py-0.5 text-center text-[11px] text-warning"}, "Fora desta lista (sem acesso ou sem dados): "+semFonte.map(function(m){ return NOMES_FONTE[m]; }).join(", ")+".") : null,
      visao==="pendentes" && leitFalhou ? e("div",{className:"py-0.5 text-center text-[11px] text-warning"}, "Não consegui ler os comprovantes já lidos.") : null,
      !pronto ? e("p",{className:"py-4 text-center text-[13px]"}, "Carregando os cadastros.")
        : visao==="pendentes" ? e("div",{key:"pend", ref:refCheia(), className:CLS_LISTA},
          e(TabelaPlanilha,{fina:true, cols:colsPend, linhas:pendentes, chave:"id", grade:true, semCaixaAlta:true, semContagem:true, semLimpar:true, semMao:true, alturaMax:"calc(100vh - 6.6rem)", totalRodape:rodapePend,
            vazio:servidor && !leituras && !leitFalhou ? "Carregando os comprovantes lidos." : "Nenhum beneficiário pendente.", aoClicar:podeBenef ? abrirVinculo : undefined}))
        : e("div",{ref:caixa, className:CLS_LISTA},
          e(TabelaPlanilha,{fina:true, cols:cols, linhas:linhas, chave:"id", grade:true, semCaixaAlta:true, semContagem:true, semLimpar:true, semMao:true, alturaMax:"calc(100vh - 6.6rem)", totalRodape:rodape, vazio:"Nenhum cadastro neste filtro.",
            aoClicar:function(l){ abrir(l.id); }, linhaCls:function(l){ return (l.id===abertaId ? "[&>td]:!bg-[#26385c] " : "")+(l.l.situacao==="Ativo" ? "" : "[&>td]:!text-white/60"); },
            agrupar:"catBloco", clsGrupo:CLS_GRUPO, grupoAberto:function(v){ return !fechados[v]; }, aoGrupo:function(v){ setFechados(Object.assign({}, fechados, {[v]:!fechados[v]})); },
            linhaGrupo:function(v, ls){ return {span:cols.length, rotulo:e("span",{className:"text-[11px] font-bold"}, (fechados[v] ? "▸ " : "▾ ")+nomeBloco(v)+" · "+ls.length), resto:[]}; }}))),
    vincular ? e(JanelaVincularBeneficiario,{sugestao:vincular.sugestao, donoSugerido:vincular.dono, donos:donos, exemplos:vincular.exemplos, origem:"beneficiários pendentes", aoFechar:function(){ svi[1](null); }}) : null,
    aberta ? e(FichaCadastro,{key:abertaId, l:aberta, ix:ix, verDoc:verCpf, podeEditar:podeEditar, rotulo:rotuloCategoria, veAba:veAba, fechar:function(){ abrir(""); }, irPara:function(aba){ cx.dispatch({type:"ABA", aba:aba}); },
      eu:eu, podeBenef:podeBenef, aoBenef:function(a){ cx.dispatch(Object.assign({type:"CP", por:eu}, a)); },
      aoSalvar:function(alvo, tipo, valor){ acoesDaChave(alvo, tipo, valor, eu).forEach(function(a){ cx.dispatch(a); }); }}) : null,
    janelaNova ? e(JanelaCentral,{rotulo:"Nova produtora externa", titulo:"Nova produtora externa", larg:420, fechar:function(){ sjn[1](false); }},
      e("form",{className:"flex flex-col gap-2 p-3", onSubmit:function(ev){ ev.preventDefault(); novaExterna(); }},
        e("label",{className:"flex flex-col gap-1 text-[11px] font-semibold"}, "Nome completo", e("input",{type:"text", autoFocus:true, autoComplete:"off", value:nomeExt, onChange:function(ev){ sx[1](ev.target.value); sxm[1](""); }, className:"h-6 rounded border border-white/40 bg-[#1e2d4c] px-2 text-[11px] text-white outline-none focus-visible:ring-2 focus-visible:ring-primary"})),
        e("div",{className:"flex items-center gap-2"}, e("button",{type:"submit", className:BOTAO_MINI, disabled:!nomeExt.trim()}, "Cadastrar"), e("button",{type:"button", className:BOTAO_MINI, onClick:function(){ sjn[1](false); }}, "Fechar"), msgExt ? e(AvisoMini,null, msgExt) : null))) : null);
}

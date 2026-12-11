// Sorelly Admin · montagem — pages/CadastroPessoas.js
// Financeiro › Cadastro › Pessoas e empresas (CENTRAL DE CADASTROS V1, 10/12/2026). Consulta e, desde 11/12/2026 (rodada 1), EDIÇÃO DA CHAVE PIX pela operação do cadastro dono do dado (func_set, chave_set, prest_set, cb_set, forn_set): a Central não guarda chave própria.
// Reúne numa ficha o que hoje está em Negociações, Destinos de pagamento, Chaves Pix, RH, Representantes, Produção em casa, contas bancárias e Financeiro familiar.
// As fontes oficiais continuam nos módulos de hoje. Leitura em domain/cadastro-fontes.js; junção conservadora em domain/cadastro-central.js.
// Visual igual ao da Contas pagas / A pagar (ContasPagarLista.js): mesmas peças e mesma barra.
import { Pagina } from "@/apps/montagem/components/padrao";
import { BlocoPainel } from "@/apps/montagem/components/bloco-painel";
import { PAGINA_CHEIA, CLS_FINA_ESPACO, BarraTabela, CelulaBarra, CampoMini, BuscaMini, AvisoMini, refCheia } from "@/apps/montagem/components/planilha-cheia";
import { TabelaPlanilha } from "@/apps/montagem/components/tabela-planilha";
import { MenuMulti } from "@/apps/montagem/components/padrao-fin";
import { montarCentral, filtrarFichas, chaveComparavel, formatarDoc, normNome } from "@/apps/montagem/domain/cadastro-central";
import { fontesDoEstado, CATEGORIAS } from "@/apps/montagem/domain/cadastro-fontes";
import { temAutorizacao } from "@/apps/montagem/domain/autorizacoes";
import { DIRETORIA, nomeDe } from "@/apps/montagem/domain/equipe";
import { pessoaCasa } from "@/apps/montagem/domain/producao";
import { chaveValida } from "@/apps/montagem/lib/chave-do-destino";
import { NUMERARIO_PRODUCAO } from "@/apps/montagem/lib/numerarios";
import { estadoModulo, ouvirModulos, recarregarModulos } from "@/apps/montagem/lib/sync-modulos";
import { apiAtiva, chamar } from "@/apps/montagem/lib/api";
import { use } from "@/apps/montagem/state/context";
import { e, useEffect, useMemo, useState } from "@/shared/react";

var TIPO_CHAVE = {CNPJ:"CNPJ", CPF:"CPF", EMAIL:"E-mail", TELEFONE:"Telefone", ALEATORIA:"Aleatória"};
var tipoDaChave = function(k){ if(TIPO_CHAVE[k.tipo]) return TIPO_CHAVE[k.tipo]; var t = String(k.valor || "").trim(), d = t.replace(/\D/g, ""); if(t.indexOf("@")>=0) return "E-mail"; if(/^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(t)) return "Aleatória"; return d.length===14 ? "CNPJ" : d.length===11 ? "CPF ou telefone" : d.length>=10 && d.length<=13 ? "Telefone" : "Não informado"; };
var distintos = function(l){ var v = {}; return l.filter(function(x){ var k = normNome(x); if(!k || v[k]) return false; v[k] = 1; return true; }); };
var resumo = function(l, plural, nada){ return l.length===0 ? (nada || "—") : l.length===1 ? l[0] : l.length+" "+plural; };
var GRUPO_PEND = {dados:"Dado ausente", conta:"Conta sem chave", chave:"Chave sem conta", vinculo:"Vínculo incompleto", duplicidade:"Possível duplicidade", divergencia:"Divergência entre fontes"};
var amarelo = function(){ return "text-warning"; };

// o que aparece na coluna Vínculo: setor ou serviço; destino e ficha de chave só quando não há mais nada
var vinculoTxt = function(f){
  var bons = f.vinculos.filter(function(v){ return v.vinculo!=="Destino de pagamento" && v.vinculo!=="Ficha de chave Pix"; });
  var l = distintos((bons.length ? bons : f.vinculos).map(function(v){ return v.vinculo+(v.responsavel && v.contexto==="Família" ? " ("+v.responsavel+")" : ""); }));
  return l.length>2 ? l.slice(0, 2).join(" · ")+" · mais "+(l.length-2) : l.join(" · ") || "—";
};
var linhaDe = function(f){
  var bancos = distintos(f.chaves.map(function(k){ return k.banco; }).concat(f.contas.map(function(c){ return c.banco; })).filter(Boolean));
  var tipos = distintos(f.chaves.map(tipoDaChave)), nums = distintos(f.numerarios.map(function(n){ return n.cod+(n.nome ? " · "+n.nome : ""); }));
  return {id:f.id, f:f, nome:f.nomeCompleto, doc:f.doc ? formatarDoc(f.doc) : f.docRestrito ? "Restrito" : "—", categoria:f.categorias.join(" · "), vinculo:vinculoTxt(f),
    banco:resumo(bancos, "bancos"), tipo:resumo(tipos, "tipos"), chave:f.chaves.length===1 ? f.chaves[0].valor : f.chaves.length ? f.chaves.length+" chaves" : "Chave Pix pendente",
    numerario:resumo(nums, "numerários"), situacao:f.situacao+(f.pendente ? " · conferir" : "")};
};
var COLUNAS = [
  {k:"nome", t:"Nome", fixaSempre:true}, {k:"doc", t:"CPF/CNPJ"}, {k:"categoria", t:"Categoria"}, {k:"vinculo", t:"Vínculo"}, {k:"banco", t:"Banco"}, {k:"tipo", t:"Tipo de chave"},
  {k:"chave", t:"Chave Pix", cor:function(l){ return l.f.chaves.length ? "" : "text-warning"; }}, {k:"numerario", t:"Numerário"},
  {k:"situacao", t:"Situação", cor:function(l){ return l.f.pendente ? "text-warning" : ""; }}];

// ── EDIÇÃO DA CHAVE (11/12/2026): cada alvo diz qual cadastro é o dono da chave; a gravação usa a operação que esse cadastro já tem. Os consumidores (Direcionar, Chaves Pix, Produção, Família) leem o mesmo dado.
var OPS_TIPO = [["CPF", "CPF"], ["CNPJ", "CNPJ"], ["TELEFONE", "Telefone"], ["EMAIL", "E-mail"], ["ALEATORIA", "Aleatória"]];
var BOTAO_MINI = "h-[18px] rounded border px-2 text-[10px] font-semibold text-white disabled:opacity-40";   // padrao-ok: botão de 18 px e letra de 10 px da barra fina, igual aos campos da barra (11/12/2026)
function acoesDaChave(alvo, tipo, valor, eu){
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
function EditarChave(p){
  var f = p.f, sa = useState(""), alvoK = sa[0], stp = useState("CPF"), tipo = stp[0], sv = useState(""), valor = sv[0], sm = useState(""), msg = sm[0];
  var alvos = [];
  f.chaves.forEach(function(k, i){ if(k.editar) alvos.push({k:"c"+i, rot:"Trocar: "+(k.banco ? k.banco+" · " : "")+k.valor, alvo:k.editar, tipo:TIPO_CHAVE[k.tipo] ? k.tipo : ""}); });
  f.contas.forEach(function(c){ if(c.editar) alvos.push({k:"a"+c.id, rot:"Nova chave: conta "+c.nome, alvo:c.editar}); });
  if(f.novaChave && !f.chaves.length) alvos.push({k:"n", rot:"Nova chave: "+f.novaChave.onde, alvo:f.novaChave});
  if(!alvos.length) return null;
  var escolhido = alvos.filter(function(a){ return a.k===alvoK; })[0], pode = !!escolhido && !!chaveValida(valor);
  var salvar = function(){ if(!pode) return; acoesDaChave(escolhido.alvo, tipo, String(valor).trim(), p.eu).forEach(function(a){ p.dispatch(a); }); sm[1]("Gravado em "+(escolhido.alvo.onde || "cadastro")); sa[1](""); sv[1](""); };
  return e(BarraTabela,null,
    e(CelulaBarra,{rotulo:"Editar chave Pix"}, e(CampoMini,{valor:alvoK, rotulo:"O que editar", ops:[["", "Escolher"]].concat(alvos.map(function(a){ return [a.k, a.rot]; })), aoMudar:function(v){ sa[1](v); sm[1](""); var a = alvos.filter(function(x){ return x.k===v; })[0]; if(a && a.tipo) stp[1](a.tipo); }})),
    e(CelulaBarra,{rotulo:"Tipo"}, e(CampoMini,{valor:tipo, aoMudar:stp[1], rotulo:"Tipo de chave", ops:OPS_TIPO})),
    e(CelulaBarra,{rotulo:"Chave nova"}, e(BuscaMini,{valor:valor, aoMudar:sv[1], ph:"Digite a chave", rotulo:"Chave Pix nova"})),
    e(CelulaBarra,{rotulo:"Gravar"}, e("button",{type:"button", className:BOTAO_MINI, disabled:!pode, onClick:salvar}, "Salvar")),
    msg ? e(CelulaBarra,{rotulo:"Situação"}, e(AvisoMini,null, msg)) : null);
}

// ── FICHA aberta embaixo da linha
var TITULO = "px-2 pt-1 pb-0.5 text-center text-[10px] font-bold";   // padrao-ok: letra de 10 px da tela fina, igual à ficha de Numerários (10/12/2026)
function Quadro(p){
  return e("div",{className:"flex flex-col"}, e("div",{className:TITULO}, p.titulo),
    e("div",{className:CLS_FINA_ESPACO}, e(TabelaPlanilha,{fina:true, cols:p.cols, linhas:p.linhas.map(function(l, i){ return Object.assign({_i:i}, l); }), chave:"_i", grade:true, centro:true, semCaixaAlta:true, semContagem:true, semLimpar:true, semMao:true, semFiltro:true, limite:200, vazio:p.vazio})));
}
function Ficha(p){
  var f = p.f;
  var nomeDe = {}; f.fontes.forEach(function(x){ nomeDe[x.rid] = x.fonte+": "+x.nome; });
  var comoLigou = function(rid){ var l = distintos(f.ligacoes.filter(function(x){ return x.de===rid || x.para===rid; }).map(function(x){ return x.como; })); return l.join(" · ") || "Ficha própria"; };
  var contasEChaves = f.chaves.map(function(k){
    var c = f.contas.filter(function(x){ return x.id===k.contaId; })[0];
    return {banco:k.banco || "—", titular:k.titular || (c && c.titular) || "—", conta:c ? c.nome : "—", tipo:tipoDaChave(k), chave:k.valor, regra:k.regra==="fixa" ? "Fixa até segunda ordem" : k.regra==="pedido" ? "Até o final de cada pedido" : k.regra==="periodo" ? "Muda a cada período de pagamento" : "—", origem:k.origens.join(" · ")};
  }).concat(f.contas.filter(function(c){ return !f.chaves.some(function(k){ return k.contaId===c.id; }) && !(c.temChave); }).map(function(c){ return {banco:c.banco || "—", titular:c.titular || "—", conta:c.nome, tipo:"—", chave:c.semPix ? "Não recebe Pix" : c.pessoal===false ? "Fora das contas pessoais" : "Chave Pix pendente", regra:"—", origem:c.fonte}; }));
  return e("div",{className:"flex flex-col gap-1 pb-1"},
    e(Quadro,{titulo:"Dados cadastrais", cols:[{k:"a", t:"Nome completo"}, {k:"b", t:"Outros nomes"}, {k:"c", t:"CPF/CNPJ"}, {k:"d", t:"Pessoa"}, {k:"s", t:"Situação"}],
      linhas:[{a:f.nomeCompleto, b:f.outrosNomes.join(" · ") || "—", c:f.docs.length ? f.docs.map(formatarDoc).join(" · ") : f.docRestrito ? "Restrito à diretoria" : "Não informado", d:f.tipo==="PF" ? "Física" : f.tipo==="PJ" ? "Jurídica" : "Não informado", s:f.situacao}]}),
    e(Quadro,{titulo:"Vínculos", vazio:"Nenhum vínculo.", cols:[{k:"cat", t:"Categoria"}, {k:"v", t:"Setor ou serviço"}, {k:"cod", t:"Código de origem"}, {k:"ctx", t:"Contexto"}, {k:"resp", t:"Responsável"}, {k:"sit", t:"Situação"}, {k:"mod", t:"Módulo"}],
      linhas:f.vinculos.map(function(v){ return {cat:v.categoria, v:v.vinculo+(v.detalhe ? " · "+v.detalhe : ""), cod:v.idOriginal, ctx:v.contexto, resp:v.responsavel || "—", sit:v.situacao || "Não informada", mod:v.fonte}; })}),
    p.podeEditar ? e(EditarChave,{f:f, dispatch:p.dispatch, eu:p.eu}) : null,
    e(Quadro,{titulo:"Contas e chaves Pix", vazio:"Nenhuma conta ou chave cadastrada.", cols:[{k:"banco", t:"Banco"}, {k:"titular", t:"Titular"}, {k:"conta", t:"Conta"}, {k:"tipo", t:"Tipo de chave"}, {k:"chave", t:"Chave Pix"}, {k:"regra", t:"Regra"}, {k:"origem", t:"Origem"}], linhas:contasEChaves}),
    f.numerarios.length ? e(Quadro,{titulo:"Numerários", cols:[{k:"cod", t:"Código"}, {k:"nome", t:"Descrição"}, {k:"lig", t:"Ligado a"}, {k:"origem", t:"Origem"}], linhas:f.numerarios.map(function(n){ return {cod:n.cod, nome:n.nome || "—", lig:n.ligadoA, origem:n.origem}; })}) : null,
    e(Quadro,{titulo:"Pendências cadastrais", vazio:"Nenhuma pendência.", cols:[{k:"g", t:"Tipo", cor:amarelo}, {k:"t", t:"Pendência"}, {k:"ev", t:"Evidência"}], linhas:f.pendencias.map(function(x){ return {g:GRUPO_PEND[x.grupo] || x.grupo, t:x.texto, ev:x.evidencia || "—"}; })}),
    e(Quadro,{titulo:"Origens dos dados", cols:[{k:"fonte", t:"Módulo"}, {k:"ent", t:"Registro"}, {k:"id", t:"Código original"}, {k:"nome", t:"Nome na origem"}, {k:"como", t:"Como foi ligado a esta ficha"}],
      linhas:f.fontes.map(function(x){ return {fonte:x.fonte, ent:x.entidade, id:x.id, nome:x.nome, como:comoLigou(x.rid)}; })}));
}

var CATALOGO = null;   // cópia dos numerários já guardada no servidor (leitura pura, ?copia=1)
var OPS_SITUACAO = [["", "Todos"], ["ativo", "Ativos"], ["inativo", "Inativos"], ["incompleto", "Cadastro incompleto"], ["pendente", "Vínculo pendente"]];

export function AbaCadastroPessoas(){
  var cx = use(), s = cx.state;
  var viewFam = temAutorizacao("financeiro_familia", s.usuario), verCpf = s.usuario===29 || DIRETORIA.some(function(x){ return x.id===s.usuario; });   // a mesma regra de CPF da tela de Funcionários
  var sb = useState(""), busca = sb[0], sc = useState(""), cat = sc[0], ss = useState(""), sit = ss[0], so = useState([]), ocultas = so[0], st = useState(0), tick = st[0], setTick = st[1], sn = useState(CATALOGO), catalogo = sn[0], setCatalogo = sn[1];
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
  var linhas = useMemo(function(){ return filtrarFichas(fichas, {busca:busca, categoria:cat, situacao:sit}).map(linhaDe); }, [fichas, busca, cat, sit]);
  var cols = useMemo(function(){ return COLUNAS.filter(function(c){ return c.fixaSempre || ocultas.indexOf(c.k)<0; }); }, [ocultas]);
  var rodape = function(ls){ return cols.map(function(c, j){ return j===0 ? ls.length+(ls.length===1 ? " ficha" : " fichas") : ""; }); };
  var escolhiveis = COLUNAS.filter(function(c){ return !c.fixaSempre; });
  var NOMES_FONTE = {cp:"Chaves Pix e destinos", pf:"Negociações", px:"Chaves das contas", sc:"Contas bancárias", rh:"RH", pr:"Produção", ff:"Financeiro familiar"};

  return e(Pagina,{className:PAGINA_CHEIA, "data-tick":tick},
    e(BlocoPainel,{titulo:"Cadastro de pessoas e empresas - Sorelly", compacto:true},
      e(BarraTabela,null,
        e(CelulaBarra,{rotulo:"Buscar"}, e(BuscaMini,{valor:busca, aoMudar:sb[1], adiar:250, ph:"Nome, CPF/CNPJ, banco, chave...", rotulo:"Buscar nos cadastros"})),
        e(CelulaBarra,{rotulo:"Categoria"}, e(CampoMini,{valor:cat, aoMudar:sc[1], rotulo:"Categoria", ops:[["", "Todos"]].concat(CATEGORIAS.map(function(c){ return [c, c]; }))})),
        e(CelulaBarra,{rotulo:"Situação"}, e(CampoMini,{valor:sit, aoMudar:ss[1], rotulo:"Situação", ops:OPS_SITUACAO})),
        e(CelulaBarra,{rotulo:"Colunas"}, e(MenuMulti,{cls:"w-20 [&>button]:h-[18px] [&>button]:px-1", rodape:{rotulo:"Voltar ao padrão", onClick:function(){ so[1]([]); }}, opcoes:escolhiveis.map(function(c){ return [c.k, c.t]; }),
          valor:escolhiveis.filter(function(c){ return ocultas.indexOf(c.k)<0; }).map(function(c){ return c.k; }), onChange:function(l){ so[1](escolhiveis.map(function(c){ return c.k; }).filter(function(k){ return l.indexOf(k)<0; })); }, plural:"colunas", vazio:"Nenhuma coluna"})),
        podeEditar && temMod.pr && temMod.cp ? e(CelulaBarra,{rotulo:"Nova produtora externa"}, e("div",{className:"flex items-center gap-1"},
          e(BuscaMini,{valor:nomeExt, aoMudar:function(v){ sx[1](v); sxm[1](""); }, ph:"Nome", rotulo:"Nome da produtora externa", larg:"w-36"}),
          e("button",{type:"button", className:BOTAO_MINI, disabled:!nomeExt.trim(), onClick:novaExterna}, "Cadastrar"),
          msgExt ? e(AvisoMini,null, msgExt) : null)) : null),
      falhou.length ? e("div",{className:"flex items-center justify-center gap-2 py-1 text-center text-[11px] text-warning"}, "Não consegui ler: "+falhou.map(function(y){ return NOMES_FONTE[y.m]; }).join(", ")+".",
        e("button",{type:"button", className:"rounded border px-2 text-white", onClick:function(){ recarregarModulos(falhou.map(function(y){ return y.m; })); }}, "Tentar novamente")) : null,
      semFonte.length ? e("div",{className:"py-0.5 text-center text-[11px] text-warning"}, "Fora desta lista (sem acesso ou sem dados): "+semFonte.map(function(m){ return NOMES_FONTE[m]; }).join(", ")+".") : null,
      !pronto ? e("p",{className:"py-4 text-center text-[13px]"}, "Carregando os cadastros.")
        : e("div",{ref:refCheia({"Situação":"Ativo ou inativo conforme a origem. \"conferir\" = há vínculo pendente, possível duplicidade ou divergência"}), className:CLS_FINA_ESPACO},
          e(TabelaPlanilha,{key:cat+"|"+sit, fina:true, cols:cols, linhas:linhas, chave:"id", grade:true, semContagem:true, semLimpar:true, semMao:true, limite:1000, alturaMax:"calc(100vh - 6.6rem)", totalRodape:rodape,
            detalhe:function(l){ return e(Ficha,{f:l.f, podeEditar:podeEditar, dispatch:cx.dispatch, eu:eu}); }, detUnico:true, vazio:"Nenhuma ficha neste filtro."}))));
}

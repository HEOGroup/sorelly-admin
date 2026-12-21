// Sorelly Admin · montagem — components/beneficiario-vincular.js
// JANELA "VINCULAR BENEFICIÁRIO" (20/12/2026, Marcus): liga um beneficiário desconhecido (nome que saiu no comprovante) a um cadastro que JÁ existe em Pessoas e empresas.
// Nunca cria fornecedor. Usada pela tela Pessoas e empresas (beneficiários pendentes) e pelo Direcionar.
// Grava pela operação CP benef_set (domain/beneficiarios-pix-cadastro.js). Uma decisão vale para todos os comprovantes do mesmo beneficiário, dentro das datas de uso e com o mesmo documento.
// Props:
//   sugestao      {nome, doc, banco, data}                 o que o comprovante mostra (data = data do pagamento que abriu a janela)
//   donoSugerido  {ficha, fornId, destinoId, nome}         cadastro que já vem escolhido (pelo destino escrito no Admin); a pessoa pode trocar
//   aoFechar()                                             fecha a janela (também chamado depois de salvar)
//   aoSalvar({id, benef, dono, jaExistia})                 depois de gravar: id do vínculo, o vínculo, o dono e se o beneficiário já existia naquele cadastro
//   donos?        lista pronta de cadastros (domain › donoDaFicha); sem ela a janela monta a lista com os cadastros que a conta enxerga
//   exemplos?     [{data, valor, destino, url}]            comprovantes do grupo, só para conferir antes de vincular
//   origem?       texto guardado em `origem` do vínculo
import { BOTAO_MINI, FormBeneficiario, JanelaCentral, Tabela, fichaTemBeneficiarios } from "@/apps/montagem/components/ficha-cadastro";
import { donoDaFicha, formDoBeneficiario, gravarBeneficiario, limparDono, mesmoDono, novoIdBeneficiario, patchDoForm } from "@/apps/montagem/domain/beneficiarios-pix-cadastro";
import { montarCentral, normNome } from "@/apps/montagem/domain/cadastro-central";
import { UM } from "@/apps/montagem/domain/cadastro-ficha";
import { fontesDoEstado } from "@/apps/montagem/domain/cadastro-fontes";
import { temAutorizacao } from "@/apps/montagem/domain/autorizacoes";
import { nomeDe } from "@/apps/montagem/domain/equipe";
import { apiAtiva } from "@/apps/montagem/lib/api";
import { estadoModulo } from "@/apps/montagem/lib/sync-modulos";
import { use } from "@/apps/montagem/state/context";
import { e, useState } from "@/shared/react";

var brl = function(v){ return "R$ "+Number(v || 0).toLocaleString("pt-BR", {minimumFractionDigits:2, maximumFractionDigits:2}); };
var dia = function(t){ var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(t || "")); return m ? m[3]+"/"+m[2]+"/"+m[1] : "—"; };
var ROTULO_CATEGORIA = {"Produção Casa":"Produção externa"};

/** cadastros que podem ter beneficiário (fornecedor, prestador, empresa e familiar), no formato do dono do vínculo, em ordem de nome */
export function donosDasFichas(fichas){
  return (fichas || []).filter(fichaTemBeneficiarios).map(function(f){ var c = f.categorias[0]; return Object.assign(donoDaFicha(f), {categoria:ROTULO_CATEGORIA[c] || UM[c] || c}); })
    .sort(function(a, b){ return String(a.nome).localeCompare(String(b.nome), "pt-BR"); });
}
/** a mesma lista, montada do estado (para a tela que não tem a Central de cadastros aberta, como o Direcionar). Só entram as fontes que o servidor já entregou a esta conta. */
export function donosDoEstado(s){
  var servidor = apiAtiva(), f = fontesDoEstado(s, {viewFam:temAutorizacao("financeiro_familia", s.usuario), verCpf:false, catalogo:null, tem:function(m){ return !servidor || !!estadoModulo(m).em; }});
  return donosDasFichas(montarCentral(f.registros, f.ligacoes));
}
var indiceDoDono = function(donos, d){
  if(!d) return -1; var i = donos.findIndex(function(x){ return mesmoDono(d, x); }); if(i>=0 || !d.nome) return i;
  var n = normNome(d.nome), iguais = donos.map(function(x, j){ return [x.nome].concat(x.apelidos || []).some(function(y){ return normNome(y)===n; }) ? j : -1; }).filter(function(j){ return j>=0; });
  return iguais.length===1 ? iguais[0] : -1;   // pelo nome só quando um cadastro só tem esse nome
};

export function JanelaVincularBeneficiario(p){
  var cx = use(), s = cx.state, sug = p.sugestao || {}, eu = nomeDe(s.usuario);
  var sd = useState(function(){ return p.donos || donosDoEstado(s); }), donos = sd[0];   // a lista é a de quando a janela abriu: a escolha não muda de lugar enquanto a pessoa preenche
  var sf = useState(function(){ var i = indiceDoDono(donos, p.donoSugerido); return Object.assign(formDoBeneficiario({nome:sug.nome, doc:sug.doc, banco:sug.banco}), {donoIx:i>=0 ? String(i) : "", direcionar:"", conferir:"1", principal:""}); }), form = sf[0];
  var se = useState(""), erro = se[0];
  var salvar = function(){
    var dono = form.donoIx==="" ? null : donos[Number(form.donoIx)]; if(!dono){ se[1]("Escolha o cadastro a que o beneficiário pertence."); return; }
    if(sug.data && ((form.de && sug.data<form.de) || (form.ate && sug.data>form.ate))){ se[1]("O pagamento de "+dia(sug.data)+" fica fora das datas de uso informadas."); return; }
    var agora = Date.now(), id = novoIdBeneficiario(agora), patch = Object.assign(patchDoForm(form, limparDono(dono)), {origem:p.origem || "comprovante"});
    var r = gravarBeneficiario((s.cp || {}).benef, {id:id, patch:patch, por:eu, agora:agora});
    if(r.erro){ se[1](r.erro); return; }
    if(!r.igual) cx.dispatch({type:"CP", op:"benef_set", id:id, patch:patch, por:eu, em:agora});
    if(p.aoSalvar) p.aoSalvar({id:r.id, benef:r.benef[r.id], dono:limparDono(dono), jaExistia:!!r.dupDe});
    p.aoFechar();
  };
  var ex = p.exemplos || [];
  return e(JanelaCentral,{rotulo:"Vincular beneficiário", titulo:"Vincular beneficiário", sub:[sug.nome, sug.banco].filter(Boolean).join(" · "), larg:860, fechar:p.aoFechar},
    e("div",{className:"min-h-0 flex-1 overflow-auto"},
      !donos.length ? e("p",{role:"alert", className:"px-3 py-2 text-[11px] font-semibold text-warning"}, "Nenhum cadastro de fornecedor, prestador, empresa ou familiar disponível para esta conta.") : null,
      e(FormBeneficiario,{v:form, muda:function(x){ se[1](""); sf[1](Object.assign({}, form, x)); }, donos:donos, erro:erro, rotuloSalvar:"Vincular", aoSalvar:salvar, aoDesistir:p.aoFechar}),
      ex.length ? e("div",{className:"px-2 pb-2"}, e(Tabela,{cols:[{k:"data", t:"Data", w:"14%"}, {k:"valor", t:"Valor", w:"16%"}, {k:"destino", t:"Destino no Admin", w:"50%"}, {k:"comp", t:"Comprovante", w:"20%", render:function(v, l){ return l.url ? e("a",{href:l.url, target:"_blank", rel:"noreferrer", className:BOTAO_MINI+" inline-flex items-center"}, "Abrir comprovante") : "—"; }}],
        linhas:ex.map(function(x, i){ return {id:i, data:dia(x.data), valor:brl(x.valor), destino:x.destino || "—", url:x.url || ""}; })})) : null));
}

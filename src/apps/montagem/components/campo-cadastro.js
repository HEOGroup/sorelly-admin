// Sorelly Admin · montagem — components/campo-cadastro.js
// "Cadastro": escolher quem JÁ EXISTE na Central de cadastros ao abrir uma negociação (Sorelly ou sócio). Usado em Negociações › Fornecedores e Prestadores e no Financeiro familiar (15/12/2026).
// Só lê as mesmas fontes da tela Pessoas e empresas; a identidade escolhida vai para o registro novo no campo `identidade`.
import { montarCentral } from "@/apps/montagem/domain/cadastro-central";
import { fontesDoEstado } from "@/apps/montagem/domain/cadastro-fontes";
import { fichaDeMesmoNome, fichasParaVinculo, vinculoEmpresa, vinculoFamilia } from "@/apps/montagem/domain/cadastro-vinculo";
import { temAutorizacao } from "@/apps/montagem/domain/autorizacoes";
import { apiAtiva } from "@/apps/montagem/lib/api";
import { estadoModulo } from "@/apps/montagem/lib/sync-modulos";
import { e, useMemo } from "@/shared/react";

/** fichas da Central como esta pessoa pode ver. Módulo que não veio do servidor fica de fora (nunca dado de exemplo). `ligado` = false: não calcula. */
export function useFichasCadastro(s, ligado){
  return useMemo(function(){
    if(!ligado) return [];
    var f = fontesDoEstado(s, {viewFam:temAutorizacao("financeiro_familia", s.usuario), verCpf:false, catalogo:null, tem:function(m){ return !apiAtiva() || !!estadoModulo(m).em; }});
    return montarCentral(f.registros, f.ligacoes);
  }, [ligado, s.cp, s.pf, s.px, s.saldosContas, s.ff, s.rh, s.pr, s.cnpjs, s.usuario]);   // eslint-disable-line react-hooks/exhaustive-deps
}
/** nome digitado igual a um cadastro que já existe: pergunta antes de criar outra pessoa (nome igual é só aviso) */
function podeCriarNovo(fichas, nome){ var ja = fichaDeMesmoNome(fichas, nome); return !ja || window.confirm("Já existe o cadastro "+ja.nomeCompleto+". Para usar, cancele e escolha no campo Cadastro. Criar outra pessoa com o mesmo nome?"); }
/** abre a negociação com um sócio: reabre o vínculo antigo dele, cria um vínculo novo na mesma identidade ou cria uma pessoa nova. Devolve true quando gravou. form = {nome, servico, chavePix, responsavelId} */
export function abrirNaFamilia(s, fichas, ficha, form, acao){
  if(!ficha){ if(!podeCriarNovo(fichas, form.nome)) return false; acao("prest_add", form); return true; }
  var r = vinculoFamilia(ficha, s, form); if(r.recusa || r.ja){ window.alert(r.recusa || r.msg); return false; }
  acao(r.op, r.dados); return true;
}
/** abre a negociação com a Sorelly: devolve {identidade} para o registro novo, {} para pessoa nova ou null quando não deve criar */
export function abrirNaEmpresa(s, fichas, ficha, nome, tipo){
  if(!ficha) return podeCriarNovo(fichas, nome) ? {} : null;
  var r = vinculoEmpresa(ficha, s, tipo); if(r.ja){ window.alert(r.msg); return null; } return {identidade:r.identidade};
}
/** lista suspensa: "Cadastro novo" ou um cadastro que já existe */
export function CampoCadastro(p){
  return e("select",{id:p.id, value:p.valor || "", "aria-label":"Cadastro", className:p.className, onChange:function(ev){ var id = ev.target.value; p.aoMudar(p.fichas.filter(function(f){ return f.id===id; })[0] || null); }},
    e("option",{value:""}, "Cadastro novo"),
    fichasParaVinculo(p.fichas).map(function(f){ return e("option",{key:f.id, value:f.id}, f.nomeCompleto+" · "+f.categorias[0]); }));
}

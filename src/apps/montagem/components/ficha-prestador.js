// Aba "Cadastro e Pix" do Cadastro de prestadores (28/12/2026, Marcus): é a MESMA ficha da Central de Cadastros (Pessoas e empresas), embutida na tela. Nenhum cadastro paralelo.
// Mesmas fontes, mesma regra de quem vê documento e as mesmas ações da Central (pages/CadastroPessoas.js).
import { FichaCadastro } from "@/apps/montagem/components/ficha-cadastro";
import { montarCentral } from "@/apps/montagem/domain/cadastro-central";
import { indiceDoEstado, projetarFicha } from "@/apps/montagem/domain/cadastro-ficha";
import { fontesDoEstado } from "@/apps/montagem/domain/cadastro-fontes";
import { acoesDaChave } from "@/apps/montagem/domain/cadastro-chave";
import { temAutorizacao } from "@/apps/montagem/domain/autorizacoes";
import { DIRETORIA, nomeDe } from "@/apps/montagem/domain/equipe";
import { estadoModulo } from "@/apps/montagem/lib/sync-modulos";
import { abasDaConta, apiAtiva, ehAdmin, repCodDaConta } from "@/apps/montagem/lib/api";
import { use } from "@/apps/montagem/state/context";
import { e, useMemo } from "@/shared/react";

var MODULOS = ["cp", "pf", "px", "sc", "rh", "pr", "ff"];

export function FichaDoPrestador(p){
  var cx = use(), s = cx.state, servidor = apiAtiva();
  var viewFam = temAutorizacao("financeiro_familia", s.usuario), verCpf = s.usuario===29 || DIRETORIA.some(function(x){ return x.id===s.usuario; });
  var temMod = {}; MODULOS.forEach(function(m){ temMod[m] = !servidor || !!estadoModulo(m).em; });
  var marca = MODULOS.map(function(m){ return temMod[m] ? 1 : 0; }).join("");
  var fichas = useMemo(function(){
    var f = fontesDoEstado(s, {viewFam:viewFam, verCpf:verCpf, catalogo:null, tem:function(m){ return !!temMod[m]; }});
    return montarCentral(f.registros, f.ligacoes);
  }, [s.cp, s.pf, s.px, s.saldosContas, s.ff, s.rh, s.pr, s.cnpjs, viewFam, verCpf, marca]);   // eslint-disable-line react-hooks/exhaustive-deps
  var ix = useMemo(function(){ return indiceDoEstado(s); }, [s.cp, s.pf, s.px, s.saldosContas, s.ff, s.rh, s.pr]);   // eslint-disable-line react-hooks/exhaustive-deps
  var rid = "ff.prest:"+p.prestId;
  var ficha = fichas.filter(function(f){ return f.id===rid || (f.fontes || []).some(function(r){ return r.rid===rid; }); })[0];
  if(!ficha) return e("p",{className:"px-3 py-4 text-center text-[11px]"}, "O cadastro deste prestador ainda está carregando.");
  var eu = nomeDe(s.usuario), l = projetarFicha(ficha, ix);
  var veAba = function(aba){ var a = abasDaConta(); return !apiAtiva() || ehAdmin() || !a || a.indexOf(aba)>=0 || a.indexOf("set_financeiro")>=0; };
  return e(FichaCadastro,{key:ficha.id, embutida:true, l:l, ix:ix, verDoc:verCpf, podeEditar:verCpf, rotulo:function(c){ return c==="Produção Casa" ? "Produção externa" : c; }, veAba:veAba, fechar:function(){},
    irPara:function(aba){ cx.dispatch({type:"ABA", aba:aba}); }, eu:eu,
    podeBenef:!repCodDaConta() && (!servidor || ehAdmin() || !!estadoModulo("cp").em),
    aoBenef:function(a){ cx.dispatch(Object.assign({type:"CP", por:eu}, a)); },
    aoDados:function(id, patch){ cx.dispatch({type:"FF", op:"prest_set", id:id, por:eu, patch:patch}); },
    aoSalvar:function(alvo, tipo, valor){ acoesDaChave(alvo, tipo, valor, eu).forEach(function(a){ cx.dispatch(a); }); }});
}

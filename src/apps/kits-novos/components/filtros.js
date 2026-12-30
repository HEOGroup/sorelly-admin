// Sorelly Admin · kits novos Curitiba — components/filtros.js
// Bloco "Filtros" no topo, no padrão do Financeiro: grade de 4 colunas iguais, controles de 32 px, rótulo em cima.
import { Botao, CAMPO, Rotulo } from "@/apps/montagem/components/padrao-fin";
import { atrasado, emCurso, mesDe, seguro } from "@/apps/kits-novos/domain/etapas";
import { MESES } from "@/apps/kits-novos/lib/datas";
import { use } from "@/apps/kits-novos/state/context";
import { e } from "@/shared/react";

// Regiões da planilha da Michele, na ordem dela. Kit sem região (criado dentro do sistema) vale como Curitiba e região.
var REGIOES = ["Curitiba e região", "Maringá", "Litoral do Paraná", "Ponta Grossa", "Joinville", "Santa Catarina"];
// Ano do kit = ano do cadastro (na falta dele, da primeira data que existir)
function anoDe(c){ var d = c.cad || c.lib || c.sol || c.bip || c.ret || ""; return String(d).slice(0, 4); }
function regiaoDe(c){ return c.reg || REGIOES[0]; }
// busca sem acento e sem diferença de maiúscula (como no admin antigo); também acha pelo telefone
var semAc = function(t){ return String(t||"").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase(); };
// BUSCA FÁCIL (30/12/2026, Leonardo): acha a revendedora mesmo com o nome inteiro digitado quando o cartão tem o nome curto
// (ex.: "Francisca Aline Costa Ferreira" acha o cartão "Aline Costa", que veio assim da Kommo). Vale qualquer uma:
// 1) o texto todo aparece no cartão (como antes); 2) cada palavra digitada é começo de uma palavra do nome, em qualquer ordem ("costa aline", "aline ferr");
// 3) telefone com qualquer formatação (últimos 8 dígitos) ou código da DevMaster;
// 4) só se nada bater pelas regras 1-3: todas as palavras do nome do cartão (2 ou mais) estão entre as digitadas (nome curto da Kommo).
var LIGA = {de:1, da:1, do:1, dos:1, das:1, e:1};
var palavras = function(t){ return semAc(t).replace(/[^a-z0-9]+/g, " ").split(" ").filter(function(w){ return w && !LIGA[w]; }); };
var digitos = function(t){ return String(t||"").replace(/\D/g, ""); };
// solto = true liga a regra 4 (o filtrar só usa quando a busca normal não achou nenhum cartão)
function bateBusca(c, busca, solto){
  var b = semAc(busca).trim(); if(!b) return true;
  var cod = c.dm && c.dm.cod ? String(c.dm.cod) : "";
  var texto = semAc([c.nome, c.bai, c.cid, c.prof, c.rep, c.tel, cod].join(" "));
  if(texto.indexOf(b)>=0) return true;
  var pb = palavras(b); if(!pb.length) return false;
  var pt = " " + palavras(c.nome).join(" ");   // só no nome: misturar com a representante ("Jessica dos Santos" x rep Jessica) trazia cartão errado
  if(pb.every(function(w){ return pt.indexOf(" " + w)>=0; })) return true;
  var db = digitos(b), dt = digitos(c.tel);
  if(db.length>=8 && dt.length>=8 && dt.slice(-8)===db.slice(-8)) return true;
  if(cod && db.length>=4 && db.length<8 && db.replace(/^0+/, "")===digitos(cod).replace(/^0+/, "")) return true;
  if(solto){ var pn = palavras(c.nome); if(pn.length>=2 && pn.every(function(w){ return pb.indexOf(w)>=0; })) return true; }
  return false;
}
function filtrar(s){ var f = s.filtro;
  var solto = !!(f.busca && !s.dados.some(function(c){ return bateBusca(c, f.busca); }));
  return s.dados.filter(function(c){
    if(f.ids && f.ids.indexOf(String(c.id))<0) return false;   // aberto pelo resumo do topo (clique numa quantidade)
    if(f.busca && !bateBusca(c, f.busca, solto)) return false;
    if(f.st==="aguardando"){ if(!seguro(c)) return false; } else if(f.st && (c.st!==f.st || seguro(c))) return false; if(f.reg && regiaoDe(c)!==f.reg) return false; if(f.rep && c.rep!==f.rep) return false; if(f.cid && c.cid!==f.cid) return false;
    if(f.ano && anoDe(c)!==String(f.ano)) return false;
    if(f.mes && mesDe(c)!==f.mes) return false; if(f.ent && c.ent!==f.ent) return false;
    if(f.so==="atrasadas" && !atrasado(c, s.cfg)) return false; if(f.so==="aguardando" && !seguro(c)) return false; if(f.so==="abertos" && !emCurso(c)) return false;
    return true; }); }

var LIMPO = {busca:"", st:"", reg:"", rep:"", cid:"", mes:"", ent:"", so:""};

// p.ocultar = lista de filtros que não fazem sentido na tela atual (ex.: ["so"]). p.fim = peça colocada no fim da linha (o seletor Quadro/Planilha).
// Compacto (Marcus, 05/11/2026): uma linha só, campos de 32 px, sem barra de título.
var FC = "h-8 w-full min-w-0 rounded-md border border-border bg-card px-2 text-[11px] text-foreground outline-none focus-visible:ring-2 focus-visible:ring-primary";   // campo de 32 px com texto de 11 px
function Filtros(p){
  var cx = use(), s = cx.state, d = cx.dispatch, f = s.filtro, up = function(k,v){ var o={}; o[k]=v; d({type:"FILTRO", f:o}); };
  var oc = p.ocultar || [], vis = function(k){ return oc.indexOf(k)<0; }, l = p.listas;
  var ops = function(lista, todos){ return [["", todos]].concat(lista.map(function(o){ return [o, o]; })); };
  var atras = s.dados.filter(function(c){return atrasado(c,s.cfg);}).length;
  var regs = REGIOES.filter(function(r){ return s.dados.some(function(c){ return regiaoDe(c)===r; }); });
  var algum = f.busca||f.st||f.reg||(vis("rep")&&f.rep)||(vis("cid")&&f.cid)||f.mes||(vis("ent")&&f.ent)||(vis("so")&&f.so);
  var sel = function(k, rot, opcoes){ return e("div",{key:k, className:"w-32 min-w-0"}, e(Rotulo,{t:rot, id:"kn-"+k}), e("select",{id:"kn-"+k, value:f[k]||"", className:FC, onChange:function(ev){ up(k, ev.target.value); }}, opcoes.map(function(o){ return e("option",{key:o[0], value:o[0]}, o[1]); }))); };
  return e("section",{className:"rounded-lg border border-border bg-card/60 p-2"},
    e("div",{className:"flex items-end gap-2"},
      e("div",{className:"min-w-0 flex-1"}, e(Rotulo,{t:"Buscar", id:"kn-busca"}), e("input",{id:"kn-busca", type:"search", value:f.busca, placeholder:p.placeholder||"Nome, bairro, cidade ou profissão", className:FC, onChange:function(ev){ up("busca", ev.target.value); }})),
      regs.length>1 && vis("reg") && sel("reg", "Região", ops(regs, "Todas")), vis("rep") && sel("rep", "Representante", ops(l.reps, "Todas")), vis("cid") && sel("cid", "Cidade", ops(l.cids, "Todas")), vis("ent") && sel("ent", "Entrada", ops(l.ents, "Todas")),
      sel("mes", "Mês", ops(MESES.filter(function(m){return l.meses.indexOf(m)>=0;}), "Todos")),
      vis("so") && sel("so", "Situação", [["", "Todas"], ["abertos", "Em aberto"], ["atrasadas", "Atrasadas ("+atras+")"], ["aguardando", "Aguardando peça ("+s.dados.filter(seguro).length+")"]]),
      algum && e(Botao,{onClick:function(){ d({type:"FILTRO", f:LIMPO}); }}, "Limpar"),
      p.fim && e("div",{className:"ml-auto"}, p.fim)));
}

export { anoDe, bateBusca, filtrar, Filtros, REGIOES, regiaoDe };

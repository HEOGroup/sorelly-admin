// Sorelly Admin · kits novos Curitiba — state/store.js
// Extraído de sorelly_admin_kits_novos_curitiba.html sem alterar o corpo das funções.
import { DADOS, FONTE } from "@/apps/kits-novos/data/dados";
import { estadoAtual } from "@/apps/kits-novos/domain/etapas";
import { CFG0, USUARIOS, cfgMesclado } from "@/apps/kits-novos/domain/config";
import { nomeDaConta } from "@/apps/montagem/lib/api";
import { absorver } from "@/apps/kits-novos/lib/entrada-cadastro";
import { diasDesde } from "@/apps/kits-novos/lib/datas";

var CHAVE = "sorelly_kits_novos_curitiba_v2";
function novo(){ return {v:2, fonte:FONTE, cfg:JSON.parse(JSON.stringify(CFG0)), dados:DADOS.map(function(x){ return Object.assign({}, x, {hist:[]}); }),
  usuario:"michele", aba:"kits", modo:"planilha", abertos:{cadastrada:true, liberado:true, solicitado:true, bipado:true, entregue:false, cancelado:false}, filtro:{busca:"", st:"", reg:"", rep:"", cid:"", mes:"", ent:"", so:""}, dialogo:null, aviso:null}; }
function migraDev(s){
  if(s.devV===1) return s;
  return Object.assign({}, s, {devV:1, dados:s.dados.map(function(c){ return c.st==="entregue" && c.ret && diasDesde(c.ret)>15 ? Object.assign({}, c, {st:"devolvido", dev:c.ret}) : c; })});
}
// uma vez por versão da planilha: a lista dos kits vira a da planilha da Michele; ficam só os cadastros criados aqui (ids N... e L...). Depois, etapas antigas viram as 4 etapas novas e o modelo Misto vira Normal.
function fundirPlanilha(s){
  if(!FONTE || !DADOS.length || s.fonte===FONTE) return s;
  var daqui = s.dados.filter(function(c){ return /^[NL]/.test(String(c.id)) && !/^[DK]/.test(String(c.id)); });
  return Object.assign({}, s, {fonte:FONTE, dados:daqui.concat(DADOS.map(function(x){ return Object.assign({}, x, {hist:[]}); }))});
}
function arrumarEtapas(s){
  var mudou = false, dados = s.dados.map(function(c){ var st = estadoAtual(c.st), mod = c.mod==="Misto" ? "Normal" : c.mod; if(st===c.st && mod===c.mod) return c; mudou = true; return Object.assign({}, c, {st:st, mod:mod}); });
  return mudou ? Object.assign({}, s, {dados:dados}) : s;
}
function inicial(){ return absorver(arrumarEtapas(fundirPlanilha(migraDev(carregar())))); }   // as aprovadas no Cadastro entram aqui como Cadastrada
// 08/12/2026 (Leonardo): ao abrir a página a busca e a lista aberta pelo resumo começam vazias (antes voltava a última busca digitada) e a tela abre sempre na Planilha
function carregar(){ try{ var j = localStorage.getItem(CHAVE); if(j){ var s = JSON.parse(j); if(s && s.v===2 && s.dados && s.dados.length){ s.aviso=null; s.dialogo=null; s.cfg = cfgMesclado(s.cfg); s.filtro = Object.assign({}, s.filtro, {busca:"", ids:null, idsRot:""}); s.modo = "planilha"; return s; } } }catch(x){} return novo(); }
function com(s, patch, txt, tom){ var n = Object.assign({}, s, patch); if(txt) n.aviso = {txt:txt, tom:tom||"ok", t:Date.now()}; return n; }
function mapC(s, id, fn){ return s.dados.map(function(c){ return c.id===id ? Object.assign({}, c, fn(c)) : c; }); }
// quem fez: o nome da conta logada (25/11/2026); sem login (protótipo local), o usuário escolhido no seletor
function quem(s){ var n = nomeDaConta(); if(n) return n; var u = USUARIOS.find(function(x){return x.id===s.usuario;}); return u ? u.nome : "Sistema"; }
function reg(c, s, txt){ return {hist:(c.hist||[]).concat([{em:Date.now(), quem:quem(s), txt:txt}])}; }

export { CHAVE, novo, inicial, com, mapC, quem, reg };

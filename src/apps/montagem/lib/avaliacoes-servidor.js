// Sorelly Admin · montagem — lib/avaliacoes-servidor.js
// Avaliações AO VIVO (09/12/2026, Leonardo): com servidor e login, as PERGUNTAS e as AVALIAÇÕES DAS REVENDEDORAS vêm do admin antigo (/api/avaliacoes/estado, só leitura).
// Ficam FORA do estado s.av (que sincroniza com o banco pelo módulo "av"): ~9 mil avaliações não sobem para o banco deste sistema nem ficam no navegador.
// A tela junta na hora (comAntigo): s.av.perguntas e s.av.avaliacoes trocados pelos do antigo; configuração e funcionários seguem os daqui.
//   useAvAoVivo()     tela Avaliações: lê ao abrir e ao voltar para a aba (no máximo 1 vez por minuto); devolve {aoVivo, pronto, erro, lidoEm, atualizar}
//   useAvAntigo()     cada parte da tela: os dados lidos (ou null) e se está ao vivo
//   comAntigo(s, x)   estado com s.av trocado pelo do antigo (mesmo objeto enquanto nada muda)
// Sem servidor ou sem ADMIN_ANTIGO_DATABASE_URL no servidor ({ligado:false}): nada muda, a tela usa o s.av local como antes.
import { apiAtiva, chamar, token } from "@/apps/montagem/lib/api";
import { aoVoltarParaAba } from "@/apps/montagem/lib/aba-visivel";
import { useEffect, useState } from "@/shared/react";

var G = {em:0, lendo:null, dados:null, ligado:null, erro:null, lidoEm:null, ouvintes:[]};
function avAoVivo(){ return apiAtiva() && !!token(); }
function avisar(){ G.ouvintes.slice().forEach(function(f){ try { f(); } catch(x){} }); }

// formato compacto do servidor → formato de domain/avaliacoes.js
function expandir(j){
  var ps = j.perguntas || [], reps = j.reps || [];
  var avaliacoes = (j.linhas || []).map(function(l){
    var resp = [];
    (l[6] || []).forEach(function(v, i){ var p = ps[i]; if(!p || v==null) return; resp.push(typeof v==="number" ? {perguntaId:p.id, num:v, txt:null} : {perguntaId:p.id, num:null, txt:String(v)}); });
    return {id:l[0], revId:l[1] || "", revNome:l[2] || "", repNome:reps[l[3]] || "", kit:l[4] || "", enviadaEm:l[5] || "", dia:String(l[5] || "").slice(0, 10), respostas:resp, por:"app", doAntigo:true};
  });
  return {perguntas:ps, avaliacoes:avaliacoes};
}

function carregarAv(forcar){
  if(!avAoVivo()) return Promise.resolve(false);
  if(G.lendo) return G.lendo;
  if(!forcar && Date.now()-G.em<60000) return Promise.resolve(true);
  G.lendo = chamar("GET", "/avaliacoes/estado"+(forcar ? "?atualizar=1" : "")).then(function(j){
    G.em = Date.now(); G.erro = null; G.ligado = !!(j && j.ligado);
    if(G.ligado){ G.dados = expandir(j); G.lidoEm = j.lidoEm || null; } else G.dados = null;
    return true;
  }, function(x){ G.em = Date.now(); G.erro = (x && x.message) || "Não foi possível ler as avaliações do admin antigo."; return false; })
    .then(function(r){ G.lendo = null; avisar(); return r; });
  avisar();
  return G.lendo;
}

// assina as mudanças de G (cada componente que usa redesenha quando chega leitura nova)
function useOuvir(){
  var st = useState(0);
  useEffect(function(){ var f = function(){ st[1](function(n){ return n+1; }); }; G.ouvintes.push(f); return function(){ G.ouvintes = G.ouvintes.filter(function(x){ return x!==f; }); }; }, []);
}

function useAvAoVivo(){
  useOuvir();
  var on = avAoVivo();
  useEffect(function(){ if(!on) return undefined; carregarAv(); return aoVoltarParaAba(function(){ carregarAv(); }, 60000); }, [on]);
  return {aoVivo:on && G.ligado===true, pronto:!on || G.ligado!==null || !!G.erro, lendo:!!G.lendo, erro:on ? G.erro : null, lidoEm:G.lidoEm, atualizar:function(){ return carregarAv(true); }};
}

function useAvAntigo(){ useOuvir(); return avAoVivo() && G.ligado===true && G.dados ? G.dados : null; }

// estado com as perguntas e avaliações do antigo; guarda o último para não refazer as contas a cada desenho
var ULT = {s:null, av:null, x:null, out:null};
function comAntigo(s, x){
  if(!x || !s || !s.av) return s;
  if(ULT.x===x && ULT.av===s.av){ if(ULT.s===s) return ULT.out; ULT.s = s; ULT.out = Object.assign({}, s, {av:ULT.out.av}); return ULT.out; }
  var av = Object.assign({}, s.av, {perguntas:x.perguntas, avaliacoes:x.avaliacoes});
  ULT = {s:s, av:s.av, x:x, out:Object.assign({}, s, {av:av})};
  return ULT.out;
}

// ações que mexem em perguntas ou avaliações das revendedoras: com o antigo ao vivo, só no admin antigo
var OPS_DO_ANTIGO = /^(perg_|resp_)/;
var MSG_SO_ANTIGO = "Perguntas e avaliações das revendedoras vêm do admin antigo: mude por lá.";

export { useAvAoVivo, useAvAntigo, comAntigo, carregarAv, OPS_DO_ANTIGO, MSG_SO_ANTIGO };

// Sorelly Admin · kits novos — lib/sync-servidor.js
// Os Kits novos (planilha da Michele + o que a equipe faz nas etapas) ficavam SÓ no navegador de cada pessoa: a Michele via 51 kits em Liberado e a Camilly 111, e quem abria
// com a leitura falhando via a aba zerada (Camilly, chamado de 10/11/2026). Agora cada kit é uma chave r_<id> do módulo kndados do servidor, e todo mundo enxerga os mesmos.
// Regra de quem vale, kit por kit: vale a cópia com MAIS histórico (hist); empate = a do servidor. Assim o que alguém já fez no seu navegador antes desta mudança sobe, e nada
// que o servidor tem de mais novo é apagado. Só mandamos ao servidor os kits que mudaram (um PUT com as chaves alteradas; o servidor junta chave por chave).
// LEITURA SEM RELÓGIO (30/11/2026): lê ao abrir e quando a pessoa volta para a aba ou para a janela (no máximo uma vez a cada 30 s). Gravou: a resposta do PUT traz a versão nova,
// e a próxima leitura pede só o que mudou depois dela (antes a versão voltava a 0 e o módulo inteiro descia de novo). As buscas na Kommo, no app da representante e na DevMaster
// rodam no agendador do servidor (crons do vercel.json); o navegador não dispara mais essas tarefas.
import { apiAtiva, chamar, token } from "@/apps/montagem/lib/api";
import { abaVisivel, aoVoltarParaAba } from "@/apps/montagem/lib/aba-visivel";
import { useEffect, useRef } from "@/shared/react";
import { CFG0 } from "@/apps/kits-novos/domain/config";

// Configurador (25/11/2026): fica na chave "cfg" do kndados, o mesmo para todo mundo. Ao abrir, vale o do servidor; sem ele no servidor, sobe o deste navegador.
function cfgCompleto(c){ return Object.assign({}, CFG0, c, {prazos:Object.assign({}, CFG0.prazos, (c||{}).prazos), campanhas:Object.assign({}, (c||{}).campanhas), repBloq:Object.assign({}, (c||{}).repBloq)}); }

var G = {versao:0, snaps:{}, pronto:false, lendo:false, deNovo:false, empurrando:false, avisou:0, cfgSnap:undefined};   // cfgSnap: cfg do servidor já visto (null = o servidor ainda não tem)   // compartilhado entre as telas (cada aba do menu monta seu próprio estado)
// deNovo: pediram uma leitura enquanto outra estava no meio; ela roda logo que a atual terminar

// texto igual para dados iguais, mesmo com as chaves em outra ordem (o servidor devolve em ordem própria)
function canon(v){
  if(Array.isArray(v)) return "["+v.map(canon).join(",")+"]";
  if(v && typeof v==="object") return "{"+Object.keys(v).sort().map(function(k){ return JSON.stringify(k)+":"+canon(v[k]); }).join(",")+"}";
  return JSON.stringify(v===undefined ? null : v);
}
var histN = function(c){ return (c && c.hist && c.hist.length) || 0; };

function puxar(ref, d){
  if(!apiAtiva() || !token()) return Promise.resolve();
  if(G.lendo){ G.deNovo = true; return Promise.resolve(); }
  G.lendo = true;
  var trouxe = false;
  return chamar("GET", "/estado/kndados"+(G.pronto && G.versao>0 ? "?desde="+G.versao : "")).then(function(r){
    if(r.igual) return;
    var c = r.conteudo || {}, locais = {}, trazer = [];
    if(c.cfg && typeof c.cfg==="object"){ var jc = canon(c.cfg), mexeu = G.cfgSnap!==undefined && G.cfgSnap!==null && canon(ref.current.s.cfg)!==G.cfgSnap;
      if(jc!==G.cfgSnap && !mexeu){ var nc = cfgCompleto(c.cfg); G.cfgSnap = canon(nc); d({type:"CFG_SERVIDOR", cfg:nc}); trouxe = true; } }
    else if(G.cfgSnap===undefined) G.cfgSnap = null;
    ref.current.s.dados.forEach(function(x){ locais[x.id] = x; });
    Object.keys(c).forEach(function(k){
      if(k.indexOf("r_")!==0 || !c[k] || c[k].id===undefined) return;
      var sv = Object.assign({}, c[k], {hist:c[k].hist || []}), j = canon(sv), lo = locais[sv.id];
      G.snaps[sv.id] = j;
      if(lo && canon(lo)===j) return;            // já igual
      if(lo && histN(lo)>histN(sv)) return;      // a cópia daqui é mais nova: fica e sobe logo depois
      trazer.push(sv);
    });
    if(trazer.length){ d({type:"SYNC_SERVIDOR", registros:trazer}); trouxe = true; }
    G.versao = r.versao || G.versao; G.pronto = true;
  }).catch(function(){
    if(!G.pronto && Date.now()-G.avisou>300000){ G.avisou = Date.now(); d({type:"AVISO", txt:"Não consegui buscar os kits novos no servidor. Atualize a página; se continuar, avise o desenvolvimento."}); }
  }).then(function(){
    G.lendo = false;
    if(G.deNovo){ G.deNovo = false; return puxar(ref, d); }
    // trouxe kits do servidor: a tela ainda não foi refeita com eles, então não envia agora (mandaria a cópia antiga por cima); o envio sai 1,2 s depois de a tela mudar (useSyncKitsNovos)
    return trouxe ? null : empurrar(ref);
  });
}

// Resposta do PUT (30/11/2026): {ok, versao}. Versão = a de antes + 1 → só a nossa gravação entrou: a próxima leitura parte dela.
// Pulou mais de 1 → outra pessoa gravou no meio: uma leitura a partir da versão de antes traz o que ela mudou. Sem versão na resposta: lê o módulo inteiro, como antes.
function depoisDoPut(ref, antes, r){
  var v = r && Number(r.versao);
  if(!(v>0)){ G.versao = 0; return; }
  if(antes>0 && v>antes+1){ if(ref.current.d) puxar(ref, ref.current.d); return; }   // não avança a versão: a leitura parte de antes do buraco
  if(v>G.versao) G.versao = v;
}

function empurrarCfg(ref){
  var jc = canon(ref.current.s.cfg);
  if(G.cfgSnap===undefined || jc===G.cfgSnap) return Promise.resolve();
  var antes = G.versao;
  return chamar("PUT", "/estado/kndados", {patches:{cfg:{$set:ref.current.s.cfg}}}).then(function(r){ G.cfgSnap = jc; depoisDoPut(ref, antes, r); }).catch(function(){ /* tenta de novo na próxima */ });
}

// Excluir (só Diretoria): grava a marca excluido no servidor; cada navegador tira o kit da lista na próxima leitura (reducer › SYNC_SERVIDOR)
function excluirNoServidor(c, quem){
  if(!apiAtiva() || !token() || !c) return Promise.resolve(false);
  var marca = {id:c.id, nome:c.nome, excluido:true, em:Date.now(), hist:(c.hist||[]).concat([{em:Date.now(), quem:quem||"Diretoria", txt:"Excluiu o registro"}])}, p = {};
  p["r_"+c.id] = {$set:marca};
  var antes = G.versao;
  return chamar("PUT", "/estado/kndados", {patches:p}).then(function(r){ G.snaps[c.id] = canon(marca); if(EXCLUIR_REF.current) depoisDoPut(EXCLUIR_REF.current, antes, r); else G.versao = 0; return true; }).catch(function(){ return false; });
}

function empurrar(ref){
  if(!apiAtiva() || !token() || !G.pronto || G.empurrando) return Promise.resolve();
  empurrarCfg(ref);
  var mud = {}, marcas = [];
  ref.current.s.dados.forEach(function(c){ var j = canon(c); if(G.snaps[c.id]!==j){ mud["r_"+c.id] = c; marcas.push([c.id, j]); } });
  if(!marcas.length) return Promise.resolve();
  G.empurrando = true;
  var antes = G.versao;
  return chamar("PUT", "/estado/kndados", {chaves:mud}).then(function(r){ marcas.forEach(function(p){ G.snaps[p[0]] = p[1]; }); depoisDoPut(ref, antes, r); }).catch(function(){ /* tenta de novo na próxima mudança ou na próxima leitura */ }).then(function(){ G.empurrando = false; });
}

// usar no alto de cada tela dos Kits novos: useSyncKitsNovos(state, dispatch)
var EXCLUIR_REF = {current:null};   // o ref da tela aberta, para o Excluir (fora do hook) ler de novo depois de gravar
function useSyncKitsNovos(s, d){
  var ref = useRef({s:s}); ref.current.s = s; ref.current.d = d;
  useEffect(function(){
    if(!apiAtiva()) return undefined;
    EXCLUIR_REF.current = ref;
    var vivo = true, rodar = function(){ if(vivo) puxar(ref, d); };
    rodar();
    // volta para a aba (outra aba do navegador, janela minimizada) ou para a janela (outro programa na frente): lê de novo, no máximo uma vez a cada 30 s
    var ultimo = Date.now(), voltou = function(){ if(!abaVisivel() || Date.now()-ultimo<30000) return; ultimo = Date.now(); rodar(); };
    var desligar = aoVoltarParaAba(voltou, 0);
    window.addEventListener("focus", voltou);
    // DISPARO DE RESERVA DOS ROBÔS (30/11/2026): os robôs (Kommo, app da representante, DevMaster) rodam no agendador da Vercel, que só funciona com CRON_SECRET configurado.
    // Medido em 30/11/2026: sem ele, só rodavam com esta tela aberta (8h às 18h). Enquanto o servidor disser agendador:false, a tela dispara como antes; com o CRON_SECRET na Vercel, para sozinha.
    // Uma chamada só ao abrir (teste de 30/11/2026: eram duas): ?rodar=1 já devolve agendador; com agendador o servidor não roda pela tela.
    var reserva = [];
    if(token()) chamar("GET", "/app-rep/sincronizar?rodar=1").then(function(st){
      if(!vivo || !st || st.agendador) return;
      var devmaster = function(){ chamar("GET", "/kits-novos-devmaster?rodar=1").catch(function(){}); };
      var appRep = function(){ if(vivo && token() && abaVisivel()){ chamar("GET", "/app-rep/sincronizar?rodar=1").catch(function(){}); devmaster(); } };
      var kommo = function(){ if(vivo && token() && abaVisivel()) chamar("GET", "/kommo/kits-novos?rodar=1").catch(function(){}); };
      reserva.push(setInterval(appRep, 60000), setInterval(kommo, 120000));   // performance-ok: reserva do agendador da Vercel enquanto não houver CRON_SECRET (o servidor limita a frequência)
      devmaster(); kommo();
    }).catch(function(){});
    return function(){ vivo = false; desligar(); window.removeEventListener("focus", voltou); reserva.forEach(clearInterval); if(EXCLUIR_REF.current===ref) EXCLUIR_REF.current = null; };
  }, []);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(function(){
    if(!G.pronto) return undefined;
    var t = setTimeout(function(){ empurrar(ref); }, 1200);
    return function(){ clearTimeout(t); };
  }, [s.dados, s.cfg]);
}

export { useSyncKitsNovos, excluirNoServidor };

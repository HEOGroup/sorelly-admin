// Sorelly Admin · montagem — lib/perfil.js
// Foto e situação (disponível, em reunião, ausente) de cada pessoa, guardadas no servidor (tabela sorelly.conta). Todo mundo logado vê os colegas; cada um muda só a própria.
// Nome e e-mail NÃO mudam por aqui (decisão do Marcus, 27/10/2026): só a Diretoria, na aba Contas.
import { apiAtiva, chamar, token } from "@/apps/montagem/lib/api";
import { aoVoltarParaAba } from "@/apps/montagem/lib/aba-visivel";
import { useEffect, useState } from "@/shared/react";

var SITUACOES = {disponivel:["Disponível", "#3ecf8e"], reuniao:["Em reunião", "#f5a524"], ausente:["Ausente", "#8b8b8b"]};
var ORDEM_SIT = ["disponivel", "reuniao", "ausente"];
// 30/11/2026: UMA leitura para o sistema todo (antes cada usePerfil tinha o seu relógio de 30 s). lendo = pedido em andamento (quem chega junto espera o mesmo); leu = já buscou uma vez; desligarAba = escuta da volta à aba
var memoria = {pessoas:{}, desde:"", meuId:null, ouvintes:[], lendo:null, leu:false, desligarAba:null};   // pessoas: pessoaId -> {nome, foto, situacao, em}
var avisar = function(){ memoria.ouvintes.forEach(function(f){ f(); }); };

// devolve quantas pessoas chegaram (0 = nada mudou)
function mesclar(lista){
  var n = 0;
  (lista || []).forEach(function(p){
    if(p.pessoaId==null) return;
    memoria.pessoas[p.pessoaId] = p; n++;
    if(p.em && p.em>memoria.desde) memoria.desde = p.em;
  });
  return n;
}
// busca só o que mudou desde a última vez (a primeira busca traz todo mundo). Pedido em andamento é compartilhado; a tela só é refeita se algo mudou.
function carregar(){
  if(!apiAtiva() || !token()) return Promise.resolve();
  if(memoria.lendo) return memoria.lendo;
  var mudou = false;
  // cada pedido é independente: se a lista da equipe falhar (ex.: banco ainda sem as colunas do perfil), a barra de cima ainda sabe quem sou eu
  var equipe = chamar("GET", "/perfil/equipe"+(memoria.desde ? "?desde="+encodeURIComponent(memoria.desde) : "")).then(function(r){ memoria.leu = true; if(mesclar(r.pessoas)) mudou = true; }).catch(function(){});
  var eu = memoria.meuId!=null ? Promise.resolve() : chamar("GET", "/auth/eu").then(function(r){ if(r.usuario && r.usuario.pessoaId!=null){ memoria.meuId = r.usuario.pessoaId; mudou = true; } }).catch(function(){});
  memoria.lendo = Promise.all([equipe, eu]).then(function(){ memoria.lendo = null; if(mudou) avisar(); });
  return memoria.lendo;
}
function salvarEu(patch){
  return chamar("PATCH", "/perfil/eu", patch).then(function(r){ mesclar([r.pessoa]); avisar(); return r.pessoa; });
}
// Lê o arquivo e devolve uma foto quadrada de 160 px (JPEG; foto em pé corta a partir do topo, para não perder o rosto), pequena o bastante para ir ao servidor.
function reduzirFoto(arquivo){
  return new Promise(function(ok, falha){
    var leitor = new FileReader();
    leitor.onerror = function(){ falha(new Error("Não consegui ler a foto.")); };
    leitor.onload = function(){
      var img = new Image();
      img.onerror = function(){ falha(new Error("Este arquivo não é uma imagem.")); };
      img.onload = function(){
        var lado = Math.min(img.width, img.height), c = document.createElement("canvas"); c.width = 160; c.height = 160;
        c.getContext("2d").drawImage(img, (img.width-lado)/2, img.height>img.width ? 0 : (img.height-lado)/2, lado, lado, 0, 0, 160, 160);
        ok(c.toDataURL("image/jpeg", 0.78));
      };
      img.src = leitor.result;
    };
    leitor.readAsDataURL(arquivo);
  });
}

// Hook: devolve {pessoas, meuId}. Sem relógio (30/11/2026): busca no primeiro uso e quando a pessoa volta para a aba (uma escuta só, para todas as telas que usam o hook).
function usePerfil(){
  var st = useState(0), tick = st[1];
  useEffect(function(){
    var f = function(){ tick(function(x){ return x+1; }); };
    memoria.ouvintes.push(f);
    if(!memoria.leu) carregar();
    if(!memoria.desligarAba) memoria.desligarAba = aoVoltarParaAba(carregar);
    return function(){
      memoria.ouvintes = memoria.ouvintes.filter(function(x){ return x!==f; });
      if(!memoria.ouvintes.length && memoria.desligarAba){ memoria.desligarAba(); memoria.desligarAba = null; }
    };
  }, []);
  return {pessoas:memoria.pessoas, meuId:memoria.meuId};
}

// situação de quem está logado (só Marcus, Nickolas e Lucas podem mudar; os demais ficam sempre disponíveis)
function minhaSituacao(){ var p = memoria.meuId!=null ? memoria.pessoas[memoria.meuId] : null; return (p && p.situacao) || "disponivel"; }
// Foto de qualquer pessoa (data URL do chat, 320 px) vai para o servidor reduzida a 160 px; url vazia remove. eu = é a minha própria foto.
function enviarFotoPessoa(pessoaId, url, eu){
  var mandar = function(foto){ return chamar("PATCH", eu ? "/perfil/eu" : "/perfil/pessoa/"+pessoaId, {foto:foto}).then(function(r){ mesclar([r.pessoa]); avisar(); }); };
  if(!url) return mandar("");
  return new Promise(function(ok, falha){
    var img = new Image(); img.onerror = function(){ falha(new Error("foto")); };
    img.onload = function(){
      var lado = Math.min(img.width, img.height), c = document.createElement("canvas"); c.width = 160; c.height = 160;
      c.getContext("2d").drawImage(img, (img.width-lado)/2, (img.height-lado)/2, lado, lado, 0, 0, 160, 160); ok(c.toDataURL("image/jpeg", 0.78));
    };
    img.src = url;
  }).then(mandar);
}
// foto do perfil guardada no servidor (a mesma que todos veem na página Início)
function fotoDoServidor(pessoaId){ var p = memoria.pessoas[pessoaId]; return (p && p.foto) || null; }
export { enviarFotoPessoa, fotoDoServidor, minhaSituacao, SITUACOES, ORDEM_SIT, usePerfil, salvarEu, reduzirFoto, carregar };

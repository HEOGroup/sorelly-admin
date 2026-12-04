// Sorelly Admin · montagem — pages/app-marketing/comum.js
// Peças comuns das telas do Marketing para o APP DAS REVENDEDORAS (03/12/2026): Mural de criativos, Mural de novidades e Notificações do app.
// Os dados ficam no backend do admin antigo (é de lá que o app lê); o servidor deste sistema repassa os pedidos em /api/app-marketing (app/api/app-marketing/[...caminho]/route.js).
import { CAMPO, Rotulo } from "@/apps/montagem/components/padrao-fin";
import { chamar } from "@/apps/montagem/lib/api";
import { e, useEffect, useState } from "@/shared/react";

// chamada ao backend antigo pela ponte (caminho começa com "/", ex.: "/marketing/groups")
function api(metodo, caminho, corpo){ return chamar(metodo, "/app-marketing"+caminho, corpo); }

var FUSO = "America/Sao_Paulo";
// "05/11/2026 10:45" no horário de Brasília
function dataHora(iso){
  if(!iso) return "—";
  var d = new Date(iso); if(isNaN(d)) return "—";
  return d.toLocaleString("pt-BR", {timeZone:FUSO, day:"2-digit", month:"2-digit", year:"numeric", hour:"2-digit", minute:"2-digit"}).replace(",", "");
}
// valor do campo datetime-local (AAAA-MM-DDTHH:mm) a partir do ISO, no horário de Brasília
function isoParaCampo(iso){
  if(!iso) return "";
  var d = new Date(iso); if(isNaN(d)) return "";
  var p = {}; new Intl.DateTimeFormat("en-CA", {timeZone:FUSO, year:"numeric", month:"2-digit", day:"2-digit", hour:"2-digit", minute:"2-digit", hourCycle:"h23"}).formatToParts(d).forEach(function(x){ p[x.type] = x.value; });
  return p.year+"-"+p.month+"-"+p.day+"T"+p.hour+":"+p.minute;
}
// campo datetime-local (horário de Brasília, sem horário de verão) para ISO em UTC ("...Z", o formato que o backend antigo aceita)
function campoParaIso(v){ if(!v) return null; var d = new Date(v+":00-03:00"); return isNaN(d) ? null : d.toISOString(); }

// envia a imagem direto para o armazenamento do app (endereço assinado que o backend antigo devolve; vale 15 minutos)
async function enviarParaS3(uploadUrl, arquivo, tipo){
  var r;
  try { r = await fetch(uploadUrl, {method:"PUT", headers:{"Content-Type":tipo}, body:arquivo}); }
  catch(x){ throw new Error("Não consegui enviar a imagem "+(arquivo.name || "")+". O armazenamento de imagens do app ainda não aceita envios deste sistema; avise a Tecnologia."); }
  if(!r.ok) throw new Error("O armazenamento recusou a imagem "+(arquivo.name || "")+" ("+r.status+"). Tente de novo.");
}

// telas do app que podem abrir ao tocar (lista do backend antigo, a mesma que ele aceita)
var ROTAS_CACHE = null;
function useRotasApp(){
  var st = useState(ROTAS_CACHE || []), rotas = st[0], setRotas = st[1];
  useEffect(function(){
    if(ROTAS_CACHE) return;
    api("GET", "/notificacoes/rotas-app").then(function(j){ ROTAS_CACHE = (j && j.rotas) || []; setRotas(ROTAS_CACHE); }, function(){});
  }, [setRotas]);
  return rotas;
}
var rotuloRota = function(rotas, v){ var r = rotas.filter(function(x){ return x.valor===v; })[0]; return r ? r.rotulo : v; };

// campos com rótulo em cima (mesma altura dos outros campos do sistema)
function Campo(p){
  return e("div",{className:"min-w-0 "+(p.cls||"")},
    e(Rotulo,{t:p.t+(p.max ? " ("+String(p.value||"").length+"/"+p.max+")" : ""), id:p.id}),
    e("input",{id:p.id, type:p.tipo||"text", value:p.value, maxLength:p.max, placeholder:p.ph||"", min:p.min, onChange:function(ev){ p.onChange(ev.target.value); }, className:CAMPO}));
}
function Texto(p){
  return e("div",{className:"min-w-0 "+(p.cls||"")},
    e(Rotulo,{t:p.t+(p.max ? " ("+String(p.value||"").length+"/"+p.max+")" : ""), id:p.id}),
    e("textarea",{id:p.id, value:p.value, maxLength:p.max, placeholder:p.ph||"", rows:p.linhas||4, onChange:function(ev){ p.onChange(ev.target.value); }, className:CAMPO.replace(/\bh-8\b/, "")+" h-auto py-1.5"}));
}
function Erro(p){ return p.children ? e("p",{role:"alert", className:"rounded-md bg-destructive/15 px-3 py-1.5 text-center text-[13px] font-semibold text-destructive"}, p.children) : null; }
function Vazio(p){ return e("p",{className:"py-6 text-center text-[13px] text-foreground"}, p.children); }

export { api, dataHora, isoParaCampo, campoParaIso, enviarParaS3, useRotasApp, rotuloRota, Campo, Texto, Erro, Vazio };

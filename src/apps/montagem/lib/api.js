// Sorelly Admin · montagem — lib/api.js
// Conversa com o servidor (pasta servidor/). LIGADO só quando existe o endereço do servidor: variável VITE_API_URL na hora de gerar o sistema, ou (para testar) localStorage "sorelly_api_url".
// Sem endereço = modo antigo: tudo guardado no navegador, sem login. O token do login fica no navegador e vai em cada pedido.
import { conferirVersao } from "@/apps/montagem/lib/aviso-versao";
var CHAVE_TOKEN = "sorelly_token";

function base(){
  try { var o = localStorage.getItem("sorelly_api_url"); if(o) return o.replace(/\/$/, ""); } catch(x){}
  return String((process.env.NEXT_PUBLIC_API_URL) || "").replace(/\/$/, "");
}
function apiAtiva(){ return !!base(); }
function token(){ try { return localStorage.getItem(CHAVE_TOKEN) || ""; } catch(x){ return ""; } }
function guardaToken(t){ try { if(t) localStorage.setItem(CHAVE_TOKEN, t); else localStorage.removeItem(CHAVE_TOKEN); } catch(x){} }

// 17/11/2026 (Marcus: "toda hora sai"): um 401 solto não desloga mais; a tela confere a sessão em /auth/eu e só sai se ela também disser que não vale (a conferência vale por 5 s para todas as chamadas juntas)
var conferindo = null;
function sessaoValida(){ if(!conferindo){ conferindo = fetch(base()+"/auth/eu", {headers:{authorization:"Bearer "+token()}}).then(function(r){ return r.status!==401; }).catch(function(){ return true; }); setTimeout(function(){ conferindo = null; }, 5000); } return conferindo; }
// metodo: "GET" | "POST" | "PUT" | "PATCH" | "DELETE"; devolve o JSON ou joga Error com a mensagem do servidor
// SEM CONEXÃO (25/11/2026): nada fica guardado no navegador, então sem conexão com o banco a tela é bloqueada (App.js) até voltar
var conectado = true;
function avisaConexao(ok){ if(ok===conectado) return; conectado = ok; try { window.dispatchEvent(new CustomEvent("sorelly-conexao", {detail:ok})); } catch(x){} }
// 20/12/2026 (tempo real do Direcionar): `opc` é opcional e só a sincronização usa. opc.limiteMs = corte por tempo escolhido por quem chama (0 = sem corte); sem opc vale a regra antiga (25 s nas leituras leves de pag/sc).
// O erro leva a causa para quem chama decidir se repete: x.status (resposta do servidor), x.esperar (segundos do cabeçalho Retry-After), x.tempo (corte por tempo) ou x.rede (sem conexão).
async function chamar(metodo, caminho, corpo, opc){
  var tkIni = token(), h = {"content-type":"application/json", "x-sorelly-build":"2026-11-09"}; if(tkIni) h.authorization = "Bearer "+tkIni;   // x-sorelly-build: o servidor reconhece a tela nova e protege dados de telas antigas ainda abertas (ver app/api/estado/[modulo]/route.js)
  var r;
  // 19/12/2026 (fila do Direcionar lenta): leitura leve de pag/sc que não responde em 25 s é cortada e refeita. Antes, uma resposta pendurada deixava o módulo "lendo" para sempre e a fila só voltava a atualizar com F5.
  // Só estas leituras pequenas têm limite (as pesadas de rpf/rpo levam mais de 10 s de verdade). Corte por tempo não conta como "sem conexão".
  var ctl = null, tm = null, estado = metodo==="GET" && caminho.indexOf("/estado")===0;
  var limite = opc && opc.limiteMs!==undefined ? Number(opc.limiteMs) || 0 : (metodo==="GET" && /^\/estado\?m=(pag|sc)(\.\d+)?(,(pag|sc)(\.\d+)?)*$/.test(caminho) ? 25000 : 0);
  if(limite>0 && typeof AbortController!=="undefined"){ ctl = new AbortController(); tm = setTimeout(function(){ ctl.abort(); }, limite); }
  var pedido = {method:metodo, headers:h, body:corpo!==undefined ? JSON.stringify(corpo) : undefined, signal:ctl ? ctl.signal : undefined};
  if(estado) pedido.cache = "no-store";   // leitura do estado nunca sai de cópia guardada pelo navegador (a mesma pergunta "pag.<versão>" muda de resposta quando alguém grava)
  try { r = await fetch(base()+caminho, pedido); }
  catch(x){ if(tm) clearTimeout(tm); if(ctl && ctl.signal.aborted) throw Object.assign(new Error("A leitura demorou."), {tempo:true}); avisaConexao(false); throw Object.assign(new Error("Sem conexão com o servidor."), {rede:true}); }
  avisaConexao(true);
  conferirVersao(r.headers.get("x-sorelly-versao"));   // versão nova no ar: aviso "Nova atualização" (sem consulta extra; lib/aviso-versao.js)
  var corte = false, j = await r.json().catch(function(){ corte = !!(ctl && ctl.signal.aborted); return {}; });
  if(tm) clearTimeout(tm);
  if(corte) throw Object.assign(new Error("A leitura demorou."), {tempo:true});
  // a sessão que fez o pedido é a que responde por ele: resposta 401 de um pedido feito com o login ANTERIOR não derruba o login de agora
  if(r.status===401 && caminho!=="/auth/login" && tkIni===token()){ var vale = caminho==="/auth/eu" ? false : await sessaoValida(); if(!vale){ guardaToken(""); window.dispatchEvent(new Event("sorelly-saiu")); } }
  if(!r.ok){ var esp = Number(r.headers.get("retry-after")); throw Object.assign(new Error(j.erro || ("Erro "+r.status)), {status:r.status, esperar:esp>0 ? esp : 0}); }
  return j;
}
// Perfil da conta que entrou (ADMIN = Diretoria). Só serve para a tela decidir se mostra a troca de pessoa; quem manda de verdade é o servidor.
// Conta que entrou, guardada para a tela decidir o que mostrar (ADMIN = Diretoria; abas = telas liberadas; ocultar = setores escondidos). Quem manda de verdade é o servidor.
var CHAVE_CONTA = "sorelly_conta";
function lerConta(){ try { return JSON.parse(localStorage.getItem(CHAVE_CONTA) || "null") || {}; } catch(x){ return {}; } }
function guardaPerfil(p, pessoaId, extra){ try { if(!p){ localStorage.removeItem(CHAVE_CONTA); return; } localStorage.setItem(CHAVE_CONTA, JSON.stringify({perfil:p, pessoa:pessoaId==null ? "" : String(pessoaId), abas:(extra && extra.abas) || null, ocultar:(extra && extra.ocultar) || null, grupo:(extra && extra.grupo) || null, cid:(extra && extra.cid) || null, nome:(extra && extra.nome) || "", repCod:(extra && extra.repCod) || ""})); } catch(x){} }
function contaTexto(){ try { return localStorage.getItem(CHAVE_CONTA) || ""; } catch(x){ return ""; } }
// id da pessoa ligada à conta que entrou (não muda quando a Diretoria usa o sistema "como" outra pessoa)
function pessoaDaConta(){ return lerConta().pessoa || ""; }
function ehAdmin(){ return lerConta().perfil==="ADMIN"; }
function grupoDaConta(){ return lerConta().grupo || ""; }
// conta sem grupo escolhido: quem é do setor Garantia entra no grupo Garantia (03/11/2026); a Diretoria continua podendo trocar o grupo de cada conta em RH → Acessos
function grupoPorSetores(setores){ return Array.isArray(setores) && setores.indexOf("garantia")>=0 ? "garantia" : null; }
function cidDaConta(){ return lerConta().cid || ""; }
// código do vendedor da conta de REPRESENTANTE (17/11/2026): menu só com as telas dela; o servidor é quem filtra os dados
function repCodDaConta(){ return lerConta().repCod || ""; }
// nome da representante nas telas (o do Agendamento, ex.: "Vanessa"): vem de /representante/eu e fica guardado junto do código (só vale para o mesmo código)
function nomeRepDaConta(){ try { var o = JSON.parse(localStorage.getItem("sorelly_rep_nome") || "null"); return o && o.cod===repCodDaConta() ? (o.nome || "") : ""; } catch(x){ return ""; } }
function guardaNomeRep(cod, nome){ try { localStorage.setItem("sorelly_rep_nome", JSON.stringify({cod:cod, nome:nome||""})); } catch(x){} }
function nomeDaConta(){ return lerConta().nome || ""; }
function abasDaConta(){ var l = lerConta().abas; return Array.isArray(l) ? l : null; }
function ocultosDaConta(){ var l = lerConta().ocultar; return Array.isArray(l) ? l : null; }
// as telas abertas ficam na aba do navegador: ao entrar ou sair, a próxima pessoa não herda as da anterior
function limpaSessao(){ try { Object.keys(sessionStorage).forEach(function(k){ if(k.indexOf("sorelly_abas_globais_")===0) sessionStorage.removeItem(k); }); } catch(x){} }
async function entrar(email, senha){ limpaSessao(); var j = await chamar("POST", "/auth/login", {email:email, senha:senha}); guardaToken(j.token); var u = j.usuario || {}; guardaPerfil(u.perfil, u.pessoaId, {repCod:u.repCod, abas:u.abas, ocultar:u.ocultar, grupo:u.grupo || grupoPorSetores(u.setores), cid:u.cid, nome:u.nome}); return j.usuario; }
function sair(){ limpaSessao(); guardaToken(""); guardaPerfil(""); window.dispatchEvent(new Event("sorelly-saiu")); }

export { base as apiBase, apiAtiva, token, chamar, entrar, sair, guardaPerfil, contaTexto, pessoaDaConta, ehAdmin, abasDaConta, ocultosDaConta, grupoDaConta, grupoPorSetores, cidDaConta, repCodDaConta, nomeRepDaConta, guardaNomeRep, nomeDaConta };

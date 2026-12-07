// DADOS DO EXEMPLO (Marcus, 30/11/2026): "Karine Teste" tem uma operação inteira, toda FICTÍCIA (nada copiado de revendedora real).
// Duas travas, só no endereço com ?exemplo=1: (1) qualquer chamada que não seja GET é bloqueada e responde "ok" sem gravar nada
// (nem estado, nem Financeiro, nem rascunho, nem DevMaster); (2) as consultas de condicionais, multas, links e peça do código 999999
// são respondidas aqui, sem ir ao servidor. Só roda no navegador e some ao sair do exemplo.
import { condicionaisBase, kitNovoBase, kitNovoCondicionais } from "@/apps/montagem/mobile/exemplo-base";
import { CENARIOS } from "@/apps/montagem/mobile/exemplo-cenarios";
import { diasUteisDeAtraso } from "@/apps/montagem/domain/ocorrencias-acerto";
var COD = "999999", REV = "Karine Teste";
function iso(dias){ var d = new Date(); d.setDate(d.getDate()+dias); return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0"); }
// data de referência que o MOTOR conta como 4 dias úteis de atraso (o exemplo nunca diverge da contagem oficial)
function refAtraso(n){ var hoje = iso(0), k = 0; while(k<40 && diasUteisDeAtraso(iso(-k), hoje)<n) k++; return iso(-k); }
function resposta(url){
  var u = new URL(url, window.location.origin), p = u.pathname, q = u.searchParams;
  var ehEx = String(q.get("cod")||"").replace(/\D/g,"")===COD || q.get("rev")===REV;
  if(!ehEx) return null;
  if(p==="/api/representante/condicionais"){ var cs = q.get("recente")==="1" ? kitNovoCondicionais() : condicionaisBase(); return {cod:COD, total:cs.length, condicionais:q.get("resumo")==="1" ? cs.map(function(x){ return Object.assign({}, x, {grupos:[]}); }) : cs}; }   // 30/11/2026: as 3 condicionais reais anonimizadas (exemplo-base.js); ?recente=1 = kit novo fictício de 60 peças
  if(p==="/api/representante/multas"){ var mu = (CENARIOS[window.__exemploCen||"A"]||CENARIOS.A).multas; if(!mu) return {achou:true, atrasoDias:0, referencia:"", remarcacoes:{total:0, cobraveis:0, isentas:0}};
    if(mu.falhou) return {achou:false, falhou:true};   // cenário N: igual à revendedora real sem histórico automático
    var lista = [], q; for(q = 0; q<mu.cobraveis; q++) lista.push({data:iso(-9+q), tipo:"remarcado", isenta:false}); for(q = 0; q<mu.isentas; q++) lista.push({data:iso(-5), tipo:"remarcado", isenta:true, motivo:"Autorizada pela Sorelly"});
    return {achou:true, atrasoDias:mu.atrasoDias, referencia:mu.atrasoDias>0 ? refAtraso(mu.atrasoDias) : iso(mu.antecipado ? 2 : 0), origemVencimento:"devmaster", remarcacoes:{total:mu.cobraveis+mu.isentas, cobraveis:mu.cobraveis, isentas:mu.isentas, lista:lista}}; }   // 05/12/2026: vencimento e lista de remarcações para o pré-acerto simples (H a L)   // D = 2 remarcações com multa, 1 isenta e 7 dias úteis; os outros cenários não têm multa
  // 07/12/2026: expositores cedidos fictícios (Retirada de expositores). &exp=0 no endereço = revendedora sem expositor (a etapa é pulada).
  if(p==="/api/representante/expositores") return /[?&]exp=0/.test(window.location.search) ? {cod:COD, total:0, itens:[]} : {cod:COD, total:3, itens:[
    {condicional:"990901", material:"Expositor de brincos", codigo:"EX0001", qtd:1}, {condicional:"990901", material:"Expositor de colares", codigo:"EX0002", qtd:1}, {condicional:"990902", material:"Maleta", codigo:"EX0010", qtd:1}]};
  if(p==="/api/representante/links") return (["B", "C", "E"].indexOf(window.__exemploCen)>=0) ? {itens:[]} : {itens:[{id:"LEXEMPLO1", valor:1500, saldo:1500, usavel:true, parcelas:3, bandeira:"Visa", pagoEm:iso(-1), cnpjId:"", meio:"Link", acertoId:"", comprovante:null}]};
  if(p==="/api/representante/peca"){ var cq = String(q.get("q")||"").toUpperCase(), ach = null; condicionaisBase().concat([kitNovoBase()]).forEach(function(c){ c.grupos.forEach(function(g){ g.itens.forEach(function(i){ if(!ach && (i.codigo===cq || i.barras===cq)) ach = i; }); }); }); return ach ? {achou:true, codigo:ach.codigo, desc:ach.desc, valor:ach.valor, historico:[{numero:"990001", emissao:iso(-60), status:"A", enviada:1, vendida:0, devolvida:1}]} : {achou:true, codigo:cq||"CL1001", desc:"PEÇA DE EXEMPLO", valor:49.9, historico:[]}; }   // preço real da peça quando o código está nas condicionais da simulação
  return null;
}
function ativarTravas(){
  if(typeof window==="undefined" || window.__exemploTravas || !/[?&]exemplo=1/.test(window.location.search)) return;
  window.__exemploTravas = true; var real = window.fetch.bind(window);
  var json = function(o){ return Promise.resolve(new Response(JSON.stringify(o), {status:200, headers:{"Content-Type":"application/json"}})); };
  window.fetch = function(url, opt){
    var m = String((opt && opt.method) || (url && url.method) || "GET").toUpperCase(), href = typeof url==="string" ? url : (url && url.url) || "";
    if(m!=="GET" && m!=="HEAD" && href.indexOf("/api/auth")<0) return json({ok:true, versao:0, exemplo:true});   // nada grava durante a simulação
    if(m==="GET"){ var r = resposta(href); if(r) return json(r); }
    return real(url, opt);
  };
}
ativarTravas();
export { ativarTravas, COD as COD_EXEMPLO };

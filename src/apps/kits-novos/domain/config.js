// Sorelly Admin · kits novos Curitiba — domain/config.js
// Extraído de sorelly_admin_kits_novos_curitiba.html sem alterar o corpo das funções.

var CFG0 = {
  prazos:{cadastrada:1, liberado:2, solicitado:1, aceito:1, contato:1, agendado:2, montando:1, bipado:3, retirado:1, entregue:3},
  motivosCancel:["Revendedora n\u00e3o responde","N\u00e3o tem mais interesse","Fica desmarcando com a representante","Cadastro reprovado","Endere\u00e7o inv\u00e1lido"],
  ocultarApos:7, valorPadrao:7000, metaDias:7, maxDesmarcacoes:3, campanhas:{},
  // recusas no app (ou por WhatsApp) que bloqueiam a representante para novos kits, contadas desde o último desbloqueio; repBloq = ajuste manual por representante
  // {nome:{bloq:true|null, desde:"AAAA-MM-DD"}} (true força o bloqueio; desde = último desbloqueio, recusas antes dele não contam). Como no admin antigo (25/11/2026).
  recusasBloqueio:2, repBloq:{},
  prazosVer:2   // versão dos prazos (01/12/2026): 2 = Liberado em 2 dias. Cópia salva sem esta marca (ou com número menor) recebe o prazo novo de Liberado uma vez; depois vale o que o Configurador gravar
};
// Mescla o cfg salvo (servidor ou navegador) com o padrão. O prazo antigo de Liberado (1 dia) salvo no servidor NÃO sobrescreve a regra nova de 2 dias (Marcus, 01/12/2026).
// Prazos em dias CORRIDOS. PENDENTE de decisão do Marcus: contar em dias ÚTEIS (ajuste só em diasNaEtapa, em etapas.js).
function cfgMesclado(salvo){
  var s = salvo || {}, m = Object.assign({}, CFG0, s, {prazos:Object.assign({}, CFG0.prazos, s.prazos)});
  if((s.prazosVer || 1) < CFG0.prazosVer) m.prazos.liberado = CFG0.prazos.liberado;
  m.prazosVer = CFG0.prazosVer;
  return m;
}
// an\u00fancio: "An\u00fancio" + entId, ou o ID do an\u00fancio do Meta direto na entrada (como a planilha e a Kommo gravam: "120251989668640131")
function ehIdAnuncio(t){ return /^\d{12,}$/.test(String(t||"")); }
function nomeEntrada(c, cfg){ var id = ehIdAnuncio(c.ent) ? c.ent : c.ent==="An\u00fancio" ? c.entId : ""; if(!id) return c.ent; var n = ((cfg && cfg.campanhas) || {})[id]; return n ? n : "An\u00fancio "+String(id).slice(-4); }
var USUARIOS = [{id:"michele", nome:"Michele", papel:"Kits novos"},{id:"nickolas", nome:"Nickolas", papel:"Supervisor"},{id:"camilly", nome:"Camilly", papel:"Cadastro"}];
function listaDe(dados, campo){ var c = {}; dados.forEach(function(x){ if(x[campo]) c[x[campo]] = (c[x[campo]]||0)+1; });
  return Object.keys(c).sort(function(a,b){return c[b]-c[a];}); }

// Recusas gravadas nos kits (recs: pelo app, gravada pelo servidor, ou por WhatsApp, no diálogo Recusou): [{rep, iso, motivo, via, kit, nome}]
function recusasDosKits(dados){ var o = []; (dados||[]).forEach(function(c){ (c.recs||[]).forEach(function(r){ o.push(Object.assign({kit:c.id, nome:c.nome}, r)); }); }); return o; }
// Representante bloqueada para novos kits? Ajuste manual vence; sem ajuste, conta as recusas (lista {rep, iso}) desde o último desbloqueio.
function repBloqueada(nome, cfg, recusas){
  if(!nome || /^Sorelly/.test(nome)) return false;
  var aj = ((cfg && cfg.repBloq) || {})[nome];
  if(aj && aj.bloq===true) return true;
  if(aj && aj.bloq===false) return false;
  var desde = (aj && aj.desde) || "", limite = (cfg && cfg.recusasBloqueio) || 2;
  return (recusas||[]).filter(function(r){ return r.rep===nome && (!desde || String(r.iso||"")>=desde); }).length >= limite;
}

export { CFG0, cfgMesclado, ehIdAnuncio, nomeEntrada, recusasDosKits, repBloqueada, USUARIOS, listaDe };

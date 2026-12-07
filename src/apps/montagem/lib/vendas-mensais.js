// Sorelly Admin · montagem — lib/vendas-mensais.js
// Base da média do kit de UMA ou de várias revendedoras: últimos 4 acertos (com data), venda no app e se o histórico cobre a janela de 12 meses.
// 02/12/2026: lê a rota /api/media-kit (só leitura), a MESMA do valor automático do kit (lib/condicionais-kits.js). Antes a ficha lia a lista do admin das
// representantes (/api/representante/revendedoras), que recusa conta de funcionária (só Diretoria e a própria representante): a ficha ficava sem acertos para a supervisão.
// A revendedora é achada pelo CÓDIGO (nunca pelo nome, para não ligar o kit à pessoa errada).
import { apiAtiva, chamar, repCodDaConta } from "@/apps/montagem/lib/api";
import { useEffect, useState } from "@/shared/react";

var GUARDA = {}, VALE = 60000;   // "cods|rep" -> {em, p}: a rota já guarda a venda do app 60 s no servidor
/** Promise da resposta da rota: {itens:{cod:{acertos, app}}, hist:{desde, corte, completo}}. rep = código da representante na DevMaster (lê a venda do ciclo dela). */
function buscarMediaKit(cods, rep){
  var lista = (cods || []).map(function(c){ return String(c || "").replace(/\D/g, ""); }).filter(Boolean);
  var k = lista.join(",")+"|"+(rep || ""), g = GUARDA[k];
  if(g && Date.now()-g.em < VALE) return g.p;
  // 07/12/2026: a conta de representante lê a MESMA base por /api/representante/media-kit (uma revendedora, só da carteira dela); a equipe segue em /api/media-kit
  var url = repCodDaConta() && lista.length===1 ? "/representante/media-kit?cod="+lista[0] : "/media-kit?cods="+lista.join(",")+(rep ? "&reps="+encodeURIComponent(rep) : "");
  var p = chamar("GET", url).catch(function(){ delete GUARDA[k]; return null; });
  GUARDA[k] = {em:Date.now(), p:p};
  return p;
}
/** Entrada de calculoMediaKit para um código, a partir da resposta da rota: {acertos, vendaApp, info} ou null (sem dados). */
function entradaMedia(r, codRev){
  var c = String(codRev || "").replace(/\D/g, ""), it = r && r.itens ? r.itens[c] : null;
  if(!it) return null;
  return {acertos:it.acertos || [], vendaApp:it.app && typeof it.app.venda==="number" ? it.app.venda : null,
    info:{appAcerto:it.app ? it.app.acerto : null, appEm:it.app ? it.app.em : null, histCompleto:!!(r.hist && r.hist.completo)}};
}

// ÚLTIMO VALOR BOM por revendedora (07/12/2026, cache de vendas): reabrir a ficha, trocar o agendamento ou voltar à tela mostra NA HORA o que já foi lido
// e atualiza por trás. Falha na atualização mantém o último valor bom (nunca troca por zero nem por "Sem informação").
var ULTIMO = {};   // "cod|vendedor" -> entrada de entradaMedia
/** {estado:"carregando"|"ok"|"sem-dados", acertos, vendaApp, info}. "sem-dados" = servidor fora ou kit sem código DevMaster: a ficha mostra "Sem informação", nunca zero. */
function useVendasMensais(rep, vendedor, codRev){
  var chave = String(codRev || "").replace(/\D/g, "")+"|"+(vendedor || "");
  var st = useState(function(){ return ULTIMO[chave] ? Object.assign({estado:"ok"}, ULTIMO[chave]) : {estado:"carregando"}; }), r = st[0], set = st[1];
  useEffect(function(){
    var vivo = true;
    if(!codRev || !apiAtiva()){ set({estado:"sem-dados"}); return; }
    var guardado = ULTIMO[chave];
    set(guardado ? Object.assign({estado:"ok"}, guardado) : {estado:"carregando"});
    buscarMediaKit([codRev], vendedor).then(function(d){
      if(!vivo) return;
      var x = entradaMedia(d, codRev);
      if(x) ULTIMO[chave] = x;
      set(x ? Object.assign({estado:"ok"}, x) : ULTIMO[chave] ? Object.assign({estado:"ok"}, ULTIMO[chave]) : {estado:"sem-dados"});
    });
    return function(){ vivo = false; };
  }, [rep, vendedor, codRev]);   // eslint-disable-line react-hooks/exhaustive-deps
  return r;
}

export { useVendasMensais, buscarMediaKit, entradaMedia };

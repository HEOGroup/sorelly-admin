// Sorelly Admin — lib/condicionais-kits.js
// Liga a DevMaster ao kit (16/11/2026, Marcus: "liga as condicionais"). Para cada kit que ainda não começou a ser montado e que tem o código da
// revendedora na DevMaster (kit.codRev), busca as condicionais ABERTAS (rota /api/condicionais-kits, só leitura) e grava os números no kit
// (ação KIT_COND_NUMS), junto com a base da média (últimos 4 acertos e venda do app, rota /api/media-kit, 02/12/2026: a MESMA da Ficha da revendedora), de onde sai o valor automático do kit. Daí a funcionária de condicionais, a montadora e a bipadora conferem os números reais. Cada kit é buscado uma vez.
import { apiAtiva, chamar } from "@/apps/montagem/lib/api";
import { useEffect, useRef } from "@/shared/react";
import { buscarMediaKit, entradaMedia } from "@/apps/montagem/lib/vendas-mensais";

var TIPOS = {acerto_kit:1, acerto_kit_exp:1, reposicao:1};   // kit novo não tem condicional antes da entrega; condicional/saiu vêm por outro caminho
var ANTES_DA_MONTAGEM = {semvalor:1, pendente:1, precond:1};

function useCondicionaisKits(s, d){
  var feito = useRef({});
  useEffect(function(){
    if(!s.logado || !apiAtiva() || !(s.kits||[]).length) return;
    var hoje = new Date(Date.now() - 3*3600000).toISOString().slice(0, 10);   // dia de Brasília
    var porId = {}; (s.listagens||[]).forEach(function(l){ porId[l.id] = l; });
    var alvo = s.kits.filter(function(k){
      var l = porId[k.lid];
      // base antiga (3 vendas): kit sem valor só renova a base; kit com valor AUTOMÁTICO (não manual) passa para a regra de 4 acertos (ordem do Marcus de 02/12/2026, reducer KIT_COND_NUMS)
      var baseVelha = (k.status==="semvalor" || (k.defAuto===true && !k.manual && k.valor!=null)) && k.cond && k.cond.valorBuscaEm && k.cond.mediaRegra!==4;
      var semValor = k.status==="semvalor" && k.valor==null;   // 07/12/2026: kit sem valor busca a média de novo (uma vez por sessão) até receber o valor automático
      return k.codRev && TIPOS[k.tipoKit] && ANTES_DA_MONTAGEM[k.status] && (!(k.cond && k.cond.condBuscaEm) || !(k.cond && k.cond.valorBuscaEm) || k.cond.condRegra!==4 || baseVelha || semValor) &&!feito.current[k.id] && l && !l.fechada && String(l.data) >= hoje;
    });
    if(!alvo.length) return;
    alvo.forEach(function(k){ feito.current[k.id] = 1; });
    var cods = [], vistos = {}; alvo.forEach(function(k){ var c = String(k.codRev).replace(/\D/g, ""); if(c && !vistos[c]){ vistos[c] = 1; cods.push(c); } });
    // base da média por representante (a venda do ciclo do app é lida pelo código dela, igual à ficha)
    var repDe = function(k){ return (porId[k.lid] && porId[k.lid].repCod) || ""; }, grupos = {}, medias = {};
    alvo.forEach(function(k){ var c = String(k.codRev).replace(/\D/g, ""), g = grupos[repDe(k)] = grupos[repDe(k)] || []; if(c && g.indexOf(c)<0) g.push(c); });
    Object.keys(grupos).forEach(function(rp){
      var cs = grupos[rp], ps = []; for(var j = 0; j < cs.length; j += 100) ps.push(buscarMediaKit(cs.slice(j, j + 100), rp));
      medias[rp] = Promise.all(ps).then(function(rs){ if(rs.some(function(x){ return !x; })) return null; var m = {itens:{}, hist:rs[0].hist}; rs.forEach(function(x){ Object.assign(m.itens, x.itens); }); return m; });
    });
    for(var i = 0; i < cods.length; i += 100){
      (function(lote){
        chamar("GET", "/condicionais-kits?cods="+lote.join(",")).then(function(r){
          alvo.forEach(function(k){
            var c = String(k.codRev).replace(/\D/g, ""); if(lote.indexOf(c) < 0 || !r || !r.cods) return;
            medias[repDe(k)].then(function(m){
              var x = m ? (entradaMedia(m, c) || {acertos:[], vendaApp:null, info:{histCompleto:!!(m.hist && m.hist.completo)}}) : undefined;
              d({type:"KIT_COND_NUMS", kitId:k.id, conds:r.cods[c] || [], media:x});   // sem a base da média (rota fora), só as condicionais seguem; o valor fica para a supervisão
            });
          });
        }).catch(function(){ alvo.forEach(function(k){ delete feito.current[k.id]; }); });   // sem servidor ou sem permissão: tenta de novo na próxima mudança
      })(cods.slice(i, i + 100));
    }
  }, [s.kits, s.listagens, s.logado]);   // eslint-disable-line react-hooks/exhaustive-deps
}

export { useCondicionaisKits };

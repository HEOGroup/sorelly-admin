// COMPROVANTE TROCADO NO ATENDIMENTO INTERNO (Lucas, 23/12/2026, acerto 001361). O atendimento anexou a foto de outra revendedora e trocou um minuto depois;
// Negociações e a Conferência de pagamentos copiavam a foto só na primeira vez e ficavam com a antiga (conta e valor lidos no arquivo errado).
// Agora o lançamento acompanha o arquivo da parte dele no acerto. Muda SÓ o arquivo: valor, conta, data, fornecedor e situação ficam.
// NÃO muda: já conferido; retirado; arquivo anexado direto em Negociações (arqKey); foto tirada do acerto sem outra no lugar; parte que não bate com o valor do lançamento.
// Tela atrasada: o arquivo substituído fica em l.compAntes e não volta sozinho. Só volta quando esta tela VÊ a parte mudar para ele (antes = lancFin de antes da mudança).
// Representante tem regra própria (sincCompTrocado, no reducer). Função pura: devolve o pf novo, ou o mesmo pf quando nada muda.
import { ehLinkArquivo } from "@/apps/montagem/lib/arquivo";

var cent = function(v){ return Math.round((Number(v)||0)*100); };
var parteDe = function(lancFin, lf){ var x = (lancFin||[]).find(function(z){ return z && z.internoId===lf.internoId; }), li = x && (x.linhas||[])[lf.li]; return (li && (li.partes||[])[lf.k]) || null; };
var urlDe = function(p){ return (p && p.comprovante && p.comprovante.url) || ""; };
var mesmaParte = function(a, b){ return a.internoId===b.internoId && a.li===b.li && a.k===b.k; };

function acompanharCompInterno(pf, lancFin, antes){
  if(!pf || !Array.isArray(pf.lancamentos) || !(lancFin||[]).length) return pf;
  var mudou = false, ls = pf.lancamentos.map(function(l){
    if(!l || !l.lf || !l.lf.internoId || l.lf.repId || l.arqKey || l.arqId || l.conferido || l.retirado || l.aguardaComp || !ehLinkArquivo(l.arqData)) return l;
    var pt = parteDe(lancFin, l.lf), url = urlDe(pt); if(!ehLinkArquivo(url) || url===l.arqData) return l;
    // a parte tem de ser a deste pagamento: mesmo valor, ou a soma dos pedaços quando o pagamento foi dividido entre dois vencimentos
    var soma = pf.lancamentos.reduce(function(t, x){ return t+(x && x.lf && !x.retirado && x.fornId===l.fornId && mesmaParte(x.lf, l.lf) ? cent(x.valor) : 0); }, 0);
    if(cent(pt.valor)!==cent(l.valor) && cent(pt.valor)!==soma) return l;
    var velhas = l.compAntes || [], viuMudar = !!antes && urlDe(parteDe(antes, l.lf))===l.arqData;
    if(velhas.indexOf(url)>=0 && !viuMudar) return l;
    mudou = true;
    return Object.assign({}, l, {arqData:url, arqNome:pt.comprovante.nome || "comprovante", arqTipo:"", compAntes:velhas.filter(function(u){ return u!==url && u!==l.arqData; }).concat(l.arqData)}); });
  return mudou ? Object.assign({}, pf, {lancamentos:ls}) : pf;
}

export { acompanharCompInterno };

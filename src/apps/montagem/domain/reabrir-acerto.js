// REABERTURA DO ACERTO POR 60 MINUTOS (07/12/2026, diretoria: "as representantes precisam ter autonomia para corrigir os próprios acertos").
// Regras puras, usadas pelo servidor (src/server/rep-reabrir.js e rep-gravar.js) e pela tela (mobile/representante.js, state/reducer.js). Teste: node scripts/testar-reabrir-acerto.mjs
//   - A janela começa na PRIMEIRA finalização e não reinicia: reabrir e finalizar de novo não dá mais 60 minutos.
//   - O acerto reaberto é o MESMO: mesmo código (id) e mesmo número. Ao finalizar de novo, o registro guardado volta a valer com os dados corrigidos.
//   - Para nada contar duas vezes, a reabertura DESFAZ o que a finalização tinha lançado fora do acerto: dívida anterior abatida, crédito de garantia usado e link de pagamento usado.
//     Os pagamentos (Pix, cartão, dinheiro) ficam no Direcionar pelo mesmo código (pid): não são apagados nem duplicados.
var JANELA_REABRIR_MS = 60*60*1000;
var r2 = function(n){ return Math.round((Number(n)||0)*100)/100; };

// hora da primeira finalização (ms): carimbo do servidor; registro antigo: a hora em que o servidor recebeu; por último, a hora do próprio código (AC + milissegundos)
function primeiraFinalizacaoDe(reg, id){
  if(!reg) return 0;
  var t = Date.parse(reg.primeiraFinalizacaoEm || reg.recebidoEm || ""); if(Number.isFinite(t) && t>0) return t;
  var m = /^AC(\d{13})$/.exec(String(id || reg.id || "")); return m ? Number(m[1]) : 0;
}
// minutos que faltam para o prazo acabar (1 a 60); -1 = prazo encerrado ou sem hora conhecida
function minutosParaReabrir(reg, agora, id){
  var t0 = primeiraFinalizacaoDe(reg, id); if(!t0) return -1;
  var resta = t0+JANELA_REABRIR_MS-agora; return resta>0 ? Math.ceil(resta/60000) : -1;
}
// acerto ANTIGO sem o que o acerto `id` abateu da dívida dele (pagamento extra "deAcerto" e baixa da dívida lançada à mão). Devolve o mesmo objeto se nada muda.
function semAbatimentoDe(reg, id){
  if(!reg || typeof reg!=="object") return reg; var n = reg, de = function(p){ return !!(p && p.deAcerto===id); };
  if(Array.isArray(reg.pagamentos) && reg.pagamentos.some(de)) n = Object.assign({}, n, {pagamentos:reg.pagamentos.filter(function(p){ return !de(p); })});
  var m = reg.dividaManual;
  if(m && Array.isArray(m.pagamentos) && m.pagamentos.some(de)){ var sai = m.pagamentos.filter(de).reduce(function(t, p){ return t+(Number(p.valor)||0); }, 0);
    n = Object.assign({}, n, {dividaManual:Object.assign({}, m, {pago:r2(Math.max(0, (Number(m.pago)||0)-sai)), pagamentos:m.pagamentos.filter(function(p){ return !de(p); })})}); }
  return n;
}
function tirarAbatimentosDoAcerto(lista, id){ return (lista||[]).map(function(r){ return r && r.id!==id ? semAbatimentoDe(r, id) : r; }); }
// créditos de garantia usados por este acerto (ou por este kit) voltam a ficar livres; a marca "liberado" guarda o motivo. {creditos, mudou}
function liberarCreditosDoAcerto(creditos, acertoId, kitId, agora){
  var mudou = false;
  var out = (creditos||[]).map(function(c){ var u = c && c.usado; if(!u || !((acertoId && u.acertoId===acertoId) || (kitId && u.kitId===kitId))) return c;
    mudou = true; return Object.assign({}, c, {usado:null, liberado:{em:agora, acertoId:acertoId||"", kitId:kitId||"", motivo:"Acerto reaberto pela representante"}}); });
  return {creditos:out, mudou:mudou};
}
// links de pagamento marcados como usados neste acerto voltam a "pago, sem uso". Devolve o lp novo, ou o mesmo se nada muda.
function liberarLinksDoAcerto(lp, acertoId, agora, por){
  if(!lp || !Array.isArray(lp.solicitacoes) || !acertoId || !lp.solicitacoes.some(function(x){ return x && x.acertoId===acertoId; })) return lp;
  return Object.assign({}, lp, {solicitacoes:lp.solicitacoes.map(function(x){ if(!x || x.acertoId!==acertoId) return x;
    var y = Object.assign({}, x, {historico:(x.historico||[]).concat([{em:agora, por:por||"—", de:x.status, para:x.status, nota:"Acerto reaberto: o link volta a ficar disponível"}])});
    delete y.acertoId; delete y.usadoEm; delete y.usadoValor; delete y.excedente; return y; })});
}
// o que fica guardado no histórico de cada reabertura (os números de ANTES da correção)
function resumoParaHistorico(reg){
  reg = reg || {};
  return {valorAcerto:r2(reg.valorAcerto), totalAPagar:reg.totalAPagar==null ? null : r2(reg.totalAPagar), pendente:r2(reg.pendente), comissao:r2(reg.comissao), vendaBruta:r2(reg.vendaBruta), abatidoDivida:r2(reg.abatidoDivida), garantiaUsada:r2(reg.garantiaUsada),
    pagamentos:(Array.isArray(reg.pagamentos) ? reg.pagamentos : []).map(function(p){ return {pid:(p && p.pid) || "", forma:(p && p.forma) || "", valor:r2(p && p.valor)}; })};
}
// registro que a tela mandou ao FINALIZAR DE NOVO, com os carimbos que só o servidor escreve (a tela nunca muda a primeira finalização nem o histórico)
function carimbarRefinalizacao(novo, guardado, agoraIso){
  var hist = (Array.isArray(guardado.reaberturas) ? guardado.reaberturas : []).slice(), ult = hist.length-1;
  if(ult>=0 && !hist[ult].refinalizadoEm) hist[ult] = Object.assign({}, hist[ult], {refinalizadoEm:agoraIso, depois:resumoParaHistorico(novo)});
  var out = Object.assign({}, novo, {primeiraFinalizacaoEm:guardado.primeiraFinalizacaoEm || guardado.recebidoEm || agoraIso, reaberturas:hist});
  delete out.cancelado; return out;
}

export { JANELA_REABRIR_MS, primeiraFinalizacaoDe, minutosParaReabrir, semAbatimentoDe, tirarAbatimentosDoAcerto, liberarCreditosDoAcerto, liberarLinksDoAcerto, resumoParaHistorico, carimbarRefinalizacao };

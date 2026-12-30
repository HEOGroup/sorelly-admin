// Sorelly Admin · montagem — domain/anexo-rep-lancamento.js
// ANEXO QUE FICOU NA ORIGEM (20/12/2026, rodada do Direcionar). A representante anexa o comprovante no pagamento do acerto (acertoForm.pagamentos[].anexo).
// O arquivo fica guardado no rascunho e no acerto gravado. O lançamento do Financeiro (lf_LFR_P<kit>.linhas[].partes[].comprovante) recebe a cópia por outro caminho
// (REP_PAG comprovante → envio do módulo pag). Quando esse envio se perde (leitura do servidor chega antes do envio, sinal fraco, aparelho trocado), o Financeiro fica
// esperando um arquivo que já foi enviado. Aqui o servidor confere a ORIGEM e completa o lançamento.
// Regras:
//   · anexo tardio: parte sem arquivo e sem confirmação recebe o arquivo da origem (mesmo código do pagamento, pid);
//   · troca: só quando a origem é o ACERTO GRAVADO, o pagamento ainda pode trocar (sem parte confirmada, sem recebimento, sem comprovante tratado pela direção)
//     e o arquivo da origem nunca saiu deste pagamento. O rascunho nunca troca arquivo (pode estar atrás do lançamento);
//   · nunca cria pedido, nunca muda valor, conta, divisão nem confirmação; pedido cancelado não é tocado; arquivo marcado como incorreto não volta;
//   · a leitura antiga (marcas do robô com outro arquivo) sai SÓ da parte que mudou de arquivo e fica guardada em leituraVelha; o histórico da troca fica em compTrocas.
// Peça pura (sem banco e sem tela). Quem lê a origem e grava é src/server/rep-pag.js (levarAnexosDaOrigem).
import { comprovantePrincipal, maisTroca, mesmoArq, podeTrocarComprovante } from "./comprovantes-rep.js";

// nome do arquivo guardado ("ar_<hash>.<ext>") de um comprovante {url} ou de um anexo {dados}; "" quando não é link do servidor
export function arquivoDe(c){ var m = /\/api\/arquivo\/([A-Za-z0-9_-]+(?:\.[A-Za-z0-9]+)?)$/.exec(String((c && (c.url || c.dados)) || "")); return m ? m[1] : ""; }
// anexo da origem ({nome, tipo, dados, tamanho}) no formato do lançamento ({nome, url}). Anexo do setor de links ({link}, sem arquivo) não entra.
export function comprovanteDoAnexo(an){
  if(!an || typeof an!=="object" || !an.nome) return null;
  var url = typeof an.dados==="string" && an.dados ? an.dados : typeof an.url==="string" ? an.url : "";
  return url ? {nome:String(an.nome).slice(0, 200), url:url} : null;
}
// origem que vale: o acerto gravado (não cancelado nem apagado); sem ele, o rascunho. Devolve {de:"acerto"|"rascunho"|"", lista:[pagamentos com pid]}
export function pagamentosDaOrigem(acerto, rascunho){
  var a = acerto && !acerto._apagado && !acerto.cancelado && Array.isArray(acerto.pagamentos) ? acerto : null;
  var f = !a && rascunho ? (rascunho.acertoForm || rascunho) : null, ls = a ? a.pagamentos : f && Array.isArray(f.pagamentos) ? f.pagamentos : [];
  return {de:a ? "acerto" : f ? "rascunho" : "", lista:ls.filter(function(p){ return p && p.pid; })};
}
// a parte mudou de arquivo: as marcas da leitura do arquivo antigo (robô) saem desta parte e ficam em leituraVelha (até 10)
var CAMPOS_LEITURA = ["ia", "iaConta", "iaAviso"];
export function semLeituraVelha(q, novo, ts){
  if(!q) return q;
  var arq = arquivoDe(novo), sai = {}, n = 0;
  CAMPOS_LEITURA.forEach(function(f){ if(q[f] && typeof q[f]==="object" && q[f].arq && q[f].arq!==arq){ sai[f] = q[f]; n++; } });
  if(!n) return q;
  var o = Object.assign({}, q); Object.keys(sai).forEach(function(f){ delete o[f]; });
  o.leituraVelha = (q.leituraVelha || []).concat([{ts:ts || Date.now(), motivo:"comprovante trocado", campos:sai}]).slice(-10);
  return o;
}
// linha depois de uma troca feita por outro caminho (trocarPrincipal): tira a leitura velha das partes cujo arquivo mudou
export function linhaSemLeituraVelha(antes, depois, ts){
  if(!antes || !depois || antes===depois || !Array.isArray(depois.partes)) return depois;
  var mudou = false, partes = depois.partes.map(function(q, j){
    var a = (antes.partes || [])[j]; if(!q || !a || q.ok || !q.comprovante || mesmoArq(a.comprovante, q.comprovante)) return q;
    var r = semLeituraVelha(q, q.comprovante, ts); if(r!==q) mudou = true; return r; });
  return mudou ? Object.assign({}, depois, {partes:partes}) : depois;
}
var ehPagamento = function(l){ return !!l && !!l.pid && !l.isento && (!l.tipo || l.tipo==="pagamento" || l.tipo==="brinde") && Array.isArray(l.partes); };
var jaSaiuDaLinha = function(l, c){ return l.partes.some(function(q){ return q && ((q.compTrocas || []).some(function(t){ return t && mesmoArq(t.de, c); }) || (q.compHist || []).some(function(h){ return h && (mesmoArq(h.de, c) || mesmoArq(h.para, c)); })); }); };
var estaNaLinha = function(l, c){ return l.partes.some(function(q){ return q && [q.comprovante].concat(q.extras || []).some(function(x){ return mesmoArq(x, c); }); }); };
// o pedido do Direcionar acompanha o arquivo: ganha o nome e a hora de entrada na Conferência. Pix que ainda estava na fila segue a regra de 07/12/2026 (Pix já pago não pede direcionamento).
function pedidoComArquivo(dp, c, ts, troca){
  if(!dp || dp.status==="cancelado" || dp._apagado) return dp;
  var tem = !!(dp.comprovante && dp.comprovante.nome);
  if(tem && (!troca || dp.comprovante.nome===c.nome)) return dp;
  if(tem) return Object.assign({}, dp, {comprovante:Object.assign({}, dp.comprovante, {nome:c.nome}, dp.comprovante.url ? {url:c.url || null} : {})});   // troca: situação e hora de entrada ficam
  var soPix = dp.status==="fila" && dp.forma==="pix" && !(Array.isArray(dp.partes) && dp.partes.some(function(z){ return z && z.forma && z.forma!=="pix"; }));
  return Object.assign({}, dp, {comprovante:{nome:c.nome}, comprovanteEm:ts}, soPix ? {status:"direcionado", semDirecionamento:true, confirmadoPor:"Automático · Pix já pago (comprovante enviado)", confirmadoEm:ts} : {});
}
// lf = lançamento da representante | pagamentos = lista da origem | o = {de:"acerto"|"rascunho", dps:{pid: pedido}, ts, por}
// Devolve {lf, dps:{pid: pedido mudado}, feitos:[{pid, tipo:"tardio"|"troca", partes, de, para}], pulados:[{pid, motivo}]}. lf é o MESMO objeto quando nada muda.
export function levarAnexosAoLancamento(lf, pagamentos, o){
  o = o || {}; var ts = o.ts || Date.now(), dps = o.dps || {}, feitos = [], pulados = [], dpsNovos = {};
  if(!lf || lf._apagado || lf.cancelado || !Array.isArray(lf.linhas)) return {lf:lf, dps:dpsNovos, feitos:feitos, pulados:pulados};
  var porPid = {}; (pagamentos || []).forEach(function(p){ if(p && p.pid) porPid[String(p.pid)] = p; });
  var linhas = lf.linhas.map(function(l){
    if(!ehPagamento(l)) return l;
    var p = porPid[String(l.pid)], c = p ? comprovanteDoAnexo(p.anexo) : null; if(!c) return l;
    var dp = dps[l.pid] || null, pula = function(m){ pulados.push({pid:l.pid, motivo:m}); return l; };
    if(estaNaLinha(l, c)) return l;   // já chegou
    if(dp && (dp.status==="cancelado" || dp._apagado)) return pula("pedido cancelado");
    if(dp && dp.comprovanteIncorreto && dp.comprovanteIncorreto.nome===c.nome) return pula("arquivo marcado como incorreto");
    if(jaSaiuDaLinha(l, c)) return pula("arquivo já substituído neste pagamento");
    var atual = comprovantePrincipal(l), troca = !!atual;
    if(troca && o.de!=="acerto") return pula("lançamento com outro arquivo; o rascunho não troca");
    if(troca && !podeTrocarComprovante(l, dp)) return pula("pagamento confirmado ou comprovante tratado pelo financeiro");
    var n = 0, partes = l.partes.map(function(q){
      if(!q || q.ok) return q;
      if((q.compHist || []).length) return q;   // comprovante tratado pela direção: só a rota da direção mexe (o servidor desfaria a mudança)
      if(!(q.comprovante && q.comprovante.nome)){ n++; return semLeituraVelha(Object.assign({}, q, {comprovante:c, compOrigem:{de:o.de || "", ts:ts, por:o.por || ""}}), c, ts); }
      if(!troca || !mesmoArq(q.comprovante, atual)) return q;
      n++; return semLeituraVelha(Object.assign({}, q, {comprovante:c, compOrigem:{de:o.de || "", ts:ts, por:o.por || ""}, compTrocas:maisTroca(q.compTrocas, atual, c, {ts:ts, por:o.por || ""})}), c, ts);
    });
    if(!n) return pula("pagamento já confirmado ou comprovante tratado pela direção");
    feitos.push({pid:l.pid, tipo:troca ? "troca" : "tardio", partes:n, de:troca ? {nome:atual.nome, url:atual.url || null} : null, para:c});
    if(dp){ var d2 = pedidoComArquivo(dp, c, ts, troca); if(d2!==dp) dpsNovos[l.pid] = d2; }
    return Object.assign({}, l, {partes:partes});
  });
  return {lf:feitos.length ? Object.assign({}, lf, {linhas:linhas}) : lf, dps:dpsNovos, feitos:feitos, pulados:pulados};
}
// PAGAMENTO EXCLUÍDO E LANÇADO DE NOVO (29/12/2026). A representante exclui o pagamento e lança outro no lugar (código novo, com o anexo) depois do lançamento finalizado.
// O pedido novo nasce no Direcionar, mas a linha dele não entra no lançamento; a linha antiga fica apontando para o pedido cancelado. Aqui, só a partir do ACERTO GRAVADO:
//   · pagamento da origem com pedido ativo (fila ou direcionado) e sem linha no lançamento ganha a linha (valor, forma e parcelas do PEDIDO; o arquivo entra depois por levarAnexosAoLancamento);
//   · linha morta sai: pedido cancelado, código fora da origem, sem parte confirmada, sem arquivo, sem extra, sem edição da direção. Linha com dinheiro ou confirmação nunca sai;
//   · reprocessar não duplica (a linha já existe). o = {de:"acerto", dps:{pid: pedido} dos códigos da origem E das linhas, ts}
export function relancarLinhasDaOrigem(lf, pagamentos, o){
  o = o || {}; var ts = o.ts || Date.now(), dps = o.dps || {}, feitos = [];
  if(o.de!=="acerto" || !lf || lf._apagado || lf.cancelado || !Array.isArray(lf.linhas)) return {lf:lf, feitos:feitos};
  var naOrigem = {}, noLf = {}, ret = (lf.edAcerto && lf.edAcerto.retirados) || {};
  (pagamentos || []).forEach(function(p){ if(p && p.pid) naOrigem[String(p.pid)] = p; });
  lf.linhas.forEach(function(l){ if(l && l.pid) noLf[String(l.pid)] = 1; });
  var novos = Object.keys(naOrigem).filter(function(pid){ var d = dps[pid];
    return !noLf[pid] && !ret[pid] && d && d.origem==="rep" && !d._apagado && (d.status==="fila" || d.status==="direcionado") && Number(d.valor)>0; });
  if(!novos.length) return {lf:lf, feitos:feitos};
  var morta = function(l){ var d = l && l.pid ? dps[String(l.pid)] : null;
    return ehPagamento(l) && !naOrigem[String(l.pid)] && !!d && d.status==="cancelado" && !l.edAc && !l.edPag
      && !l.partes.some(function(q){ return q && (q.ok || (q.comprovante && q.comprovante.nome) || (q.extras || []).length || (q.compHist || []).length); }); };
  var saem = lf.linhas.filter(morta), linhas = lf.linhas.filter(function(l){ return saem.indexOf(l)<0; });
  // TRAVA: só SUBSTITUI. Sem linha morta para sair (lançamento já conferido, pagamento juntado ou editado pela direção), nada entra: linha nova ali reabriria acerto confirmado e poderia contar o dinheiro duas vezes.
  if(!saem.length || lf.conferido) return {lf:lf, feitos:feitos};
  novos.forEach(function(pid){ var d = dps[pid], p = naOrigem[pid];
    linhas.push({tipo:"pagamento", forma:String(d.forma || p.forma || "pix"), valor:Number(d.valor), isento:false, pid:pid, parcelas:Math.max(1, Math.floor(Number(d.parcelas) || 1)), data:String(p.data || d.data || ""),
      pedidoTs:d.pedidoTs || d.ts || ts, enviada:false, relancada:{ts:ts, de:saem.map(function(l){ return String(l.pid); })}, partes:[{descricao:"", valor:Number(d.valor), comprovante:null, ok:false}]});
    feitos.push({pid:pid, tipo:"relancado", saiu:saem.map(function(l){ return String(l.pid); })}); });
  return {lf:Object.assign({}, lf, {linhas:linhas}), feitos:feitos};
}
// REFERÊNCIA COM ARQUIVO (29/12/2026). Um comprovante só vale quando aponta para um arquivo (endereço ou conteúdo). Só o nome não prova que o arquivo chegou.
export function comArquivo(c){ return !!(c && typeof c==="object" && c.nome && (c.url || c.dados)); }
// LINHA SEM CONTA NÃO PERDE O ARQUIVO (29/12/2026). Quando o pagamento fica de novo sem conta (pedidos juntados com o principal ainda na fila), as partes eram zeradas e o comprovante
// que a representante já tinha enviado sumia da linha. A linha fica com UMA parte pendente, sem conta, com o arquivo (os extras e o histórico de troca) da primeira parte que tinha arquivo.
// Sem arquivo nenhum: nenhuma parte, como antes. Nada é confirmado aqui.
export function partesSemConta(linha, valor){
  var ps = (linha && Array.isArray(linha.partes) ? linha.partes : []).filter(Boolean);
  var q = ps.filter(function(p){ return comArquivo(p.comprovante); })[0];
  if(!q) return [];
  var nova = {descricao:"", valor:Number(valor) || 0, comprovante:q.comprovante, ok:false};
  if((q.extras || []).length) nova.extras = q.extras;
  if((q.compTrocas || []).length) nova.compTrocas = q.compTrocas;
  if(q.compOrigem) nova.compOrigem = q.compOrigem;
  return [nova];
}
// Pedido já direcionado que recebe o comprovante pela tela da representante: o nome só entra quando o arquivo veio junto, no pedido ou na linha do MESMO pagamento.
// Devolve o comprovante a gravar no pedido, ou null (o pedido continua esperando; a linha com arquivo marca o pedido depois, por marcarPedidosComArquivo).
export function comprovanteParaPedido(compPedido, linha){
  if(!compPedido || typeof compPedido!=="object" || !compPedido.nome) return null;
  if(comArquivo(compPedido)) return compPedido;
  var p = linha && Array.isArray(linha.partes) ? comprovantePrincipal(linha) : null;
  return p && comArquivo(p) && p.nome===compPedido.nome ? compPedido : null;
}
// PEDIDO QUE ESPERA UM DOCUMENTO JÁ ENVIADO (29/12/2026). A linha do pagamento tem o arquivo e o pedido do Direcionar (ativo, do mesmo código) ficou sem o nome:
// o pedido ganha o nome e a hora de entrada na Conferência (mesma regra de pedidoComArquivo). Nunca troca nome que o pedido já tem, nunca toca em pedido cancelado
// e nunca repõe arquivo marcado como incorreto. dps = {pid: pedido}. Devolve {dps:{pid: pedido mudado}, feitos:[{pid, tipo:"pedido"}]}. Reprocessar não muda nada.
export function marcarPedidosComArquivo(lf, dps, o){
  o = o || {}; var ts = o.ts || Date.now(), novos = {}, feitos = [];
  if(!lf || lf._apagado || lf.cancelado || !Array.isArray(lf.linhas)) return {dps:novos, feitos:feitos};
  lf.linhas.forEach(function(l){
    if(!ehPagamento(l)) return;
    var d = (dps || {})[l.pid], c = comprovantePrincipal(l);
    if(!d || typeof d!=="object" || d._apagado || !comArquivo(c) || (d.status!=="fila" && d.status!=="direcionado") || (d.comprovante && d.comprovante.nome)) return;
    if(d.comprovanteIncorreto && d.comprovanteIncorreto.nome===c.nome) return;
    var d2 = pedidoComArquivo(d, c, ts, false); if(d2!==d){ novos[l.pid] = d2; feitos.push({pid:l.pid, tipo:"pedido"}); }
  });
  return {dps:novos, feitos:feitos};
}
// DOCUMENTO QUE SÓ ESTÁ EM NEGOCIAÇÕES (29/12/2026). O lançamento de Negociações nascido do pedido (origemPix = "r<código do pagamento>#<parte>") guarda o arquivo (arqKey).
// Monta a lista no formato da origem, para levarAnexosAoLancamento com de:"negociacoes": só preenche parte SEM arquivo (nunca troca).
// arquivoDaChave(arqKey) devolve {nome, url} ou null (quem chama lê o arquivo). Pedido com dois arquivos DIFERENTES em Negociações fica de fora: não dá para saber qual é o do pagamento.
export function pagamentosDeNegociacoes(lancamentos, arquivoDaChave){
  var porPid = {}, fora = {};
  (lancamentos || []).forEach(function(x){
    var m = x && !x._apagado && x.arqKey ? /^r([A-Za-z0-9]+)#\d+$/.exec(String(x.origemPix || "")) : null; if(!m) return;
    var a = arquivoDaChave ? arquivoDaChave(x.arqKey) : null; if(!a || !a.nome || !a.url) return;
    var pid = m[1], ja = porPid[pid];
    if(ja && ja.anexo.url!==a.url){ fora[pid] = 1; return; }
    if(!ja) porPid[pid] = {pid:pid, valor:Number(x.valor) || 0, anexo:{nome:String(a.nome).slice(0, 200), url:a.url}, pfId:x.id};
  });
  return Object.keys(porPid).filter(function(pid){ return !fora[pid]; }).map(function(pid){ return porPid[pid]; });
}
// DETECTOR (só leitura): o que a origem tem e o lançamento não. Mesma regra de levarAnexosAoLancamento, sem aplicar. Serve à auditoria dos casos antigos.
export function anexosPresosNaOrigem(lf, pagamentos, o){
  var r = levarAnexosAoLancamento(lf, pagamentos, o);
  return {levar:r.feitos, naoLevar:r.pulados};
}

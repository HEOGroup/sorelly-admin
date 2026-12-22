// Sorelly Admin · montagem — domain/comprovantes-rep.js
// MAIS DE UM COMPROVANTE NO MESMO PAGAMENTO (10/12/2026, Marcus: "liberar o uso, tirar essas travas"; casos Vanessa/Sandra e Jessica/Patricia).
// A revendedora pagou um valor em dois ou mais Pix (ou mandou o comprovante em mais de um print): a representante junta os outros arquivos ao MESMO pagamento,
// sem excluir nem lançar de novo ("+ Outro comprovante" no cartão do pagamento). Nada de pedido novo no Direcionar e nada é confirmado.
// Onde fica: extras da parte do lançamento (lf_LFR_P<kit>.linhas[i].partes[j].extras), marcados rep:true. O Financeiro já vê esses arquivos
// ("Ver comprovante 2" na Conferência, no Direcionar, no Consolidado e no editor do acerto).
// Regras: vão para a primeira parte ainda não confirmada; parte confirmada (ok) não muda; a representante só tira os arquivos que ela mesma juntou;
// os extras do Financeiro ou da direção (sem rep:true) ficam sempre. Peça pura (sem import): serve à tela dela, ao reducer e ao servidor (src/server/rep-pag.js).
// 10/12/2026 (Marcus: "quantos comprovante for"): 20 a mais por pagamento (21 com o principal). O teto só protege o envio: cada foto vai reduzida (~100 KB) e o pedido ao servidor tem limite de tamanho.
export var MAX_EXTRAS_REP = 20;
var chave = function(c){ return String((c && c.url) || "")+"|"+String((c && c.nome) || "")+"|"+(c && c.rep ? 1 : 0); };
var linhaDe = function(lancFin, kitId, pid){ var lf = (lancFin||[]).find(function(x){ return x && x.id==="LFR_P"+kitId; }); return lf ? (lf.linhas||[]).find(function(l){ return l && l.pid===pid; }) || null : null; };
// todos os comprovantes do pagamento (principal de cada parte + extras), sem repetir o mesmo arquivo
export function comprovantesDaLinha(l){
  var out = [];
  ((l && l.partes) || []).forEach(function(q){ [q && q.comprovante].concat((q && q.extras) || []).forEach(function(c){ if(c && c.nome && !out.some(function(y){ return y===c || (y.url && y.url===c.url); })) out.push(c); }); });
  return out;
}
export function comprovantesDoPagamento(lancFin, kitId, pid){ return comprovantesDaLinha(linhaDe(lancFin, kitId, pid)); }
// os arquivos que a representante juntou (rep:true), na ordem
export function extrasRepDaLinha(l){
  var out = [];
  ((l && l.partes) || []).forEach(function(q){ ((q && q.extras) || []).forEach(function(x){ if(x && x.rep && x.url && !out.some(function(y){ return y.url===x.url; })) out.push(x); }); });
  return out;
}
// coloca a lista dela (completa) na primeira parte não confirmada; as que ela tinha juntado saem das outras partes não confirmadas. Devolve a mesma linha quando nada muda.
export function comExtrasRep(l, lista){
  var ps = (l && Array.isArray(l.partes)) ? l.partes : [], alvo = ps.findIndex(function(q){ return q && !q.ok; });
  if(alvo<0) return l;
  var fixos = {}; ps.forEach(function(q){ if(q && q.ok) (q.extras || []).forEach(function(x){ if(x && x.url) fixos[x.url] = 1; }); });
  if(ps.length>1) ps.forEach(function(q){ if(q && q.comprovante && q.comprovante.url) fixos[q.comprovante.url] = 1; });   // 22/12/2026: arquivo que já é o comprovante de uma parte não volta como extra
  var novos = (lista || []).filter(function(x){ return x && typeof x.url==="string" && x.url && !fixos[x.url]; }).slice(0, MAX_EXTRAS_REP)
    .map(function(x){ return {nome:String(x.nome || "Comprovante").slice(0, 120), url:x.url, rep:true}; });
  var mudou = false, partes = ps.map(function(q, j){
    if(!q || q.ok) return q;
    var fica = (q.extras || []).filter(function(x){ return !(x && x.rep); }), nova = j===alvo ? fica.concat(novos) : fica;
    if(nova.map(chave).join("\n")===(q.extras || []).map(chave).join("\n")) return q;
    mudou = true; var o = Object.assign({}, q); if(nova.length) o.extras = nova; else delete o.extras; return o;
  });
  return mudou ? Object.assign({}, l, {partes:partes}) : l;
}
// VER E TROCAR O COMPROVANTE ATÉ O FINANCEIRO CONFIRMAR (16/12/2026, Leonardo: dois pagamentos saíram com o arquivo errado e, depois que a conta chegava, não dava mais para trocar).
// Quem pode: pagamento sem parte confirmada (ok), sem recebimento baixado no Direcionar (dp = o pedido dele) e sem comprovante já tratado pela direção (compHist).
// A troca só muda o arquivo: conta, valor, divisão e confirmação ficam. trocaDe = os arquivos que o novo substitui; o servidor só troca se o que está lá for um deles,
// então tela velha que reenvia o arquivo antigo nunca passa por cima do novo. compTrocas = histórico na parte: [{de, para, ts, por}].
export function chaveArq(c){ return !c ? "" : c.url && !/^data:/i.test(c.url) ? String(c.url) : c.nome ? "nome:"+c.nome : ""; }
export function mesmoArq(a, b){ return !!a && !!b && (a.url || b.url ? a.url===b.url : a.nome===b.nome); }
var limpo = function(c){ return {nome:c.nome, url:c.url || null}; };
// LEITURA DO ARQUIVO ANTIGO (20/12/2026, rodada DIRECIONAR): quando a parte muda de arquivo, as marcas da leitura do robô que são de OUTRO arquivo (ia, iaConta e iaAviso com `arq` diferente do novo)
// saem SÓ dessa parte e ficam guardadas nela, em leituraVelha (até 10): [{ts, motivo, campos}]. Antes, a conta lida do arquivo antigo continuava na parte como se fosse a leitura do arquivo novo.
// Marca sem nome de arquivo não sai (não dá para saber de qual arquivo é). Conta, valor, confirmação e iaHist não mudam. Mesmo formato de domain/anexo-rep-lancamento.js (semLeituraVelha).
var CAMPOS_LEITURA = ["ia", "iaConta", "iaAviso"];
var arqGuardado = function(c){ var m = /\/api\/arquivo\/([A-Za-z0-9_-]+(?:\.[A-Za-z0-9]+)?)$/.exec(String((c && c.url) || "")); return m ? m[1] : ""; };
var semLeituraDeOutroArquivo = function(q, novo, ts){
  if(!q) return q; var arq = arqGuardado(novo), sai = {}, n = 0;
  CAMPOS_LEITURA.forEach(function(f){ if(q[f] && typeof q[f]==="object" && q[f].arq && q[f].arq!==arq){ sai[f] = q[f]; n++; } });
  if(!n) return q;
  var o = Object.assign({}, q); Object.keys(sai).forEach(function(f){ delete o[f]; });
  o.leituraVelha = (q.leituraVelha || []).concat([{ts:ts || Date.now(), motivo:"comprovante trocado", campos:sai}]).slice(-10);
  return o; };
export function linhaDefinida(l){ return !!(l && (l.edAc || (l.partes || []).some(function(q){ return q && (q.descricao || q.ok); }))); }
export function comprovantePrincipal(l){ var q = ((l && l.partes) || []).find(function(x){ return x && x.comprovante && x.comprovante.nome; }); return q ? q.comprovante : null; }
export function podeTrocarComprovante(l, dp){
  if(((dp && dp.recebimentos) || []).some(function(r){ return r && !r.estornadoEm && !r.estornado; })) return false;
  return ((l && l.partes) || []).every(function(q){ return !q || (!q.ok && !(q.compHist && q.compHist.length)); });
}
export function podeTrocarNoPagamento(lancFin, kitId, pid, dp){ return podeTrocarComprovante(linhaDe(lancFin, kitId, pid), dp); }
// o arquivo novo já com a lista do que ele substitui (a lista segue de troca em troca até o servidor responder)
export function comTrocaDe(atual, novo){
  var n = limpo(novo); if(!atual || !atual.nome || mesmoArq(atual, n)) return atual && atual.trocaDe ? Object.assign(n, {trocaDe:atual.trocaDe}) : n;
  var k = chaveArq(n), de = (atual.trocaDe || []).concat([chaveArq(atual)]).filter(function(x, i, t){ return x && x!==k && t.indexOf(x)===i; }).slice(-20);
  return de.length ? Object.assign(n, {trocaDe:de}) : n;
}
export function aceitaTroca(guardado, novo){ var de = (novo && Array.isArray(novo.trocaDe)) ? novo.trocaDe : []; return !!guardado && !mesmoArq(guardado, novo) && (de.indexOf(chaveArq(guardado))>=0 || de.indexOf("nome:"+guardado.nome)>=0); }
// Linha com a conta já definida: troca o principal (quando pode) e completa as partes sem arquivo; parte com OUTRO arquivo não muda. Devolve {l, de}: de = arquivo trocado (null = não trocou).
// o.dp = pedido no Direcionar | o.servidor = só troca o que o novo diz substituir e guarda o histórico | o.ts, o.por
export function trocarPrincipal(l, novo, o){
  o = o || {}; if(!l || !novo || !novo.nome || !Array.isArray(l.partes)) return {l:l, de:null};
  var atual = comprovantePrincipal(l), troca = !!atual && !mesmoArq(atual, novo) && podeTrocarComprovante(l, o.dp) && (!o.servidor || aceitaTroca(atual, novo));
  var poe = o.servidor ? limpo(novo) : troca ? comTrocaDe(atual, novo) : limpo(novo), mudou = false;
  var partes = l.partes.map(function(q){
    if(!q || q.ok) return q;
    if(!q.comprovante){ mudou = true; return semLeituraDeOutroArquivo(Object.assign({}, q, {comprovante:poe}), poe, o.ts); }
    if(!troca || !mesmoArq(q.comprovante, atual)) return q;
    mudou = true; return semLeituraDeOutroArquivo(Object.assign({}, q, {comprovante:poe}, o.servidor ? {compTrocas:maisTroca(q.compTrocas, atual, novo, o)} : {}), poe, o.ts);   // 20/12/2026: a leitura do arquivo antigo sai só desta parte
  });
  return {l:mudou ? Object.assign({}, l, {partes:partes}) : l, de:troca ? limpo(atual) : null};
}
export function maisTroca(lista, de, para, o){ return (lista || []).concat([{de:limpo(de), para:limpo(para), ts:o.ts || Date.now(), por:o.por || ""}]).slice(-20); }
// ação da tela dela (REP_PAG comprovante). Devolve {lancFin, ok}: ok=false = o pagamento já está confirmado e o arquivo não entrou. anexo null = tirar, só enquanto a conta não foi definida
export function repComprovante(lancFin, kitId, pid, anexo, dp){
  var ok = true, novo = anexo ? {nome:anexo.nome, url:anexo.dados || null} : null;
  var lista = (lancFin || []).map(function(x){
    if(!x || x.id!=="LFR_P"+kitId) return x;
    return Object.assign({}, x, {linhas:(x.linhas || []).map(function(l){
      if(!l || l.pid!==pid) return l;
      if(linhaDefinida(l)){
        if(!novo){ ok = false; return l; }
        var r = trocarPrincipal(l, novo, {dp:dp}); ok = !comprovantePrincipal(l) || comprovantesDaLinha(r.l).some(function(c){ return mesmoArq(c, novo); });   // sem arquivo antes = não é troca
        return comExtrasRep(r.l, extrasRepDaLinha(l));
      }
      var q0 = (l.partes || [])[0] || {};
      return comExtrasRep(Object.assign({}, l, {partes:[semLeituraDeOutroArquivo(Object.assign({}, q0, {comprovante:novo ? comTrocaDe(q0.comprovante, novo) : null}), novo)]}), extrasRepDaLinha(l));   // 20/12/2026: arquivo trocado ou tirado antes da conta: a leitura do arquivo antigo também sai
    })});
  });
  return {lancFin:lista, ok:ok};
}
// ação da tela dela: a.anexo = arquivo novo {nome, dados} | a.tirar = url do arquivo que sai | a.trocar = url do arquivo que dá lugar ao a.anexo (na mesma posição)
export function repExtraComprovante(lancFin, kitId, pid, a){
  return (lancFin || []).map(function(x){
    if(!x || x.id!=="LFR_P"+kitId) return x;
    return Object.assign({}, x, {linhas:(x.linhas || []).map(function(l){
      if(!l || l.pid!==pid) return l;
      var lista = extrasRepDaLinha(l);
      if(a && a.trocar && a.anexo && a.anexo.dados) return comExtrasRep(l, lista.map(function(y){ return y.url===a.trocar ? {nome:a.anexo.nome, url:a.anexo.dados, rep:true} : y; }));
      if(a && a.anexo && a.anexo.dados && lista.length<MAX_EXTRAS_REP) lista = lista.concat([{nome:a.anexo.nome, url:a.anexo.dados, rep:true}]);
      if(a && a.tirar) lista = lista.filter(function(y){ return y.url!==a.tirar; });
      return comExtrasRep(l, lista);
    })});
  });
}
// COMPROVANTE CERTO DO PIX DIVIDIDO (Lucas, 21/12/2026, acerto 1238): de qual parte da linha é o comprovante de um lançamento de Negociações.
// Antes valia sempre a primeira parte: o Pix de R$ 1.000,00 recebia o comprovante do Pix de R$ 195,20. l = lançamento; li = linha do acerto; nDiv = quantas divisões o pedido do Direcionar tem.
// Uma parte só: é ela. Dividido: a parte da mesma posição da origem ("<pedido>#n" ou "LF:<acerto>|linha.n"), se o valor bate ou se há uma parte por divisão; senão, a única parte com o mesmo valor.
// Sem parte certa devolve null: o lançamento segue "sem comprovante" para alguém anexar (nunca o arquivo de outro Pix).
export function parteDoLancamento(l, li, nDiv){
  var ps = (li && li.partes) || []; if(ps.length<2) return ps[0] || null;
  var og = String((l && l.origemPix) || ""), m = /^LF:.+\|\d+\.(\d+)$/.exec(og) || /#p\d+\.(\d+)$/.exec(og) || /#(\d+)(?:~\d+)?$/.exec(og), igual = function(p){ return !!p && Math.abs((Number(p.valor)||0)-(Number(l && l.valor)||0))<0.01; };
  var p = m ? ps[Number(m[1])] : null;
  if(p && (igual(p) || /^LF:/.test(og) || nDiv===ps.length)) return p;
  var iguais = ps.filter(igual); return iguais.length===1 ? iguais[0] : null;
}
// CADA COMPROVANTE NO PIX DO SEU VALOR (Lucas, 22/12/2026, acerto 1294: R$ 39,33 + R$ 217,37). A representante anexa dois comprovantes no mesmo pagamento dividido: o principal ia para TODAS as partes
// e o outro ficava só como extra. Com o valor lido de cada arquivo, a parte recebe o comprovante do valor dela. valorDe(url) = valor lido, ou null (sem leitura). antes = a linha guardada.
// Só troca com certeza: valor igual ao centavo e um arquivo livre para cada parte daquele valor. Não mexe em parte já confirmada na linha guardada, em comprovante tratado pela direção (compHist)
// nem em Pix único que paga várias partes (a soma delas é o valor lido). Muda só o arquivo: valor, conta e confirmação ficam. Nenhum arquivo some da linha. Devolve a mesma linha quando nada muda.
export function distribuirPorValor(l, valorDe, antes, o){
  var ps = (l && Array.isArray(l.partes)) ? l.partes : []; if(ps.length<2 || l.isento) return l;
  var arqs = comprovantesDaLinha(l).filter(function(c){ return c.url; }); if(arqs.length<2) return l;
  var cent = function(v){ return Math.round((Number(v)||0)*100); }, lido = function(u){ var v = u ? valorDe(u) : null; return typeof v==="number" && v>0 ? cent(v) : null; }, urlDe = function(q){ return (q && q.comprovante && q.comprovante.url) || ""; };
  var soma = {}; ps.forEach(function(q){ var u = urlDe(q); if(u) soma[u] = (soma[u]||0)+cent(q.valor); });
  var usado = {}, falta = [], velhas = (antes && antes.partes) || [];
  ps.forEach(function(q, j){ if(!q) return; var u = urlDe(q), v0 = velhas[j];
    var fixa = (q.ok && v0 && v0.ok) || (q.compHist && q.compHist.length) || (u && lido(u)===soma[u]) || (u && lido(u)===cent(q.valor) && !usado[u]);
    if(fixa){ if(u) usado[u] = 1; } else falta.push(j); });
  var vai = {};
  falta.forEach(function(j){ var q = ps[j], u = urlDe(q), v = cent(q.valor); if(vai[j] || (u && lido(u)===null) || (!u && q.comprovante && q.comprovante.nome)) return;
    var livres = arqs.filter(function(c){ return !usado[c.url] && lido(c.url)===v; }), iguais = falta.filter(function(k){ return cent(ps[k].valor)===v; });
    if(!livres.length || livres.length!==iguais.length) return;
    iguais.forEach(function(k, n){ vai[k] = livres[n]; }); livres.forEach(function(c){ usado[c.url] = 1; }); });
  var js = Object.keys(vai); if(!js.length) return l;
  var ts = (o && o.ts) || Date.now(), partes = ps.map(function(q, j){ if(!vai[j]) return q; var novo = limpo(vai[j]), n = Object.assign({}, q, {comprovante:novo});
    if(q.comprovante && q.comprovante.nome) n.compTrocas = maisTroca(q.compTrocas, q.comprovante, novo, {ts:ts, por:"Sistema · comprovante do mesmo valor"});
    return semLeituraDeOutroArquivo(n, novo, ts); });
  var principal = {}; partes.forEach(function(q){ var u = urlDe(q); if(u) principal[u] = 1; });
  partes = partes.map(function(q){ if(!q || !q.extras || !q.extras.some(function(x){ return x && principal[x.url]; })) return q; var f = q.extras.filter(function(x){ return !(x && principal[x.url]); }), n = Object.assign({}, q); if(f.length) n.extras = f; else delete n.extras; return n; });
  var nova = Object.assign({}, l, {partes:partes}), tem = {}; comprovantesDaLinha(nova).forEach(function(c){ if(c.url) tem[c.url] = 1; });
  var fora = arqs.filter(function(c){ return !tem[c.url]; }); if(fora.length){ var j0 = Number(js[0]); partes[j0] = Object.assign({}, partes[j0], {extras:(partes[j0].extras || []).concat(fora)}); }
  return nova;
}

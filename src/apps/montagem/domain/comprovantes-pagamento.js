// Sorelly Admin · montagem — domain/comprovantes-pagamento.js
// COMPROVANTE É DA TRANSAÇÃO (Marcus/Diretoria, 29/12/2026): o arquivo anexado a um pagamento aparece em TODA tela que mostra aquele mesmo pagamento.
// Esta é a ÚNICA peça que descobre o comprovante de um pagamento. Tela nova ou mexida pergunta aqui; nenhuma inventa a própria busca.
// Regras:
//   1. Só LÊ. Não grava, não confirma, não muda saldo, dívida nem situação. Não copia arquivo: devolve a referência que já existe (/api/arquivo/…, data URL ou chave an_…).
//   2. Só por IDENTIFICADOR (pid, internoId + linha + parte, pedido#divisão, origemPix, pixFfId, linkSolId, compKey). NUNCA por valor, nome, beneficiário ou data.
//   3. Onde o código não diz qual parte é qual, o resultado é "revisar": nada é atribuído sozinho.
//   4. Arquivo substituído (compTrocas/compHist) ou removido não volta como principal, mesmo que uma cópia antiga tenha ficado no registro.
//   5. Vale nos dois sentidos: o que foi anexado em Negociações, na Família ou no setor de links volta para o acerto e o Direcionar.
//   6. Respeita o acesso: só enxerga os módulos que o navegador do usuário recebeu (sem o módulo, não há dado para ler).

var semDivisao = function(o){ return String(o || "").split("~")[0]; };
export var chaveDoArq = function(a){ return a ? String(a.url || a.key || "") : ""; };
var ehLocal = function(u){ return typeof u === "string" && (u.indexOf("data:") === 0 || u.indexOf("/api/arquivo/") === 0 || /^https?:/.test(u) || u.indexOf("blob:") === 0); };

// um registro de arquivo em qualquer um dos formatos do sistema → {url|key, nome} ou null
function arq(c){
  if(!c) return null;
  if(typeof c === "string") return ehLocal(c) ? {url:c, nome:""} : /^an_[a-z0-9]{6,}$/.test(c) ? {key:c, nome:""} : null;
  var url = c.url || c.dados || "", key = c.key || c.anexoKey || c.arqRef || "";
  if(url && ehLocal(url)) return {url:url, nome:String(c.nome || "")};
  if(key) return {key:key, nome:String(c.nome || "")};
  return null;
}
// o arquivo do próprio registro de cada módulo
var arqDoPf = function(x){ return x.arqKey ? {key:x.arqKey, nome:String(x.arqNome || "")} : x.arqData && ehLocal(x.arqData) ? {url:x.arqData, nome:String(x.arqNome || "")} : null; };
var arqComp = function(x){ return x && x.compKey ? {key:x.compKey, nome:String(x.compNome || "")} : null; };
var arqLp = function(x){ return x ? arq(x.comprovante) || (x.comprovanteImg ? arq(x.comprovanteImg) : null) : null; };

function junta(res, a, extra){ if(!a) return; var k = chaveDoArq(a); if(res.vistos[k]) return; res.vistos[k] = 1; res.arqs.push(Object.assign({}, a, extra || {})); }
function vazio(){ return {arqs:[], vistos:{}, velhos:{}, atuais:{}, proprios:{}, nomes:[], revisar:[]}; }
var anota = function(res, nome){ if(nome && res.nomes.indexOf(nome) < 0) res.nomes.push(String(nome)); };
var partesDe = function(linhas){ var out = []; (linhas || []).forEach(function(q){ ((q && q.partes) || []).forEach(function(p){ if(p) out.push(p); }); }); return out; };
var ehPag = function(q){ return !!q && (q.tipo === "pagamento" || q.tipo === "brinde") && !q.desconto; };

// o lançamento e as linhas que pertencem a um pedido do Direcionar
function linhasDoPedido(ix, p){
  if(p.pid && p.kitId){ var r = ix.lf["LFR_P" + p.kitId]; return {lf:r, linhas:r ? (r.linhas || []).filter(function(q){ return ehPag(q) && q.pid === p.pid; }) : []}; }
  var l = p.internoId ? ix.lfInterno[p.internoId] : null;
  return {lf:l, linhas:l && Array.isArray(p.linhas) ? p.linhas.map(function(i){ return (l.linhas || [])[i]; }).filter(Boolean) : []};
}
// quantos destinos diferentes o pedido tem (com um só, todo arquivo das partes é dele)
var idDestino = function(d){ return String((d && (d.destinoId || d.conta)) || ""); };
var destinosDe = function(p){ var u = {}; ((p && p.divisoes) || []).forEach(function(d){ u[idDestino(d)] = 1; }); return Object.keys(u).length; };
// o lançamento junta numa parte só as divisões do mesmo destino e conta (partesDasDivisoes): o casamento segue o mesmo agrupamento
function grupos(divs){ var ch = [], out = []; divs.forEach(function(d){ var k = String(d.destinoId || "") + "|" + String(d.conta || ""), j = ch.indexOf(k); if(j < 0){ j = ch.push(k) - 1; out.push({divs:[], valor:0}); } out[j].divs.push(d); out[j].valor += Number(d.valor) || 0; }); return out; }
// qual parte do lançamento é a divisão n do pedido. {partes:[…]} = as candidatas; certa = a dela (null = não dá para saber)
function parteDaDivisao(ix, p, n){
  var divs = p.divisoes || [], d = divs[n], alvo = linhasDoPedido(ix, p), partes = [], k = -1, total = 0;
  if(p.pid && p.kitId){ partes = partesDe(alvo.linhas); k = n; total = divs.length; }
  else if(alvo.lf && Array.isArray(p.linhas) && d){
    var li = d.parte ? p.linhas[parseInt(String(d.parte).split("#")[1], 10)] : p.linhas.length === 1 ? p.linhas[0] : null;
    var doMesmo = d.parte ? divs.filter(function(z){ return z.parte === d.parte; }) : divs;
    var q = li != null ? (alvo.lf.linhas || [])[li] : null;
    if(q){ partes = partesDe([q]); k = doMesmo.indexOf(d); total = doMesmo.length; }
    else partes = partesDe(alvo.linhas);
  }
  var lista = !d ? [] : (p.pid && p.kitId) || !d.parte ? divs : divs.filter(function(z){ return z.parte === d.parte; });
  var valores = lista.map(function(z){ return Number(z.valor) || 0; });
  if(d && partes.length !== lista.length){ var g = grupos(lista); if(g.length === partes.length){ valores = g.map(function(z){ return z.valor; }); total = g.length; k = -1; g.forEach(function(z, i){ if(z.divs.indexOf(d) >= 0) k = i; }); } }
  // a ordem só vale se os valores confirmarem a mesma ordem (conferência, não vínculo); se não confirmarem, ninguém é escolhido sozinho
  var emOrdem = partes.length === total && partes.every(function(x, i){ return i < valores.length && Math.abs(valores[i] - (Number(x.valor) || 0)) < 0.01; });
  var certa = partes.length === 1 ? partes[0] : partes.length > 1 && k >= 0 && emOrdem ? partes[k] : null;
  var tudo = divs.length === 1 || total === 1;   // um destino só para estas partes: todas são dele
  return {certa:certa, partes:partes, tudo:tudo, todas:partesDe(alvo.linhas)};
}

var arquivosDaParte = function(x){ return [x.comprovante].concat(x.extras || []).map(arq).filter(Boolean); };
// o arquivo gravado no pagamento de um fornecedor é o da parte de OUTRO destino (cópia antiga: ia sempre o da 1ª parte). Não vale como certo.
function alheio(ix, origem, a){
  var o = semDivisao(origem), i = o.lastIndexOf("#"); if(!a || i <= 0 || !/^\d+$/.test(o.slice(i + 1))) return false;
  var p = ix.dp[o.slice(0, i)], n = +o.slice(i + 1), d = p && (p.divisoes || [])[n]; if(!d || destinosDe(p) < 2) return false;
  var k = chaveDoArq(a), tem = function(x){ return arquivosDaParte(x).some(function(v){ return chaveDoArq(v) === k; }); };
  var meus = []; p.divisoes.forEach(function(dv, m){ if(idDestino(dv) !== idDestino(d)) return; var c = parteDaDivisao(ix, p, m).certa; if(c) meus.push(c); });
  return !meus.some(tem) && parteDaDivisao(ix, p, n).todas.some(tem);
}
// vários destinos e uma parte juntou mais de um arquivo enquanto outra ficou sem nenhum: não dá para saber de quem é cada arquivo
function concentrados(partes){ return partes.length > 1 && partes.some(function(x){ return (x.extras || []).some(function(c){ return !!arq(c); }); }) && partes.some(function(x){ return !arquivosDaParte(x).length; }); }
function duvida(ix, res, partes, alvo){
  if(!alvo.some(function(x){ return !arquivosDaParte(x).length || (x.extras || []).some(function(c){ return !!arq(c); }); })) return false;
  partes.forEach(function(x){ if((x.extras || []).length || alvo.indexOf(x) >= 0){ var t = vazio(); daParte(ix, t, x, ""); Object.assign(res.velhos, t.velhos); Object.assign(res.atuais, t.atuais); t.arqs.forEach(function(a){ res.revisar.push(a); }); } });
  return true;
}
// a linha do acerto citada numa origem "LF:lançamento#linha": pelo código do pagamento (pid) ou pela posição
var linhaDaOrigem = function(l, ref){ var ls = (l && l.linhas) || []; return ls.filter(function(q){ return q && q.pid === ref; })[0] || (/^\d+$/.test(ref) ? ls[+ref] : null); };

/* ── índice (montado uma vez para cada versão dos dados; as telas chamam por linha) ── */
var CACHE = new WeakMap(), VAZIO = [];
export function indiceDeComprovantes(s){
  var f = [(s && s.lancFin) || VAZIO, (s && s.dp && s.dp.pix) || VAZIO, (s && s.ff && s.ff.pix) || VAZIO, (s && s.ff && s.ff.repasses) || VAZIO,
           (s && s.pf && s.pf.lancamentos) || VAZIO, (s && s.lp && s.lp.solicitacoes) || VAZIO];
  var chave = f.filter(function(x){ return x !== VAZIO; })[0], c = chave && CACHE.get(chave);
  if(c && c.f.every(function(x, i){ return x === f[i]; })) return c.ix;
  var ix = {lf:{}, lfInterno:{}, dp:{}, ffPix:{}, lp:{}, linhaDaParte:new WeakMap(), outros:new WeakMap()};
  f[0].forEach(function(l){ if(!l || !l.id) return; ix.lf[l.id] = l;
    if(l.internoId){ var a = ix.lfInterno[l.internoId]; if(!a || a._apagado || a.cancelado || a.espelhoDe) ix.lfInterno[l.internoId] = l; }
    (l.linhas || []).forEach(function(q){ ((q && q.partes) || []).forEach(function(p){ if(p) ix.linhaDaParte.set(p, q); }); }); });
  f[1].forEach(function(p){ if(p && p.id) ix.dp[p.id] = p; });
  f[2].forEach(function(p){ if(p && p.id) ix.ffPix[p.id] = p; });
  f[5].forEach(function(x){ if(x && x.id) ix.lp[x.id] = x; });
  // SENTIDO CONTRÁRIO: o que foi anexado em Negociações ou na Família fica ligado à parte do acerto de onde o pagamento saiu
  var liga = function(p, a){ if(!p || !a) return; var l = ix.outros.get(p); if(!l) ix.outros.set(p, l = []); if(!l.some(function(x){ return chaveDoArq(x) === chaveDoArq(a); })) l.push(a); };
  var porOrigem = function(origem, a){ if(!origem || !a) return; var o = semDivisao(origem), m;
    if((m = /^LF:(.+)\|(\d+)\.(\d+)$/.exec(o))){ var q = ix.lf[m[1]] && (ix.lf[m[1]].linhas || [])[+m[2]]; liga(q && (q.partes || [])[+m[3]], a); return; }
    if((m = /^LF:(.+)#([^#]+)$/.exec(o))){ var ps = partesDe([linhaDaOrigem(ix.lf[m[1]], m[2])]); if(ps.length === 1) liga(ps[0], a); return; }
    var i = o.lastIndexOf("#"); if(i > 0 && /^\d+$/.test(o.slice(i + 1))){ var dp = ix.dp[o.slice(0, i)], n = +o.slice(i + 1); if(dp && ((dp.divisoes || [])[n] || destinosDe(dp) < 2) && !alheio(ix, o, a)) liga(parteDaDivisao(ix, dp, n).certa, a); } };
  f[4].forEach(function(x){ if(!x || x.retirado) return; var a = arqDoPf(x); if(!a) return;
    if(x.origemPix) porOrigem(x.origemPix, a);
    else if(x.lf && x.lf.internoId && x.lf.li != null){ var l = ix.lfInterno[x.lf.internoId], q = l && (l.linhas || [])[x.lf.li]; liga(q && (q.partes || [])[x.lf.k || 0], a); }
    else if(x.lf && x.lf.repId){ var r = ix.lf[x.lf.repId], ps = partesDe(r ? (r.linhas || []).filter(function(z){ return z && z.pid === x.lf.pid; }) : []); if(ps.length === 1) liga(ps[0], a); } });
  f[2].forEach(function(x){ if(x && x.origemDirecionar) porOrigem(x.origemDirecionar, arqComp(x)); });
  f[3].forEach(function(x){ if(x && x.origemDirecionar) porOrigem(x.origemDirecionar, arqComp(x)); });
  if(chave) CACHE.set(chave, {f:f, ix:ix});
  return ix;
}

// os arquivos que valem em UMA parte do lançamento: principal + extras; sem nada ali, os vínculos da linha (Pix pago antes, link pago) e o que outro setor anexou ao mesmo pagamento
function daParte(ix, res, p, rot){
  if(!p) return;
  (p.compTrocas || []).concat(p.compHist || []).forEach(function(h){ var v = arq(h && h.de); if(v) res.velhos[chaveDoArq(v)] = 1; });
  (p.comprovanteRemovido || []).forEach(function(c){ var v = arq(c); if(v) res.velhos[chaveDoArq(v)] = 1; });
  var antes = res.arqs.length, extra = {valorDaParte:Number(p.valor) || 0, parte:rot || ""};
  [p.comprovante].concat(p.extras || []).forEach(function(c){ var a = arq(c); if(a){ res.atuais[chaveDoArq(a)] = 1; junta(res, a, extra); } else if(c && c.nome) anota(res, c.nome); });
  var q = ix.linhaDaParte.get(p);
  if(q && res.arqs.length === antes){
    if(q.pixFfId){ var px = ix.ffPix[q.pixFfId]; junta(res, arqComp(px), extra); }
    if(q.linkSolId) junta(res, arqLp(ix.lp[q.linkSolId]), extra);
  }
  (ix.outros.get(p) || []).forEach(function(a){ junta(res, a, extra); });
}

// pedido inteiro
function doPedido(ix, res, p){
  if(!p) return;
  var ruim = p.comprovanteIncorreto && p.comprovanteIncorreto.nome;
  linhasDoPedido(ix, p).linhas.forEach(function(q){ (q.partes || []).forEach(function(x){ daParte(ix, res, x, ""); }); });
  (p.recebimentos || []).forEach(function(r){ if(r && !r.estornadoEm && !r.estornado) junta(res, arq(r.comprovante)); });
  (p.pagos || []).forEach(function(x){ junta(res, arq(x && x.comp)); if(x && x.linkSolId) junta(res, arqLp(ix.lp[x.linkSolId])); });
  var c = p.comprovante, a = arq(c);
  if(c && ruim && c.nome === ruim) return;
  if(a) junta(res, a); else if(c && c.nome) anota(res, c.nome);
}

// uma divisão do pedido ("pedido#n"): só os arquivos da parte dela
function daDivisao(ix, res, p, n){
  if(!p) return;
  var divs = p.divisoes || [], d = divs[n];
  if(!d){ if(destinosDe(p) < 2) doPedido(ix, res, p); return; }                                    // divisão que sumiu num pedido de vários destinos: nada
  if(d.recId){ (p.recebimentos || []).forEach(function(r){ if(r && r.id === d.recId) junta(res, arq(r.comprovante)); }); }
  var z = parteDaDivisao(ix, p, n), rot = divs.length > 1 ? "divisão " + (n + 1) + " de " + divs.length : "";
  if(destinosDe(p) > 1 && concentrados(z.todas) && duvida(ix, res, z.todas, z.certa ? [z.certa] : z.partes)){ /* só Revisar */ }
  else if(z.certa) daParte(ix, res, z.certa, rot);
  else if(z.tudo) z.partes.forEach(function(x){ daParte(ix, res, x, rot); });
  else if(z.partes.length){                                                                        // não dá para saber qual é qual
    var cada = z.partes.map(function(x){ var t = vazio(); daParte(ix, t, x, ""); Object.assign(res.velhos, t.velhos); Object.assign(res.atuais, t.atuais); return t.arqs; });
    var mesmo = cada.every(function(l){ return l.length && l.map(chaveDoArq).join() === cada[0].map(chaveDoArq).join(); });
    if(mesmo) daParte(ix, res, z.partes[0], rot); else cada.forEach(function(l){ l.forEach(function(a){ res.revisar.push(a); }); });
  }
  // PIX REPARTIDO: o mesmo arquivo em mais de uma parte do pedido = um Pix só; o valor dele é a soma das partes (é só para mostrar, nada é contado de novo)
  res.arqs.forEach(function(a){ var k0 = chaveDoArq(a), soma = 0; z.todas.forEach(function(x){ var t = vazio(); daParte(ix, t, x, ""); if(t.arqs.some(function(y){ return chaveDoArq(y) === k0; })) soma += Number(x.valor) || 0; });
    var fatia = Number(d.valor) || 0, meu = a.valorDaParte || 0, orig = Math.max(soma, meu);
    if(fatia > 0.004 && divs.length > 1 && orig - fatia > 0.004){ a.valorOriginal = Math.round(orig * 100) / 100; res.aplicado = fatia; } });
  if(divs.length === 1 && !res.arqs.length && !res.revisar.length) doPedido(ix, res, p);            // uma divisão só = o pedido inteiro
  var c = p.comprovante; if(c && c.nome && !res.arqs.length) anota(res, c.nome);
}

// origem gravada no pagamento: "pedido#n", "pedido#n~m" (fatia de ciclo), "pedido", "LF:lançamento#linha" ou "LF:lançamento|linha.parte"
function daOrigem(ix, res, origem){
  var o = semDivisao(origem), m;
  if((m = /^LF:(.+)\|(\d+)\.(\d+)$/.exec(o))){ var a = ix.lf[m[1]], qa = a && (a.linhas || [])[+m[2]]; daParte(ix, res, qa && (qa.partes || [])[+m[3]], ""); return; }
  if((m = /^LF:(.+)#([^#]+)$/.exec(o))){ partesDe([linhaDaOrigem(ix.lf[m[1]], m[2])]).forEach(function(p){ daParte(ix, res, p, ""); }); return; }
  var i = o.lastIndexOf("#");
  if(i > 0 && /^\d+$/.test(o.slice(i + 1))) daDivisao(ix, res, ix.dp[o.slice(0, i)], +o.slice(i + 1));
  else doPedido(ix, res, ix.dp[o]);
}

// vínculo direto com a linha do acerto (Negociações: x.lf)
function daLigacao(ix, res, v){
  if(!v) return;
  if(v.repId){ var r = ix.lf[v.repId], ps = partesDe(r ? (r.linhas || []).filter(function(q){ return q && q.pid === v.pid; }) : []); if(ps.length === 1) daParte(ix, res, ps[0], ""); else ps.forEach(function(p){ var t = vazio(); daParte(ix, t, p, ""); t.arqs.forEach(function(a){ res.revisar.push(a); }); }); return; }
  var l = v.internoId ? ix.lfInterno[v.internoId] : null, q = l && v.li != null ? (l.linhas || [])[v.li] : null;
  var alvo = q && (q.partes || [])[v.k || 0]; if(!alvo) return;
  if(concentrados(q.partes) && duvida(ix, res, q.partes, [alvo])) return;
  daParte(ix, res, alvo, "");
}

/* ── fechamento: tira o que foi substituído e diz o estado ── */
function fecha(res){
  var vale = function(a){ var k = chaveDoArq(a); return !res.velhos[k] || res.atuais[k]; };
  var arqs = res.arqs.filter(vale), ja = {};
  res.revisar = res.revisar.filter(function(a){ var k = chaveDoArq(a); if(!vale(a) || ja[k]) return false; ja[k] = 1; return true; });
  // o próprio registro tem um arquivo que o acerto retirou ou trocou, e não há outro: não some calado nem vale como certo → Revisar
  var motivo = "";
  if(!arqs.length && !res.revisar.length){ var retirados = res.arqs.filter(function(a){ return res.proprios[chaveDoArq(a)]; }); if(retirados.length){ res.revisar = retirados; motivo = "retirado"; } }
  var estado = arqs.length ? "ver" : res.revisar.length ? "revisar" : res.nomes.length ? "indisponivel" : "sem";
  var original = 0, v = Number(res.aplicado) || 0;
  arqs.forEach(function(a){ if(a.valorOriginal > original) original = a.valorOriginal; });
  return {estado:estado, motivo:motivo, arqs:arqs, revisar:estado === "revisar" ? res.revisar : [], nome:res.nomes[0] || "", rateio:v > 0 && original - v > 0.004 ? {original:original, aplicado:v} : null};
}

// comprovantesDe(estadoDaTela, tipo, registro) → {estado:"ver"|"revisar"|"indisponivel"|"sem", arqs, revisar, nome, rateio}
//   tipo: "pedido" (s.dp.pix) · "divisao" ({id, n}) · "parte" (parte do lançamento) · "linha" (linha do lançamento) · "origem" (texto)
//         "ffPix" · "repasse" (s.ff) · "pf" (lançamento de Negociações) · "antecipado"
export function comprovantesDe(s, tipo, x){
  var ix = indiceDeComprovantes(s), res = vazio();
  if(!x) return fecha(res);
  var proprio = function(a, nome){ if(a){ res.proprios[chaveDoArq(a)] = 1; junta(res, a); } else if(nome) anota(res, nome); };
  var doFfPix = function(px){ if(!px) return; proprio(arqComp(px), px.compNome); if(px.origemDirecionar) daOrigem(ix, res, px.origemDirecionar); };
  if(tipo === "pedido") doPedido(ix, res, x);
  else if(tipo === "divisao") daDivisao(ix, res, ix.dp[x.id], x.n);
  else if(tipo === "parte") daParte(ix, res, x, "");
  else if(tipo === "linha") partesDe([x]).forEach(function(p){ daParte(ix, res, p, ""); });
  else if(tipo === "origem") daOrigem(ix, res, x);
  else if(tipo === "ffPix") doFfPix(x);
  else if(tipo === "repasse"){
    proprio(arqComp(x));
    var px = x.origemPixLancId ? ix.ffPix[x.origemPixLancId] : null;
    doFfPix(px);
    if(x.origemDirecionar && !(px && px.origemDirecionar === x.origemDirecionar)) daOrigem(ix, res, x.origemDirecionar);
    if(px && (Number(px.valor) || 0) - (Number(x.valor) || 0) > 0.004){ res.aplicado = Number(x.valor) || 0; res.arqs.forEach(function(a){ a.valorOriginal = Number(px.valor); }); }
    if(!x.compKey && x.compNome) anota(res, x.compNome);
  }
  else if(tipo === "pf"){
    var meu = arqDoPf(x);
    if(meu && x.origemPix && !x.retirado && alheio(ix, x.origemPix, meu)) res.revisar.push(meu); else proprio(meu);
    if(x.origemPix){
      if(!x.retirado) daOrigem(ix, res, x.origemPix);
      else { var t = vazio(); daOrigem(ix, t, x.origemPix); Object.assign(res.velhos, t.velhos); }   // retirado: só o arquivo do próprio registro
    }
    if(!res.arqs.length && !res.revisar.length && x.lf && !x.retirado) daLigacao(ix, res, x.lf);
    if(!res.arqs.length && (x.arqNome || x.arqId)) anota(res, x.arqNome || "arquivo");
  }
  else if(tipo === "antecipado"){
    proprio(arqComp(x));
    if(x.ffPixId) doFfPix(ix.ffPix[x.ffPixId]);
    if(!x.compKey && x.compNome) anota(res, x.compNome);
  }
  return fecha(res);
}

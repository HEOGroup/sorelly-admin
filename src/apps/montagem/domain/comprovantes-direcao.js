// Sorelly Admin · montagem — domain/comprovantes-direcao.js
// COMPROVANTES PELA DIREÇÃO (Marcus, 07/12/2026): só a conta do Marcus Hess adiciona, substitui ou retira comprovante de um pagamento, a qualquer momento
// (mesmo confirmado ou conferido). Peça pura: serve ao servidor (src/server/comprovantes-direcao.js) e à tela (components/janela-corrigir-valor.js).
// Na parte do lançamento (lf_.linhas[i].partes[j]):
//   comprovante (principal) e extras (demais arquivos), como sempre;
//   compOriginal = o comprovante que existia antes da primeira mudança pela direção (null se não havia). Nunca muda depois;
//   compHist = [{ts, por, acao:"adicionado"|"substituido"|"removido"|"revisado", alvo (0 = principal, n = extra n), de, para, motivo}]. Arquivo retirado fica no histórico;
//   compRevisar = {ts, por, motivo}: a parte já estava confirmada ou o acerto conferido. Sinaliza a revisão; nada é desfeito.
// NÃO muda valor, conta, ok, conferido, finalizado, recebimentos nem baixas.
export var ACOES_COMP = ["adicionar", "substituir", "remover", "revisado"];
var arq = function(c){ return c && c.url ? {nome:String(c.nome||"Comprovante").slice(0, 120), url:String(c.url)} : null; };
export var arquivosDaParte = function(p){ return [p && p.comprovante].concat((p && p.extras) || []).filter(function(c){ return c && c.url; }); };
// partes que a direção pode tratar num lançamento: toda linha não isenta com parte (pagamento, brinde, diferença)
export function partesDoLanc(lf, linhas){
  var out = [];
  ((lf && lf.linhas) || []).forEach(function(q, i){ if(!q || q.isento || (Array.isArray(linhas) && linhas.indexOf(i)<0)) return; (q.partes || []).forEach(function(p, j){ if(p) out.push({i:i, j:j, q:q, p:p}); }); });
  return out;
}

// b = {i, j, acao, alvo, comp:{nome,url}, motivo, por, ts}. Devolve {ok, lf, revisar} ou {ok:false, erro}.
export function aplicarComprovante(lf, b){
  var falha = function(m){ return {ok:false, erro:m}; };
  if(!lf || !Array.isArray(lf.linhas)) return falha("Lançamento não encontrado.");
  var q = lf.linhas[b.i], p0 = q && Array.isArray(q.partes) ? q.partes[b.j] : null;
  if(!p0) return falha("Parte do pagamento não encontrada.");
  if(ACOES_COMP.indexOf(b.acao)<0) return falha("Ação inválida.");
  var motivo = String(b.motivo || "").trim().slice(0, 300), comp = arq(b.comp), lista = arquivosDaParte(p0), alvo = Number(b.alvo) || 0;
  if(b.acao!=="adicionar" && motivo.length<3) motivo = b.acao==="revisado" ? "Revisado pela direção" : "Alterado pela direção";   // 08/12/2026 (Marcus): sem exigir motivo; o histórico é automático
  if((b.acao==="adicionar" || b.acao==="substituir") && !comp) return falha("Escolha o arquivo do comprovante.");
  if((b.acao==="substituir" || b.acao==="remover") && !lista[alvo]) return falha("Comprovante não encontrado.");
  if(b.acao==="revisado" && !p0.compRevisar) return falha("Não há revisão pendente.");
  var p = Object.assign({}, p0), ts = b.ts || Date.now(), de = null, para = null;
  if(!("compOriginal" in p)) p.compOriginal = arq(p0.comprovante);
  if(b.acao==="adicionar"){ para = comp; lista = lista.concat([comp]); alvo = lista.length-1; }
  else if(b.acao==="substituir"){ de = lista[alvo]; para = comp; lista = lista.slice(); lista[alvo] = comp; }
  else if(b.acao==="remover"){ de = lista[alvo]; lista = lista.filter(function(c, k){ return k!==alvo; }); }
  if(b.acao!=="revisado"){ p.comprovante = lista[0] || null; if(lista.length>1) p.extras = lista.slice(1); else delete p.extras; }
  var revisar = b.acao!=="revisado" && (!!p0.ok || !!lf.conferido);
  if(revisar) p.compRevisar = {ts:ts, por:b.por, motivo:"Comprovante "+(b.acao==="adicionar" ? "adicionado" : b.acao==="substituir" ? "substituído" : "retirado")+" depois da confirmação"};
  if(b.acao==="revisado") delete p.compRevisar;
  p.compHist = (p0.compHist || []).concat([{ts:ts, por:b.por, acao:{adicionar:"adicionado", substituir:"substituido", remover:"removido", revisado:"revisado"}[b.acao], alvo:alvo, de:de, para:para, motivo:motivo}]);
  var partes = q.partes.slice(); partes[b.j] = p;
  var linhas = lf.linhas.slice(); linhas[b.i] = Object.assign({}, q, {partes:partes});
  return {ok:true, lf:Object.assign({}, lf, {linhas:linhas}), revisar:revisar};
}

// GUARDA DO SERVIDOR (gravarModulo, módulo "pag"): histórico, original e revisão só entram pela rota da direção (permitir = true).
// Parte já tratada pela direção não tem comprovante mudado por gravação comum (tela velha, app, chamada direta): volta ao guardado.
var CAMPOS = ["comprovante", "extras", "compOriginal", "compHist", "compRevisar"];
export function protegerComprovantes(guardado, novo, permitir){
  if(permitir) return 0;
  var n = 0, js = function(x){ return JSON.stringify(x===undefined ? null : x); };
  Object.keys(novo).forEach(function(k){
    var g = guardado[k], v = novo[k];
    if(k.indexOf("lf_")!==0 || !v || typeof v!=="object" || !Array.isArray(v.linhas)) return;
    var gl = g && Array.isArray(g.linhas) && g.linhas.length===v.linhas.length ? g.linhas : null, mexeu = false;
    var linhas = v.linhas.map(function(l, i){
      if(!l || !Array.isArray(l.partes)) return l;
      var a = gl && gl[i] && Array.isArray(gl[i].partes) && gl[i].partes.length===l.partes.length ? gl[i] : null;
      var partes = l.partes.map(function(p, j){
        if(!p) return p;
        var ga = a ? a.partes[j] : null, tinha = !!(ga && ga.compHist && ga.compHist.length);
        if(tinha){ if(CAMPOS.every(function(c){ return js(p[c])===js(ga[c]); })) return p; var o = Object.assign({}, p); CAMPOS.forEach(function(c){ if(c in ga) o[c] = ga[c]; else delete o[c]; }); n++; mexeu = true; return o; }
        if(p.compHist || ("compOriginal" in p) || p.compRevisar){ var o2 = Object.assign({}, p); delete o2.compHist; delete o2.compOriginal; delete o2.compRevisar; n++; mexeu = true; return o2; }
        return p;
      });
      return Object.assign({}, l, {partes:partes});
    });
    if(mexeu) novo[k] = Object.assign({}, v, {linhas:linhas});
  });
  return n;
}

// COMPROVANTE QUE CHEGOU NÃO SOME (Marcus, 07/12/2026, P0 comprovantes). Caso Camila Braga Valentini, 05/12/2026: a representante gravou o comprovante
// às 14:10:29 (dp_r… e lf_LFR_P…); às 14:10:35 o Direcionar gravou o pedido inteiro com a cópia antiga (comprovante null) e o arquivo sumiu do Financeiro.
// Regra: no pedido e no lançamento da REPRESENTANTE (e no lançamento do Atendimento Interno, lf_LFI), gravação comum de tela nunca troca um comprovante existente por vazio. Fica o que estava guardado.
// Tirar o comprovante: só a própria representante (rep-pag, com as regras dela) ou a direção pela rota do servidor (Remover anexo, com histórico) => permitir = true.
// Linha casa pelo pid do pagamento (representante) ou pela posição com o mesmo tipo, forma e valor (interno). Divisão em outra quantidade de partes: cada arquivo volta uma vez só (nunca replica). Não muda ok, valor, conta nem status.
var temComp = function(c){ return !!(c && c.nome); };
var igual = function(a, b){ return !!a && !!b && (a.url || b.url ? a.url===b.url : a.nome===b.nome); };
export function protegerComprovanteRecebido(guardado, novo, permitir){
  if(permitir) return 0;
  var n = 0;
  Object.keys(novo).forEach(function(k){
    var g = guardado[k], v = novo[k];
    if(!g || !v || typeof g!=="object" || typeof v!=="object") return;
    if(k.indexOf("dp_r")===0){
      if(temComp(g.comprovante) && !temComp(v.comprovante)){ novo[k] = Object.assign({}, v, {comprovante:g.comprovante}, g.comprovanteEm && !v.comprovanteEm ? {comprovanteEm:g.comprovanteEm} : {}); n++; }
      return;
    }
    var rep = k.indexOf("lf_LFR_P")===0, interno = k.indexOf("lf_LFI")===0;   // 07/12/2026: Atendimento Interno também (linha casa pela posição + tipo, forma e valor)
    if((!rep && !interno) || !Array.isArray(g.linhas) || !Array.isArray(v.linhas)) return;
    var gPid = {}; if(rep) g.linhas.forEach(function(l){ if(l && l.pid) gPid[l.pid] = l; });
    var mesma = function(l, i){ if(rep) return l && l.pid ? gPid[l.pid] : null; var a0 = g.linhas[i]; return a0 && l && a0.tipo===l.tipo && (a0.forma||"")===(l.forma||"") && Math.abs((Number(a0.valor)||0)-(Number(l.valor)||0))<0.005 ? a0 : null; };
    var mexeu = false, linhas = v.linhas.map(function(l, i){
      var a = mesma(l, i); if(!a || !Array.isArray(l.partes) || !Array.isArray(a.partes)) return l;
      var mudou = false, partes = l.partes.slice();
      if(l.partes.length===a.partes.length){ partes = l.partes.map(function(p, j){ var c = a.partes[j] && temComp(a.partes[j].comprovante) ? a.partes[j].comprovante : null; if(!p || !c || temComp(p.comprovante)) return p; mudou = true; return Object.assign({}, p, {comprovante:c}); }); }
      else {   // partes mudaram (divisão): cada arquivo guardado volta UMA vez só, para a parte de mesmo valor (única) ou para a primeira sem arquivo. Nunca replica.
        a.partes.forEach(function(gp){ var c = gp && temComp(gp.comprovante) ? gp.comprovante : null; if(!c || partes.some(function(p){ return p && p.comprovante && p.comprovante.nome===c.nome && (p.comprovante.url||"")===(c.url||""); })) return;
          var mv = partes.map(function(p, j){ return p && !temComp(p.comprovante) && Math.abs((Number(p.valor)||0)-(Number(gp.valor)||0))<0.005 ? j : -1; }).filter(function(j){ return j>=0; });
          var j = mv.length===1 ? mv[0] : partes.findIndex(function(p){ return p && !temComp(p.comprovante); }); if(j<0) return;
          partes[j] = Object.assign({}, partes[j], {comprovante:c}); mudou = true; }); }
      // 16/12/2026 (Leonardo): arquivo TROCADO pela representante (compTrocas na parte). Tela aberta antes da troca que grava o arquivo antigo: fica o novo e o histórico.
      // 29/12/2026: a troca automática "comprovante do mesmo valor" pode levar o arquivo de uma parte para OUTRA. Arquivo que hoje é de outra parte guardada não é arquivo velho: não se sobrepõe.
      a.partes.forEach(function(gp, ig){ var t = (gp && gp.compTrocas) || [], at = gp && gp.comprovante; if(!t.length) return;
        partes = partes.map(function(p, ip){ if(!p) return p; var deOutra = ip!==ig && a.partes.some(function(o){ return o && o!==gp && temComp(o.comprovante) && igual(o.comprovante, p.comprovante); });
          var velho = !deOutra && temComp(at) && temComp(p.comprovante) && !igual(p.comprovante, at) && t.some(function(x){ return igual(x.de, p.comprovante); });
          if(!velho && (p.compTrocas || !igual(p.comprovante, at))) return p; mudou = true; return Object.assign({}, p, {comprovante:at, compTrocas:t}); }); });
      if(!mudou) return l; n++; mexeu = true; return Object.assign({}, l, {partes:partes});
    });
    if(mexeu) novo[k] = Object.assign({}, v, {linhas:linhas});
  });
  return n;
}

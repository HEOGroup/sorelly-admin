// Sorelly Admin · montagem — domain/correcao-valor.js
// CORREÇÃO DE VALOR DO PAGAMENTO (Marcus, 05/12/2026: "a IA corrige o erro simples de valor da representante, tudo fica registrado e só eu edito à mão").
// Peça pura (sem tela e sem banco): serve ao servidor (src/server/correcao-valor.js) e à tela. Dinheiro em CENTAVOS no histórico; `valor` do pagamento continua em reais, como o resto do sistema.
// O valor corrigido SUBSTITUI o valor operacional (linha.valor, parte.valor, dp.valor): o Consolidado e as somas leem a mesma fonte de sempre. O original fica em `corr.orig`.
// Formato (na linha do lançamento lf_ e no item dp_):  corr = {orig, atual, manual, revisadoPor, hist:[{ts, origem:"ia"|"manual", por, de, para, lido, comp, motivo}]}
// Correção NÃO confirma nada: ok, conferido, confirmadoEm e recebimentos ficam como estavam.
import { conferir } from "@/apps/montagem/domain/comprovante-conferir";

export var MARCUS_PESSOA_ID = 16, NOME_MARCUS = "Marcus Hess", NOME_IA = "IA";
export var LIMITE_AUTO_CENT = 10000, LIMITE_AUTO_PCT = 0.10;   // erro simples de digitação: até R$ 100,00 e 10%; acima disso é outro componente do acerto e fica para a direção
export var cent = function(n){ return Math.round((Number(n)||0)*100); };
export var ehMarcus = function(eu){ return !!eu && eu.pessoaId!=null && Number(eu.pessoaId)===MARCUS_PESSOA_ID; };
export var achaLinha = function(lf, pid){ var ls = (lf && lf.linhas) || []; for(var i = 0; i<ls.length; i++) if(ls[i] && pid && String(ls[i].pid||"")===String(pid)) return i; return -1; };
var fmt = function(c){ return "R$ "+(Math.abs(c)/100).toFixed(2).replace(".", ",").replace(/\B(?=(\d{3})+(?!\d))/g, "."); };
export var fmtCent = fmt;
export var fmtDif = function(c){ return (c<0 ? "- " : "+ ")+fmt(c); };

// Registro feito pela IA ou pelo robô (22/12/2026): confirmação e leitura NÃO são correção; só entra aqui o histórico de troca (contaHist, edPag) assinado pela IA.
export var ehPorIA = function(por){ return /^\s*(IA\b|ia:|Robô|Robo)/i.test(String(por||"")); };
// Dados para o tooltip e para a janela de edição. null = pagamento nunca corrigido.
export function resumoCorr(corr, informadoPor){
  if(!corr || !Array.isArray(corr.hist) || !corr.hist.length) return null;
  var u = corr.hist[corr.hist.length-1], ia = corr.hist.filter(function(h){ return h.origem==="ia"; })[0];
  return {orig:corr.orig, atual:corr.atual, dif:corr.atual-corr.orig, ultima:u, porIA:u.origem==="ia", teveIA:!!ia, manual:!!corr.manual, informadoPor:informadoPor||"", hist:corr.hist,
    titulo:u.origem==="ia" ? "Corrigido pela IA" : "Corrigido por "+u.por};
}
export function dataHora(ts){ try { return new Date(ts).toLocaleString("pt-BR", {timeZone:"America/Sao_Paulo", day:"2-digit", month:"2-digit", year:"numeric", hour:"2-digit", minute:"2-digit"}); } catch(e){ return ""; } }
// texto curto do tooltip (uma linha por informação)
export function linhasTooltip(r){
  if(!r) return [];
  var u = r.ultima, o = [r.titulo];
  // 29/12/2026 (Marcus): valor digitado errado e trocado pelo do comprovante tem texto próprio e curto
  if(r.porIA) return ["Valor informado errado", "Valor anterior: "+fmt(r.orig), "Valor corrigido: "+fmt(r.atual), "Editado pela IA", "Data e horário: "+dataHora(u.ts)];
  o.push("Valor informado: "+fmt(r.orig));
  if(r.teveIA && !r.porIA){ var h = r.hist.filter(function(x){ return x.origem==="ia"; })[0]; o.push("Corrigido pela IA para: "+fmt(h.para)); }
  var hl = r.hist.filter(function(x){ return x.origem==="ia" && x.lido!=null; })[0]; if(hl) o.push("Valor identificado pela IA: "+fmt(hl.lido));
  o.push("Valor corrigido: "+fmt(r.atual));
  o.push("Diferença: "+fmtDif(r.dif));
  if(r.informadoPor) o.push("Informado por: "+r.informadoPor);
  o.push("Corrigido em: "+dataHora(u.ts));
  if(u.motivo && !r.porIA) o.push("Motivo: "+u.motivo);
  return o;
}

// Aplica UMA correção. lf = lançamento (lf_), dp = item da fila (dp_, pode ser null). Devolve {ok, lf, dp, aud, igual} ou {ok:false, erro}.
// o = {pid, paraCent, origem:"ia"|"manual", por, motivo, lidoCent, comp, ts}
export function aplicarCorrecao(lf, dp, o){
  var ix = achaLinha(lf, o.pid); if(ix<0) return {ok:false, erro:"Pagamento não encontrado no lançamento."};
  var linha = lf.linhas[ix], ps = linha.partes || [];
  if(linha.tipo!=="pagamento" || linha.isento) return {ok:false, erro:"Só pagamento comum (não isento) tem valor corrigido."};
  if(ps.length!==1) return {ok:false, erro:"Pagamento fracionado: o valor se muda pela divisão, não por esta correção."};
  if(dp && (dp.divisoes||[]).length>1) return {ok:false, erro:"Pagamento dividido em mais de uma conta: não se corrige o valor por aqui."};
  var para = Math.round(Number(o.paraCent)); if(!(para>0)) return {ok:false, erro:"Valor inválido."};
  var de = cent(linha.valor);
  if(para===de) return {ok:true, igual:true, lf:lf, dp:dp, aud:null};
  var prev = linha.corr && Array.isArray(linha.corr.hist) ? linha.corr : null, ts = o.ts || Date.now();
  var entrada = {ts:ts, origem:o.origem, por:o.por, de:de, para:para, lido:o.lidoCent!=null ? Math.round(o.lidoCent) : null, comp:o.comp||"", motivo:String(o.motivo||"").slice(0, 300)};
  var hist = (prev ? prev.hist : []).concat([entrada]);
  var corr = {orig:prev ? prev.orig : de, atual:para, manual:!!(prev && prev.manual) || o.origem==="manual", revisadoPor:o.origem==="manual" ? o.por : (prev && prev.revisadoPor) || "", hist:hist};
  var v = para/100;
  var nl = Object.assign({}, linha, {valor:v, partes:[Object.assign({}, ps[0], {valor:v})], corr:corr});
  var linhas = lf.linhas.slice(); linhas[ix] = nl;
  var nlf = Object.assign({}, lf, {linhas:linhas});
  var ndp = dp ? Object.assign({}, dp, {valor:v, corr:corr, divisoes:(dp.divisoes||[]).map(function(d, i){ return i ? d : Object.assign({}, d, {valor:v}); })}) : null;
  if(ndp && Array.isArray(dp.recebimentos) && dp.recebimentos.length===1 && cent(dp.recebimentos[0].valor)===de) ndp.recebimentos = [Object.assign({}, dp.recebimentos[0], {valor:v})];
  var aud = montarAuditoria(nlf, ndp, o.pid);
  return {ok:true, lf:nlf, dp:ndp, aud:aud, de:de, para:para};
}

// Registro permanente de auditoria (chave ac_<pid> do módulo pag), sempre refeito a partir da linha do lançamento: original, lido, valor anterior, novo, quem, quando, motivo e a sequência toda.
export function montarAuditoria(lf, dp, pid){
  var ix = achaLinha(lf, pid); if(ix<0 || !lf.linhas[ix].corr) return null;
  var corr = lf.linhas[ix].corr, hist = corr.hist, u = hist[hist.length-1], lidos = hist.filter(function(h){ return h.lido!=null; });
  return {pid:String(pid), lfId:lf.id, dpId:dp ? dp.id : "", acertoId:lf.repAcertoId||"", kitId:lf.pedidoRep || (dp && dp.kitId) || "", revendedora:lf.nome||"", informadoPor:lf.por||"", representante:dp ? (dp.repOrigem||"") : "",
    original:corr.orig, lido:lidos.length ? lidos[lidos.length-1].lido : null, comp:u.comp||"", anterior:u.de, atual:corr.atual, dif:corr.atual-corr.orig, origem:u.origem, por:u.por, motivo:u.motivo||"", atualizadoEm:u.ts, hist:hist};
}

// Avalia se a IA pode corrigir SOZINHA. ctx = {lf, pid, dp, leitura (JSON bruto da IA), arq, grupoQtd (partes de qualquer acerto que usam o mesmo arquivo), vistos (txid -> arquivos), opc}.
// opc (20/12/2026) = beneficiarios-pix.opcoesConferir(cp): o cadastro único de beneficiários Pix e os destinos, a MESMA regra de conferência da tela e do robô. Sem opc vale só o legado.
// Regra: só o valor diverge. A prova é simples: com o valor lido no lugar do informado o motor tem de dizer "compatível" (conta, parcelas, situação, duplicidade e legibilidade ok).
export function avaliarAuto(ctx){
  var no = function(m){ return {ok:false, motivo:m}; };
  var lf = ctx.lf, ix = achaLinha(lf, ctx.pid); if(ix<0) return no("Pagamento não encontrado.");
  var linha = lf.linhas[ix], ps = linha.partes || [], dp = ctx.dp;
  if(linha.tipo!=="pagamento" || linha.isento) return no("Pagamento isento ou de outro tipo.");
  if(ps.length!==1) return no("Pagamento fracionado.");
  if(ps[0].ok || lf.conferido) return no("Pagamento já confirmado ou conferido: ajuste só pela direção.");
  if(dp && ((dp.divisoes||[]).length>1 || dp.uni || (dp.recebimentos||[]).some(function(r){ return r && (r.grupo || r.uni); }))) return no("Pix agrupado ou dividido.");
  if(!(ps[0].comprovante && ps[0].comprovante.url)) return no("Sem comprovante.");
  if(!ctx.leitura) return no("Comprovante ainda não lido pela IA.");
  var prev = linha.corr && linha.corr.hist && linha.corr.hist.length ? linha.corr : null, ult = prev ? prev.hist[prev.hist.length-1] : null;
  if(prev && prev.manual) return no("Valor já revisado pela direção: a IA só sinaliza, não altera.");
  var de = cent(linha.valor);
  var adm = {id:lf.id+"|"+ix, arq:ctx.arq, valorCent:de, forma:linha.forma, descricao:ps[0].descricao||"", destinoId:ps[0].destinoId||"", data:String(ps[0].dataPagamento || linha.data || "").slice(0, 10), parcelas:Number(linha.parcelas)||0};
  var grupo = [];
  if(ctx.grupoQtd>1) return no("O mesmo comprovante aparece em outro pagamento (agrupado ou repetido).");
  var r = conferir(adm, ctx.leitura, grupo, ctx.vistos || {}, ctx.opc);
  var lido = r.leitura && r.leitura.valorCent;
  if(!r.leitura || !r.leitura.legivel || !(lido>0)) return no("Comprovante ilegível ou sem valor.");
  if(r.estado!=="valor_divergente") return no(r.estado==="compativel" ? "Valor já confere." : "Há outra divergência além do valor ("+r.estado.replace(/_/g, " ")+").");
  var h = conferir(Object.assign({}, adm, {valorCent:lido}), ctx.leitura, grupo, ctx.vistos || {}, ctx.opc);
  if(h.estado!=="compativel") return no("Só o valor não explica: "+(h.achados[0] ? h.achados[0].t : h.estado));
  var dif = lido-de;
  if(Math.abs(dif)>LIMITE_AUTO_CENT || Math.abs(dif)/de>LIMITE_AUTO_PCT) return no("Diferença grande ("+fmtDif(dif)+"): pode ser outro componente do acerto; a direção decide.");
  if(ult && ult.comp===ctx.arq && ult.para===lido) return no("Já corrigido com este comprovante.");
  return {ok:true, paraCent:lido, lidoCent:lido, dif:dif, de:de};
}

// GUARDA DO SERVIDOR (chamada dentro de gravarModulo, módulo "pag"). `guardado` = o que está no banco, `novo` = o que ia ser gravado. Muda `novo` no lugar e devolve quantos itens restaurou.
// - correção só entra pela rota do servidor (permitir = true); qualquer tela, app ou chamada direta que traga histórico novo, tire o histórico ou mude o valor de um pagamento corrigido volta ao guardado;
// - valor de pagamento já enviado (lf) não muda por gravação comum: só pela rota (Marcus) ou pela IA autorizada.
export function protegerCorrecoes(guardado, novo, permitir){
  if(permitir) return 0;
  var n = 0, igualHist = function(a, b){ return JSON.stringify(a||[])===JSON.stringify(b||[]); };
  Object.keys(novo).forEach(function(k){
    var g = guardado[k], v = novo[k];
    if(k.indexOf("ac_")===0){ if(g){ if(JSON.stringify(g)!==JSON.stringify(v)){ novo[k] = g; n++; } } else if(v!==undefined && v!==null){ delete novo[k]; n++; } return; }   // auditoria: só o servidor grava; a tela não apaga nem muda
    if(!g || !v || typeof g!=="object" || typeof v!=="object") return;
    if(k.indexOf("lf_")===0 && Array.isArray(g.linhas) && Array.isArray(v.linhas)){
      v.linhas = v.linhas.map(function(l){
        if(!l || !l.pid) return l;
        var a = g.linhas.filter(function(x){ return x && String(x.pid||"")===String(l.pid); })[0]; if(!a) return l;
        var tinha = !!(a.corr && a.corr.hist && a.corr.hist.length), mudouVal = cent(l.valor)!==cent(a.valor);
        var corrMexida = tinha ? !(l.corr && igualHist(l.corr.hist, a.corr.hist)) : !!l.corr;
        if(!corrMexida && !(mudouVal && (tinha || g.enviada || a.enviada))) return l;
        n++;
        var o = Object.assign({}, l, {valor:a.valor});
        if(tinha) o.corr = a.corr; else delete o.corr;
        if(Array.isArray(l.partes) && Array.isArray(a.partes) && l.partes.length===a.partes.length) o.partes = l.partes.map(function(p, i){ return p ? Object.assign({}, p, {valor:a.partes[i].valor}) : p; });
        return o;
      });
    } else if(k.indexOf("dp_")===0){
      // 05/12/2026 (Pix para representante): com a conta já corrigida e o Pix direcionado, uma tela velha não devolve a conta antiga
      if(g.repBenef && g.status==="direcionado" && v.status==="direcionado" && Array.isArray(g.divisoes) && Array.isArray(v.divisoes) && g.divisoes.some(function(d, i){ return d && v.divisoes[i] && v.divisoes[i].destinoId!==d.destinoId; })){
        n++; v = Object.assign({}, v, {repBenef:g.repBenef, divisoes:v.divisoes.map(function(d, i){ return d && g.divisoes[i] ? Object.assign({}, d, {destinoId:g.divisoes[i].destinoId, conta:g.divisoes[i].conta, janela:g.divisoes[i].janela}) : d; })}); novo[k] = v;
      }
      var tinhaDp = !!(g.corr && g.corr.hist && g.corr.hist.length), corrDp = tinhaDp ? !(v.corr && igualHist(v.corr.hist, g.corr.hist)) : !!v.corr;
      if(!corrDp && !(tinhaDp && cent(v.valor)!==cent(g.valor))) return;
      n++; var o2 = Object.assign({}, v, {valor:g.valor});
      if(tinhaDp){ o2.corr = g.corr; if(Array.isArray(v.divisoes) && Array.isArray(g.divisoes) && v.divisoes.length===g.divisoes.length) o2.divisoes = v.divisoes.map(function(d, i){ return d ? Object.assign({}, d, {valor:g.divisoes[i].valor}) : d; }); } else delete o2.corr;
      novo[k] = o2;
    }
  });
  return n;
}

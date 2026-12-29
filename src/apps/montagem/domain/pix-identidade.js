// Sorelly Admin · montagem — domain/pix-identidade.js
// IDENTIDADE DO PAGAMENTO (29/12/2026): antes de o Pix confirmado no Direcionar virar lançamento em Negociações (domain/pf.js, op "pix_dir"),
// procura o MESMO pagamento já lançado. Antes só a origem (origemPix) era comparada: o Pix lançado à mão e depois confirmado no Direcionar
// fora da janela de 5 dias entrava duas vezes.
// Ordem da busca:
//   1) FORTE · mesmo arquivo de comprovante (ar_… do servidor, an_… do anexo, arqId do navegador);
//   2) FORTE · mesmo identificador do Pix (E2E / txid lido do comprovante);
//   3) FRACO · mesmo cadastro + mesma revendedora + mesmo valor em centavos (ou soma de lançamentos manuais) + data próxima.
// Forte, mesmo cadastro e mesmo valor em centavos = VINCULA ao lançamento que já existe (nada novo, nada apagado, conferência e anexo ficam).
// Forte com valor ou cadastro diferente, ou indício fraco = EXCEÇÃO para revisão: não cria e não vincula sozinho.
// Dois Pix com E2E conhecidos e diferentes são pagamentos diferentes: nunca viram exceção um do outro.
// Só cálculo: nada aqui grava. Quem grava é o pfReduz (vincularPagamento e registrarExcecao mudam o pf COPIADO que ele entrega).

import { parteDoLancamento } from "@/apps/montagem/domain/comprovantes-rep";

var DIAS_FRACO = 5;            // a mesma janela da regra "já lançado à mão: vale o manual" (Lucas, 26/11/2026)
var DIAS_FRACO_NOME = 45;      // nome inteiro igual e mesmo valor em centavos: a confirmação no Direcionar pode vir semanas depois do lançamento manual

function cent(v){ return Math.round((Number(v) || 0)*100); }
function normNome(t){ return String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim(); }
function primeiro(t){ return normNome(t).split(" ")[0]; }
function dias(a, b){ var x = Date.parse(String(a).slice(0, 10)+"T12:00:00Z"), y = Date.parse(String(b).slice(0, 10)+"T12:00:00Z"); return isNaN(x) || isNaN(y) ? 9999 : Math.abs((x-y)/864e5); }
function base(origem){ return String(origem || "").split("~")[0]; }

// identificador do Pix sem espaço, traço nem caractere invisível (o leitor de comprovante às vezes devolve o E2E com um espaço de largura zero no meio)
function e2eDe(t){ var s = String(t == null ? "" : t).replace(/[^A-Za-z0-9]/g, "").toUpperCase(); return s.length >= 20 ? s : ""; }

// ids de arquivo de um lançamento ou item: arqKey (an_…), arqId (navegador), /api/arquivo/ar_… em arqData, e os campos arquivo / arquivos
function arquivosDe(x){
  var out = {}, poe = function(v){ var s = String(v || ""); if(!s || s.length > 300) return; var m = s.match(/\b(a[rn]_[a-z0-9]{6,40})/i); if(m) out[m[1].toLowerCase()] = 1; else if(/^[A-Za-z0-9_-]{6,80}$/.test(s) && !/^\d{4}-\d{2}-\d{2}$/.test(s)) out[s.toLowerCase()] = 1; };
  if(!x) return [];
  poe(x.arqKey); poe(x.arqId); poe(x.arquivo); (Array.isArray(x.arquivos) ? x.arquivos : []).forEach(poe);
  if(typeof x.arqData === "string" && x.arqData.indexOf("/api/arquivo/") >= 0) poe(x.arqData);
  return Object.keys(out);
}

// leituras = {arquivo: {txid, valor}} (opcional; vem de quem tem a leitura do comprovante). Devolve {arqs:[…], e2e:""}
function identidadeDe(x, leituras){
  var arqs = arquivosDe(x), e2e = e2eDe(x && (x.e2e || x.txid));
  if(!e2e && leituras) arqs.some(function(a){ var k = Object.keys(leituras).filter(function(n){ return String(n).toLowerCase().indexOf(a) === 0; })[0], l = k && leituras[k]; e2e = e2eDe(l && (l.txid || l.e2e || (l.leitura && l.leitura.txid))); return !!e2e; });
  return {arqs:arqs, e2e:e2e};
}

/**
 * Procura em pf.lancamentos o mesmo pagamento do item `it` do pix_dir ({origemPix, fornId, valor, data, revendedora, arqData, arqKey, e2e, liberado}).
 * o = {leituras, hoje}. Devolve null (nada parecido: cria) ou:
 *   {tipo:"vincular", por:"arquivo"|"e2e", lanc}              mesmo pagamento, mesmo cadastro, mesmo valor: liga ao lançamento que existe
 *   {tipo:"ja", por, lanc}                                    o lançamento que existe já veio de outra origem do Direcionar: não cria outro
 *   {tipo:"excecao", motivo, lancs:[ids], txt}                revisão humana: não cria, não vincula
 * it.liberado (quem revisou) pula só o indício FRACO; identidade forte nunca é pulada.
 */
function procurarMesmoPagamento(pf, it, o){
  o = o || {};
  var leit = o.leituras || null, idI = identidadeDe(it, leit), cI = cent(it.valor), dI = String(it.data || o.hoje || "").slice(0, 10), bI = base(it.origemPix);
  // PAGAMENTO REPARTIDO (rodada 2): as divisões "<pedido>#0", "<pedido>#1" do MESMO pedido usam o mesmo comprovante por desenho. Uma nunca é "o mesmo pagamento" da outra.
  var dvI = divisaoDe(it.origemPix), irma = function(l){ var d = dvI && divisaoDe(l.origemPix); return !!d && d.ped === dvI.ped && d.n !== dvI.n; };
  var vivos = ((pf && pf.lancamentos) || []).filter(function(l){ return l && !l.retirado && !(l.auto && (l.paraChave || l.deChave)) && !(l.origemPix && base(l.origemPix) === bI) && !irma(l); });
  var prova = {};   // id do lançamento → identidade (calculada uma vez)
  var idDe = function(l){ return prova[l.id] || (prova[l.id] = identidadeDe(l, leit)); };
  var mesmoArq = function(l){ var a = idDe(l).arqs; return idI.arqs.some(function(x){ return a.indexOf(x) >= 0; }); };
  var mesmoE2E = function(l){ return !!idI.e2e && idDe(l).e2e === idI.e2e; };
  var outroE2E = function(l){ return !!idI.e2e && !!idDe(l).e2e && idDe(l).e2e !== idI.e2e; };   // os dois lados têm identificador e eles diferem: são dois Pix
  // 1 e 2) identidade forte
  var fortes = vivos.filter(function(l){ return !outroE2E(l) && (mesmoArq(l) || mesmoE2E(l)); });
  if(fortes.length){
    var igual = fortes.filter(function(l){ return String(l.fornId) === String(it.fornId) && cent(l.valor) === cI; })[0], por = function(l){ return mesmoArq(l) ? "arquivo" : "e2e"; };
    if(igual) return {tipo:igual.origemPix ? "ja" : "vincular", por:por(igual), lanc:igual};
    var f0 = fortes[0], outroForn = String(f0.fornId) !== String(it.fornId);
    return {tipo:"excecao", motivo:outroForn ? "mesmo-comprovante-outro-cadastro" : "mesmo-comprovante-outro-valor", lancs:fortes.map(function(l){ return l.id; }),
      txt:(por(f0) === "arquivo" ? "O mesmo arquivo de comprovante" : "O mesmo identificador do Pix")+" já está no lançamento nº "+f0.id+(outroForn ? " de outro cadastro" : " com outro valor")+": revisar antes de lançar"};
  }
  if(it.liberado || ((pf && pf.pixRevisar) || []).some(function(x){ return x && x.liberado && base(x.origemPix) === bI; })) return null;   // liberado na Revisão ("é outro pagamento", domain/revisao-financeira.js): pula só o indício fraco
  // 3) indício fraco: só contra lançamento MANUAL (sem origem do Direcionar) do mesmo cadastro
  var manuais = vivos.filter(function(l){ return !l.origemPix && !l.auto && String(l.fornId) === String(it.fornId) && !outroE2E(l); });
  var p1 = primeiro(it.revendedora), nI = normNome(it.revendedora), perto = function(l, n){ return dias(l.data, dI) <= n; };
  var mesmoNome = function(l){ return !!p1 && primeiro(l.revendedora) === p1; }, nomeInteiro = function(l){ return !!nI && nI.indexOf(" ") > 0 && normNome(l.revendedora) === nI; };
  var exato = manuais.filter(function(l){ return cent(l.valor) === cI && ((mesmoNome(l) && perto(l, DIAS_FRACO)) || (nomeInteiro(l) && perto(l, DIAS_FRACO_NOME))); });
  if(exato.length) return {tipo:"excecao", motivo:"mesmo-valor-manual", lancs:exato.map(function(l){ return l.id; }), txt:"Já existe lançamento manual de mesmo valor e mesma revendedora (nº "+exato[0].id+"): sem comprovante igual, alguém precisa conferir se é o mesmo Pix"};
  // Sem identidade forte, valor diferente por centavos é OUTRO Pix e vira lançamento (regra vigente, caso F4 dos casos obrigatórios do saldo). Com o MESMO comprovante e valor diferente é exceção (acima).
  var grupo = manuais.filter(function(l){ return mesmoNome(l) && perto(l, DIAS_FRACO) && cent(l.valor) < cI; });
  if(grupo.length >= 2 && cobre(grupo.map(function(l){ return cent(l.valor); }), cI)) return {tipo:"excecao", motivo:"coberto-por-manuais", lancs:grupo.map(function(l){ return l.id; }), txt:"O valor já está coberto por "+grupo.length+" lançamentos manuais da mesma revendedora: revisar antes de lançar"};
  return null;
}
function divisaoDe(o){ var m = /^(.+)#(\d+)(?:~\d+)?$/.exec(String(o || "")); return m ? {ped:m[1], n:m[2]} : null; }

// PROVA QUE VEM DA ORIGEM (29/12/2026, rodada 2). A parte do acerto (lancFin › linha › parte) guarda o arquivo do comprovante (comprovante.url) e, quando alguém conferiu
// pela leitura, o identificador lido (confLeitura = {arq, txid, valor}). leituras = {arquivo:{leitura:{txid, valor}}} (GET /comprovantes/leitura), opcional.
// A prova só segue quando o comprovante é DESTE valor: leitura conhecida e valor lido igual, em centavos, ao valor do item. Comprovante de lote, comprovante sem leitura
// ou de outro valor (um Pix que cobre dois acertos, um Pix repartido) não identifica o item sozinho: nada segue e vale o caminho de sempre (exceção para revisão, sem criar).
// Autorização e NSU do cartão seguem quando a parte tem (aut, nsu ou ia.autorizacao / ia.nsu). Só cálculo.
function provaDaParte(pt, valor, leituras){
  var vazio = {pix:{}, mq:{}}; if(!pt) return vazio;
  var ia = pt.ia || {}, aut = String(pt.aut || ia.autorizacao || ia.aut || "").trim(), nsu = String(pt.nsu || ia.nsu || "").trim(), mq = {}; if(aut) mq.aut = aut; if(nsu) mq.nsu = nsu;
  var c = pt.comprovante, url = c && !pt.comprovanteLote && typeof c.url === "string" && c.url.indexOf("/api/arquivo/") >= 0 ? c.url : "", arq = url ? arquivosDe({arquivo:url})[0] : "";
  if(!arq) return {pix:{}, mq:mq};
  var cl = pt.confLeitura, lida = cl && (!cl.arq || arquivosDe({arquivo:cl.arq})[0] === arq) ? cl : null;
  if(!lida && leituras){ var k = Object.keys(leituras).filter(function(n){ return String(n).toLowerCase().indexOf(arq) === 0; })[0], l = k && leituras[k]; lida = l ? (l.leitura || l) : null; }
  if(!lida || lida.valor == null || cent(lida.valor) !== cent(valor)) return {pix:{}, mq:mq};
  var e2e = e2eDe(lida.txid || lida.e2e), pix = {arquivos:[url]}; if(e2e) pix.e2e = e2e;
  return {pix:pix, mq:mq};
}
// a parte do acerto de onde o item vem. lf = {repId, pid} (representante) ou {internoId, li, k} (atendimento interno); it = {origemPix, valor}; nDiv = divisões do pedido no Direcionar
function parteDaOrigem(lancFin, lf, it, nDiv){
  if(!lf || !Array.isArray(lancFin)) return null; var x, li;
  if(lf.repId){ x = lancFin.filter(function(z){ return z && z.id === lf.repId; })[0]; li = x && (x.linhas || []).filter(function(z){ return z && z.pid === lf.pid; })[0]; return li ? parteDoLancamento(it, li, nDiv) : null; }
  if(lf.internoId != null){ x = lancFin.filter(function(z){ return z && z.internoId === lf.internoId; })[0]; li = x && (x.linhas || [])[lf.li]; return (li && (li.partes || [])[lf.k]) || null; }
  return null;
}
// porta única dos pontos de chamada: {pix:{arquivos, e2e} | {}, mq:{aut, nsu} | {}} para juntar no item (Object.assign). Nunca troca campo que o item já tem.
function provaDaOrigem(lancFin, lf, it, nDiv, leituras){
  try { return provaDaParte(parteDaOrigem(lancFin, lf, it, nDiv), it && it.valor, leituras); } catch(x){ return {pix:{}, mq:{}}; }
}

// algum subconjunto dos valores (centavos) soma exatamente o alvo? (grupos pequenos: até 12 lançamentos)
function cobre(vals, alvo){ if(vals.length > 12) return vals.reduce(function(s, v){ return s+v; }, 0) === alvo; var poss = {0:1}; vals.forEach(function(v){ Object.keys(poss).forEach(function(k){ var n = +k+v; if(n <= alvo) poss[n] = 1; }); }); return !!poss[alvo]; }

// o cadastro do item existe em Negociações? Destino que não é fornecedor, prestador nem representante do pf (repasse da família, conta da empresa) nunca vira lançamento de fornecedor
function cadastroExiste(pf, fornId){ return fornId != null && fornId !== "" && ((pf && pf.fornecedores) || []).some(function(f){ return f && String(f.id) === String(fornId); }); }

// MUDA o lançamento (do pf já copiado pelo pfReduz): liga a origem do Direcionar ao lançamento que existe. Devolve true quando mudou.
function vincularPagamento(lanc, it, achado, hoje){
  if(!lanc || !it || !it.origemPix) return false;
  if(lanc.origemPix){   // já tem outra origem: só guarda a referência (uma vez)
    var ja = (lanc.origensVinculadas || []).indexOf(it.origemPix) >= 0; if(ja) return false;
    lanc.origensVinculadas = (lanc.origensVinculadas || []).concat([it.origemPix]);
  } else lanc.origemPix = it.origemPix;
  lanc.vinculoPix = {origem:it.origemPix, por:achado.por, em:hoje, quem:it.por || ""};
  var e = e2eDe(it.e2e || it.txid); if(e && !lanc.e2e) lanc.e2e = e;
  (lanc.hist = lanc.hist || []).push({em:hoje, por:it.por || "", antes:"Pix confirmado no Direcionar ligado a este lançamento ("+(achado.por === "arquivo" ? "mesmo arquivo de comprovante" : "mesmo identificador do Pix")+"): nenhum lançamento novo"});
  return true;
}

// MUDA o pf copiado: guarda a exceção para revisão (uma por origem). Devolve true quando é nova.
function registrarExcecao(pf, it, achado, hoje){
  var lista = pf.pixRevisar = Array.isArray(pf.pixRevisar) ? pf.pixRevisar : [];
  if(lista.some(function(x){ return x.origemPix === it.origemPix; })) return false;
  lista.push({origemPix:it.origemPix, fornId:it.fornId, valor:cent(it.valor)/100, data:String(it.data || hoje).slice(0, 10), revendedora:String(it.revendedora || ""), motivo:achado.motivo, lancs:achado.lancs || [], txt:achado.txt || "", em:hoje, por:it.por || ""});
  return true;
}
// exceções em aberto: some sozinha quando a origem ganha lançamento (alguém revisou e lançou ou vinculou)
function excecoesPix(pf){
  var tem = {}; ((pf && pf.lancamentos) || []).forEach(function(l){ if(!l || l.retirado) return; if(l.origemPix) tem[base(l.origemPix)] = 1; (l.origensVinculadas || []).forEach(function(o){ tem[base(o)] = 1; }); });
  return ((pf && pf.pixRevisar) || []).filter(function(x){ return x && !x.resolvido && !tem[base(x.origemPix)]; });
}

export { provaDaParte, parteDaOrigem, provaDaOrigem, e2eDe, arquivosDe, identidadeDe, procurarMesmoPagamento, cadastroExiste, vincularPagamento, registrarExcecao, excecoesPix, DIAS_FRACO, DIAS_FRACO_NOME };

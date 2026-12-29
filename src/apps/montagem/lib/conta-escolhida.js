// Sorelly Admin · montagem — lib/conta-escolhida.js
// A CONTA ESCOLHIDA DETERMINA A CHAVE (11/12/2026, rodada 1 dos cadastros; Marcus: "a seleção de Santander, Caixa ou Itaú deve produzir a respectiva chave").
// UMA regra só para a tela (lib/chave-da-parte.js: Direcionar, Atendimento, mensagens, Central) e para o servidor (src/server/rep-pix-conta.js: admin das representantes).
// Antes, a tela lia "a primeira chave com o nome do sócio" e só o servidor olhava a conta. SÓ LEITURA: nada é gravado aqui.
//
// A conta chega de dois jeitos:
//   1. pela IDENTIDADE guardada no direcionamento novo: {contaId, contaOrigem} (lib/conta-identidade.js);
//   2. pelo TEXTO do registro antigo: "Sócio · Nome da conta" ou "PF · Sócio · Banco".
//
// ORDEM DA CHAVE de uma conta da família (nunca a chave de outra conta, nunca a de outro banco):
//   0. conta marcada "não recebe Pix" (semPix)                 → sem chave, com o motivo
//   1. ficha de chave ligada na conta (chaveRef → Chaves Pix)  → o MESMO dado do cadastro, sem cópia
//   2. chave gravada na própria conta
//   3. conta de prestador                                       → a chave do prestador
//   4. a ÚNICA ficha da mesma pessoa no mesmo banco ("pes|Pessoa|Banco")
//   senão: sem chave (o Financeiro cadastra).
import { chaveValida, chaveDoPrestFam } from "@/apps/montagem/lib/chave-do-destino";

var semAc = function(t){ return String(t==null ? "" : t).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim(); };
// banco sem complemento: "Caixa Econômica" e "Caixa" = "caixa"; "Nubank Casa" = "nubank"; "Sicredi - Pró Labore" e "Sicredi · Beaté" = "sicredi"
var bancoBase = function(b){ return semAc(b).replace(/^(conta\s+)?(banco\s+)?(d[oa]\s+)?/, "").split(/[\s·\-(]+/)[0] || ""; };
var tipoDe = function(ch){ var s = String(ch || "").trim(), d = s.replace(/\D/g, ""); if(s.indexOf("@")>=0) return "EMAIL"; if(/^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(s)) return "ALEATORIA"; if(d.length===14) return "CNPJ"; if(d.length===11) return "CPF"; return "TELEFONE"; };
var limpa = function(ch){ return String(ch).trim(); };

var destinoFamilia = function(s, pessoa){ return (((s.cp || {}).destinos) || []).filter(function(x){ return x && x.tipo==="FAMILIA" && x.personaId && semAc(x.nome)===semAc(pessoa); })[0] || null; };

/** conta da família que o registro aponta: {cb, pr} (um dos dois) ou null. ref = {conta (texto), contaId, contaOrigem}. */
function contaFamiliaDe(s, d, ref){
  var ff = s.ff || {}, r = ref || {}, cbs = ff.contasBanc || [], ps = ff.prest || [];
  if(r.contaId && r.contaOrigem==="ff.cb"){ var c0 = cbs.filter(function(c){ return c && c.id===r.contaId; })[0]; if(c0) return {cb:c0, pr:null}; }
  if(r.contaId && r.contaOrigem==="ff.prest"){ var p0 = ps.filter(function(p){ return p && p.id===r.contaId; })[0]; if(p0) return {cb:null, pr:p0}; }
  var nome = String(r.conta || ""); if(!nome) return null;
  var l = cbs.filter(function(c){ return c && c.ativo!==false && c.nome===nome; }), cb = l.filter(function(c){ return c.personaId===d.personaId; })[0] || l[0] || null;
  if(cb) return {cb:cb, pr:null};
  var pr = ps.filter(function(p){ return p && p.nome===nome; })[0] || null;   // o Direcionar também grava o nome do prestador no lugar da conta
  return pr ? {cb:null, pr:pr} : null;
}

/**
 * Chave da conta da família escolhida. d = destino FAMILIA (cp.destinos[]); ref = {conta, contaId, contaOrigem}.
 * Devolve {chave, tipo, empresa, numerario, banco, contaId, contaOrigem} · {semChave:true, ...} · null (o cadastro não acha a conta).
 */
function chaveDaContaFamilia(s, d, ref){
  var achou = contaFamiliaDe(s, d, ref); if(!achou) return null;
  var cp = s.cp || {}, ff = s.ff || {}, cch = cp.chaves || {}, cb = achou.cb, prN = achou.pr, banco = (cb && cb.banco) || "";
  // numerário: o da própria conta quando ela tem nome de numerário gravado; conta marcada como pendente não herda o do sócio; senão vale o do destino (regra de sempre)
  var num = (cb && cb.numerarioNome) || (cb && cb.numerarioPendente ? "" : (d.numerarioNome || d.numerario || ""));
  var ident = cb ? {contaId:cb.id, contaOrigem:"ff.cb"} : {contaId:prN.id, contaOrigem:"ff.prest"};
  var sai = function(o, mais){ return Object.assign({numerario:num, banco:banco}, ident, o, mais); };   // mais.publico = nome do prestador dono da conta (17/12/2026: a mensagem à revendedora mostra ele, nunca o nome da conta)
  var daFicha = function(k, dono){ return sai({chave:limpa(k.chave), tipo:k.chaveTipo || tipoDe(k.chave), empresa:k.favorecido || dono, banco:k.banco || banco}, cb && !prN && !cb.prestadorId ? {} : {publico:dono}); };
  if(cb && cb.semPix) return sai({semChave:true, semPix:true, empresa:d.nome});
  if(cb && cb.chaveRef && cch[cb.chaveRef] && chaveValida(cch[cb.chaveRef].chave)) return daFicha(cch[cb.chaveRef], d.nome);
  var prC = cb && cb.prestadorId ? (ff.prest || []).filter(function(p){ return p && p.id===cb.prestadorId; })[0] : null;   // 17/12/2026: chave gravada na conta de um prestador é do prestador, não do sócio (saía com o nome do sócio)
  // FAVORECIDO (29/12/2026, Marcus): conta de prestador com titular de terceiro (ex.: conta no nome de outra pessoa) mostra o TITULAR, o nome que aparece no banco; o nome do prestador segue em publico
  var titC = cb ? String(cb.titular || "").trim() : "";
  if(cb && chaveValida(cb.chavePix)) return sai({chave:limpa(cb.chavePix), tipo:cb.chavePixTipo || tipoDe(cb.chavePix), empresa:prC ? titC || prC.favorecido || prC.nome : d.nome}, prC ? {publico:prC.nome, prest:prC} : {});
  if(prN || cb.prestadorId){
    var pr = prN || (ff.prest || []).filter(function(p){ return p && p.id===cb.prestadorId; })[0];
    if(pr && chaveValida(pr.chavePix)) return sai({chave:limpa(pr.chavePix), tipo:pr.chavePixTipo || tipoDe(pr.chavePix), empresa:pr.favorecido || titC || pr.nome, publico:pr.nome, prest:pr});   // 18/12/2026: favorecido = titular da conta quando é diferente do nome do prestador (Rebel Mode)
    var kp = pr ? Object.keys(cch).map(function(id){ return cch[id]; }).filter(function(c){ return c && (c.grupo==="ffp" || c.grupo==="prest") && chaveValida(c.chave) && semAc(c.nome)===semAc(pr.nome); }) : [];
    if(kp.length===1) return Object.assign(daFicha(kp[0], pr.nome), {prest:pr});
    var kf = pr ? chaveDoPrestFam(s, pr) : null;   // cadastro do prestador por outro caminho já aceito pela tela Chaves Pix (arquivo local, conta ligada, Greicy única)
    if(kf && chaveValida(kf.chave)) return sai({chave:limpa(kf.chave), tipo:kf.tipo || tipoDe(kf.chave), empresa:kf.fav || pr.nome, banco:kf.banco || banco, publico:pr.nome, prest:pr});
  }
  // conta própria sem chave na conta → a chave da MESMA pessoa no MESMO banco. Duas no banco: vale a sem complemento ("Sicredi" ganha de "Sicredi · Beaté"); se ainda sobrar mais de uma, sem chave.
  if(cb && !cb.prestadorId){
    var base = bancoBase(cb.banco);
    var k = base ? Object.keys(cch).map(function(id){ return cch[id]; }).filter(function(c){ return c && c.grupo==="pes" && chaveValida(c.chave) && semAc(c.nome)===semAc(d.nome) && bancoBase(c.banco)===base; }) : [];
    if(k.length>1) k = k.filter(function(c){ return !/ · |\(/.test(String(c.banco || "")); });
    if(k.length===1) return daFicha(k[0], d.nome);
  }
  return sai({semChave:true, empresa:d.nome});
}

/**
 * Do registro (texto + identidade opcional) para a chave da conta da família.
 * ref = {destinoId, contaId, contaOrigem} (parte ou divisão do direcionamento novo) ou nada (registro antigo).
 * Devolve undefined quando o registro NÃO é de conta da família (segue a leitura comum); senão o mesmo de chaveDaContaFamilia.
 */
function contaEscolhidaFamilia(s, rotulo, ref){
  var txt = String(rotulo || ""), r = ref || {}, est = s || {};
  var segs = txt.split(" · "), dests = (est.cp || {}).destinos || [];
  var dRef = r.destinoId ? dests.filter(function(x){ return x && x.id===r.destinoId; })[0] : null;
  if(dRef && (dRef.tipo!=="FAMILIA" || !dRef.personaId)) dRef = null;
  // 1. identidade guardada: vale antes de qualquer leitura do texto
  if(dRef && r.contaId && (r.contaOrigem==="ff.cb" || r.contaOrigem==="ff.prest")){ var porId = chaveDaContaFamilia(est, dRef, {contaId:r.contaId, contaOrigem:r.contaOrigem, conta:segs.slice(1).join(" · ")}); if(porId) return porId; }
  if(segs.length<2) return undefined;
  // só o BANCO no texto ("Caixa"): vale quando TODAS as contas próprias do sócio nesse banco dão a mesma chave; senão não escolhe por ele
  var porBanco = function(dp, bt){
    var bb = bancoBase(bt);
    var cands = ((est.ff || {}).contasBanc || []).filter(function(c){ return c && c.ativo!==false && !c.semPix && !c.prestadorId && c.personaId===dp.personaId && (c.nome===bt || (bb && bancoBase(c.banco)===bb)); });
    var rs = cands.map(function(c){ return chaveDaContaFamilia(est, dp, {contaId:c.id, contaOrigem:"ff.cb"}); }).filter(function(x){ return x && x.chave; });
    return rs.length && rs.every(function(x){ return semAc(x.chave)===semAc(rs[0].chave); }) ? rs[0] : null;
  };
  // 2. "Sócio · Nome da conta" (o que o Direcionar grava na parte). Conta que o cadastro não acha = null (nunca a chave de outra conta).
  var d = dRef || destinoFamilia(est, segs[0]);
  if(d && semAc(d.nome)===semAc(segs[0])){ var resto = segs.slice(1).join(" · "); return chaveDaContaFamilia(est, d, {conta:resto}) || porBanco(d, resto) || null; }
  // 3. "PF · Sócio · Banco" (rótulo curto das telas)
  if(segs[0]==="PF" && segs.length>=3){ var dp = destinoFamilia(est, segs[1]), r3 = dp ? porBanco(dp, segs.slice(2).join(" · ")) : null; if(r3) return r3; }
  return undefined;
}

export { chaveDaContaFamilia, contaEscolhidaFamilia, contaFamiliaDe, bancoBase };

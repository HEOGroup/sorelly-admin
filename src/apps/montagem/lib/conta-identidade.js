// Sorelly Admin · montagem — lib/conta-identidade.js
// IDENTIDADE DA CONTA ESCOLHIDA (11/12/2026, rodada 1 dos cadastros). Peça PURA, sem imports: serve à tela, ao reducer do Direcionar e ao servidor.
// O direcionamento guardava só o TEXTO da conta ("Conta Anamaria - Caixa"). Texto muda e duas contas podem ter o mesmo nome.
// Agora o direcionamento NOVO guarda também {contaId, contaOrigem}. O texto continua igual: registro antigo só com texto segue valendo.
//
// contaOrigem:
//   "sc"       = conta bancária da empresa   → saldosContas.contas[].id
//   "ff.cb"    = conta bancária da família   → ff.contasBanc[].id
//   "ff.prest" = prestador da família        → ff.prest[].id (o Direcionar grava o prestador no lugar da conta quando ele não tem conta)

/** destino (cp.destinos[]) + texto da conta → {contaId, contaOrigem}, ou null quando o cadastro não acha a conta. Só leitura. */
function identidadeDaConta(s, d, contaTxt){
  var nome = String(contaTxt==null ? "" : contaTxt); if(!s || !d || !nome) return null;
  if(d.cnpjId){
    var c = (((s.saldosContas || {}).contas) || []).filter(function(x){ return x && x.bloco===d.cnpjId && x.nome===nome; })[0];
    return c ? {contaId:c.id, contaOrigem:"sc"} : null;
  }
  if(d.tipo==="FAMILIA" && d.personaId){
    var ff = s.ff || {};
    var l = (ff.contasBanc || []).filter(function(x){ return x && x.ativo!==false && x.nome===nome; }), cb = l.filter(function(x){ return x.personaId===d.personaId; })[0] || l[0];
    if(cb) return {contaId:cb.id, contaOrigem:"ff.cb"};
    var pr = (ff.prest || []).filter(function(x){ return x && x.nome===nome && (!x.responsavelId || x.responsavelId===d.personaId); })[0];
    return pr ? {contaId:pr.id, contaOrigem:"ff.prest"} : null;
  }
  return null;
}

/** conta da família (ff.contasBanc) que recebe Pix e pode ser escolhida: ativa e não marcada "não recebe Pix" */
function contaRecebePix(cb){ return !!cb && cb.ativo!==false && !cb.semPix; }

// CONTA TROCADA DEPOIS DE DIRECIONADA (17/12/2026, certificação): a troca mudava só o texto e o pagamento ficava com a identidade e a chave da conta ANTERIOR (3 Pix reais: nome de uma conta, chave de outra).
/** a instrução e a identidade guardadas são de antes da última troca de conta (contaHist)? Então não valem mais para a conta de agora. */
function instrucaoVencida(p){
  var hs = (p && p.contaHist) || [], h = hs[hs.length-1]; if(!h || !h.para || h.para===h.de || h.para!==p.descricao) return false;
  return p.pix ? !(Number(p.pix.em)>Number(h.ts)) : !!p.contaId;
}
/** tira da parte (ou divisão) a identidade da conta anterior; a instrução antiga fica no registro da troca (h.pixAntes). */
function semIdentidadeAntiga(p, h){
  var n = Object.assign({}, p); if(h && n.pix) h.pixAntes = n.pix;
  delete n.pix; delete n.contaId; delete n.contaOrigem; delete n.destinoId; return n;
}

export { identidadeDaConta, contaRecebePix, instrucaoVencida, semIdentidadeAntiga };

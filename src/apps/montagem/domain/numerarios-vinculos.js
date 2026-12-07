// Sorelly Admin · montagem — domain/numerarios-vinculos.js
// Vínculos dos numerários com o Admin (Marcus, 05/12/2026). Peça PURA: não lê banco, não grava, não chama a DevMaster.
// O catálogo de numerários vem da DevMaster (somente leitura). Os vínculos NÃO são copiados para cá: são LIDOS de onde já moram (fonte oficial de cada um):
//   · pessoa, fornecedor, prestador, representante, sócio  → cp.destinos[].numerario (referência operacional do Direcionar; ids preservados)
//   · conta bancária da empresa                            → saldosContas.contas[].numerario (tela Contas bancárias)
// A tela Numerários mostra o espelho (quem usa cada numerário) e aplica só vínculos APROVADOS pela direção, por estas mesmas fontes. Nada é apagado.
// Compartilhar é normal: o numerário é a ORIGEM do pagamento (PS = prestadores, RP = representantes, PPP = produção de peças, PXM = conta do Marcus).
var INTERNO = /Caixa interno|Registro interno|Acerto loja|Nota de crédito/;
var semAc = function(t){ return String(t==null ? "" : t).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim(); };
var TIPO_NOME = {CNPJ:"Empresa", FAMILIA:"Sócio e família", FORNECEDOR:"Fornecedor", PRESTADOR:"Prestador", REPRESENTANTE:"Representante"};

// Vínculos aprovados pela direção em 05/12/2026. A identidade é conferida antes (ver conferirDestino).
var APROVADOS_DESTINO = [
  {nome:"Veridiana da Rosa", cod:"RP", rep:true}, {nome:"Mayara", cod:"RP", rep:true}, {nome:"Thalita Torazzi", cod:"RP", rep:true}, {nome:"Nagela Hess", cod:"RP", rep:true},
  {nome:"Marciane", cod:"RP", rep:true}, {nome:"Jessica Tobias", cod:"RP", rep:true},
  {nome:"Compufix - Franciele", cod:"PS"}, {nome:"Telma - Fotografia Confraternização", cod:"PS"}, {nome:"Thiago - Totem de fotos", cod:"PS"}];
// Conta da empresa → numerário. A prova é o BANCO LIGADO ao numerário no catálogo da DevMaster (campo "banco"), nunca só o nome.
var APROVADOS_CONTA = [
  {id:"itau_emp_34", cod:"PI3", banco:/Itaú Empresas Sorelly Atacadista 34/i}, {id:"unicred_34", cod:"PU3", banco:/Unicred 34/i}, {id:"caixa_59", cod:"PCS", banco:/Caixa Econ.* Serenity/i}];

var catalogoPor = function(linhas){ var m = {}; (linhas || []).forEach(function(l){ m[l.cod] = l; }); return m; };
var ativoNoCatalogo = function(l){ return !!l && l.situacao==="Ativo"; };

// representantes cadastradas em Chaves Pix (grupo "rep"): serve de prova de identidade da representante MEI
function fichasRep(cp){
  var ch = (cp && cp.chaves) || {}, out = [];
  Object.keys(ch).forEach(function(k){ var c = ch[k]; if(c && c.grupo==="rep" && c.nome) out.push({chave:k, nome:c.nome, t:semAc(c.nome).split(" ").filter(Boolean)}); });
  return out;
}
// 2 ou mais palavras do nome do destino dentro do nome de UMA só ficha de representante. Uma palavra só (Mayara, Marciane) NÃO prova identidade.
function provaRepresentante(cp, nome){
  var t = semAc(nome).split(" ").filter(Boolean);
  if(t.length<2) return {ok:false, motivo:"Nome com uma palavra só: não prova quem é. Confirmar com a direção."};
  var achou = fichasRep(cp).filter(function(f){ return t.every(function(x){ return f.t.indexOf(x)>=0; }); });
  if(achou.length===1) return {ok:true, ficha:achou[0].chave, motivo:"Ficha de representante em Chaves Pix: "+achou[0].nome};
  return {ok:false, motivo:achou.length ? "Mais de uma ficha de representante com esse nome." : "Nenhuma ficha de representante com esse nome."};
}
// destinos com o mesmo nome (sem acento e sem maiúscula) e ids repetidos
function duplicados(cp){
  var g = {}, ids = {}, nomes = [], idsRep = [];
  ((cp && cp.destinos) || []).forEach(function(d){ var k = semAc(d.nome); (g[k] = g[k] || []).push(d); ids[d.id] = (ids[d.id] || 0)+1; });
  Object.keys(g).forEach(function(k){ if(g[k].length>1) nomes.push({nome:g[k][0].nome, qtd:g[k].length, tipos:g[k].map(function(d){ return d.tipo; }), mesmoId:g[k].every(function(d){ return d.id===g[k][0].id; }),
    // funções diferentes (tipos diferentes) são legítimas: não é duplicidade. Mesmo tipo: só é "comprovada" com a mesma ficha de Chaves Pix.
    mesmoTipo:g[k].every(function(d){ return d.tipo===g[k][0].tipo; }), comprovada:!!g[k][0].chaveRef && g[k].every(function(d){ return d.chaveRef===g[k][0].chaveRef; })}); });
  Object.keys(ids).forEach(function(i){ if(ids[i]>1) idsRep.push({id:i, qtd:ids[i]}); });
  return {nomes:nomes, idsRepetidos:idsRep};
}

// Proposta de cada vínculo aprovado: pronta (identidade provada, pode gravar) ou pendente (falta prova). NÃO grava.
function propostas(s, linhasCatalogo){
  var cp = (s && s.cp) || {}, cat = catalogoPor(linhasCatalogo), out = [], dup = duplicados(cp);
  var idsRep = {}; dup.idsRepetidos.forEach(function(x){ idsRep[x.id] = 1; });
  APROVADOS_DESTINO.forEach(function(a){
    var cand = (cp.destinos || []).filter(function(d){ return semAc(d.nome)===semAc(a.nome) && d.tipo==="PRESTADOR" && d.ativo!==false; });
    var base = {tipo:"destino", nome:a.nome, cod:a.cod, catalogo:cat[a.cod] ? cat[a.cod].nome : ""};
    if(!ativoNoCatalogo(cat[a.cod])) return out.push(Object.assign(base, {estado:"pendente", motivo:"Numerário "+a.cod+" não está ativo no catálogo."}));
    if(cand.length!==1) return out.push(Object.assign(base, {estado:"pendente", motivo:cand.length ? "Mais de um destino com esse nome." : "Destino não encontrado ou inativo."}));
    var d = cand[0]; base.id = d.id;
    if(idsRep[d.id]) return out.push(Object.assign(base, {estado:"pendente", motivo:"Id repetido em outro destino: resolver antes de gravar."}));
    if(d.numerario===a.cod) return out.push(Object.assign(base, {estado:"feito", motivo:"Já vinculado."}));
    if(d.numerario) return out.push(Object.assign(base, {estado:"pendente", motivo:"Já tem outro numerário ("+d.numerario+"). Não troco sozinho."}));
    if(a.rep){
      var p = provaRepresentante(cp, a.nome);
      if(!p.ok) return out.push(Object.assign(base, {estado:"pendente", motivo:p.motivo}));
      var fi = (cp.chaves || {})[p.ficha];   // ficha com chave de TESTE: retida até a chave ser regularizada (Marcus, 05/12/2026: não mexer na elegibilidade de pagamento da Nagela)
      if(fi && /teste|@exemplo\./i.test(String(fi.chave || ""))) return out.push(Object.assign(base, {estado:"retida", motivo:"A ficha de Chaves Pix tem chave de teste. Retida até a chave ser regularizada."}));
      return out.push(Object.assign(base, {estado:"pronta", motivo:p.motivo}));
    }
    var rep = provaRepresentante(cp, a.nome);   // prestador comum não pode ser, ao mesmo tempo, representante já cadastrada
    if(rep.ok) return out.push(Object.assign(base, {estado:"pendente", motivo:"Também é representante: confirmar o papel."}));
    return out.push(Object.assign(base, {estado:"pronta", motivo:"Aprovado pela direção: prestador comum (PS). Único destino com esse nome."}));
  });
  var contas = ((s && s.saldosContas && s.saldosContas.contas) || []);
  APROVADOS_CONTA.forEach(function(a){
    var c = contas.filter(function(x){ return x.id===a.id; })[0], l = cat[a.cod], base = {tipo:"conta", id:a.id, nome:c ? c.nome : a.id, cod:a.cod, catalogo:l ? l.nome : ""};
    if(!c) return out.push(Object.assign(base, {estado:"pendente", motivo:"Conta não encontrada."}));
    if(!ativoNoCatalogo(l)) return out.push(Object.assign(base, {estado:"pendente", motivo:"Numerário "+a.cod+" não está ativo no catálogo."}));
    if(c.numerario===a.cod) return out.push(Object.assign(base, {estado:"feito", motivo:"Já vinculada."}));
    if(c.numerario) return out.push(Object.assign(base, {estado:"pendente", motivo:"Já tem outro numerário ("+c.numerario+"). Não troco sozinho."}));
    if(!a.banco.test(l.banco || "")) return out.push(Object.assign(base, {estado:"pendente", motivo:"O banco ligado ao numerário na DevMaster não confere com a conta."}));
    return out.push(Object.assign(base, {estado:"pronta", motivo:"Banco ligado na DevMaster: "+l.banco}));
  });
  return out;
}

// ── Propostas além da lista aprovada (cada uma com a EVIDÊNCIA). Não gravam nada.
var GRUPOS_DO_TIPO = {FORNECEDOR:["forn"], PRESTADOR:["prest", "ffp", "forn"], REPRESENTANTE:["rep"], FAMILIA:["pes", "ffp"]};
// Madeira Cor (aprovado: conectar ao PMC). O cadastro oficial é o fornecedor/prestador de Negociações (s.pf.fornecedores) e a ficha "forn|Madeira Cor" em Chaves Pix.
function propostaMadeira(s, cat){
  var cp = (s && s.cp) || {}, pf = ((s && s.pf && s.pf.fornecedores) || []).filter(function(f){ return semAc(f.nome)==="madeira cor"; }), ficha = Object.keys(cp.chaves || {}).filter(function(k){ return semAc((cp.chaves[k] || {}).nome)==="madeira cor"; });
  var base = {tipo:"destino-novo", nome:"Madeira Cor", cod:"PMC", catalogo:cat.PMC ? cat.PMC.nome : ""};
  if(!ativoNoCatalogo(cat.PMC)) return Object.assign(base, {estado:"pendente", motivo:"PMC não está ativo no catálogo."});
  if((cp.destinos || []).some(function(d){ return semAc(d.nome)==="madeira cor"; })) return Object.assign(base, {estado:"feito", motivo:"Já existe destino com esse nome."});
  if(pf.length!==1 || ficha.length!==1) return Object.assign(base, {estado:"pendente", motivo:"Cadastro oficial não é único (fornecedores: "+pf.length+", fichas Chaves Pix: "+ficha.length+")."});
  return Object.assign(base, {estado:"pronta", fornId:pf[0].id, chaveRef:ficha[0], motivo:"Negociações: fornecedor "+pf[0].id+" ("+(pf[0].tipoNeg || pf[0].tipo)+"); Chaves Pix: "+ficha[0]});
}
// PXH: a conta pessoal do Marcus na Caixa (Admin Familiar). A prova é o que o Admin Familiar já paga por essa conta: contas "Caixa Habitação" (categoria IMOVEL).
function propostaPXH(s, cat){
  var ff = (s && s.ff) || {}, base = {tipo:"conta-familiar", cod:"PXH", catalogo:cat.PXH ? cat.PXH.nome : "", nome:"Conta Marcus — Caixa"};
  if(!ativoNoCatalogo(cat.PXH)) return Object.assign(base, {estado:"pendente", motivo:"PXH não está ativo no catálogo."});
  var cb = (ff.contasBanc || []).filter(function(c){ return c.personaId==="marcus" && /caixa/i.test(c.banco || "") && /marcus/i.test(c.nome || "") && c.ativo!==false; });
  if(cb.length!==1) return Object.assign(base, {estado:"pendente", motivo:"Conta Caixa do Marcus não é única no Admin Familiar ("+cb.length+")."});
  var hab = (ff.contas || []).filter(function(c){ return c.contaBancId===cb[0].id && /habita/i.test(c.descricao || "") && c.categoria==="IMOVEL"; });
  if(!hab.length) return Object.assign(base, {estado:"pendente", motivo:"Nenhuma conta de habitação paga por essa conta."});
  if(cb[0].numerario===cat.PXH.cod) return Object.assign(base, {estado:"feito", id:cb[0].id, motivo:"Já vinculada."});
  return Object.assign(base, {estado:"proposta", id:cb[0].id, nome:cb[0].nome, motivo:hab.length+" contas do Admin Familiar (categoria IMOVEL, Caixa Habitação) são pagas por esta conta. Finalidade das demais movimentações NÃO presumida."});
}
// Referência estável: o destino guarda a CHAVE da ficha de Chaves Pix (chaveRef) em vez de procurar pelo nome. Só propõe quando o nome é idêntico e a ficha é única.
function propostasRefs(s){
  var cp = (s && s.cp) || {}, ch = cp.chaves || {}, out = [];
  (cp.destinos || []).forEach(function(d){
    if(d.chaveRef || d.ativo===false || !GRUPOS_DO_TIPO[d.tipo]) return;
    var ach = Object.keys(ch).filter(function(k){ var c = ch[k] || {}; return GRUPOS_DO_TIPO[d.tipo].indexOf(c.grupo)>=0 && semAc(c.nome)===semAc(d.nome); });
    if(ach.length===1) out.push({tipo:"referencia", id:d.id, nome:d.nome, estado:"pronta", chaveRef:ach[0], motivo:"Nome idêntico e ficha única em Chaves Pix: "+ach[0]});
    else out.push({tipo:"referencia", id:d.id, nome:d.nome, estado:"pendente", motivo:ach.length ? ach.length+" fichas com o mesmo nome." : "Nenhuma ficha com nome idêntico: a ligação continua por nome."});
  });
  return out;
}

// Espelho por numerário: quem usa (destinos), quais contas, situação do vínculo. Só leitura.
function vinculos(s, linhasCatalogo){
  var cp = (s && s.cp) || {}, contas = ((s && s.saldosContas && s.saldosContas.contas) || []).concat((((s && s.ff && s.ff.contasBanc) || []).filter(function(c){ return c.numerario; })).map(function(c){ return {id:c.id, nome:c.nome, bloco:"Familiar", numerario:c.numerario}; })), cat = catalogoPor(linhasCatalogo), por = {}, invalidos = [];
  var pega = function(cod){ return por[cod] = por[cod] || {benef:[], contas:[]}; };
  (cp.destinos || []).forEach(function(d){ if(!d.numerario) return;
    if(!cat[d.numerario]) invalidos.push({tipo:"destino", id:d.id, nome:d.nome, cod:d.numerario, motivo:"Numerário não existe no catálogo"});
    pega(d.numerario).benef.push({id:d.id, nome:d.nome, tipo:d.tipo, ativo:d.ativo!==false}); });
  contas.forEach(function(c){ if(!c.numerario) return;
    if(!cat[c.numerario]) invalidos.push({tipo:"conta", id:c.id, nome:c.nome, cod:c.numerario, motivo:"Numerário não existe no catálogo"});
    pega(c.numerario).contas.push({id:c.id, nome:c.nome, bloco:c.bloco}); });
  var linhas = {};
  (linhasCatalogo || []).forEach(function(l){
    var v = por[l.cod] || {benef:[], contas:[]}, ativos = v.benef.filter(function(b){ return b.ativo; }), n = ativos.length+v.contas.length, sit;
    if(l.situacao!=="Ativo" && (v.benef.length || v.contas.length)) sit = "Inválido: numerário inativo";
    else if(n>1) sit = "Compartilhado";
    else if(n===1) sit = "Ligado";
    else if(v.benef.length) sit = "Só vínculo inativo";
    else if(INTERNO.test(l.tipo || "")) sit = "Interno";
    else sit = l.n90>0 ? "Sem vínculo, em uso" : "Sem vínculo, parado";
    var tipos = []; ativos.forEach(function(b){ var t = TIPO_NOME[b.tipo] || b.tipo; if(tipos.indexOf(t)<0) tipos.push(t); }); v.contas.forEach(function(c){ var t = c.bloco==="Familiar" ? "Conta pessoal" : "Conta da empresa"; if(tipos.indexOf(t)<0) tipos.push(t); });
    // itens = a lista completa (destinos, inclusive inativos, e contas) para a linha aberta da tela Numerários; resumo = a coluna "Vínculo no Admin"
    var itens = v.benef.map(function(b){ return {origem:"Destino", id:b.id, nome:b.nome, tipo:TIPO_NOME[b.tipo] || b.tipo, ativo:b.ativo}; })
      .concat(v.contas.map(function(c){ return {origem:c.bloco==="Familiar" ? "Conta pessoal" : "Conta da empresa", id:c.id, nome:c.nome, tipo:"Conta bancária", ativo:true}; }));
    var partes = []; if(ativos.length) partes.push(ativos.length+(ativos.length===1 ? " destino" : " destinos")); if(v.contas.length) partes.push(v.contas.length+(v.contas.length===1 ? " conta" : " contas"));
    var resumo = n===1 ? (ativos.length ? ativos[0].nome : v.contas[0].nome) : (partes.join(" e ") || "—");
    linhas[l.cod] = {tipos:tipos.join(", "), benef:ativos.map(function(b){ return b.nome; }).join(", "), nBenef:ativos.length, contas:v.contas.map(function(c){ return c.nome; }).join(", "), nContas:v.contas.length, vinculo:sit, resumo:resumo, itens:itens};
  });
  return {linhas:linhas, invalidos:invalidos};
}

// Destinos ATIVOS sem numerário, separados em dois grupos (Marcus, 06/12/2026). Só leitura.
//  · empresas: destino de CNPJ não tem numerário próprio: o numerário é de cada CONTA BANCÁRIA da empresa (saldosContas.contas[].numerario). Não é erro.
//  · inativos: destinos desativados sem numerário (só para reativar).
//  · pendentes: pessoa, fornecedor ou prestador que de fato está sem numerário. "retida" = chave de teste na ficha (não se liga até regularizar).
var CONTA_SEM_NUMERARIO = /aplic|_cg$|retido|dinheiro|_rot_|rotativo/;   // aplicação, conta garantida, saldo retido, dinheiro e rotativo não recebem Pix: não pedem numerário
var cnpjDaConta = function(id){ var m = /_(\d\d)(?:_|$)/.exec(String(id || "")); return m ? m[1] : ""; };
function semNumerario(s){
  var cp = (s && s.cp) || {}, contas = ((s && s.saldosContas && s.saldosContas.contas) || []), ativos = (cp.destinos || []).filter(function(d){ return d.ativo!==false && !d.numerario; });
  var empresas = ativos.filter(function(d){ return d.tipo==="CNPJ"; }).map(function(d){
    var cs = contas.filter(function(c){ return cnpjDaConta(c.id)===String(d.cnpjId); });
    return {id:d.id, nome:d.nome, cnpjId:d.cnpjId, nContas:cs.length, nLigadas:cs.filter(function(c){ return c.numerario; }).length,
      faltam:cs.filter(function(c){ return !c.numerario && !CONTA_SEM_NUMERARIO.test(c.id); }).map(function(c){ return c.nome; })};
  });
  var pendentes = ativos.filter(function(d){ return d.tipo!=="CNPJ"; }).map(function(d){
    var ap = APROVADOS_DESTINO.filter(function(a){ return a.rep && semAc(a.nome)===semAc(d.nome); })[0], out = {id:d.id, nome:d.nome, tipo:TIPO_NOME[d.tipo] || d.tipo, motivo:"Sem numerário: escolher na lista.", retida:false};
    if(!ap) return out;
    var p = provaRepresentante(cp, d.nome);
    if(!p.ok) return Object.assign(out, {motivo:p.motivo});
    var fi = (cp.chaves || {})[p.ficha];
    if(fi && /teste|@exemplo\./i.test(String(fi.chave || ""))) return Object.assign(out, {retida:true, motivo:"A ficha de Chaves Pix tem chave de teste. Retida até a chave ser regularizada."});
    return Object.assign(out, {motivo:p.motivo});
  });
  // inativos sem numerário: não são pendência, mas ficam à mão aqui para poder reativar (a tela Destinos antiga os mostrava no filtro Inativos)
  var inativos = (cp.destinos || []).filter(function(d){ return d.ativo===false && !d.numerario; }).map(function(d){ return {id:d.id, nome:d.nome, tipo:TIPO_NOME[d.tipo] || d.tipo}; });
  return {empresas:empresas, pendentes:pendentes, inativos:inativos};
}
export { APROVADOS_DESTINO, APROVADOS_CONTA, TIPO_NOME, semAc, provaRepresentante, duplicados, propostas, propostaMadeira, propostaPXH, propostasRefs, vinculos, semNumerario, catalogoPor };

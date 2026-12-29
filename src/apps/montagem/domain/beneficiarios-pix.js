// Sorelly Admin · montagem — domain/beneficiarios-pix.js
// BENEFICIÁRIOS PIX (Marcus, 20/12/2026): quem recebe o Pix em nome de um fornecedor, prestador, empresa ou familiar.
// UMA lista só para o cadastro (Financeiro › Cadastro › Pessoas e empresas), a tela do Direcionar, o robô de comprovantes, o editor de acerto e os lotes.
// Peça PURA: não grava, não lê tela. Quem grava é o cadastro (domain/beneficiarios-pix-cadastro.js + operação CP benef_*).
//
// FORMATO DO VÍNCULO (guardado em cp.benef[id]; o nome real da pessoa fica SÓ no banco, nunca no código):
//   id          "bf_<n>"                         identificação fixa
//   nome        nome do beneficiário, como sai no comprovante
//   outrosNomes [..]                             outras grafias do mesmo beneficiário (abreviado, sem sobrenome do meio)
//   doc         só dígitos: CPF (11), CNPJ (14) ou raiz do CNPJ (8); "" quando não se sabe
//   banco, agencia, conta                        dados bancários (texto livre; o banco compara por bancoChave)
//   chaveTipo, chave                             chave Pix
//   dono        {ficha, fornId, destinoId, nome, apelidos:[..]}   a quem o beneficiário pertence:
//               ficha = id da ficha em Pessoas e empresas; fornId = pf.fornecedores; destinoId = cp.destinos; apelidos = nomes que o Admin escreve no destino
//   de, ate     vigência "AAAA-MM-DD" ("" = sem limite). Fora da vigência o comprovante NÃO confere sozinho (vai para revisão).
//   direcionar  true = pode receber NOVOS direcionamentos
//   conferir    true = reconhecido na conferência de comprovantes (continua true quando "direcionar" é desligado: o histórico não se perde)
//   principal   true = conta principal do dono (uma por dono)
//   validado    true = vínculo confirmado por pessoa do Financeiro ou pela direção (só o validado é reconhecido)
//   obs, origem, criadoEm, criadoPor
//   hist        [{ts, por, campo, de, para}]     toda alteração, com responsável, valor anterior e valor novo
//   OPCIONAIS (hoje só o LEGADO usa; o cadastro pode omitir):
//   forcaMin    força mínima para o comprovante conferir SOZINHO: "doc" | "doc-parcial" | "nome-banco" (padrão) | "nome". Abaixo dela o comprovante vai para revisão.
//   bancoPrefixo  o banco do comprovante vale quando o texto padronizado começa por este prefixo (regra antiga "BCO"); sem ele, compara banco x banco.
//   canal       rótulo do canal no resultado da conferência ("pontual", "pessoa"); padrão "beneficiario".
//
// REGRA DE RECONHECIMENTO (reconhecerBeneficiario): documento inteiro igual = certo. Documento mascarado = os dígitos visíveis têm de caber no cadastro.
// Documento que contradiz o cadastro = NÃO é o beneficiário. Sem documento, vale o nome completo + banco. Só o nome = fraco (quem chama decide: revisão).
//
// REGRA DE DECISÃO (quem aplica é domain/comprovante-conferir.js, a MESMA para a tela do Direcionar, o robô, a correção de valor e os lotes):
//   reconhecido + o destino do Admin é o dono + vigente + força suficiente + banco não diverge + um dono só  -> Compatível
//   reconhecido (força suficiente), mas o Admin aponta OUTRO destino                                          -> Conta divergente (divergência verdadeira)
//   reconhecido fora da vigência | só pelo nome | banco diferente do cadastro | ligado a mais de um dono        -> Revisão necessária, com o motivo
//   destino fora das contas da empresa e ninguém reconhecido                                                  -> Beneficiário não cadastrado (a tela abre a vinculação)

var semAcento = function(t){ return String(t==null ? "" : t).toUpperCase().normalize("NFD").replace(/[̀-ͯ]/g, ""); };
var digitos = function(t){ return String(t==null ? "" : t).replace(/\D/g, ""); };
var PARTICULA = {DE:1, DA:1, DO:1, DAS:1, DOS:1, E:1, LTDA:1, ME:1, EPP:1, EIRELI:1, SA:1};
var palavras = function(t){ return semAcento(t).split(/[^A-Z0-9]+/).filter(function(w){ return w && !PARTICULA[w]; }); };

// Banco em forma comparável. null = não dá para comparar (texto vazio ou "cooperativa" sem nome).
function bancoChave(t){ var s = semAcento(t).trim(); if(!s) return null;
  if(/SICREDI/.test(s)) return "SICREDI"; if(/SICOOB/.test(s)) return "SICOOB"; if(/SAFRA/.test(s)) return "SAFRA"; if(/ITAU/.test(s)) return "ITAU";
  if(/^NU( |$)|NUBANK|NU PAGAMENTOS/.test(s)) return "NU"; if(/BRADESCO/.test(s)) return "BRADESCO"; if(/SANTANDER/.test(s)) return "SANTANDER";
  if(/BANCO DO BRASIL|BCO DO BRASIL|^BB( |$)/.test(s)) return "BB"; if(/CAIXA|^CEF( |$)/.test(s)) return "CAIXA"; if(/INTER( |$)/.test(s)) return "INTER";
  if(/C6/.test(s)) return "C6"; if(/PICPAY/.test(s)) return "PICPAY"; if(/MERCADO ?PAGO/.test(s)) return "MERCADOPAGO"; if(/PAGBANK|PAGSEGURO/.test(s)) return "PAGBANK";
  if(/COOPERATIVA|^COOP\b|COOP\.? (DE )?CRED|^CCPI\b|CRED\.? POUP/.test(s)) return null;   // nome legal de cooperativa ("Coop Cred Poup e Inv...", "CCPI ..."): não diz qual é, então não compara (20/12/2026)
  var w = s.replace(/^(BANCO|BCO)\.?\s+/, "").split(/\s+/)[0]; return w==="BCO" || w==="BANCO" ? null : w; }

// Nome A é o mesmo de B: todas as palavras do mais curto estão no mais longo (inicial solta "H" casa com "HELOISE"), a primeira palavra é igual e há 2 ou mais palavras.
function nomeConfere(a, b){ var pa = palavras(a), pb = palavras(b); if(pa.length<2 || pb.length<2 || pa[0]!==pb[0]) return false;
  var curto = pa.length<=pb.length ? pa : pb, longo = curto===pa ? pb : pa;
  return curto.every(function(w){ return longo.some(function(x){ return x===w || (w.length===1 && x[0]===w) || (x.length===1 && w[0]===x); }); }); }

// Documento do comprovante x documento do cadastro. true = confere; false = contradiz; null = não dá para comparar.
// L = leitura normalizada (docDest só dígitos; docMasc = 14 posições com "*" quando o CNPJ veio mascarado).
// O cadastro pode guardar só um PEDAÇO do documento (origem antiga: os dígitos que o comprovante mostrava). Pedaço = qualquer tamanho que não seja 8, 11 ou 14.
// L.cpfMasc = 11 posições com "*" quando o documento veio mascarado no desenho de CPF (ex.: "***.123.456-**"). Só é comparado com CPF do cadastro: o Sicredi mascara CNPJ nesse mesmo desenho.
var ehPedaco = function(c){ return c.length!==8 && c.length!==11 && c.length!==14; };
// dígitos soltos do comprovante cabem no documento: juntos, ou começo + fim ("123.***.***-45")
var pedacoCabe = function(c, d){ if(c.indexOf(d)>=0) return true; for(var i = 1; i<d.length; i++){ if(c.indexOf(d.slice(0, i))===0 && c.slice(c.length-(d.length-i))===d.slice(i)) return true; } return false; };
var cabeNaMascara = function(c, m){ for(var i = 0; i<Math.min(c.length, m.length); i++){ if(m[i]!=="*" && m[i]!==c[i]) return false; } return true; };
function docConfere(cad, L){ var c = digitos(cad), d = digitos(L && L.docDest), m = L && L.docMasc, mc = L && L.cpfMasc; if(!c || (!d && !m)) return null;
  if(ehPedaco(c)){ if(d.length<3 || c.length<3) return null; if(d.indexOf(c)>=0 || c.indexOf(d)>=0) return true; return d.length>=c.length ? false : null; }   // pedaço x pedaço de outro trecho: não dá para dizer
  if(d.length===14) return c.length===14 ? c===d : c.length===8 ? d.slice(0, 8)===c : false;
  if(d.length===11) return c.length===11 ? c===d : false;
  if(m && c.length!==11) return cabeNaMascara(c, m);
  if(mc && c.length===11) return cabeNaMascara(c, mc);
  if(d.length<3) return null;
  if(c.length===8){ if(pedacoCabe(c, d)) return true; for(var k = Math.min(c.length, d.length-1); k>=3; k--){ if(c.slice(c.length-k)===d.slice(0, k)) return true; } return null; }   // cadastro só com a raiz: o pedaço pode passar da raiz (filial e dígito); o que não encosta na raiz não prova nada
  return pedacoCabe(c, d); }   // pedaço visível sem posição (CPF "***.123.456-**" lido só como "123456"): tem de aparecer dentro do documento do cadastro
// O comprovante traz o documento INTEIRO e o cadastro também (CNPJ de 14 dígitos vale com a raiz de 8 do cadastro)?
var docInteiro = function(cad, L){ var c = digitos(cad), d = digitos(L && L.docDest); return (d.length===14 && (c.length===14 || c.length===8)) || (d.length===11 && c.length===11); };

// CHAVE PIX DE DESTINO (20/12/2026, rodada 3). É o ÚNICO dado do comprovante que distingue duas contas do MESMO titular no MESMO banco (nome, documento e banco são iguais nas duas).
// chavePadrao: forma comparável {tipo: "telefone" | "cpf" | "cnpj" | "email" | "aleatoria" | "", v, masc}. v = dígitos ("*" na posição mascarada) ou o texto em minúsculas. null = sem chave.
// O tipo vem do rótulo (cadastro: chaveTipo; comprovante: chave_tipo); sem rótulo, do desenho ("+55" ou "(42)" = telefone; "***.123.456-**" = CPF; 14 posições = CNPJ).
function chavePadrao(tipo, chave){ var bruto = String(chave==null ? "" : chave).trim(), t = semAcento(tipo); if(!bruto) return null;
  if(bruto.indexOf("@")>0) return {tipo:"email", v:bruto.toLowerCase(), masc:bruto.indexOf("*")>=0};
  if(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(bruto)) return {tipo:"aleatoria", v:bruto.toLowerCase(), masc:false};
  var x = bruto.replace(/[xX•]/g, "*"), v = x.replace(/[^0-9*]/g, ""); if(!/\d/.test(v)) return null;
  var tel = /TEL|CEL|FONE/.test(t) || /^\+/.test(x) || /\(\s*[0-9*]{2}\s*\)/.test(x);
  var tp = tel ? "telefone" : /CNPJ/.test(t) ? "cnpj" : /CPF/.test(t) ? "cpf" : v.length===14 ? "cnpj" : /[0-9*]{3}\.[0-9*]{3}\.[0-9*]{3}-[0-9*]{2}$/.test(x) ? "cpf" : "";
  if(tp==="telefone" && v.length>11 && v.indexOf("55")===0) v = v.slice(2);   // código do país
  return {tipo:tp, v:v, masc:v.indexOf("*")>=0}; }
// Chave do cadastro x chave lida no comprovante. true = é a mesma chave; false = é OUTRA chave; null = não dá para comparar (falta uma das duas, ou a máscara esconde demais).
// Chave mascarada confere quando o tipo e o tamanho são os mesmos e todos os dígitos visíveis (4 ou mais) estão na mesma posição.
function chaveConfere(cadTipo, cadChave, lidaTipo, lidaChave){ var c = chavePadrao(cadTipo, cadChave), l = chavePadrao(lidaTipo, lidaChave); if(!c || !l || c.masc) return null;
  var texto = function(k){ return k.tipo==="email" || k.tipo==="aleatoria"; };
  if(texto(c) || texto(l)){ if(c.tipo!==l.tipo) return false; return l.masc ? null : c.v===l.v; }
  if(c.tipo && l.tipo && c.tipo!==l.tipo) return false;
  if(c.v.length!==l.v.length) return false;
  var vistos = 0; for(var i = 0; i<l.v.length; i++){ if(l.v[i]==="*") continue; if(l.v[i]!==c.v[i]) return false; vistos++; }
  return l.masc && vistos<4 ? null : true; }

var dataIso = function(t){ var s = String(t||"").trim(), m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s); if(m) return m[0]; m = /^(\d{2})\/(\d{2})\/(\d{4})/.exec(s); return m ? m[3]+"-"+m[2]+"-"+m[1] : ""; };
var vigenteEm = function(b, data){ var d = dataIso(data); if(!d) return true; return (!b.de || d>=b.de) && (!b.ate || d<=b.ate); };   // sem data legível não dá para dizer que está fora

// Lista única: os vínculos do cadastro (cp.benef) + os de origem antiga (LEGADO) que o cadastro ainda não assumiu (mesmo id = vale o do cadastro).
// LEGADO (20/12/2026): os beneficiários que a direção aprovou em 05 e 06/12/2026 e que viviam fixos em comprovante-conferir.js (BENEF_FORNECEDOR e BENEF_PESSOA).
// Mesmo comportamento de antes: o fornecedor só confere com o CNPJ inteiro (forcaMin "doc"); as pessoas, com nome completo + banco, ou com o trecho do documento; a empresa sem banco conhecido, pelo nome (forcaMin "nome").
// O dono do legado só tem nome e apelidos (o texto que o Admin escreve no destino); quando o cadastro gravar o mesmo id em cp.benef, vale o do cadastro. Nenhum nome novo entra aqui: beneficiário novo é no cadastro.
var leg = function(id, nome, outros, doc, banco, dono, apelidos, extra){ return Object.assign({id:"leg_"+id, nome:nome, outrosNomes:outros, doc:doc, banco:banco, agencia:"", conta:"", chaveTipo:"", chave:"",
  dono:{ficha:"", fornId:"", destinoId:"", nome:dono, apelidos:apelidos}, de:"", ate:"", direcionar:false, conferir:true, principal:false, validado:true, obs:"", origem:"legado", criadoEm:"2026-12-06", criadoPor:"Direção", hist:[]}, extra || {}); };
var LEGADO = [
  leg("nisis", "Nisis Joias Ltda", ["Nisis Joias"], "67142988", "", "Pontual", ["Nisis"], {forcaMin:"doc", canal:"pontual"}),
  leg("maicon", "Maicon Willian de Souza", [], "", "Nubank", "Rebel Mode (prestador do Marcus)", ["Rebel"], {canal:"pessoa"}),
  leg("davila", "Davila Aline Freire de Araujo", ["Davila Aline Freire"], "", "Nubank", "Dávila (produção domiciliar)", ["Davila"], {canal:"pessoa"}),
  leg("lucas", "Lucas Oliveira da Rocha", [], "", "Nubank", "Lucas (prestador Sorelly)", ["Lucas"], {canal:"pessoa"}),
  leg("jessica", "Jessica Tobias Silva", [], "641699", "", "Pix Representantes (Jessica Tobias)", ["Jessica Tobias"], {bancoPrefixo:"BCO", canal:"pessoa"}),
  leg("mayara", "Mayara H C Almeida", [], "972939", "", "Pix Representantes (Mayara Heloise)", ["Mayara"], {bancoPrefixo:"BCO", canal:"pessoa"}),
  leg("thalita", "Thalita Torazzi Arndt", [], "500649", "", "Pix Representantes (Thalita Torazzi)", ["Thalita"], {bancoPrefixo:"BCO", canal:"pessoa"}),
  leg("veridiana", "Veridiana da Rosa Lemke Fausto", ["Veridiana da Rosa Lemke"], "", "Nubank", "Pix Representantes (Veridiana)", ["Veridiana"], {canal:"pessoa"}),
  leg("greicy", "Greicy Schereder Estetica Avancada Ltda", ["Greicy Schereder"], "", "", "Greicy — Família Anamaria", ["Greicy"], {forcaMin:"nome", canal:"pessoa"}),
  leg("anabeatriz", "Ana Beatriz Hess de Oliveira", ["Ana Beatriz Hess"], "", "Sicredi", "Família Ana Beatriz", ["Ana Beatriz"], {canal:"pessoa"})
];
function listaBeneficiarios(cp){ var m = (cp && cp.benef) || {}, ids = Object.keys(m), out = ids.map(function(id){ return m[id]; }).filter(function(b){ return b && !b.excluido; });
  LEGADO.forEach(function(b){ if(!m[b.id]) out.push(b); }); return out; }
var doDono = function(lista, dono){ var d = dono || {}; return (lista || []).filter(function(b){ var x = b.dono || {}; return (d.ficha && x.ficha===d.ficha) || (d.fornId!=null && d.fornId!=="" && String(x.fornId)===String(d.fornId)) || (d.destinoId && x.destinoId===d.destinoId); }); };

// Quem é o beneficiário deste comprovante? L = leitura normalizada (comprovante-conferir.normalizar). opc.data = data do pagamento.
// Devolve {benef, forca, suficiente, vigente, bancoDiverge, ambiguo, outros, rivais, chaveDiverge} ou null. forca: "chave" (a chave Pix do comprovante é a do cadastro) > "doc" (documento inteiro) > "doc-parcial" (mascarado coerente) > "nome-banco" > "nome" (fraco: só o nome).
// "chave" (20/12/2026, rodada 3): só existe quando a leitura traz a chave de destino (L.chaveDest) e o vínculo tem chave (chave do cadastro, ou confereChave do titular da chave oficial: a lista derivada compara, mas não guarda a chave). Chave inteira igual basta;
// chave mascarada precisa também do nome ou do documento. chaveDiverge = o comprovante traz OUTRA chave: o reconhecimento por nome ou documento continua valendo (a mesma conta pode ter duas chaves); quem decide o que fazer é quem chama.
// suficiente = a força alcança o mínimo do vínculo (forcaMin; padrão "nome-banco"). bancoDiverge = o banco do comprovante não é o do vínculo. ambiguo = outro DONO casa com a mesma força.
// Entre vínculos de mesma força vale o do banco do comprovante (a conta certa do beneficiário que tem várias) e, depois, o vigente.
var FORCA = {"chave":5, "doc":4, "doc-parcial":3, "nome-banco":2, "nome":1};
function reconhecerBeneficiario(lista, L, opc){ var o = opc || {}, data = o.data || (L && L.data) || "", bL = bancoChave((L && (L.bancoDestBruto || L.bancoDest)) || ""), bPad = semAcento((L && L.bancoDest) || ""), achou = [];
  var kL = L && L.chaveDest ? chavePadrao(L.chaveTipoDest, L.chaveDest) : null;
  (lista || []).forEach(function(b){ if(!b || b.conferir===false || b.validado===false) return;
    var nome = [b.nome].concat(b.outrosNomes || []).some(function(n){ return nomeConfere(n, L && L.nomeDest); }), doc = docConfere(b.doc, L), inteiro = docInteiro(b.doc, L);
    var ch = !kL ? null : typeof b.confereChave==="function" ? b.confereChave(L.chaveTipoDest, L.chaveDest) : chaveConfere(b.chaveTipo, b.chave, L.chaveTipoDest, L.chaveDest), pelaChave = ch===true && (!kL.masc || nome || doc===true);
    if(doc===false || (!pelaChave && !nome && !(doc===true && inteiro))) return;
    var bB = bancoChave(b.banco), bco = b.bancoPrefixo ? (bPad ? bPad.indexOf(b.bancoPrefixo)===0 : null) : bB && bL ? bB===bL : null;
    var forca = pelaChave ? "chave" : doc===true ? (inteiro ? "doc" : "doc-parcial") : bco===true ? "nome-banco" : "nome";
    achou.push({benef:b, forca:forca, suficiente:FORCA[forca]>=(FORCA[b.forcaMin] || FORCA["nome-banco"]), vigente:vigenteEm(b, data), bancoDiverge:bco===false, chaveDiverge:ch===false, bco:bco===true ? 2 : bco===null ? 1 : 0}); });
  if(!achou.length) return null;
  achou.sort(function(x, y){ return (FORCA[y.forca]-FORCA[x.forca]) || (y.bco-x.bco) || ((y.vigente ? 1 : 0)-(x.vigente ? 1 : 0)); });
  var m = achou[0], donoDe = function(x){ var d = x.benef.dono || {}; return d.ficha || (d.fornId!=null && d.fornId!=="" ? "f"+d.fornId : "") || d.destinoId || semAcento(d.nome); };
  m.outros = achou.filter(function(x){ return x!==m && x.forca===m.forca && x.vigente===m.vigente && donoDe(x)!==donoDe(m); }).map(function(x){ return x.benef; });
  m.ambiguo = m.outros.length>0;
  m.rivais = achou.filter(function(x){ return x!==m && x.vigente && donoDe(x)!==donoDe(m); }).map(function(x){ return x.benef; });   // todo vínculo de OUTRO dono que também casa com o comprovante, com qualquer força (21/12/2026): quem chama decide se são contas diferentes do mesmo titular
  delete m.bco;
  return m; }

// MESMA CONTA? (rodada DIR-20261220) Dois vínculos são COMPROVADAMENTE a mesma conta quando a chave Pix é a mesma ou quando a agência e a conta são as mesmas. true = mesma conta; false = o cadastro não prova
// (chaves diferentes não provam contas diferentes, mas também não provam a mesma: quem precisa de certeza trata como contas distintas). Nunca decide por frequência nem por nome.
function mesmaContaProvada(a, b){ if(!a || !b) return false; if(a===b) return true;
  var ca = digitos(a.conta), cb = digitos(b.conta), ga = digitos(a.agencia), gb = digitos(b.agencia);
  if(ca && cb) return ca===cb && (!ga || !gb || ga===gb);
  var k = typeof a.comparaChave==="function" ? a.comparaChave(b) : typeof b.comparaChave==="function" ? b.comparaChave(a) : chaveConfere(a.chaveTipo, a.chave, b.chaveTipo, b.chave);
  return k===true; }
// A agência e a conta de destino LIDAS no comprovante são as deste vínculo? true | false | null (um dos lados não tem o dado; conta mascarada com menos de 3 dígitos visíveis não decide).
function contaLidaConfere(b, L){ var c = digitos(b && b.conta), l = String((L && L.contaDest) || "").replace(/[xX•]/g, "*").replace(/[^0-9*]/g, ""); if(!c || !l) return null;
  var ga = digitos(b.agencia), gl = digitos(L.agenciaDest); if(ga && gl && Number(ga)!==Number(gl)) return false;
  if(l.indexOf("*")<0) return Number(c)===Number(l);
  if(l.length!==c.length) return null; var vistos = 0; for(var i = 0; i<l.length; i++){ if(l[i]==="*") continue; if(l[i]!==c[i]) return false; vistos++; }
  return vistos>=3 ? true : null; }

// Destino que o texto do Admin aponta, pelo cadastro de destinos (cp.destinos): o nome igual, "nome · ..." ou "... · nome" (mesma leitura de lib/chave-da-parte.js). Vale o nome mais longo; no empate, o ativo.
// A identidade vem do TEXTO que o Admin mostra agora, nunca de um identificador guardado na parte: conta trocada à mão não pode conferir pelo destino antigo.
function destinoDaDescricao(destinos, descricao){ var r = semAcento(descricao).trim(), alvo = null; if(!r) return null;
  (destinos || []).forEach(function(x){ var n = semAcento(x && x.nome).trim(); if(!n || !(r===n || r.indexOf(n+" · ")===0 || r.indexOf(" · "+n)>=0)) return;
    if(!alvo || n.length>semAcento(alvo.nome).trim().length || (n.length===semAcento(alvo.nome).trim().length && x.ativo!==false && alvo.ativo===false)) alvo = x; });
  return alvo; }
// FAVORECIDO DA CHAVE OFICIAL (20/12/2026): o cadastro de Chaves Pix (cp.chaves e cp.func) já diz quem é o titular da chave de cada destino. Esse titular É beneficiário validado do destino:
// o Financeiro cadastrou a chave com o favorecido. Vale a chave atual e a anterior (chaveAnterior: só confere, não recebe novo direcionamento). Nada é copiado nem gravado: a lista é montada na hora.
// Destino -> chave: pela ligação (chaveRef); sem ela, pelo nome igual; sem nome igual, pelo nome parecido SÓ quando todas as chaves parecidas são da mesma pessoa ou têm o mesmo titular (mesma leitura de lib/chave-central.js).
// Titular: o favorecido da chave; sem ele, o favorecido de outra chave da MESMA pessoa; sem ele, o nome da ficha quando é nome completo (2 palavras ou mais). Sem titular conhecido não há vínculo.
var semParenteses = function(t){ return String(t==null ? "" : t).replace(/\(.*?\)/g, " "); };
var nomeDest = function(t){ return palavras(semParenteses(t)); };
var nomeIgual = function(a, b){ var pa = nomeDest(a); return pa.length>0 && pa.join(" ")===nomeDest(b).join(" "); };
var nomeCasa = function(a, b){ var pa = nomeDest(a), pb = nomeDest(b); if(!pa.length || !pb.length) return false; var curto = pa.length<=pb.length ? pa : pb, longo = curto===pa ? pb : pa;
  return curto.every(function(w){ return longo.indexOf(w)>=0; }) && (curto.length>1 || curto[0]===longo[0]); };
function derivadosDasChaves(cp){ var c = cp || {}, ch = c.chaves || {}, fu = c.func || {}, fichas = [], out = [];
  Object.keys(ch).forEach(function(k){ var x = ch[k]; if(x) fichas.push({ref:k, nome:x.nome || k, x:x, pessoa:(x.grupo || "")+"|"+semAcento(x.nome || k)}); });
  Object.keys(fu).forEach(function(k){ var x = fu[k]; if(x) fichas.push({ref:"func|"+k, nome:k, x:x, pessoa:"func|"+semAcento(k)}); });
  var favDaPessoa = {}; fichas.forEach(function(f){ if(f.x.favorecido && !favDaPessoa[f.pessoa]) favDaPessoa[f.pessoa] = f.x.favorecido; });
  var titular = function(f){ return f.x.favorecido || favDaPessoa[f.pessoa] || (nomeDest(f.nome).length>=2 ? f.nome : ""); };
  var docDaChave = function(tipo, chave){ var d = digitos(chave); return /CPF|CNPJ/.test(semAcento(tipo)) && (d.length===11 || d.length===14) ? d : ""; };
  var docDaPessoa = {}; fichas.forEach(function(f){ var dc = docDaChave(f.x.chaveTipo || f.x.chavePixTipo, f.x.chave); if(dc && !docDaPessoa[f.pessoa]) docDaPessoa[f.pessoa] = dc; });   // a mesma pessoa tem o mesmo documento em todas as contas dela
  (c.destinos || []).forEach(function(d){ if(!d || !d.id || (d.cnpjId && (/^\d+$/.test(String(d.cnpjId)) || !(d.chaveRef && ch[d.chaveRef])))) return;   // conta da própria empresa (cnpjId = número do CNPJ) não passa por aqui: quem decide é o cadastro de contas. Conta com identificador em letras (a conta "PJ" de uma pessoa) entra SÓ com a chave ligada pelo Financeiro (chaveRef): sem ligação explícita ninguém escolhe a conta pelo nome (20/12/2026, rodada 3)
    var fs = d.chaveRef && ch[d.chaveRef] ? fichas.filter(function(f){ return f.ref===d.chaveRef; }) : fichas.filter(function(f){ return nomeIgual(d.nome, f.nome); });
    if(!fs.length){ var par = fichas.filter(function(f){ return nomeCasa(d.nome, f.nome); }); var t0 = par.length ? semAcento(titular(par[0])) : ""; if(t0 && par.every(function(f){ return f.pessoa===par[0].pessoa || semAcento(titular(f))===t0; })) fs = par; }
    var dono = {ficha:"", fornId:d.fornId!=null ? d.fornId : "", destinoId:d.id, nome:d.nome, apelidos:[semParenteses(d.nome).trim()]};
    var poe = function(id, nome, banco, tipo, chave, atual, docPes){ if(!nome || palavras(nome).length<2) return;
      out.push({id:id, nome:nome, outrosNomes:[], doc:docDaChave(tipo, chave) || docPes || "", banco:banco || "", agencia:"", conta:"", chaveTipo:tipo || "", chave:"", confereChave:function(lidaTipo, lidaChave){ return chaveConfere(tipo, chave, lidaTipo, lidaChave); }, comparaChave:function(o){ return !o ? null : typeof o.confereChave==="function" ? o.confereChave(tipo, chave) : chaveConfere(o.chaveTipo, o.chave, tipo, chave); }, dono:dono, de:"", ate:"", direcionar:atual, conferir:true, principal:atual, validado:true, obs:"", origem:atual ? "Chaves Pix" : "Chaves Pix (chave anterior)", hist:[]}); };
    var ja = {}; fs = fs.filter(function(f){ var k = semAcento(titular(f))+"|"+(bancoChave(f.x.banco) || ""); if(ja[k]) return false; ja[k] = 1; return true; });   // a mesma chave em duas fichas (Chaves Pix e funcionário) conta uma vez
    fs.forEach(function(f, i){ poe("ch_"+d.id+"_"+i, titular(f), f.x.banco, f.x.chaveTipo || f.x.chavePixTipo, f.x.chave, true, docDaPessoa[f.pessoa]);
      var ant = f.x.chaveAnterior; if(ant && ant.favorecido) poe("ch_"+d.id+"_"+i+"_ant", ant.favorecido, ant.banco, ant.chaveTipo, ant.chave, false); }); });
  return out; }
var mesmoDono = function(a, b){ var x = a.dono || {}, y = b.dono || {}; return (!!x.destinoId && x.destinoId===y.destinoId) || (x.fornId!=null && x.fornId!=="" && y.fornId!=null && y.fornId!=="" && String(x.fornId)===String(y.fornId)) || (!!x.nome && semAcento(x.nome)===semAcento(y.nome)); };
// O que cada chamador passa ao motor de conferência: a lista única de beneficiários e os destinos do cadastro. cp = módulo cp (estado da tela ou lido do banco).
// A lista = vínculos do cadastro (cp.benef) + legado + titulares das chaves oficiais. Se o cadastro já tem o mesmo beneficiário para o mesmo dono, vale o do cadastro (inclusive quando ele desligou o reconhecimento).
// CHAVES DAS CONTAS DA EMPRESA NO CADASTRO DE CONTAS PIX (px.contas, 29/12/2026): a mesma pessoa pode ter duas contas no mesmo banco (PF e PJ); o nome e o documento servem às duas e só a chave decide.
// Vale só conta marcada como "empresa", com chave CPF ou CNPJ, cujo nome (sem o "PIX - ") é o de um destino do cadastro. Chave que também está numa conta de outro nome não vale (não decide). Lista montada na hora.
function derivadosDasContasPix(cp, px){ var destinos = (cp && cp.destinos) || [], cs = (px && px.contas) || [], out = [];
  var rotulo = function(c){ return String((c && (c.label || c.id)) || "").replace(/^\s*PIX\s*-\s*/i, ""); };
  cs.forEach(function(c){ if(!c || semAcento(c.tipo)!=="EMPRESA" || !c.chave) return; var tipo = c.chaveTipo || c.tipoChave || ""; if(!/CPF|CNPJ/.test(semAcento(tipo))) return;
    var d = destinos.find(function(x){ return x && x.id && nomeIgual(x.nome, rotulo(c)); }); if(!d) return;
    var k = digitos(c.chave), meus = palavras(rotulo(c)); if(cs.some(function(o){ return o && o!==c && digitos(o.chave)===k && (/\bPF\b/.test(semAcento(rotulo(o))) || !palavras(rotulo(o)).some(function(w){ return meus.indexOf(w)>=0; })); })) return;
    out.push({id:"px_"+d.id, nome:d.nome, outrosNomes:[], doc:k, banco:c.banco || (/ITA/.test(semAcento(d.nome)) ? "Itaú" : ""), agencia:"", conta:"", chaveTipo:tipo, chave:"", confereChave:function(lt, lc){ return chaveConfere(tipo, c.chave, lt, lc); },
      dono:{ficha:"", fornId:d.fornId!=null ? d.fornId : "", destinoId:d.id, nome:d.nome, apelidos:[semParenteses(d.nome).trim()]}, validado:true, direcionar:false, reconhecer:true, origem:"Chaves Pix (contas da empresa)"}); });
  return out; }
function opcoesConferir(cp, px){ var meus = listaBeneficiarios(cp), todosCad = Object.keys((cp && cp.benef) || {}).map(function(id){ return cp.benef[id]; }).filter(Boolean).concat(meus);
  var extra = derivadosDasChaves(cp).filter(function(d){ return !todosCad.some(function(b){ return mesmoDono(b, d) && [b.nome].concat(b.outrosNomes || []).some(function(n){ return nomeConfere(n, d.nome); }); }); });
  return {benef:meus.concat(extra, derivadosDasContasPix(cp, px)), destinos:(cp && cp.destinos) || []}; }

// O destino escrito no Admin é o dono deste beneficiário? adm = {descricao, fornId, destinoId}. Vale o identificador; sem ele, o nome ou um apelido do dono dentro da descrição.
// Com identificador dos dois lados o nome NÃO decide: "Fulano" e "Fulano (portaria)" são destinos diferentes da mesma pessoa.
function destinoEhDoDono(b, adm){ var d = (b && b.dono) || {}, a = adm || {};
  if(a.fornId!=null && a.fornId!=="" && d.fornId!=null && d.fornId!=="") return String(a.fornId)===String(d.fornId);
  if(a.destinoId && d.destinoId) return a.destinoId===d.destinoId;
  var desc = " "+palavras(semParenteses(a.descricao)).join(" ")+" "; if(!desc.trim()) return false;
  return [d.nome].concat(d.apelidos || []).some(function(n){ var p = palavras(semParenteses(n)).join(" "); return !!p && desc.indexOf(" "+p+" ")>=0; }); }

// Beneficiários que podem receber um NOVO direcionamento do dono, na data dada: principal primeiro.
function paraDirecionar(lista, dono, data){ return doDono(lista, dono).filter(function(b){ return b.direcionar===true && b.validado!==false && vigenteEm(b, data); }).sort(function(x, y){ return (y.principal ? 1 : 0)-(x.principal ? 1 : 0); }); }

export { chavePadrao, chaveConfere, LEGADO, FORCA, semAcento, digitos, palavras, bancoChave, nomeConfere, docConfere, docInteiro, dataIso, vigenteEm, listaBeneficiarios, derivadosDasChaves, doDono, reconhecerBeneficiario, destinoEhDoDono, destinoDaDescricao, opcoesConferir, paraDirecionar, mesmaContaProvada, contaLidaConfere };

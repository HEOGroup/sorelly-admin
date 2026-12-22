// Sorelly Admin · montagem — lib/nome-conta.js
// ESCRITA PADRÃO DAS CONTAS EM TODO O FINANCEIRO (Marcus, 12/11/2026: "padroniza isso em todas as telas do Financeiro"). Cada informação aparece UMA vez (nunca repetir o 59).
//   Empresa ................ CNPJ 34 · Sorelly · Sicredi        (CNPJ nº · Nome curto · Banco)
//   Sócio .................. PF · Marcus · Nubank
//   Prestador da família ... Marcus · Higor · Santander         (Sócio que paga · Prestador · Banco)
//   Prestador/fornecedor ... Sorelly · Higor · Santander        (Sorelly paga · Nome · Banco)
//   Funcionário/representante  Nome · Banco
// Sem banco cadastrado a linha termina no nome (nada de "‹banco›" nas telas). Nomes de pessoa nunca ficam em maiúscula.
// Uso: rotuloDestino(destino, contaEscolhida) · rotuloCnpj(num, nomeCadastrado) · bancoDeConta(textoDaConta) · rotuloPrestadorFamilia(socio, prestador, conta)

/** Nome curto de cada CNPJ (Marcus, 12/11/2026: "34 só Sorelly, 46 só Mayz"). Quem não está aqui usa o nome cadastrado. */
var NOME_CURTO_CNPJ = {"34":"Sorelly", "46":"Mayz", "59":"Serenity", "67":"Axis", "HO":"Apps", "ho":"Apps", "ITM":"Marco PJ", "itm":"Marco PJ"};

var BANCOS = ["Sicredi", "Itaú", "Bradesco", "Safra", "Stone", "Caixa", "Unicred", "Nubank", "Santander", "Sicoob", "Inter", "C6", "PicPay", "Mercado Pago", "InfinitePay", "RecargaPay", "PagSeguro", "Banco do Brasil", "Cora", "BTG"];
var ALIAS_BANCO = {"caixa econômica":"Caixa", "caixa economica":"Caixa", "c6 bank":"C6", "itau":"Itaú", "itaú empresas":"Itaú", "itaú black":"Itaú"};
var sem = function(t){ return String(t==null ? "" : t).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase(); };

/** Banco de um texto de conta: "Sicredi Sorelly 34" → "Sicredi"; "Caixa Econômica 34" → "Caixa"; "Itaú Marco PJ" → "Itaú"; "PIX - SICREDI - SERENITY - 59" → "Sicredi". Sem banco conhecido devolve "". */
function bancoDeConta(texto){
  var t = sem(texto);
  if(!t) return "";
  var al = Object.keys(ALIAS_BANCO).filter(function(k){ return t.indexOf(sem(k))>=0; })[0];
  if(al) return ALIAS_BANCO[al];
  for(var i = 0; i<BANCOS.length; i++){ if(new RegExp("(^|[^a-z])"+sem(BANCOS[i]).replace(/\s+/g, "\\s+")+"([^a-z]|$)").test(t)) return BANCOS[i]; }
  return "";
}

/** Palavra TODA EM MAIÚSCULA vira Nome Próprio; siglas e números ficam; de/da/do/e ficam minúsculas. */
var MIN = {de:1, da:1, do:1, dos:1, das:1, e:1};
var SIGLAS = /^(CNPJ|CPF|PF|PJ|ITM|ME|MEI|LTDA|EPP|HO|H&O|PIX|DM|SC|TI|RH|SA|NF|II|III|IV)$/;
/** Nome da representante em TODA a tela e na gravação (Marcus, 05/12/2026): Nome Próprio (JESSICA TOBIAS → Jessica Tobias); "Interno" (com ou sem nome de funcionária) → Sorelly. A funcionária continua em `atendente`/`por`. */
function nomeRepPadrao(txt){ var t = String(txt==null ? "" : txt).trim(); if(/^interno/i.test(t)) return "Sorelly"; return nomePropio(t); }
function nomePropio(txt){ return String(txt==null ? "" : txt).split(" ").map(function(w){ if(!w || /\d|[$]/.test(w) || !/^[A-Za-zÀ-ÿ]/.test(w) || SIGLAS.test(w) || w!==w.toUpperCase() || w===w.toLowerCase()) return w; var l = w.toLowerCase(); return MIN[l] ? l : l.charAt(0).toUpperCase()+l.slice(1); }).join(" "); }

/** Número do CNPJ a partir do cnpjId ("34", "46", "HO", "ITM") ou do nome do destino ("CNPJ 34 · Sorelly Atacadista"). */
function numeroCnpj(d){
  var id = d && d.cnpjId ? String(d.cnpjId) : "";
  if(id) return id.toUpperCase()==="HO" ? "H&O" : id;
  var m = /CNPJ\s+([0-9]{2,3}|H&O|HO)/i.exec(d && d.nome || "");
  return m ? m[1].toUpperCase().replace(/^HO$/, "H&O") : "";
}

/** "CNPJ 34 · Sorelly": o nome curto do mapa; se o CNPJ não está no mapa usa o nome cadastrado (sem o número repetido). */
function rotuloCnpj(num, nomeCadastrado){
  var n = String(num || ""), chave = n.replace(/&/g, "").toUpperCase();
  if(chave==="ITM") return "Marco PJ";
  var curto = NOME_CURTO_CNPJ[n] || NOME_CURTO_CNPJ[chave];
  var resto = String(nomeCadastrado || "").replace(/^CNPJ\s+(\d{2,3}|H&O|HO)\s*[·\-–—]?\s*/i, "").replace(/^H&O\s+/, "").trim();
  var nome = curto || nomePropio(resto);
  return ("CNPJ "+n+(nome ? " · "+nome : "")).trim();
}

/** Junta as partes que existem, uma vez cada, separadas por " · " (some parte vazia ou repetida). */
function junta(partes){
  var vistas = {}, out = [];
  partes.forEach(function(p){ var t = String(p==null ? "" : p).trim(); if(!t) return; var k = sem(t); if(vistas[k]) return; vistas[k] = 1; out.push(t); });
  return out.join(" · ");
}

/** Linha de um destino de pagamento (cp.destinos[]): destino = {nome, tipo, cnpjId, banco}; conta = texto da conta escolhida (opcional). */
function rotuloDestino(d, conta, opcoes){
  if(!d) return "";
  // 06/12/2026 (Marcus): conta com identidade única (Itaú Marco PJ, Itaú Marco PF, Itaú CNPJ 59, Nubank Marcus PF) aparece SEMPRE pelo nome oficial, nunca por variação montada ("Marco PJ · Itaú")
  var unD = d.tipo==="CNPJ" && !/link|maquin|cr[eé]dito|d[eé]bito/i.test(String(conta||"")) ? contaUnica(d.nome) : null; if(unD) return unD.nome;
  var banco = bancoDeConta(conta) || bancoDeConta(d.banco) || nomePropio(d.banco || "");
  if(d.tipo==="CNPJ"){
    var num = numeroCnpj(d);
    if(String(d.cnpjId).toUpperCase()==="ITM") return junta(["Marco PJ", banco || "Itaú"]);
    return junta([rotuloCnpj(num, d.nome), banco]);
  }
  var nome = nomePropio(d.nome);
  if(d.tipo==="FAMILIA") return junta(["PF", nome, banco]);
  // "anotar na folha PIX CHARME/LINDA" (Marcus, 25/11/2026) só aparece quando a tela PEDE (opcoes.folha): Atendimento interno e Admin da representante. No Financeiro (Direcionar, Contas a pagar) NÃO aparece (Marcus, 26/11/2026: "para o Lucas não é para aparecer").
  if(d.tipo==="FORNECEDOR" && opcoes && opcoes.folha && /^(charme|linda)\b/i.test(String(d.nome||"").trim())) return junta(["Sorelly", nome, banco, "anotar na folha PIX "+String(d.nome).trim().split(/\s+/)[0].toUpperCase()]);
  if(d.tipo==="FORNECEDOR" || d.tipo==="PRESTADOR") return junta(["Sorelly", nome, banco]);
  return junta([nome, banco]);   // representante e funcionário
}

/** Prestador da família: "Marcus · Higor · Santander". socio = nome do sócio que paga. */
function rotuloPrestadorFamilia(socio, prestador, conta){ return junta([nomePropio(socio), nomePropio(prestador), bancoDeConta(conta)]); }

/** Nome curto de pessoa: primeiro e último nome, sem de/da/do ("Ana Claudia Adriano" → "Ana Adriano"). */
function nomeCurto(n){ var w = nomePropio(String(n||"").replace(/\s+/g, " ").trim()).split(" ").filter(function(x){ return x && !MIN[x.toLowerCase()]; }); return w.length<=2 ? w.join(" ") : w[0]+" "+w[w.length-1]; }

/** NOME DA MAQUININHA (Marcus, 08/12/2026), uma regra só para toda tela: a da Pontual = "Getnet · Pontual" e "Cielo · Pontual" (some "GETNET - P", "CIELO - P", "Pontual · Getnet");
 *  a da empresa = banco + final do CNPJ: "Safra 59", "Bradesco 59", "Itaú Empresa 59", "Sicredi 59", "Sicredi 67". Recebe o meio do cadastro (lp.meios) ou o texto gravado.
 *  Só muda o que aparece: id, nome gravado, conta de destino e vínculos ficam como estão. Texto que não é maquininha devolve "". */
function nomeMaquininha(x){ var ehObj = !!x && typeof x==="object", t = ehObj ? [x.nome, x.adquirente || x.adq].join(" ") : String(x==null ? "" : x), w = sem(t).replace(/[^a-z0-9&]+/g, " ").trim(); if(!w) return "";
  if(!ehObj && /rotativ|garantid|limite|emprest|financ/.test(w)) return "";   // limite de crédito não é maquininha
  if(/\bgetnet\b/.test(w)) return "Getnet · Pontual";
  if(/\bcielo\b/.test(w) && !/\b(bradesco|itau|safra|sicredi)\b/.test(w)) return "Cielo · Pontual";   // "Bradesco Cielo 59" é a Bradesco 59 (Cielo é só a adquirente), nunca a da Pontual
  var cn = ehObj && /^(34|46|59|67)$/.test(String(x.cnpjId||"")) ? String(x.cnpjId) : ((/(?:^|\s)(34|46|59|67)(?:\s|$)/.exec(w) || [])[1] || "");
  var ehMaq = ehObj ? x.tipo!=="LINK" : /\bmaquin|\bcr[e]?dito\b|\bdebito\b/.test(w);
  if(!cn || !ehMaq) return "";
  var bk = /\bitau\b/.test(w) ? "Itaú Empresa" : /\bsafra\b/.test(w) ? "Safra" : /\bbradesco\b/.test(w) ? "Bradesco" : /\bsicredi\b/.test(w) ? "Sicredi" : "";
  return bk ? bk+" "+cn : ""; }

/** Conta escolhida no cartão ou link quando a máquina é da Pontual: "Maquininha · Getnet" → "Getnet · Pontual". Sem isso o destino vira "Sorelly · Pontual", que é o Pix da Pontual (Lucas, 22/12/2026, acerto 1312). Outra máquina devolve "". */
function maquinaDaPontual(cta){ var n = nomeMaquininha(cta); return / · Pontual$/.test(n) ? n : ""; }

/** Mesmo nome com a forma na frente, para listas de formas da DevMaster: "CRÉDITO - GETNET - P" → "Crédito · Getnet · Pontual". Texto que não é maquininha devolve "". */
function rotuloMaquininha(txt){ var n = nomeMaquininha(txt); if(!n) return ""; var w = sem(txt); return (/\bcredito\b/.test(w) ? "Crédito · " : /\bdebito\b/.test(w) ? "Débito · " : "")+n; }

/** Maquininha ou link (lp.meios[]): "Link · Sicredi", "Maquininha · Serenity", "Maquininha · Getnet". O adquirente "Outro" não é nome: usa o nome do meio. */
function rotuloMeio(m){ if(!m) return ""; var nm = m.tipo!=="LINK" ? nomeMaquininha(m) : ""; if(nm) return nm; var adq = m.adq && m.adq!=="Outro" ? m.adq : (m.tipo==="LINK" ? "" : m.nome); return junta([m.tipo==="LINK" ? "Link" : "Maquininha", nomePropio(adq)]); }

/** Nome de pessoa para tabela e lista: nome próprio, sem maiúsculas gritando. */
function nomePessoa(n){ return nomePropio(n); }

/** Rotativo e Conta Garantida são LIMITE de crédito dentro de outra conta, não conta: Pix não vai para eles (Marcus, 26/10 e 20/11/2026). */
function contaRecebePix(nome){ return !/rotativ|conta garantida/i.test(String(nome || "")); }

/** Conta de um CNPJ na lista de lançar pagamento: "Banco · nº", sem o nome da empresa e com bolinha (Marcus, 20/11/2026).
 *  "Sicredi Sorelly 34" → "Sicredi · 34" · "Itaú Empresas 34" → "Itaú Empresas · 34" · "Safra Serenity" (bloco 59) → "Safra · 59" · "Sicredi H&O App" (bloco HO) → "Sicredi · H&O". Itaú Marco PJ fica como está. */
function rotuloContaCnpj(nome, cnpjId){
  var t = String(nome == null ? "" : nome).replace(/\s+/g, " ").trim(), id = String(cnpjId || "").toUpperCase();
  if(!t || id==="ITM") return t;
  var num = id==="HO" ? "H&O" : id;
  var resto = t.replace(/\b(Sorelly|Mayz|Serenity|Axis)\b/gi, " ").replace(/\bH&O\b/gi, " ").replace(/\bApps?\b/gi, " ").replace(new RegExp("\\s"+num.replace(/&/g, "&")+"\\s*$"), " ").replace(/\s+/g, " ").trim();
  return resto ? resto+(num ? " · "+num : "") : t;
}

/** CONTA DA EMPRESA = BANCO + FINAL DO CNPJ (Marcus, 07/12/2026, Direcionar: "Sicredi 59", nunca "Sicredi Serenity"). Só para MOSTRAR: o nome gravado (pedido, lançamento, saldo) não muda.
 *  Vale para o nome de uma conta do cadastro de saldos (`contas` = saldosContas.contas, bloco 34/46/59/67) e para o rótulo "CNPJ 59 · Serenity · Sicredi".
 *  Rotativo e Conta Garantida ficam no nome ("Sicredi Rotativo 34"). Se duas contas do mesmo CNPJ dariam o mesmo nome, as duas ficam como estão (conta diferente nunca se junta). */
var IDX_CONTA_EMP = new WeakMap();
function nomeContaEmpresa(txt, contas){
  var t = String(txt==null ? "" : txt).trim(); if(!t) return t; var nmq = nomeMaquininha(t); if(nmq) return nmq;   // 08/12/2026: maquininha com o nome único
  var curto = function(nome, bloco){ var bk = bancoDeConta(nome), w = sem(nome); if(!bk || !/^(34|46|59|67)$/.test(String(bloco))) return ""; return bk+(/rotativ/.test(w) ? " Rotativo" : /conta garantida/.test(w) ? " Conta Garantida" : "")+" "+bloco; };
  if(Array.isArray(contas) && contas.length){
    var m = IDX_CONTA_EMP.get(contas);
    if(!m){ m = {}; var vistos = {}; contas.forEach(function(c){ if(c && c.tipo!=="CAIXA" && !c.bloqueada){ var n = curto(c.nome, c.bloco); if(n){ m[sem(c.nome)] = n; vistos[n] = (vistos[n]||0)+1; } } });
      Object.keys(m).forEach(function(k){ if(vistos[m[k]]>1) delete m[k]; }); IDX_CONTA_EMP.set(contas, m); }
    if(m[sem(t)]) return m[sem(t)]; }
  var r = /^CNPJ\s+(34|46|59|67)\s+·\s+[^·]+·\s+([^·]+)$/.exec(t);   // rótulo de destino CNPJ: "CNPJ 59 · Serenity · Sicredi"
  return r && bancoDeConta(r[2]) && !/rotativ|garantida|link|maquin/i.test(r[2]) ? bancoDeConta(r[2])+" "+r[1] : t;
}

/** FORMA DE PAGAMENTO (Marcus, 05/12/2026): a coluna Pagamento mostra SÓ a forma: Pix, Link, Crédito, Débito ou Dinheiro. Banco e conta ficam na coluna Conta. Link gerado pelo setor e link gerado pela representante são ambos "Link" (a origem fica guardada à parte). */
var FORMA_PAGAMENTO = {pix:"Pix", pix_representante:"Pix", link:"Link", link_pagamento:"Link", credito:"Crédito", debito:"Débito", dinheiro:"Dinheiro", maquininha:"Cartão"};
function formaPagamento(f){ var k = String(f==null ? "" : f).toLowerCase(); return FORMA_PAGAMENTO[k] || (f ? String(f) : "Pix"); }

/** CONTA PADRÃO: "CNPJ 59 · Serenity · Sicredi" (CNPJ · Empresa · Banco ou adquirente), sem repetir nada e sem a forma ("Link", "Link 59", "Link de pagamento").
 *  Escritas antigas também entram: "LINK - SICREDI - SERENITY - 59", "CNPJ 59 · Serenity · Link · Link 59", "CNPJ 34 · Sorelly Atacadista · Sicredi Sorelly 34". O banco vem do texto; se não houver, de `banco` (instituição cadastrada do meio). Nunca presume o banco.
 *  Conta que não é de CNPJ (família, funcionária, representante) só perde as palavras de forma. */
function rotuloContaPadrao(txt, banco){ var nmq0 = nomeMaquininha(txt); if(nmq0) return nmq0;   // 08/12/2026: maquininha com o nome único (Getnet · Pontual, Safra 59)
  var unT = !/link|maquin|cr[eé]dito|d[eé]bito|getnet|cielo|rede\b/i.test(String(txt||"")) ? contaUnica(txt) : null; if(unT) return unT.nome;   // 06/12/2026 (Marcus): identidade única da conta vale em toda tela
  var segs = String(txt==null ? "" : txt).split(/\s+[·–—-]\s+/).map(function(x){ return x.trim(); }).filter(Boolean), cn = "", resto = [];
  segs.forEach(function(sg){
    if(/^(pix|link|link de pagamento|cr[eé]dito|d[eé]bito|maquininha|cart[aã]o)$/i.test(sg) || /^link\s+\d{2,3}$/i.test(sg)) return;
    var m = /^link\s+(.+)$/i.exec(sg); if(m) sg = m[1];
    var c = /^CNPJ\s+([0-9]{2,3}|H&O|HO|ITM)$/i.exec(sg); if(c){ cn = c[1]; return; }
    if(/^[0-9]{2,3}$/.test(sg)){ cn = cn || sg; return; }
    resto.push(sg); });
  var bancos = resto.filter(function(sg){ return bancoDeConta(sg); }), outros = resto.filter(function(sg){ return !bancoDeConta(sg); });
  if(!cn) return junta(outros.concat(bancos)) || "";
  var bk = bancos.length ? bancoDeConta(bancos[0]) : (banco ? (bancoDeConta(banco) || nomePropio(banco)) : "");
  return junta([rotuloCnpj(cn.toUpperCase().replace(/^HO$/, "H&O"), outros[0] || ""), bk]);
}

/** IDENTIDADE ÚNICA DA CONTA (Marcus, 06/12/2026): "MARCO PJ - ITAU", "ITAU MARCO PJ", "PIX - Itaú Marco PJ" e "Itaú Marco PJ · Itaú Marco PJ" são a MESMA conta. Devolve {id, nome} da conta conhecida ou null. Contas diferentes do mesmo titular NÃO se confundem (Itaú Marco PJ x Itaú Marco PF x Itaú CNPJ 59 x Nubank Marcus PF). */
var CONTAS_UNICAS = [
  {id:"ITM", nome:"Itaú Marco PJ", tem:[["itau", "marco", "pj"]], nao:["pf", "59"]},
  {id:"ITMPF", nome:"Itaú Marco PF", tem:[["itau", "marco", "pf"]], nao:["pj"]},
  {id:"IT59", nome:"Itaú CNPJ 59", tem:[["itau", "59"]], nao:["marco"]},
  {id:"NUBMPF", nome:"Nubank Marcus PF", tem:[["nubank", "marcus"], ["nubank", "pf"]], nao:[]}];
function contaUnica(txt){
  var t = String(txt==null ? "" : txt).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, ""), w = t.split(/[^a-z0-9]+/).filter(Boolean);
  for(var i=0; i<CONTAS_UNICAS.length; i++){ var c = CONTAS_UNICAS[i];
    if(c.tem.some(function(g){ return g.every(function(x){ return w.indexOf(x)>=0; }); }) && !c.nao.some(function(x){ return w.indexOf(x)>=0; })) return {id:c.id, nome:c.nome}; }
  return null;
}
function mesmaConta(a, b){ var x = contaUnica(a), y = contaUnica(b); return !!x && !!y && x.id===y.id; }
export { nomeMaquininha, maquinaDaPontual, rotuloMaquininha, nomeContaEmpresa, contaUnica, mesmaConta, formaPagamento, rotuloContaPadrao, contaRecebePix, rotuloContaCnpj, NOME_CURTO_CNPJ, bancoDeConta, nomeCurto, nomePropio, nomeRepPadrao, nomePessoa, rotuloMeio, numeroCnpj, rotuloCnpj, rotuloDestino, rotuloPrestadorFamilia, junta };

// Sorelly Admin · montagem — domain/comprovante-conferir.js
// Motor de conferência de comprovantes (Marcus, 05/12/2026). A IA só LÊ o comprovante; este código compara, em centavos, com o que o Admin tem.
// Só recomenda: nunca confirma pagamento, nunca troca conta nem valor. Conferir comprovante ≠ confirmar ≠ conciliar na DevMaster (são três coisas separadas).
// Entrada da leitura (o que a IA devolve): {legivel, valor, data, modalidade, parcelas, banco_origem, beneficiario:{nome,doc,banco}, adquirente, txid, situacao}
import { numerarioDaConta } from "@/apps/montagem/domain/conciliar-devmaster";

var cent = function(v){ if(v===null || v===undefined || v==="") return null; if(typeof v==="string") v = v.replace(/[^0-9,.-]/g, "").replace(/\.(?=\d{3}(\D|$))/g, "").replace(",", "."); var n = Math.round(Number(v)*100); return isFinite(n) ? n : null; };
var semAcento = function(t){ return String(t||"").toUpperCase().normalize("NFD").replace(/[̀-ͯ]/g, ""); };
var digitos = function(t){ return String(t||"").replace(/\D/g, ""); };

// Contas da empresa (numerário DevMaster). raiz = 8 primeiros dígitos do CNPJ. Várias contas e maquininhas dividem o mesmo CNPJ:
// por isso o CNPJ sozinho NUNCA escolhe a conta; só junto com banco/adquirente e modalidade, e só se sobrar uma.
var CONTAS = [
  {n:"PIX", nome:"Sicredi Sorelly 34", raiz:"34753252", banco:"SICREDI", tipo:"pix"},
  {n:"PBS", nome:"Safra 34", raiz:"34753252", banco:"SAFRA", tipo:"pix"},
  {n:"L34", nome:"Link Sicredi Sorelly 34", raiz:"34753252", banco:"SICREDI", tipo:"link"},
  {n:"CS3", nome:"Crédito Safra Sorelly 34", raiz:"34753252", banco:"SAFRA", tipo:"credito"},
  {n:"PXS", nome:"Sicredi Shopping 46", raiz:"46873285", banco:"SICREDI", tipo:"pix"},
  {n:"L46", nome:"Link Sicredi Sorelly 46", raiz:"46873285", banco:"SICREDI", tipo:"link"},
  {n:"CS4", nome:"Crédito Safra 46", raiz:"46873285", banco:"SAFRA", tipo:"credito"},
  {n:"PSS", nome:"Sicredi Serenity 59", raiz:"59146403", banco:"SICREDI", tipo:"pix"},
  {n:"PIS", nome:"Itaú 59", raiz:"59146403", banco:"ITAU", tipo:"pix"},
  {n:"L59", nome:"Link Sicredi Serenity 59", raiz:"59146403", banco:"SICREDI", tipo:"link"},
  {n:"SCC", nome:"Maquininha Sicredi 59 crédito", raiz:"59146403", banco:"SICREDI", tipo:"credito"},
  {n:"SCD", nome:"Maquininha Sicredi 59 débito", raiz:"59146403", banco:"SICREDI", tipo:"debito"},
  {n:"CCI", nome:"Maquininha Itaú crédito", raiz:"59146403", banco:"ITAU", tipo:"credito"},
  {n:"CDI", nome:"Maquininha Itaú débito", raiz:"59146403", banco:"ITAU", tipo:"debito"},
  {n:"CS", nome:"Maquininha Safra crédito", raiz:"59146403", banco:"SAFRA", tipo:"credito"},
  {n:"DS", nome:"Maquininha Safra débito", raiz:"59146403", banco:"SAFRA", tipo:"debito"},
  {n:"PSA", nome:"Sicredi Axis 67", raiz:"67702461", banco:"SICREDI", tipo:"pix"}];
// Getnet (decisão do Marcus, 05/12/2026): a maquininha Getnet recebe pagamentos destinados à PONTUAL, para abater o que a Sorelly deve ao fornecedor.
// Não é conta da Sorelly. Vale só se o estabelecimento beneficiário (CNPJ) for um destes. CONFIRMAR com o Financeiro que 57.771.337 é o estabelecimento da Pontual.
var ESTAB_GETNET = {"57771337":"Full Acessórios da Moda (Getnet · Pontual)"}, ESTAB_GETNET_VALIDADO = false;   // false = deduzido da leitura, NÃO validado: Getnet cai em revisão
// Beneficiários de FORNECEDOR aprovados pela direção (05/12/2026): Nisis Joias Ltda (CNPJ 67.142.988/0001-02) recebe pelo fornecedor Pontual (o Admin já lança "Nisis Joias Ltda" como conta da Pontual em Negociações).
// Chave = raiz do CNPJ. Só o CNPJ decide; nome parecido sozinho nunca cria vínculo (comprovante com documento ilegível cai em revisão).
var BENEF_FORNECEDOR = {"67142988":{nome:"Nisis Joias", forn:"Pontual", nomeRe:/NISIS\s+J/}};
// Beneficiários PESSOA reconhecidos pela direção (06/12/2026, 3110). Vínculo seguro = nome completo + banco + (quando o comprovante traz) o trecho do documento + o destino escrito no Admin. Nome parecido sozinho nunca vincula.
// Resultado: o achado "conta" confere e o pagamento abate o destino (Rebel Mode, Dávila, Lucas, Pix Representantes). Lucas: apuração mensal da obrigação ainda por revisar.
var BENEF_PESSOA = [
  {nome:"Maicon Willian de Souza", re:/MAICON +WILLIAN +DE +SOUZA/, banco:"NU", desc:/REBEL/, destino:"Rebel Mode (prestador do Marcus)"},
  {nome:"Davila Aline Freire de Araujo", re:/DAVILA +ALINE +FREIRE/, banco:"NU", desc:/DAVILA/, destino:"Dávila (produção domiciliar)"},
  {nome:"Lucas Oliveira da Rocha", re:/LUCAS +OLIVEIRA +DA +ROCHA/, banco:"NU", desc:/LUCAS/, destino:"Lucas (prestador Sorelly)"},
  {nome:"Jessica Tobias Silva", re:/JESSICA +TOBIAS +SILVA/, banco:"BCO", doc:"641699", desc:/JESSICA +TOBIAS/, destino:"Pix Representantes (Jessica Tobias)"},
  {nome:"Mayara H C Almeida", re:/MAYARA +H +C +ALMEIDA/, banco:"BCO", doc:"972939", desc:/MAYARA/, destino:"Pix Representantes (Mayara Heloise)"},
  {nome:"Thalita Torazzi Arndt", re:/THALITA +TORAZZI +ARNDT/, banco:"BCO", doc:"500649", desc:/THALITA/, destino:"Pix Representantes (Thalita Torazzi)"},
  {nome:"Veridiana da Rosa Lemke Fausto", re:/VERIDIANA +DA +ROSA +LEMKE/, banco:"NU", desc:/VERIDIANA/, destino:"Pix Representantes (Veridiana)"},
  {nome:"Greicy Schereder Estetica Avancada Ltda", re:/GREICY +SCHEREDER/, desc:/GREICY/, destino:"Greicy — Família Anamaria"},
  {nome:"Ana Beatriz Hess de Oliveira", re:/ANA +BEATRIZ +HESS/, banco:"COOP SICREDI", desc:/ANA BEATRIZ/, destino:"Família Ana Beatriz"}
];
function benefPessoa(L, desc){ var n = semAcento(L.nomeDest), d = semAcento(desc), b = semAcento(L.bancoDest||""); if(!n || !d) return null;
  return BENEF_PESSOA.filter(function(x){ return x.re.test(n) && x.desc.test(d) && (!x.banco || b.indexOf(x.banco)===0) && (!x.doc || !L.docMasc || String(L.docMasc).replace(/[^0-9]/g,"").indexOf(x.doc)>=0 || String(L.docDest||"").indexOf(x.doc)>=0); })[0] || null; }
var PORN = {}; CONTAS.forEach(function(c){ PORN[c.n] = c; });

// "InfinitePay", "SafraPay", "Sicredi", "Itaú"... -> banco/adquirente padronizado (null se não reconhece)
function bancoDe(t){ var s = semAcento(t); if(!s) return null;
  if(/COOPERATIVA|COOP.? DE CRED/.test(s) && !/SICREDI|SICOOB/.test(s)) return "COOP";   // nome legal truncado das cooperativas (Sicredi é uma): o banco não decide, o CNPJ e a modalidade decidem (05/12/2026)
  if(/SITEF|FISERV/.test(s)) return "SITEF"; if(/SAFRA/.test(s)) return "SAFRA"; if(/SICREDI|SICOOB/.test(s)) return "SICREDI"; if(/ITAU|LARANJINHA/.test(s)) return "ITAU";
  return s.trim().split(/\s+/)[0]; }   // qualquer outro (Cielo, Nubank, InfinitePay...) fica com o próprio nome: sem conta cadastrada

// Documento com posições conhecidas (ex.: "34.***.***/0001-0*"): 14 posições, "*" onde o dígito não aparece. null se não dá para saber a posição. (05/12/2026)
function mascaraDoc(t){ var x = String(t||"").replace(/[^0-9*xX•]/g, ""); if(x.length!==14 || (x.indexOf("*")<0 && !/[xX•]/.test(x))) return null; return x.replace(/[^0-9]/g, "*"); }
// Normaliza o JSON da IA: valor em centavos, doc só dígitos, modalidade padronizada. Nunca inventa campo.
function normalizar(raw){ var r = raw || {}, b = r.beneficiario || {};
  var mod = semAcento(r.modalidade); mod = /PIX/.test(mod) ? "pix" : /CRED/.test(mod) ? "credito" : /DEB/.test(mod) ? "debito" : /BOLETO/.test(mod) ? "boleto" : /TED|DOC|TRANSF/.test(mod) ? "ted" : /LINK/.test(mod) ? "link" : "";
  var sit = semAcento(r.situacao); sit = /APROV|CONCLU|REALIZ|EFETIV|PAGO|SUCESSO|AUTORIZ/.test(sit) ? "aprovado" : /AGEND|PENDEN|PROCESS|AGUARD/.test(sit) ? "pendente" : /RECUS|NEGAD|FALH|CANCEL|ESTORN|DEVOLV/.test(sit) ? "recusado" : "";
  return {legivel: r.legivel!==false && cent(r.valor)!==null, valorCent: cent(r.valor), data: String(r.data||"").slice(0, 10), modalidade: mod, parcelas: Math.max(1, parseInt(r.parcelas, 10) || 1),
    docDest: digitos(b.doc), docMasc: mascaraDoc(b.doc), nomeDest: String(b.nome||"").trim(), bancoDest: bancoDe(b.banco), adquirente: bancoDe(r.adquirente), bancoOrigem: bancoDe(r.banco_origem), txid: String(r.txid||"").replace(/\s/g, ""), situacao: sit}; }

// Contas que o comprovante admite. {lista, motivo, externo, semCadastro}. lista.length===1 = conta sugerida; >1 = ambígua; 0 = nenhuma.
// Destino fora da empresa (CNPJ de outro, ou CPF de pessoa física) = externo. Banco/adquirente sem conta cadastrada (Cielo, InfinitePay...) = semCadastro.
var TITULAR_MARCO = /MARCO\s+ANTONIO\s+(DE\s+)?OLIVEIRA/;
function contasPossiveis(L){
  var lista = CONTAS.slice(), motivo = [], d = L.docDest;
  if(d.length===11) return {lista:[], motivo:["CPF"], externo:"pf"};
  if(d.length!==14 && TITULAR_MARCO.test(semAcento(L.nomeDest))) return {lista:[], motivo:["titular"], externo:"pf", titular:"marco"};   // conta pessoal do Marco (documento mascarado): nunca é a Itaú 59 da empresa
  if(d.length===14){ var raiz = d.slice(0, 8); lista = lista.filter(function(c){ return c.raiz===raiz; }); motivo.push("CNPJ"); if(!lista.length) return {lista:[], motivo:["CNPJ de fora"], externo:"cnpj"}; }
  if(L.docMasc && d.length>=4 && d.length<14 && !L.adquirente){ var vis = L.docMasc; lista = lista.filter(function(c){ var cn = c.raiz+"0001"; for(var i=0; i<12; i++){ if(vis[i]!=="*" && vis[i]!==cn[i]) return false; } return true; }); motivo.push("CNPJ parcial"); if(!lista.length) return {lista:[], motivo:["CNPJ de fora"], externo:"cnpj"}; }   // 05/12/2026: dígitos visíveis nas posições certas (raiz + filial 0001; os 2 dígitos finais não entram) escolhem a empresa; o banco e a modalidade escolhem a conta
  else if(d.length===6 && L.bancoDest==="COOP" && !L.adquirente){ lista = lista.filter(function(c){ return c.banco==="SICREDI" && c.raiz.slice(3)+"0"===d; }); motivo.push("CNPJ parcial"); if(!lista.length) return {lista:[], motivo:["CNPJ de fora"], externo:"cnpj"}; }   // 05/12/2026: Sicredi mascara o CNPJ (só os dígitos 4 a 9, ex.: 732850 = 46.873.285); a cooperativa sem nome de banco vale pelo CNPJ parcial + modalidade
  var bq = L.adquirente || L.bancoDest;   // maquininha: a adquirente manda; Pix: o banco de quem recebe
  if(bq==="COOP" && !L.adquirente && (d.length===14 || d.length===6)) bq = "";   // cooperativa sem nome de banco: vale o CNPJ + a modalidade (05/12/2026: Sicredi 46 e Axis 67 lidos como "Cooperativa de Crédito")
  if(bq){ if(bq==="SITEF") lista = lista.filter(function(c){ return c.tipo==="link"; }); else if(/^(SAFRA|SICREDI|ITAU)$/.test(bq)) lista = lista.filter(function(c){ return c.banco===bq; }); else if(L.adquirente) return {lista:[], motivo:[bq], semCadastro:bq}; else return {lista:[], motivo:[bq], externo:"banco", bancoExterno:bq}; motivo.push("banco"); }
  if(L.modalidade){ var t = L.modalidade; if(bq!=="SITEF") lista = lista.filter(function(c){ return c.tipo===t || (t==="credito" && c.tipo==="link" && false); }); motivo.push("modalidade"); }
  return {lista: lista, motivo: motivo};
}
// Conta do Admin: numerário oficial; se o texto for solto ("Sicredi 59 Mayara"), banco + número do CNPJ no texto. null = não dá para dizer.
var RAIZ = {"34":"34753252", "46":"46873285", "59":"59146403", "67":"67702461"}, PALAVRA = {SORELLY:"34", MAYZ:"46", SHOPPING:"46", SERENITY:"59", AXIS:"67"};
function contasDoAdmin(forma, desc){
  var n = numerarioDaConta(forma, desc); if(n) return [n];
  var s = semAcento(desc); if(!s.trim()) return [];
  var bq = /SAFRA/.test(s) ? "SAFRA" : /SICREDI/.test(s) ? "SICREDI" : /ITAU/.test(s) ? "ITAU" : null, m = /(?:^|\D)(34|46|59|67)(?:\D|$)/.exec(s), num = m ? m[1] : null;
  if(!num) Object.keys(PALAVRA).forEach(function(w){ if(!num && s.indexOf(w)>=0) num = PALAVRA[w]; });
  if(!num) return null;
  return CONTAS.filter(function(c){ return (!bq || c.banco===bq) && c.raiz===RAIZ[num] && (!forma || forma==="pix" ? c.tipo==="pix" : forma==="credito" ? c.tipo==="credito" || c.tipo==="link" : forma==="debito" ? c.tipo==="debito" : true); }).map(function(c){ return c.n; });
}
var tokens = function(t){ return semAcento(t).split(/[^A-Z]+/).filter(function(x){ return x.length>=4; }); };

// Soma de subconjunto (até 8 partes): acha quais partes do mesmo comprovante explicam o valor lido
function subconjunto(valores, alvo){ var n = valores.length; if(n>8) return null; for(var m = 1; m<(1<<n); m++){ var s = 0, ix = []; for(var i = 0; i<n; i++) if(m & (1<<i)){ s += valores[i]; ix.push(i); } if(s===alvo) return ix; } return null; }

// Compara UMA parte do Admin com a leitura. adm = {valorCent, forma, descricao}. grupo = [{id, valorCent}] das partes que usam o MESMO arquivo (inclui a própria).
// Resultado: {estado, achados:[{k,t}], contaSug, contas}. estado em: compativel | conta_sugerida | conta_divergente | valor_divergente | duplicidade | revisao
function conferir(adm, raw, grupo, vistos){
  var L = normalizar(raw), ach = [], estado = "compativel";
  var pri = {duplicidade:6, valor_divergente:5, conta_divergente:4, parcelas_divergente:3, revisao:2, conta_sugerida:1, compativel:0}, canal = "";
  var marca = function(e, k, t){ ach.push({k:k, t:t}); if(pri[e]>pri[estado]) estado = e; };
  if(!L.legivel) return {estado:"revisao", achados:[{k:"leitura", t:"Comprovante ilegível ou sem valor"}], contaSug:"", contas:[], leitura:L};
  if(L.situacao && L.situacao!=="aprovado") marca("revisao", "situacao", L.situacao==="pendente" ? "Pagamento agendado ou pendente" : "Pagamento recusado ou cancelado");
  // valor: própria parte, ou soma das partes que dividem este comprovante (Pix agrupado). Parte que sobra depois de explicar o valor = possível duplicidade.
  var meu = adm.valorCent, g = (grupo||[]).map(function(x){ return x.valorCent; }), pos = (grupo||[]).findIndex(function(x){ return x.id===adm.id; });
  if(g.length>1){ var soma = g.reduce(function(a, b){ return a+b; }, 0), ix = subconjunto(g, L.valorCent);
    if(soma===L.valorCent) ach.push({k:"valor", t:"Comprovante cobre a soma das partes que o dividem"});
    else if(ix && pos>=0 && ix.indexOf(pos)>=0) ach.push({k:"valor", t:"Comprovante cobre esta parte (e outras que o dividem)"});
    else if(ix) marca("duplicidade", "dup", "Comprovante já cobre outras partes; esta repete o mesmo arquivo");
    else if(meu===L.valorCent) ach.push({k:"valor", t:"Valor confere"});
    else marca("valor_divergente", "valor", "Comprovante "+fmt(L.valorCent)+" x Admin "+fmt(meu)); }
  else if(meu!==L.valorCent) marca("valor_divergente", "valor", "Comprovante "+fmt(L.valorCent)+" x Admin "+fmt(meu));
  // parcelas: maquininha de crédito precisa bater (a conta de crédito é a mesma, mas o recebimento muda)
  // Parcelamento é conferência à parte do dinheiro (Marcus, 05/12/2026). Admin sem parcela informada (0) não conta como 1x. Admin em 1x pode ser o padrão do sistema: o achado avisa.
  if(L.modalidade==="credito" && adm.parcelas && L.parcelas && adm.parcelas!==L.parcelas) marca("parcelas_divergente", "parcelas", "Parcelas: comprovante "+L.parcelas+"x, Admin "+adm.parcelas+"x"+(adm.parcelas===1 ? " (1x pode ser o padrão do sistema, não informado)" : ""));
  // conta (CNPJ sozinho nunca decide: banco/adquirente e modalidade entram; sobrando mais de uma, fica ambígua)
  var cp = contasPossiveis(L), vazia = !String(adm.descricao||"").trim(), ca = contasDoAdmin(adm.forma, adm.descricao), sug = cp.lista.length===1 ? cp.lista[0] : null;
  var nomeCom = function(){ var a = tokens(adm.descricao); return tokens(L.nomeDest).some(function(x){ return a.indexOf(x)>=0; }); };
  var descU = semAcento(adm.descricao), marcoPes = /MARCO/.test(descU) && /ITAU/.test(descU);
  if(L.adquirente==="GETNET"){ var estab = ESTAB_GETNET[L.docDest.slice(0, 8)];
    if(estab && /GETNET/.test(descU)){ canal = "pontual"; if(ESTAB_GETNET_VALIDADO) ach.push({k:"conta", t:"Maquininha Getnet: "+estab+"; abate o que se deve à Pontual (não é conta da Sorelly)"}); else marca("revisao", "conta", "Getnet: estabelecimento "+estab+" ainda NÃO validado como o da Pontual; valor e parcelas conferem"); }
    else if(estab) marca("revisao", "conta", "Comprovante Getnet de "+estab+", mas o Admin não aponta a Getnet/Pontual");
    else marca("revisao", "conta", "Getnet com estabelecimento fora da lista da Pontual"+(L.nomeDest ? ": "+L.nomeDest : "")); }
  else if(!vazia && /PONTUAL|NISIS/.test(descU) && (BENEF_FORNECEDOR[L.docDest.slice(0, 8)] || (L.docDest.length!==14 && L.docDest.length!==11 && BENEF_FORNECEDOR["67142988"].nomeRe.test(semAcento(L.nomeDest))))){
    if(L.docDest.length===14){ canal = "pontual"; ach.push({k:"conta", t:"Beneficiário "+BENEF_FORNECEDOR[L.docDest.slice(0, 8)].nome+" (CNPJ confere): conta do fornecedor "+BENEF_FORNECEDOR[L.docDest.slice(0, 8)].forn+", aprovada pela direção"}); }
    else marca("revisao", "conta", "Nome Nisis Joias (fornecedor Pontual) sem CNPJ legível no comprovante: confirmar pelo documento"); }
  else if(!vazia && cp.externo && (benefPessoa(L, adm.descricao))){ var bp = benefPessoa(L, adm.descricao); canal = "pessoa"; ach.push({k:"conta", t:"Beneficiário "+bp.nome+" reconhecido (cadastro de beneficiários, direção 06/12/2026): "+bp.destino}); }
  else if(cp.externo){ if(vazia) marca("revisao", "conta", "Beneficiário "+(cp.externo==="pf" ? "é pessoa física" : "é outro CNPJ")+" e o Admin está sem conta");
    else if(ca && ca.length) marca("conta_divergente", "conta", "Admin aponta conta da empresa; comprovante vai para "+(cp.externo==="pf" ? "pessoa física" : "outro CNPJ"));
    else if(cp.externo==="cnpj" && nomeCom()) marca("revisao", "conta", "Beneficiário externo com o mesmo nome do Admin: a conta do fornecedor não foi identificada com segurança");
    else if(marcoPes && cp.externo==="pf") marca("revisao", "conta", cp.titular==="marco" ? "Titular Marco Antonio de Oliveira no Itaú confere com o Admin. O comprovante não distingue Itaú Marco PJ de Itaú Marco PF (nem da Itaú 59): confirmar pelo Admin" : "Admin em conta pessoal do Marco (PJ ou PF): só o titular não diz qual das duas recebeu");
    else if(cp.externo==="banco" && nomeCom()) marca("revisao", "conta", "Beneficiário em outro banco ("+cp.bancoExterno+"; não é conta da Sorelly): o nome confere, mas a conta do fornecedor não foi identificada com segurança");
    else marca(cp.externo==="pf" ? "conta_divergente" : "revisao", "conta", (cp.externo==="banco" ? "Beneficiário em outro banco ("+cp.bancoExterno+"; não é conta da Sorelly)" : "Beneficiário externo")+": nome não bate com a conta do Admin"); }
  else if(cp.semCadastro){ if(vazia) marca("revisao", "conta", "Conta identificada, não cadastrada: "+cp.semCadastro); else marca("revisao", "conta", "Comprovante de "+cp.semCadastro+": sem conta cadastrada para comparar"); }
  else if(!cp.lista.length) marca("revisao", "conta", "Nenhuma conta da empresa combina com o comprovante");
  else if(vazia){ if(sug) marca("conta_sugerida", "conta", "Conta sugerida: "+sug.nome); else marca("revisao", "conta", "Conta ambígua: "+cp.lista.slice(0, 3).map(function(c){ return c.nome; }).join(" ou ")+(cp.lista.length>3 ? "…" : "")); }
  else if(!ca || !ca.length) marca("conta_divergente", "conta", marcoPes ? "Admin: Itaú Marco (conta de pessoa física, não é a Itaú 59); comprovante é de "+(sug ? sug.nome : "conta da empresa")+". Contas distintas, não unificar" : "A conta do Admin não está no cadastro de contas da empresa; comprovante é de "+(sug ? sug.nome : "conta da empresa"));
  else if(!cp.lista.some(function(c){ return ca.indexOf(c.n)>=0; }) && /^(credito|debito)$/.test(L.modalidade||"") && L.modalidade===(adm.forma==="link" ? "credito" : adm.forma) && ca.every(function(n){ return PORN[n] && /^(credito|debito|link)$/.test(PORN[n].tipo); }) && cp.lista.length && cp.lista.every(function(c){ return ca.some(function(n){ return PORN[n].raiz===c.raiz; }); })) ach.push({k:"conta", t:"Crédito do mesmo CNPJ: link e maquininha diferem só na nomenclatura (decisão do Marcus, 05/12/2026)"});
  else if(!cp.lista.some(function(c){ return ca.indexOf(c.n)>=0; })) marca("conta_divergente", "conta", "Admin "+ca.map(function(n){ return PORN[n].nome; }).slice(0, 2).join(" ou ")+" x comprovante "+(sug ? sug.nome : cp.lista.slice(0, 2).map(function(c){ return c.nome; }).join(" ou ")));
  else if(cp.lista.length>1) marca("revisao", "conta", "Conta de link não identificável pelo comprovante: o Admin está entre as "+cp.lista.length+" possíveis ("+cp.lista.slice(0, 3).map(function(c){ return c.nome; }).join(", ")+")");
  // duplicidade global: mesmo txid em outro pagamento
  if(L.txid && vistos && vistos[L.txid] && [].concat(vistos[L.txid]).some(function(x){ return x!==adm.arq; })) marca("duplicidade", "txid", "Mesmo identificador de transação em outro comprovante");
  return {estado: estado, canal: canal, achados: ach, contaSug: sug ? sug.n : "", contas: cp.lista.map(function(c){ return c.n; }), leitura: L};
}

var nomeDaConta = function(n){ return PORN[n] ? PORN[n].nome : n; };
function fmt(c){ return "R$ "+(c/100).toFixed(2).replace(".", ","); }
var ROTULO = {compativel:"Compatível", conta_sugerida:"Conta sugerida", conta_divergente:"Conta divergente", valor_divergente:"Valor divergente", parcelas_divergente:"Parcelamento divergente", duplicidade:"Possível duplicidade", revisao:"Revisão necessária"};

var ORDEM_ESTADO = ["duplicidade", "valor_divergente", "conta_divergente", "parcelas_divergente", "revisao", "conta_sugerida", "compativel"];   // do pior para o melhor
export { ORDEM_ESTADO, nomeDaConta, CONTAS, ROTULO, cent, normalizar, contasPossiveis, contasDoAdmin, conferir, subconjunto, bancoDe };

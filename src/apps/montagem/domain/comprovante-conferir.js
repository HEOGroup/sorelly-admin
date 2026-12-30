// Sorelly Admin · montagem — domain/comprovante-conferir.js
// Motor de conferência de comprovantes (Marcus, 05/12/2026). A IA só LÊ o comprovante; este código compara, em centavos, com o que o Admin tem.
// Só recomenda: nunca confirma pagamento, nunca troca conta nem valor. Conferir comprovante ≠ confirmar ≠ conciliar na DevMaster (são três coisas separadas).
// Entrada da leitura (o que a IA devolve): {legivel, valor, data, modalidade, parcelas, banco_origem, beneficiario:{nome,doc,banco,agencia,conta,chave,chave_tipo}, adquirente, txid, situacao}
// agencia, conta, chave e chave_tipo (20/12/2026, rodada 3) só existem nas leituras novas: leitura antiga sem esses campos confere como sempre conferiu.
import { numerarioDaConta } from "@/apps/montagem/domain/conciliar-devmaster";
import { bancoChave, chavePadrao, contaLidaConfere, destinoDaDescricao, destinoEhDoDono, listaBeneficiarios, mesmaContaProvada, palavras, reconhecerBeneficiario } from "@/apps/montagem/domain/beneficiarios-pix";

var cent = function(v){ if(v===null || v===undefined || v==="") return null; if(typeof v==="string") v = v.replace(/[^0-9,.-]/g, "").replace(/\.(?=\d{3}(\D|$))/g, "").replace(",", "."); var n = Math.round(Number(v)*100); return isFinite(n) ? n : null; };
var semAcento = function(t){ return String(t||"").toUpperCase().normalize("NFD").replace(/[̀-ͯ]/g, ""); };
var digitos = function(t){ return String(t||"").replace(/\D/g, ""); };
function cnpjInteiroValido(d){ if(d.length!==14 || /^(\d)\1+$/.test(d)) return false; var c = function(n){ var p = n-7, s = 0; for(var i = 0; i<n; i++){ s += Number(d[i])*p--; if(p<2) p = 9; } var r = s%11; return r<2 ? 0 : 11-r; }; return c(12)===Number(d[12]) && c(13)===Number(d[13]); }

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
// Não é conta da Sorelly. Vale só se o estabelecimento beneficiário (CNPJ) for um destes. 57.771.337 = maquininha da Pontual, CONFIRMADO pelo Marcus em 29/12/2026.
// O mesmo CNPJ é o Pix da Mega Sul no cadastro de chaves: Pix segue a chave (Mega Sul); só o cartão Getnet abate a Pontual.
var ESTAB_GETNET = {"57771337":"Full Acessórios da Moda (Getnet · Pontual)"}, ESTAB_GETNET_VALIDADO = true;
// BENEFICIÁRIOS (20/12/2026): fornecedor, prestador e familiar não têm mais lista fixa aqui. Quem recebe em nome de quem está no cadastro único de beneficiários Pix
// (domain/beneficiarios-pix.js: cp.benef + LEGADO com os aprovados pela direção em 05 e 06/12/2026). O motor só pergunta ao cadastro; a regra de decisão está no cabeçalho daquele arquivo.
// CONTAS DE VÍNCULO EXATO (20/12/2026, rodada 3): numerários que existem no catálogo oficial (tabela dmacd da DevMaster) e no cadastro de maquininhas, mas que o motor não conhecia.
// Só entram quando o comprovante traz o CNPJ da empresa (inteiro ou mascarado) E nomeia o banco ou a adquirente. Cooperativa sem nome, CNPJ sozinho e nome sozinho nunca chegam aqui:
// por isso nenhuma conta da lista de cima fica ambígua por causa destas. Ficam fora de CONTAS de propósito (a identidade oficial da conta, domain/conta-oficial.js, não muda).
// Bradesco 59: a adquirente da maquininha é a Cielo (decisão de 19/10/2026: "Bradesco Cielo Serenity 59" é a maquininha do Bradesco, não é a Cielo da Pontual).
var CONTAS_EXATAS = [
  {n:"PI3", nome:"Itaú Empresas 34", raiz:"34753252", banco:"ITAU", tipo:"pix"},
  {n:"PU3", nome:"Unicred 34", raiz:"34753252", banco:"UNICRED", tipo:"pix"},
  {n:"PCX", nome:"Caixa 34", raiz:"34753252", banco:"CAIXA", tipo:"pix"},
  {n:"PBA", nome:"Bradesco 34", raiz:"34753252", banco:"BRADESCO", tipo:"pix"},
  {n:"PU4", nome:"Unicred 46", raiz:"46873285", banco:"UNICRED", tipo:"pix"},
  {n:"PSC", nome:"Safra 46", raiz:"46873285", banco:"SAFRA", tipo:"pix"},
  {n:"PXE", nome:"Itaú Empresas 46", raiz:"46873285", banco:"ITAU", tipo:"pix"},
  {n:"PSM", nome:"Stone 46", raiz:"46873285", banco:"STONE", tipo:"pix"},
  {n:"PC4", nome:"Caixa 46", raiz:"46873285", banco:"CAIXA", tipo:"pix"},
  {n:"PBC", nome:"Bradesco 46", raiz:"46873285", banco:"BRADESCO", tipo:"pix"},
  {n:"SPS", nome:"Safra 59", raiz:"59146403", banco:"SAFRA", tipo:"pix"},
  {n:"PCS", nome:"Caixa 59", raiz:"59146403", banco:"CAIXA", tipo:"pix"},
  {n:"PSB", nome:"Bradesco 59", raiz:"59146403", banco:"BRADESCO", tipo:"pix"},
  {n:"CBS", nome:"Maquininha Bradesco 59 crédito", raiz:"59146403", banco:"BRADESCO", tipo:"credito"},
  {n:"CDB", nome:"Maquininha Bradesco 59 débito", raiz:"59146403", banco:"BRADESCO", tipo:"debito"},
  {n:"CSA", nome:"Maquininha Sicredi 67 crédito", raiz:"67702461", banco:"SICREDI", tipo:"credito"},
  {n:"DAS", nome:"Maquininha Sicredi 67 débito", raiz:"67702461", banco:"SICREDI", tipo:"debito"}].map(function(c){ c.exato = true; return c; });
var TODAS = CONTAS.concat(CONTAS_EXATAS), PORN = {}; TODAS.forEach(function(c){ PORN[c.n] = c; });

// "InfinitePay", "SafraPay", "Sicredi", "Itaú"... -> banco/adquirente padronizado (null se não reconhece)
function bancoDe(t){ var s = semAcento(t); if(!s) return null;
  if(/UNICRED/.test(s)) return "UNICRED";   // cooperativa com nome próprio ("CC Unicred ..."): não é a Sicredi (20/12/2026)
  if(/COOPERATIVA|COOP.? DE CRED|(^|\s)C\.?C\.?\s+(DE\s+)?(CRED\S*\s+)?POUP|CRED\S*\s+POUP\S*\s+(E\s+)?INV/.test(s) && !/SICREDI|SICOOB/.test(s)) return "COOP";   // nome legal truncado das cooperativas (Sicredi é uma; "CC Poup Inv ..." é o mesmo nome abreviado): o banco não decide, o CNPJ e a modalidade decidem (05/12/2026)
  if(/SITEF|FISERV/.test(s)) return "SITEF"; if(/SAFRA/.test(s)) return "SAFRA"; if(/SICREDI|SICOOB/.test(s)) return "SICREDI"; if(/ITAU|LARANJINHA/.test(s)) return "ITAU";
  if(/CIELO/.test(s)) return "CIELO"; if(/BRADESCO/.test(s)) return "BRADESCO"; if(/GETNET/.test(s)) return "GETNET"; if(/(^|\s)STONE(\s|$)/.test(s)) return "STONE"; if(/CAIXA ECON|(^|\s)CEF(\s|$)|^CAIXA(\s|$)/.test(s)) return "CAIXA";   // 20/12/2026: "Banco Bradesco S.A." e "Bradesco" são o mesmo banco
  return s.trim().split(/\s+/)[0]; }   // qualquer outro (Nubank, InfinitePay...) fica com o próprio nome: sem conta cadastrada
// Adquirentes e bancos que RECEBEM pela empresa ou pela Pontual. Em um Pix, "adquirente" fora desta lista é o aplicativo de quem PAGOU (InfinitePay, PicPay...): não é conta de destino.
var RECEBE = /^(SAFRA|SICREDI|ITAU|SITEF|GETNET|CIELO|BRADESCO|STONE|CAIXA|UNICRED|COOP)$/;

// Documento com posições conhecidas (ex.: "34.***.***/0001-0*"): 14 posições, "*" onde o dígito não aparece. null se não dá para saber a posição. (05/12/2026)
function mascaraDoc(t){ var x = String(t||"").replace(/[^0-9*xX•]/g, ""); if(x.length!==14 || (x.indexOf("*")<0 && !/[xX•]/.test(x))) return null; return x.replace(/[^0-9]/g, "*"); }
// Documento mascarado no desenho de CPF (ex.: "***.123.456-**"): 11 posições. NÃO prova pessoa física (o Sicredi mascara o CNPJ da empresa assim): só serve para comparar com o CPF de um beneficiário do cadastro. (20/12/2026)
function mascaraCpf(t){ var x = String(t||"").replace(/[^0-9*xX•]/g, ""); if(x.length!==11 || (x.indexOf("*")<0 && !/[xX•]/.test(x))) return null; return x.replace(/[^0-9]/g, "*"); }
// Normaliza o JSON da IA: valor em centavos, doc só dígitos, modalidade padronizada. Nunca inventa campo.
function normalizar(raw){ var r = raw || {}, b = r.beneficiario || {};
  var mod = semAcento(r.modalidade); mod = /PIX/.test(mod) ? "pix" : /CRED/.test(mod) ? "credito" : /DEB/.test(mod) ? "debito" : /BOLETO/.test(mod) ? "boleto" : /TED|DOC|TRANSF/.test(mod) ? "ted" : /LINK/.test(mod) ? "link" : "";
  var sit = semAcento(r.situacao); sit = /APROV|CONCLU|REALIZ|EFETIV|PAGO|SUCESSO|AUTORIZ/.test(sit) ? "aprovado" : /AGEND|PENDEN|PROCESS|AGUARD/.test(sit) ? "pendente" : /RECUS|NEGAD|FALH|CANCEL|ESTORN|DEVOLV/.test(sit) ? "recusado" : "";
  var adq = bancoDe(r.adquirente), bd = bancoDe(b.banco), appPagador = "";
  if(adq && mod==="pix" && bd && !RECEBE.test(adq)){ appPagador = adq; adq = null; }   // 20/12/2026: Pix com o banco de quem recebe legível e "adquirente" que não recebe pela empresa = aplicativo do pagador; não entra na conta de destino
  return {legivel: r.legivel!==false && cent(r.valor)!==null, valorCent: cent(r.valor), data: String(r.data||"").slice(0, 10), modalidade: mod, parcelas: Math.max(1, parseInt(r.parcelas, 10) || 1),
    docDest: digitos(b.doc), docMasc: mascaraDoc(b.doc), cpfMasc: mascaraCpf(b.doc), nomeDest: String(b.nome||"").trim(), bancoDest: bd, bancoDestBruto: String(b.banco||"").trim(), adquirente: adq, appPagador: appPagador, bancoOrigem: bancoDe(r.banco_origem), txid: String(r.txid||"").replace(/\s/g, ""), situacao: sit,
    chaveDest: String(b.chave||"").trim(), chaveTipoDest: String(b.chave_tipo||"").trim(), agenciaDest: digitos(b.agencia), contaDest: String(b.conta||"").replace(/[^0-9xX]/g, "")}; }   // chave Pix de destino, agência e conta: só quando a leitura traz (leituras antigas não têm)

// RELEITURA DA CHAVE (20/12/2026, rodada 3): junta na leitura guardada SÓ a chave Pix de destino, o tipo, a agência e a conta de quem recebeu. Valor, data, nome, documento, banco e situação ficam como estavam:
// reler a chave nunca muda o que já conferia por outro motivo. Campo que a leitura antiga já tinha não é trocado. Função pura (quem chama a IA e grava é src/server/comprovante-leitura.js).
function juntarChaveNaLeitura(antiga, nova){ var a = antiga || {}, bn = (nova && nova.beneficiario) || {}, ba = a.beneficiario || {}, b = Object.assign({}, ba), campos = [];
  ["chave", "chave_tipo", "agencia", "conta"].forEach(function(k){ var v = bn[k], tem = ba[k]!==undefined && ba[k]!==null && String(ba[k]).trim()!==""; if(!tem && v!==undefined && v!==null && String(v).trim()!==""){ b[k] = String(v).trim(); campos.push(k); } });
  return Object.assign({}, a, {beneficiario:b, releitura:{campo:"chave", campos:campos}}); }

// Contas que o comprovante admite. {lista, motivo, externo, semCadastro}. lista.length===1 = conta sugerida; >1 = ambígua; 0 = nenhuma.
// Destino fora da empresa (CNPJ de outro, ou CPF de pessoa física) = externo. Banco/adquirente sem conta cadastrada (Cielo, InfinitePay...) = semCadastro.
// O titular tem DUAS contas no mesmo banco (Itaú Marco PJ e Itaú Marco PF), com o mesmo nome e o mesmo documento. Nome abreviado no comprovante ("Marco A. D. O.", "Marco A Oliveira") é o mesmo titular quando o banco é o Itaú:
// reconhecer o titular só BLOQUEIA a escolha pelo nome (vai para revisão); quem escolhe a conta é a chave Pix de destino, comparada com o cadastro de Chaves Pix. (20/12/2026, rodada 3)
var TITULAR_MARCO = /MARCO\s+ANTONIO\s+(DE\s+)?OLIVEIRA/, TITULAR_MARCO_ABREV = /^MARCO\s+A(NTONIO|\.)?\s+((DE|D\.?)\s+)?O(LIVEIRA|\.)?$/;
function ehTitularMarco(L){ var n = semAcento(L.nomeDest).replace(/\s+/g, " ").trim(); return TITULAR_MARCO.test(n) || (L.bancoDest==="ITAU" && TITULAR_MARCO_ABREV.test(n)); }
var TIPO_CHAVE = {telefone:"telefone", cpf:"CPF", cnpj:"CNPJ", email:"e-mail", aleatoria:"aleatória"};
function contasPossiveis(L){
  var lista = TODAS.slice(), motivo = [], d = L.docDest;
  // 29/12/2026: a leitura da maquininha às vezes perde o PRIMEIRO dígito do CNPJ (13 dígitos). Só recompõe quando sobra UM CNPJ válido (dígitos verificadores) de uma das empresas; fora isso, segue como estava.
  if(d.length===13 && L.adquirente){ var rec = []; TODAS.forEach(function(c){ var x = c.raiz[0]+d; if(x.slice(0, 8)===c.raiz && cnpjInteiroValido(x) && rec.indexOf(x)<0) rec.push(x); }); if(rec.length===1) d = rec[0]; }
  if(d.length===11) return {lista:[], motivo:["CPF"], externo:"pf"};
  if(d.length!==14 && ehTitularMarco(L)) return {lista:[], motivo:["titular"], externo:"pf", titular:"marco"};   // conta pessoal do Marco (documento mascarado): nunca é a Itaú 59 da empresa
  if(d.length===14){ var raiz = d.slice(0, 8); lista = lista.filter(function(c){ return c.raiz===raiz; }); motivo.push("CNPJ"); if(!lista.length) return {lista:[], motivo:["CNPJ de fora"], externo:"cnpj"}; }
  if(L.docMasc && d.length>=4 && d.length<14 && !L.adquirente){ var vis = L.docMasc; lista = lista.filter(function(c){ var cn = c.raiz+"0001"; for(var i=0; i<12; i++){ if(vis[i]!=="*" && vis[i]!==cn[i]) return false; } return true; }); motivo.push("CNPJ parcial"); if(!lista.length) return {lista:[], motivo:["CNPJ de fora"], externo:"cnpj"}; }   // 05/12/2026: dígitos visíveis nas posições certas (raiz + filial 0001; os 2 dígitos finais não entram) escolhem a empresa; o banco e a modalidade escolhem a conta
  else if(d.length===6 && L.bancoDest==="COOP" && !L.adquirente){ lista = lista.filter(function(c){ return c.banco==="SICREDI" && c.raiz.slice(3)+"0"===d; }); motivo.push("CNPJ parcial"); if(!lista.length) return {lista:[], motivo:["CNPJ de fora"], externo:"cnpj"}; }   // 05/12/2026: Sicredi mascara o CNPJ (só os dígitos 4 a 9, ex.: 732850 = 46.873.285); a cooperativa sem nome de banco vale pelo CNPJ parcial + modalidade
  var bq = L.adquirente || L.bancoDest;   // maquininha: a adquirente manda; Pix: o banco de quem recebe
  // cooperativa sem nome de banco: vale o CNPJ + a modalidade (05/12/2026: Sicredi 46 e Axis 67 lidos como "Cooperativa de Crédito").
  // 29/12/2026: cooperativa nunca é o Safra nem o Itaú. No CNPJ 34, "Coop de Cred ... Campos Gerais" é o Sicredi; o Safra sai da disputa.
  if(bq==="COOP" && !L.adquirente && (d.length===14 || d.length===6)){ bq = ""; var coop = lista.filter(function(c){ return c.banco==="SICREDI" || c.banco==="UNICRED"; }); if(coop.length){ lista = coop; motivo.push("cooperativa"); } }
  var comCnpj = motivo.indexOf("CNPJ")>=0 || motivo.indexOf("CNPJ parcial")>=0, bqConta = bq==="CIELO" && comCnpj ? "BRADESCO" : bq;   // Cielo com o CNPJ da empresa = maquininha do Bradesco (a Cielo é só a adquirente)
  lista = lista.filter(function(c){ return !c.exato || (comCnpj && !!bqConta && c.banco===bqConta); });   // vínculo exato: só com CNPJ da empresa + banco ou adquirente nomeado
  if(bq){ if(bq==="SITEF") lista = lista.filter(function(c){ return c.tipo==="link"; }); else if(/^(SAFRA|SICREDI|ITAU)$/.test(bqConta) || lista.some(function(c){ return c.exato; })) lista = lista.filter(function(c){ return c.banco===bqConta; }); else if(L.adquirente) return {lista:[], motivo:[bq], semCadastro:bq}; else return {lista:[], motivo:[bq], externo:"banco", bancoExterno:bq}; motivo.push("banco"); }
  if(L.modalidade){ var t = L.modalidade; if(bq!=="SITEF") lista = lista.filter(function(c){ return c.tipo===t || (t==="credito" && c.tipo==="link" && false); }); motivo.push("modalidade"); }
  return {lista: lista, motivo: motivo};
}
// Conta do Admin: numerário oficial; se o texto for solto ("Sicredi 59 Mayara"), banco + número do CNPJ no texto. null = não dá para dizer.
var RAIZ = {"34":"34753252", "46":"46873285", "59":"59146403", "67":"67702461"}, PALAVRA = {SORELLY:"34", MAYZ:"46", SHOPPING:"46", SERENITY:"59", AXIS:"67"};
// Cadastro oficial de maquininhas (lp.meios) e regra de lib/nome-conta.js (nomeMaquininha): a Itaú Empresa, a Safra e a Bradesco da empresa são do CNPJ 59. O Admin grava "Banco · representante", sem o número.
var MAQ_SEM_NUMERO = /^(ITAU EMPRESA|SAFRA|BRADESCO)\s*·\s*\S/;
function contasDoAdmin(forma, desc){
  var n = numerarioDaConta(forma, desc); if(n) return [n];
  var s = semAcento(desc); if(!s.trim()) return [];
  var bq = /UNICRED/.test(s) ? "UNICRED" : /SAFRA/.test(s) ? "SAFRA" : /SICREDI/.test(s) ? "SICREDI" : /ITAU/.test(s) ? "ITAU" : /BRADESCO/.test(s) ? "BRADESCO" : /(^|[^A-Z])STONE([^A-Z]|$)/.test(s) ? "STONE" : /(^|[^A-Z])CAIXA([^A-Z]|$)/.test(s) ? "CAIXA" : null, m = /(?:^|\D)(34|46|59|67)(?:\D|$)/.exec(s), num = m ? m[1] : null;
  if(!num) Object.keys(PALAVRA).forEach(function(w){ if(!num && s.indexOf(w)>=0) num = PALAVRA[w]; });
  if(!num && /^(credito|debito)$/.test(forma||"") && MAQ_SEM_NUMERO.test(s.trim())) num = "59";   // maquininha da empresa escrita só com o banco e a representante ("Banco · Fulana")
  if(!num) return null;
  return TODAS.filter(function(c){ return (!c.exato || !!bq) && (!bq || c.banco===bq) && c.raiz===RAIZ[num] && (!forma || forma==="pix" ? c.tipo==="pix" : forma==="credito" ? c.tipo==="credito" || c.tipo==="link" : forma==="debito" ? c.tipo==="debito" : true); }).map(function(c){ return c.n; });
}

// Soma de subconjunto (até 8 partes): acha quais partes do mesmo comprovante explicam o valor lido
function subconjunto(valores, alvo){ var n = valores.length; if(n>8) return null; for(var m = 1; m<(1<<n); m++){ var s = 0, ix = []; for(var i = 0; i<n; i++) if(m & (1<<i)){ s += valores[i]; ix.push(i); } if(s===alvo) return ix; } return null; }

// ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------
// QUEM RECEBEU (rodada DIR-20261220): UMA função de domínio diz quem é o beneficiário de um comprovante. A tela do Direcionar, o robô, a correção de valor, o lote e o cadastro
// chegam nela por conferir() ou por quemRecebeu(): ninguém monta segunda lista nem repete a regra na tela.
//   o = opcoesConferir(cp) ({benef, destinos}); L = leitura normalizada; cp = contasPossiveis(L); a = {descricao, destinoId, fornId, data}.
// REFERÊNCIA ESTÁVEL: o destino do pagamento é o identificador guardado na parte (destinoId, do cadastro cp.destinos). O texto só decide quando a parte não tem identificador (pagamento antigo).
//   Identificador e texto apontando coisas DIFERENTES (outro destino, ou conta da empresa) = conflito: nunca confere sozinho (alguém trocou a conta à mão e o identificador ficou para trás).
//   Destino renomeado no cadastro continua reconhecido: o identificador não muda quando o nome muda.
// VIGÊNCIA: sempre na data da operação (a do comprovante; sem ela, a do pagamento), nunca na data de hoje. Trocar a conta principal hoje não desfaz o reconhecimento de ontem.
// MESMO TITULAR, DUAS CONTAS NO MESMO BANCO (PF × PJ): o nome, o banco e o documento (inteiro ou mascarado) servem às duas. Só a chave Pix de destino, ou a agência e a conta, dizem qual recebeu.
//   Sem esse dado o resultado é revisão e diz o que falta (falta:[...]). O que o Admin escreveu NÃO escolhe entre duas contas diferentes; a frequência de uso também não.
//   Mesma conta em dois destinos (a mesma chave ligada a um destino da empresa e a um da família): não há dúvida sobre a conta; vale o destino que o Admin aponta.
function destinoDoAdmin(o, adm, vazia, ca){
  var txt = vazia ? null : destinoDaDescricao(o.destinos, adm.descricao), porId = adm.destinoId ? (o.destinos || []).filter(function(d){ return d && d.id===adm.destinoId; })[0] || null : null;
  var conflito = !!porId && ((!!txt && txt.id!==porId.id) || (!txt && !!(ca && ca.length) && porId.tipo!=="CNPJ" && !porId.cnpjId)) ? {guardado:porId, escrito:txt} : null;
  return {dz:conflito ? txt : porId || txt, porId:porId, txt:txt, conflito:conflito}; }
function reconhecerNoCadastro(o, L, cp, a){
  var vazia = !String(a.descricao||"").trim(), sug = cp.lista.length===1 ? cp.lista[0] : null, data = L.data || a.data || "";
  var docEmpresa = cp.motivo.indexOf("CNPJ")>=0 || cp.motivo.indexOf("CNPJ parcial")>=0;   // o comprovante traz CNPJ (inteiro ou mascarado) de conta da empresa: quem decide é o cadastro de contas (CONTAS)
  var rb = L.adquirente || docEmpresa ? null : reconhecerBeneficiario(o.benef || listaBeneficiarios(null), L, {data:data});
  if(rb && CONTAS.some(function(c){ return c.raiz===digitos(rb.benef.doc).slice(0, 8); })) rb = null;   // vínculo com CNPJ da própria empresa não passa por aqui
  // Titular de Itaú Marco PJ x PF, ou Admin sem conta com UMA conta da empresa sugerida: o titular da chave oficial não decide; segue a regra própria das contas da empresa. (20/12/2026)
  // A CHAVE PIX decide (20/12/2026, rodada 3): quando a chave de destino do comprovante é a chave do cadastro (força "chave"), a conta está identificada e o titular não precisa decidir nada.
  if(rb && rb.forca!=="chave" && (cp.titular || (vazia && sug)) && String(rb.benef.origem || "").indexOf("Chaves Pix")===0) rb = null;
  if(!rb) return null;
  var daChave = function(b){ return String(b.origem || "").indexOf("Chaves Pix")===0; }, chaveDono = function(b){ var d = b.dono || {}; return d.ficha || (d.fornId!=null && d.fornId!=="" ? "f"+d.fornId : "") || d.destinoId || semAcento(d.nome); };
  var mesmoBanco = function(x, y){ var bx = bancoChave(x.banco), by = bancoChave(y.banco); return !!bx && bx===by; }, unicos = function(l){ return l.filter(function(x, i){ return l.indexOf(x)===i; }); };
  // RIVAIS = vínculos de OUTRO dono que também casam com o comprovante, no MESMO banco, e que o cadastro não prova serem a mesma conta. Vale para qualquer força abaixo da chave:
  // o documento (inteiro ou mascarado) é do TITULAR, não da conta, e serve às duas contas dele; o vínculo rival sem documento no cadastro não fica de fora por isso.
  var rivais = rb.forca==="chave" ? [] : (rb.rivais || []).filter(function(b){ return mesmoBanco(b, rb.benef) && !mesmaContaProvada(b, rb.benef); });
  var variosCadastros = rb.ambiguo && unicos([rb.benef].concat(rb.outros).filter(function(b){ return !daChave(b); }).map(chaveDono)).length>1;   // o MESMO beneficiário gravado no cadastro de dois donos: o cadastro tem de ser corrigido (revisão própria)
  if(rb.forca!=="chave" && (rivais.length || rb.ambiguo)){
    // 1) a agência e a conta lidas escolhem a conta (quando o cadastro guarda agência e conta)
    var pelaConta = unicos([rb.benef].concat(rb.outros, rivais)).filter(function(b){ return contaLidaConfere(b, L)===true; });
    if(pelaConta.length && pelaConta.every(function(b){ return chaveDono(b)===chaveDono(pelaConta[0]); })){ var r2 = reconhecerBeneficiario(pelaConta, L, {data:data}); if(r2){ r2.pelaConta = true; r2.rivais = []; return r2; } }
  }
  // 2) CONTAS DIFERENTES do mesmo titular no mesmo banco (PF × PJ): nada do que foi lido distingue, e o que o Admin escreveu não escolhe entre duas contas. A frequência de uso também não.
  if(rivais.length && !variosCadastros){ rb.mesmoTitular = [rb.benef].concat(rivais); return rb; }
  // O mesmo TITULAR DE CHAVE OFICIAL pode ter mais de um destino (a MESMA conta ligada a um destino da empresa e a outro da família, ou contas em bancos diferentes): vale o do destino que o Admin aponta.
  // Só fica ambíguo quando nenhum, ou mais de um, é o do Admin. Vínculo do cadastro em DOIS donos continua em revisão (o cadastro tem de ser corrigido); um vínculo do cadastro mais os titulares de chave da mesma pessoa não é conflito. (20/12/2026)
  if(rb.ambiguo && !variosCadastros){
    var cands = [rb.benef].concat(rb.outros), idDe = function(b){ return (b.dono || {}).destinoId || ""; };
    var porId = cands.filter(function(b){ var d = b.dono || {}; return (!!a.destinoId && d.destinoId===a.destinoId) || (a.fornId!=="" && a.fornId!=null && d.fornId!=null && d.fornId!=="" && String(d.fornId)===String(a.fornId)); });
    var doAdm = porId.length ? porId : cands.filter(function(b){ return destinoEhDoDono(b, a); });
    if(doAdm.length && doAdm.every(function(x){ return idDe(x)===idDe(doAdm[0]); })) rb = reconhecerBeneficiario(doAdm, L, {data:data}) || rb;   // refaz a leitura só com os do destino escolhido: força, banco e vigência são os DELE
  }
  return rb; }
// O que a leitura traz para identificar a conta de destino (true = tem). Serve para dizer QUAL identificador falta quando o comprovante não decide.
function identificadoresDe(L){ return {chave:!!L.chaveDest, agenciaConta:!!L.contaDest, documento:L.docDest.length===11 || L.docDest.length===14 ? "inteiro" : (L.docMasc || L.cpfMasc || L.docDest.length>=4) ? "mascarado" : "", banco:!!L.bancoDest, titular:!!L.nomeDest, pagador:!!(L.bancoOrigem || L.appPagador)}; }
/**
 * quemRecebeu(opc, leitura, ctx): a porta única para "quem é o beneficiário deste comprovante". ctx = {descricao, destinoId, fornId, data}; tudo opcional (sem ctx responde só pelo comprovante).
 * Devolve {estado, autorizado, benef, dono, forca, contaEmpresa, falta, identificadores, motivo}:
 *   estado "reconhecido" (autorizado:true: vínculo validado, vigente na data, força suficiente, banco confere, uma conta só) | "empresa" (conta da própria empresa; contaEmpresa = numerário quando é uma só)
 *        | "mesmo_titular" | "varios_donos" | "fora_da_vigencia" | "banco_diferente" | "fraco" (só o nome) | "desconhecido".
 * Nunca escolhe por frequência; sugestão da IA (vínculo não validado) nunca é reconhecida.
 */
function quemRecebeu(opc, raw, ctx){ var o = opc || {}, a = Object.assign({descricao:"", destinoId:"", fornId:"", data:""}, ctx || {}), L = raw && raw.docDest!==undefined && raw.nomeDest!==undefined ? raw : normalizar(raw), cp = contasPossiveis(L), ids = identificadoresDe(L);
  var docEmpresa = cp.motivo.indexOf("CNPJ")>=0 || cp.motivo.indexOf("CNPJ parcial")>=0, base = {benef:null, dono:null, forca:"", contaEmpresa:"", falta:[], identificadores:ids, autorizado:false, leitura:L};
  var da = destinoDoAdmin(o, a, !String(a.descricao||"").trim(), null), admB = {descricao:a.descricao, fornId:a.fornId!=null && a.fornId!=="" ? a.fornId : da.dz && da.dz.fornId!=null ? da.dz.fornId : "", destinoId:da.dz ? da.dz.id : a.destinoId || "", data:a.data};
  var rb = reconhecerNoCadastro(o, L, cp, admB);
  if(!rb) return Object.assign(base, L.adquirente || docEmpresa || (cp.lista.length && !cp.externo) ? {estado:"empresa", contaEmpresa:cp.lista.length===1 ? cp.lista[0].n : "", motivo:cp.lista.length===1 ? "Conta da empresa: "+cp.lista[0].nome : "Conta da empresa não identificada só pelo comprovante"} : {estado:"desconhecido", motivo:"Ninguém do cadastro de beneficiários recebe por este comprovante"});
  var b = rb.benef, res = Object.assign(base, {benef:{id:b.id, nome:b.nome, forca:rb.forca}, dono:b.dono || null, forca:rb.forca});
  if(rb.mesmoTitular){ res.estado = "mesmo_titular"; res.falta = L.chaveDest ? [] : faltaDaConta(L); res.motivo = "O titular tem mais de uma conta no mesmo banco"; res.titulares = rb.mesmoTitular.map(function(x){ return x.dono || null; }).filter(Boolean); return res; }
  if(rb.ambiguo){ res.estado = "varios_donos"; res.motivo = "Beneficiário ligado a mais de um cadastro"; return res; }
  if(!rb.vigente){ res.estado = "fora_da_vigencia"; res.motivo = "Vínculo fora da vigência na data do pagamento"; return res; }
  if(rb.bancoDiverge){ res.estado = "banco_diferente"; res.motivo = "Banco do comprovante diferente do banco do cadastro"; return res; }
  if(!rb.suficiente){ res.estado = "fraco"; res.falta = rb.forca==="nome" ? ["banco de quem recebeu", "documento de quem recebeu"] : ["documento inteiro de quem recebeu"]; res.motivo = "Reconhecido sem força suficiente"; return res; }
  res.estado = "reconhecido"; res.autorizado = true; res.motivo = "Beneficiário do cadastro"; return res; }
var faltaDaConta = function(L){ var f = []; if(!L.chaveDest) f.push("chave Pix de destino"); if(!L.contaDest) f.push("agência e conta de destino"); return f; };

// Compara UMA parte do Admin com a leitura. adm = {valorCent, forma, descricao, destinoId, data}. grupo = [{id, valorCent}] das partes que usam o MESMO arquivo (inclui a própria).
// opc = {benef, destinos} (beneficiarios-pix.opcoesConferir(cp)): a lista única de beneficiários Pix e os destinos do cadastro. Sem opc vale só o LEGADO (os aprovados pela direção).
// Resultado: {estado, rotulo, resolver, achados:[{k,t,r}], contaSug, contas, canal, benef, pendente, destinoSug, invalido, leitura}. destinoSug = {destinoId, fornId, nome, forca} quando o Admin está sem conta e a chave Pix do comprovante identifica o destino no cadastro (só informa: ninguém preenche sozinho).
// estado em: compativel | conta_sugerida | conta_divergente | valor_divergente | parcelas_divergente | duplicidade | beneficiario_nao_cadastrado | revisao
// benef = {id, nome, dono, forca} quando o cadastro reconheceu quem recebeu. pendente = {nome, doc, docMasc, banco, data, donoSugerido} quando o beneficiário não está no cadastro (a tela abre a vinculação com isso).
// Conta da empresa que o comprovante não fecha sozinho (link, ou Admin sem conta): qual identificador falta. Sem CNPJ de quem recebeu, falta o CNPJ; com o CNPJ e mais de uma conta, falta o código do estabelecimento ou o banco.
var faltaDaEmpresa = function(cp, docEmpresa, modalidade){ var raizes = cp.lista.map(function(c){ return c.raiz; }).filter(function(x, i, arr){ return arr.indexOf(x)===i; }); return !docEmpresa || raizes.length>1 ? ["CNPJ de quem recebeu"] : modalidade==="pix" ? ["banco ou chave Pix de quem recebeu"] : ["código do estabelecimento (ou o banco) de quem recebeu"]; };   // 29/12/2026 (Marcus): Pix não tem código de estabelecimento (isso é de link e maquininha); o Pix ambíguo pede o banco ou a chave Pix
function conferir(adm, raw, grupo, vistos, opc){
  var L = normalizar(raw), ach = [], estado = "compativel", o = opc || {};
  var pri = {duplicidade:7, valor_divergente:6, conta_divergente:5, parcelas_divergente:4, beneficiario_nao_cadastrado:3, revisao:2, conta_sugerida:1, compativel:0}, canal = "", benefRes = null, pendente = null, fora = false, falta = [];
  var marca = function(e, k, t, r){ ach.push(r ? {k:k, t:t, r:r} : {k:k, t:t}); if(pri[e]>pri[estado]) estado = e; };
  var fim = function(res){ res.falta = (res.falta || []).filter(function(x, i, arr){ return arr.indexOf(x)===i; }); res.identificadores = identificadoresDe(res.leitura || L); res.invalido = res.achados.some(function(x){ return x.k==="leitura" || x.k==="situacao"; }); res.rotulo = rotuloDe(res); res.resolver = comoResolver(res); return res; };
  if(!L.legivel) return fim({estado:"revisao", achados:[{k:"leitura", t:"Comprovante ilegível ou sem valor"}], contaSug:"", contas:[], leitura:L});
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
  var descU = semAcento(adm.descricao), marcoPes = /MARCO/.test(descU) && /ITAU|MARCO ANTONIO/.test(descU);
  // BENEFICIÁRIOS (20/12/2026; referência estável em 21/12/2026): quem recebeu, pelo cadastro único (reconhecerNoCadastro). O destino do Admin é o identificador guardado na parte (adm.destinoId); o texto vale quando a parte não tem identificador.
  var da = destinoDoAdmin(o, adm, vazia, ca), dz = da.dz, admB = {descricao:adm.descricao, fornId:adm.fornId!=null && adm.fornId!=="" ? adm.fornId : dz && dz.fornId!=null ? dz.fornId : "", destinoId:dz ? dz.id : adm.destinoId || "", data:adm.data || ""};
  if(da.conflito) marca("revisao", "ref", "Conta escrita no pagamento ("+(da.conflito.escrito ? da.conflito.escrito.nome : String(adm.descricao||"").trim())+") diferente do destino guardado ("+da.conflito.guardado.nome+")", "Escolha de novo a conta do pagamento: o texto e o destino guardado têm de ser o mesmo.");
  var docEmpresa = cp.motivo.indexOf("CNPJ")>=0 || cp.motivo.indexOf("CNPJ parcial")>=0;   // o comprovante traz CNPJ (inteiro ou mascarado) de conta da empresa: quem decide é o cadastro de contas (CONTAS)
  var rb = reconhecerNoCadastro(o, L, cp, admB);
  var kLida = L.chaveDest ? chavePadrao(L.chaveTipoDest, L.chaveDest) : null, chaveTxt = kLida ? "A chave Pix do comprovante"+(TIPO_CHAVE[kLida.tipo] ? " ("+TIPO_CHAVE[kLida.tipo]+")" : "")+" não está ligada a nenhuma conta no cadastro de Chaves Pix" : "O comprovante não traz a chave Pix de destino, o único dado que distingue Itaú Marco PJ de Itaú Marco PF";
  var chaveRes = kLida ? "Ligue a chave desta conta ao destino no cadastro de Chaves Pix." : "Confira a conta pelo extrato ou leia de novo o comprovante com a chave Pix.", destinoSug = null;
  var admTxt = ca && ca.length ? PORN[ca[0]].nome : String(adm.descricao||"").trim(), dataBr = function(d){ var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(d||"")); return m ? m[3]+"/"+m[2]+"/"+m[1] : ""; };
  var nomeEmpresa = /SORELLY|MAYZ|SEREN[EI]TY|AXIS/.test(semAcento(L.nomeDest)), nomePessoa = palavras(L.nomeDest).length>=2 && !nomeEmpresa;
  var naoCadastrado = function(){ fora = true; var dn = dz ? dz.nome : String(adm.descricao||"").trim();
    pendente = {nome:L.nomeDest, doc:L.docDest, docMasc:L.cpfMasc || L.docMasc || "", banco:L.bancoDestBruto, data:L.data, donoSugerido:{ficha:"", fornId:admB.fornId, destinoId:admB.destinoId, nome:dn}};
    marca("beneficiario_nao_cadastrado", "conta", "Beneficiário "+(L.nomeDest || "sem nome legível")+(L.bancoDestBruto ? " ("+L.bancoDestBruto+")" : "")+" não está no cadastro de beneficiários"+(dn ? " de "+dn : ""), "Se este beneficiário recebe por "+(dn || "este destino")+", vincule no cadastro. Se não recebe, corrija a conta do pagamento."); };
  var peloCadastro = function(){ var b = rb.benef, dn = (b.dono && b.dono.nome) || "cadastro", quem = "Beneficiário "+b.nome+" ("+dn+")", dono = !vazia && destinoEhDoDono(b, admB); fora = true;
    benefRes = {id:b.id, nome:b.nome, dono:dn, forca:rb.forca};
    if(rb.mesmoTitular){ var fl = L.chaveDest ? [] : faltaDaConta(L), nomesC = rb.mesmoTitular.map(function(x){ return (x.dono && x.dono.nome) || ""; }).filter(function(x, i, arr){ return x && arr.indexOf(x)===i; }); falta = falta.concat(fl);
      return marca("revisao", "conta", b.nome+" tem mais de uma conta em "+(L.bancoDestBruto || b.banco || "um mesmo banco")+" no cadastro ("+nomesC.join(", ")+"). "+(fl.length ? "O comprovante não traz "+fl.join(" nem ")+": só esse dado diz qual das contas recebeu" : "A chave Pix e a conta do comprovante não estão ligadas a nenhuma delas no cadastro")+(vazia ? "" : "; Admin aponta "+admTxt), fl.length ? "Confira a conta pelo extrato ou leia de novo o comprovante com a chave Pix." : "Ligue a chave desta conta ao destino no cadastro de Chaves Pix."); }
    if(vazia){ if(rb.forca==="chave" && !rb.ambiguo && rb.vigente && !rb.bancoDiverge && b.dono) destinoSug = {destinoId:b.dono.destinoId || "", fornId:b.dono.fornId!=null ? b.dono.fornId : "", nome:dn, forca:rb.forca};   // destino identificado pela chave: quem preenche é o Financeiro (o robô não escolhe destino fora das contas da empresa)
      return marca("revisao", "conta", "Comprovante é de "+b.nome+" ("+dn+")"+(rb.forca==="chave" ? ", pela chave Pix" : "")+"; o Admin está sem conta", "Escolha a conta do pagamento."); }
    if(rb.ambiguo) return marca("revisao", "conta", "Beneficiário "+b.nome+" está ligado a mais de um cadastro ("+[dn].concat(rb.outros.map(function(x){ return (x.dono && x.dono.nome) || ""; })).filter(Boolean).join(", ")+"): confirmar de quem é este pagamento", "Confirme de quem é o pagamento e ajuste o cadastro de beneficiários.");
    if(!dono){ if(rb.suficiente) return marca("conta_divergente", "conta", "Comprovante é de "+b.nome+" ("+dn+"); Admin aponta "+admTxt, "Confira para quem o dinheiro foi. Corrija a conta do pagamento ou, se o beneficiário também recebe por este destino, vincule no cadastro.");
      return marca("revisao", "conta", "Nome igual ao do beneficiário "+b.nome+" ("+dn+"), sem banco nem documento para confirmar; Admin aponta "+admTxt, "Confira o comprovante e a conta do pagamento."); }
    if(!rb.vigente) return marca("revisao", "conta", quem+" fora da vigência em "+(dataBr(L.data || adm.data) || "data do pagamento")+(b.de || b.ate ? ": vale "+(b.de ? "de "+dataBr(b.de) : "")+(b.de && b.ate ? " " : "")+(b.ate ? "até "+dataBr(b.ate) : "") : ""), "Confira a vigência do beneficiário no cadastro ou reative a conta anterior.");
    if(rb.bancoDiverge) return marca("revisao", "conta", quem+": banco do comprovante ("+(L.bancoDestBruto || L.bancoDest)+") diferente do banco do cadastro"+(b.banco ? " ("+b.banco+")" : ""), "Cadastre a conta nova do beneficiário ou confira o comprovante.");
    if(!rb.suficiente){ falta = falta.concat(rb.forca==="nome" ? ["banco de quem recebeu", "documento de quem recebeu"] : ["documento inteiro de quem recebeu"]); }
    if(!rb.suficiente) return marca("revisao", "conta", rb.forca==="nome" ? quem+" reconhecido só pelo nome: falta o banco ou o documento para confirmar" : quem+" sem o documento inteiro no comprovante: confirmar pelo documento", rb.forca==="nome" ? "Complete o banco ou o documento do beneficiário no cadastro." : "Confira o documento no comprovante.");
    canal = b.canal || "beneficiario";
    ach.push({k:"conta", t:"Beneficiário "+b.nome+": conta de "+dn+(rb.forca==="chave" ? " (chave Pix confere)" : rb.pelaConta ? " (agência e conta conferem)" : rb.forca==="doc" ? " (documento confere)" : rb.forca==="doc-parcial" ? " (documento mascarado confere)" : rb.forca==="nome-banco" ? " (nome e banco conferem)" : " (nome confere)")}); };
  if(L.adquirente==="GETNET"){ var estab = ESTAB_GETNET[L.docDest.slice(0, 8)];
    if(estab && /GETNET/.test(descU)){ canal = "pontual"; if(ESTAB_GETNET_VALIDADO) ach.push({k:"conta", t:"Maquininha Getnet: "+estab+"; abate o que se deve à Pontual (não é conta da Sorelly)"}); else marca("revisao", "conta", "Getnet: estabelecimento "+estab+" ainda NÃO validado como o da Pontual; valor e parcelas conferem"); }
    else if(estab) marca("revisao", "conta", "Comprovante Getnet de "+estab+", mas o Admin não aponta a Getnet/Pontual");
    else marca("revisao", "conta", "Getnet com estabelecimento fora da lista da Pontual"+(L.nomeDest ? ": "+L.nomeDest : "")); }
  else if(rb) peloCadastro();
  else if(cp.externo==="banco" && nomeEmpresa && L.docDest.length<4){   // nome da empresa, sem CNPJ legível, em banco que o motor não liga a uma conta: o nome sozinho nunca escolhe a conta (20/12/2026, rodada 3)
    marca("revisao", "conta", "Comprovante em nome da empresa ("+L.nomeDest+"), sem CNPJ legível"+(L.bancoDestBruto ? ", em "+L.bancoDestBruto : "")+": o nome sozinho não identifica a conta"+(vazia ? "" : "; Admin aponta "+admTxt), "Confira a conta pelo extrato ou peça o comprovante com o CNPJ."); }
  else if(cp.externo){ if(cp.titular==="marco" && (vazia || (marcoPes && cp.externo==="pf" && !(ca && ca.length)))) falta = falta.concat(kLida ? [] : faltaDaConta(L));
    if(vazia) marca("revisao", "conta", cp.titular==="marco" ? "Titular Marco Antonio de Oliveira e o Admin está sem conta. "+chaveTxt : "Beneficiário "+(cp.externo==="pf" ? "é pessoa física" : "é outro CNPJ")+" e o Admin está sem conta", cp.titular==="marco" ? chaveRes : "");
    else if(ca && ca.length) marca("conta_divergente", "conta", "Admin aponta conta da empresa; comprovante vai para "+(cp.externo==="pf" ? "pessoa física" : "outro CNPJ"));
    else if(marcoPes && cp.externo==="pf") marca("revisao", "conta", cp.titular==="marco" ? "Titular Marco Antonio de Oliveira confere com o Admin. "+chaveTxt : "Admin em conta pessoal do Marco (PJ ou PF): só o titular não diz qual das duas recebeu", cp.titular==="marco" ? chaveRes : "");
    else naoCadastrado(); }   // destino fora das contas da empresa e ninguém reconhecido: não é "conta divergente" nem revisão solta, é beneficiário a vincular (ou conta a corrigir)
  else if(!vazia && !(ca && ca.length) && !L.adquirente && nomePessoa && !(dz && (dz.tipo==="CNPJ" || dz.cnpjId))) naoCadastrado();   // Admin aponta fornecedor, prestador ou familiar e o comprovante traz nome de pessoa, sem CNPJ da empresa: não comparar só com as contas da empresa
  else if(cp.semCadastro){ if(vazia) marca("revisao", "conta", "Conta identificada, não cadastrada: "+cp.semCadastro); else marca("revisao", "conta", "Comprovante de "+cp.semCadastro+": sem conta cadastrada para comparar"); }
  else if(!cp.lista.length) marca("revisao", "conta", "Nenhuma conta da empresa combina com o comprovante");
  else if(nomePessoa && !docEmpresa && !L.adquirente && (vazia || (ca && ca.length))){ fora = true;   // 20/12/2026, rodada 3: sem CNPJ, sem maquininha e com nome de pessoa, o banco (Itaú, Safra, Sicredi) nunca sugere nem confirma a conta da empresa
    if(vazia) marca("revisao", "conta", "Comprovante em nome de pessoa ("+L.nomeDest+"), sem CNPJ da empresa, e o Admin está sem conta: o banco sozinho não sugere conta da empresa", "Escolha a conta do pagamento.");
    else marca("revisao", "conta", "Comprovante em nome de pessoa ("+L.nomeDest+"), sem CNPJ da empresa; Admin aponta "+admTxt+": o banco sozinho não prova a conta da empresa", "Confira para quem o dinheiro foi."); }
  else if(vazia){ if(sug) marca("conta_sugerida", "conta", "Conta sugerida: "+sug.nome); else { var fVz = faltaDaEmpresa(cp, docEmpresa, L.modalidade); falta = falta.concat(fVz); marca("revisao", "conta", "Conta ambígua: "+cp.lista.slice(0, 3).map(function(c){ return c.nome; }).join(" ou ")+(cp.lista.length>3 ? "…" : "")+". Falta "+fVz.join(" ou ")); } }
  else if(!ca || !ca.length) marca("conta_divergente", "conta", marcoPes ? "Admin: Itaú Marco (conta de pessoa física, não é a Itaú 59); comprovante é de "+(sug ? sug.nome : "conta da empresa")+". Contas distintas, não unificar" : "A conta do Admin não está no cadastro de contas da empresa; comprovante é de "+(sug ? sug.nome : "conta da empresa"));
  else if(!cp.lista.some(function(c){ return ca.indexOf(c.n)>=0; }) && /^(credito|debito)$/.test(L.modalidade||"") && L.modalidade===(adm.forma==="link" ? "credito" : adm.forma) && ca.every(function(n){ return PORN[n] && /^(credito|debito|link)$/.test(PORN[n].tipo); }) && cp.lista.length && cp.lista.every(function(c){ return ca.some(function(n){ return PORN[n].raiz===c.raiz; }); })) ach.push({k:"conta", t:"Crédito do mesmo CNPJ: link e maquininha diferem só na nomenclatura (decisão do Marcus, 05/12/2026)"});
  else if(!cp.lista.some(function(c){ return ca.indexOf(c.n)>=0; })) marca("conta_divergente", "conta", "Admin "+ca.map(function(n){ return PORN[n].nome; }).slice(0, 2).join(" ou ")+" x comprovante "+(sug ? sug.nome : cp.lista.slice(0, 2).map(function(c){ return c.nome; }).join(" ou ")));
  else if(cp.lista.length>1){ var fAmb = faltaDaEmpresa(cp, docEmpresa, L.modalidade); falta = falta.concat(fAmb);
    var ehPixAmb = L.modalidade==="pix";   // 29/12/2026 (Marcus): Pix não passa pela regra de conta de link; o texto e o caminho de resolução são do Pix
    marca("revisao", "conta", (ehPixAmb ? "Conta Pix não identificável pelo comprovante: o Admin está entre as " : "Conta de link não identificável pelo comprovante: o Admin está entre as ")+cp.lista.length+" possíveis ("+cp.lista.slice(0, 3).map(function(c){ return c.nome; }).join(", ")+"). Falta "+fAmb.join(" ou "), (ehPixAmb ? "Confira pelo extrato do banco ou anexe o comprovante que traz " : "Confira pelo extrato do link ou anexe o comprovante que traz ")+fAmb.join(" ou ")+"."); }
  // duplicidade global: mesmo txid em outro pagamento
  if(L.txid && vistos && vistos[L.txid] && [].concat(vistos[L.txid]).some(function(x){ return x!==adm.arq; })) marca("duplicidade", "txid", "Mesmo identificador de transação em outro comprovante");
  return fim({estado: estado, canal: canal, achados: ach, contaSug: sug && !fora ? sug.n : "", contas: fora ? [] : cp.lista.map(function(c){ return c.n; }), benef: benefRes, pendente: pendente, destinoSug: destinoSug, leitura: L, falta: falta, admDestino: dz ? {id:dz.id || "", nome:dz.nome || "", tipo:dz.tipo || "", fornId:dz.fornId!=null ? dz.fornId : ""} : null, refConflito: !!da.conflito});
}

var nomeDaConta = function(n){ return PORN[n] ? PORN[n].nome : n; };
function fmt(c){ return "R$ "+(c/100).toFixed(2).replace(".", ","); }
// RÓTULOS (20/12/2026): curtos, uma linha, os MESMOS na tela do Direcionar, no robô e nos lotes. As chaves de estado não mudaram; "beneficiario_nao_cadastrado" é nova.
// Comprovante ilegível, recusado ou pendente continua no estado "revisao" (quem lê o estado não muda), mas o rótulo é "Comprovante inválido" (rotuloDe).
var ROTULO = {compativel:"Compatível", conta_sugerida:"Conta sugerida", conta_divergente:"Conta divergente", valor_divergente:"Valor divergente", parcelas_divergente:"Parcelas divergentes", duplicidade:"Possível duplicidade", beneficiario_nao_cadastrado:"Beneficiário não cadastrado", revisao:"Revisão necessária"};
var ROTULO_INVALIDO = "Comprovante inválido";
function rotuloDe(r){ if(!r) return ""; return (r.achados || []).some(function(x){ return x.k==="leitura" || x.k==="situacao"; }) ? ROTULO_INVALIDO : ROTULO[r.estado] || r.estado; }
// Como resolver, em uma frase: a do achado que decidiu (quando ele traz) ou a do estado.
var RESOLVER = {compativel:"Nada a fazer: o comprovante confere com o Admin.", conta_sugerida:"Escolha a conta sugerida no pagamento.", conta_divergente:"Confira para quem o dinheiro foi e corrija a conta do pagamento, ou peça o comprovante certo.",
  valor_divergente:"Corrija o valor do pagamento ou peça o comprovante do valor certo.", parcelas_divergente:"Corrija as parcelas do pagamento conforme o comprovante.", duplicidade:"Confira se o mesmo comprovante foi usado em dois pagamentos.",
  beneficiario_nao_cadastrado:"Vincule o beneficiário no cadastro ou corrija a conta do pagamento.", revisao:"Confira o comprovante e a conta do pagamento."};
function comoResolver(r){ if(!r) return ""; if((r.achados || []).some(function(x){ return x.k==="leitura" || x.k==="situacao"; })) return "Peça um comprovante legível e aprovado.";
  var a = (r.achados || []).filter(function(x){ return x.r; })[0]; return (a && (r.estado==="revisao" || r.estado==="conta_divergente" || r.estado==="beneficiario_nao_cadastrado") ? a.r : "") || RESOLVER[r.estado] || ""; }

var ORDEM_ESTADO = ["duplicidade", "valor_divergente", "conta_divergente", "parcelas_divergente", "beneficiario_nao_cadastrado", "revisao", "conta_sugerida", "compativel"];   // do pior para o melhor
export { ORDEM_ESTADO, nomeDaConta, CONTAS, ROTULO, ROTULO_INVALIDO, rotuloDe, comoResolver, cent, normalizar, contasPossiveis, contasDoAdmin, conferir, quemRecebeu, identificadoresDe, subconjunto, bancoDe, juntarChaveNaLeitura };

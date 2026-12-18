// Sorelly Admin · montagem — lib/pagamento-publico.js
// O QUE A REVENDEDORA PODE VER DE UM PAGAMENTO (17/12/2026, Marcus: uma representante copiou o texto cru da tela, com o nome interno da conta e sem formato).
// Peça PURA, usada pelo servidor (src/server/rep-pix-conta.js) e pelo cartão do admin das representantes (mobile/cartao-pix-conta.js).
// Regra: nunca sai nome interno de conta, sócio responsável, numerário, nome de negociação nem classificação administrativa. Nada é inventado: dado que falta fica fora da mensagem.
//   titulo       = nome público de quem recebe (loja, prestador, empresa ou pessoa)
//   beneficiario = titular da conta, mesmo quando é diferente do nome comercial
// A instrução guardada no pagamento não muda: aqui só se escolhe o que mostrar.
import { funcionarios } from "@/apps/montagem/domain/pessoas";
import { FAV_EMPRESA, prestFamDoDestino } from "@/apps/montagem/lib/chave-do-destino";
import { instrucaoVencida } from "@/apps/montagem/lib/conta-identidade";
import { fichaFunc } from "@/apps/montagem/lib/func-do-colab";
import { EMPRESA_CURTA } from "@/apps/montagem/lib/mensagem-pix";

var TIPO = {CNPJ:"CNPJ", CPF:"CPF", EMAIL:"E-mail", TELEFONE:"Telefone", ALEATORIA:"Aleatória"};
var semAc = function(t){ return String(t==null ? "" : t).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim(); };
var digitos = function(t){ return String(t==null ? "" : t).replace(/\D/g, ""); };
var limpo = function(t){ return String(t==null ? "" : t).replace(/[*_~`]/g, "").replace(/\s+/g, " ").trim(); };   // marca do WhatsApp dentro do dado quebraria o negrito

// nome completo do sócio a partir do nome curto do cadastro da família ("Marcus" → nome do quadro de pessoas). Sem correspondência única = "".
var SOCIOS = funcionarios().filter(function(f){ return f.vinculo==="socio"; }).map(function(f){ return f.nome; });
function socioCompleto(nome){ var n = semAc(nome), l = n ? SOCIOS.filter(function(x){ var c = semAc(x); return c===n || c.indexOf(n+" ")===0; }) : []; return l.length===1 ? l[0] : ""; }

// "Fulana (produção externa)" → "Fulana" · "Loja - Contato" → "Loja" · "CNPJ 59 · Serenity" → "Serenity"
function nomePublico(nome){
  var t = limpo(String(nome==null ? "" : nome).replace(/\([^)]*\)/g, " ")).replace(/^CNPJ\s+\S+\s+·\s+/i, "");
  return (t.split(/\s+[-—–·]\s+/)[0] || "").trim();
}
// prestador da família com o nome do sócio no fim ("Fulana Beltrano", responsável Beltrano) → "Fulana". Só corta com prova: o sócio é o responsável gravado no cadastro dele.
function semResponsavel(s, pr, nome){
  var id = pr && (pr.responsavelId || pr.personaId), p = id ? (((s || {}).ff || {}).personas || []).filter(function(x){ return x && x.id===id; })[0] : null, fim = p ? " "+semAc(p.nome) : "", n = semAc(nome);
  return fim.length>1 && n.length>fim.length && n.slice(-fim.length)===fim ? String(nome).trim().slice(0, -fim.length).trim() : nome;
}

var BANCOS = [["banco do brasil", "Banco do Brasil"], ["mercado pago", "Mercado Pago"], ["infinitepay", "InfinitePay"], ["pagbank", "PagBank"], ["santander", "Santander"], ["bradesco", "Bradesco"], ["sicredi", "Sicredi"], ["unicred", "Unicred"], ["sicoob", "Sicoob"], ["nubank", "Nubank"],
  ["caixa", "Caixa Econômica"], ["safra", "Safra"], ["stone", "Stone"], ["itau", "Itaú"], ["inter", "Inter"], ["c6", "C6 Bank"]];
// só o nome do banco: "Sicredi - Pró Labore" e "Nubank Casa" têm complemento interno
function bancoPublico(b){ var t = semAc(b); if(!t || t==="a definir") return ""; var k = BANCOS.filter(function(x){ return (" "+t.replace(/[^a-z0-9]+/g, " ")+" ").indexOf(" "+x[0]+" ")>=0; })[0]; return k ? k[1] : nomePublico(b); }

var cpfCerto = function(d){ if(d.length!==11 || /^(\d)\1+$/.test(d)) return false; var c = function(n){ var s = 0; for(var i = 0; i<n; i++) s += Number(d[i])*(n+1-i); var r = (s*10)%11; return r===10 ? 0 : r; }; return c(9)===Number(d[9]) && c(10)===Number(d[10]); };
// o formato da chave decide quando não deixa dúvida (@, aleatória, 14 números; 11 números que só podem ser CPF ou só podem ser celular); na dúvida, vale o tipo do cadastro
function tipoPublico(tipo, chave){
  var t = String(chave || "").trim(), d = digitos(t), reg = semAc(tipo).replace(/[^a-z]/g, "");
  if(t.indexOf("@")>=0) return "EMAIL";
  if(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(t)) return "ALEATORIA";
  if(/[a-z]/i.test(t)) return "";
  if(d.length===14) return "CNPJ";
  if(d.length===11){ var ehCpf = cpfCerto(d), ehCel = d[2]==="9" && d[0]!=="0" && d[1]!=="0"; return ehCpf && !ehCel ? "CPF" : ehCel && !ehCpf ? "TELEFONE" : reg==="cpf" ? "CPF" : reg==="telefone" ? "TELEFONE" : ehCpf ? "CPF" : ""; }
  return d.length===10 || ((d.length===12 || d.length===13) && d.indexOf("55")===0) ? "TELEFONE" : "";
}
// formata sem mudar a chave: se algum número se perder, volta o texto original
function chaveFormatada(tipo, chave){
  var t = String(chave || "").trim(), d = digitos(t), f = t;
  if(tipo==="CNPJ" && d.length===14) f = d.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, "$1.$2.$3/$4-$5");
  else if(tipo==="CPF" && d.length===11) f = d.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, "$1.$2.$3-$4");
  else if(tipo==="TELEFONE"){ var pais = d.length>11 ? "+55 " : "", l = d.length>11 ? d.slice(2) : d; f = pais+l.replace(/^(\d{2})(\d{4,5})(\d{4})$/, "($1) $2-$3"); }
  return tipo==="EMAIL" || tipo==="ALEATORIA" || digitos(f)===d ? f : t;
}

// banco que falta na ficha: a MESMA chave está em outra ficha com banco escrito? Uma chave Pix é de uma conta só. Bancos diferentes = não escolhe ("").
function bancoDaMesmaChave(s, chave){
  var n = function(c){ return semAc(c).replace(/[^a-z0-9@.]/g, "").replace(/[.]/g, ""); }, k = n(chave), cp = s.cp || {}, ff = s.ff || {}, val = function(o){ return Object.keys(o || {}).map(function(i){ return o[i]; }); };
  var bs = [].concat(val(cp.chaves), val(cp.func)).filter(function(x){ return x && x.chave && n(x.chave)===k; }).map(function(x){ return x.banco; })
    .concat((ff.contasBanc || []).filter(function(c){ if(!c || c.ativo===false) return false; var p = c.prestadorId ? (ff.prest || []).filter(function(x){ return x && x.id===c.prestadorId; })[0] : null; return [c.chavePix, p && p.chavePix].some(function(x){ return x && n(x)===k; }); }).map(function(c){ return c.banco; })).map(bancoPublico).filter(Boolean);
  return bs.length && bs.every(function(b){ return b===bs[0]; }) ? bs[0] : "";
}

/** d = dadosDaConta (lib/chave-da-parte.js) já resolvido; ref = a parte do pagamento. Devolve {titulo, beneficiario, banco, tipo, chave}. */
function pagamentoPublico(s, d, ref){
  if(!d || !d.chave) return null;
  var est = s || {}, cp = est.cp || {}, dest = ref && ref.destinoId && !instrucaoVencida(ref) ? (cp.destinos || []).filter(function(x){ return x && x.id===ref.destinoId; })[0] : null;
  if(!dest && d.destinoId) dest = (cp.destinos || []).filter(function(x){ return x && x.id===d.destinoId; })[0] || null;
  var tipo = tipoPublico(d.tipo, d.chave), titulo = "", benef = limpo(d.empresa);
  // conta de PRESTADOR na lista do sócio: quem recebe é o prestador, mesmo quando a instrução guardada traz o nome do sócio
  var idConta = d.contaId || (ref && !instrucaoVencida(ref) && ref.contaId) || "", ffs = est.ff || {}, cb = (ffs.contasBanc || []).filter(function(x){ return x && x.id===idConta; })[0];
  var prest = d.prest || (ffs.prest || []).filter(function(x){ return x && idConta && x.id===(cb ? cb.prestadorId : idConta); })[0] || null, publico = prest ? prest.nome : d.publico || "";
  if(prest && socioCompleto(benef) && !socioCompleto(prest.nome)) benef = "";
  var emp = Object.keys(EMPRESA_CURTA).filter(function(id){ return semAc(EMPRESA_CURTA[id])===semAc(benef) || semAc(FAV_EMPRESA[id])===semAc(benef); })[0];
  var socio = socioCompleto(benef);
  if(emp){ titulo = EMPRESA_CURTA[emp]; benef = FAV_EMPRESA[emp] || benef; }
  else if(socio){ titulo = socio; benef = socio; }
  else if(publico) titulo = nomePublico(semResponsavel(est, prest, publico));   // prestador do sócio: o nome dele, nunca o nome da conta
  else if(dest && dest.tipo!=="CNPJ" && dest.tipo!=="FAMILIA") titulo = nomePublico(semResponsavel(est, prestFamDoDestino(est, dest), dest.nome));
  else titulo = nomePublico(benef);
  if(!benef || (dest && semAc(benef)===semAc(dest.nome)) || semAc(benef)===semAc(publico)){   // sem titular próprio no cadastro
    var fc = dest && dest.colabId ? fichaFunc(cp, dest.colabId, "") : null;
    benef = fc ? fc.nome : titulo || benef;   // funcionária: o nome completo da ficha de Chaves Pix dela; os outros: o nome público
  }
  return {titulo:titulo || benef, beneficiario:limpo(benef) || titulo, banco:bancoPublico(d.banco) || bancoDaMesmaChave(est, d.chave), tipo:tipo, chave:chaveFormatada(tipo, d.chave), chaveBruta:String(d.chave).trim()};
}

var reais = function(v){ return "R$ "+Number(v).toFixed(2).replace(".", ",").replace(/\B(?=(\d{3})+(?!\d))/g, "."); };
// A chave da ÚLTIMA linha (18/12/2026, Marcus): só o que o banco aceita ao colar, sem enfeite. Só na mensagem; o cadastro não muda.
//   CPF e CNPJ numérico = só os dígitos (zero à esquerda fica: é texto) · telefone = sem espaço, parêntese nem hífen, com o + quando existe · e-mail, aleatória e CNPJ com letras = como no cadastro
function chaveParaCopiar(tipo, bruta){
  var t = String(bruta==null ? "" : bruta).trim();
  if((tipo==="CNPJ" || tipo==="CPF") && /^[\d.\-\/\s]+$/.test(t)) return digitos(t);
  if(tipo==="TELEFONE") return t.replace(/[\s()\-]/g, "");
  return t;
}
// MENSAGEM PARA A REVENDEDORA (formato de 18/12/2026, Marcus). Os asteriscos são letras do texto: o WhatsApp faz o negrito.
// A chave é SEMPRE o último conteúdo: sozinha numa linha, sem negrito, sem emoji e sem nada depois. d.chaveBruta = a chave do cadastro (pagamentoPublico devolve); sem ela vale d.chave.
function mensagemPagamento(d){
  // Título fixo (o nome interno do pagamento é controle financeiro e nunca sai).
  var dados = [];
  if(Number(d.valor)>0) dados.push("💰 *Valor:* "+reais(d.valor));
  if(d.banco) dados.push("🏦 *Banco:* "+limpo(d.banco));
  if(d.beneficiario) dados.push("👤 *Beneficiário:* "+limpo(d.beneficiario));
  var l = ["💳 *PAGAMENTO VIA PIX*", ""];
  if(dados.length) l.push(dados.join("\n"), "");
  l.push("✅ Após pagar, *envie o comprovante aqui*. 🙏", "", "🔑 *Chave Pix"+(TIPO[d.tipo] ? " ("+TIPO[d.tipo]+")" : "")+":*", "", chaveParaCopiar(d.tipo, d.chaveBruta!=null ? d.chaveBruta : d.chave));
  return l.join("\n");
}

// NOME DA CONTA NAS OUTRAS LINHAS DA TELA DELA (status do pagamento, aviso "Conta recebida", resumo). q = parte do pagamento; q.pub = {p (nome público), n (titular)} que o servidor manda no lugar da instrução interna.
// Conta da família sem instrução guardada (registro antigo) = "": a tela mostra só a forma do pagamento, nunca "Marcus · Conta ...".
function contaPublica(q){
  return String((q && q.descricao) || "").split(" + ").map(function(txt){
    var segs = txt.split(" · "), interno = segs[0]==="PF" || !!socioCompleto(segs[0]) || /\bPJ\b/.test(txt) || /^Conta\s/i.test(txt) && !/^Conta (não informada|definida)/i.test(txt);
    var certo = (q.pub && q.pub.p) || (q.pix && q.pix.publico) || "";
    if(segs[0].indexOf("CNPJ")===0) return segs.length===3 && BANCOS.some(function(x){ return x[1]===bancoPublico(segs[2]); }) ? segs[1]+" · "+bancoPublico(segs[2]) : txt;   // "CNPJ 59 · Serenity · Safra Serenity Conta Garantida" → "Serenity · Safra"
    if(certo) return certo;
    if(interno){ var n = (q.pub && q.pub.n) || (q.pix && q.pix.favorecido) || ""; return n ? socioCompleto(n) || nomePublico(n) : ""; }
    return segs.length>1 || / - /.test(txt) ? txt : nomePublico(txt) || txt;
  }).filter(Boolean).join(" + ");
}

export { pagamentoPublico, mensagemPagamento, chaveParaCopiar, contaPublica, chaveFormatada, tipoPublico, bancoPublico, nomePublico, TIPO };

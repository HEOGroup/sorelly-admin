// Sorelly Admin · montagem — lib/chave-da-parte.js
// Chave Pix da conta que o Direcionar devolveu ao Atendimento Sorelly (17/11/2026, pedido do Marcus: "quando direcionar a conta, vai com a chave Pix para a funcionária passar para a revendedora").
// A parte do pagamento guarda só o texto "Destino · conta" (lancFin.linhas[i].partes[j].descricao). A chave é lida NA HORA do cadastro (Financeiro › Chaves Pix e Controle de pagamentos › Destinos): nada é copiado para o pedido.
// 26/11/2026 (Marcus): UMA peça só para o app da representante e para o Atendimento interno. Devolve também o NUMERÁRIO (o que se escreve na folha), para a mensagem padrão (lib/mensagem-pix.js, mensagemPixPadrao).
// dadosDaConta devolve {chave, tipo, empresa (favorecido), numerario, ehEmpresa}, ou {semChave:true, numerario} (destino sem chave), ou null (conta não achada).
import { chavesDoDestino } from "@/apps/montagem/lib/chave-do-destino";
import { dadosPixDaConta } from "@/apps/montagem/lib/mensagem-pix";
import { pagamentoPublico } from "@/apps/montagem/lib/pagamento-publico";
import { bancoBase, contaEscolhidaFamilia } from "@/apps/montagem/lib/conta-escolhida";
import { instrucaoVencida } from "@/apps/montagem/lib/conta-identidade";
import { numerarioDoContexto, rotuloPixPadrao } from "@/apps/montagem/domain/elegibilidade-pix";
import { identidadeDaConta } from "@/apps/montagem/lib/conta-identidade";
import { rotuloDestino, maquinaDaPontual } from "@/apps/montagem/lib/nome-conta";
import { descricaoDaConta } from "@/apps/montagem/domain/rep-rotulo-conta";

var semAc = function(x){ return String(x||"").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim(); };

// destino do cadastro (Controle de pagamentos › Destinos) que abre o rótulo "Destino · conta": vale o nome mais longo que casa
function destinoDoRotulo(s, rotulo){
  var r = semAc(rotulo), alvo = null;
  // 01/12/2026: dois destinos com o mesmo nome (ex.: Madalosso Fornecedor inativo e Madalosso Prestador ativo, com numerário): vale o nome mais longo; no empate, o ATIVO e, depois, o que tem numerário. Antes valia o primeiro da lista e o numerário saía vazio.
  var pts = function(x){ return (x.ativo===false ? 0 : 2)+(x.numerario || x.numerarioNome ? 1 : 0); };
  ((s && s.cp && s.cp.destinos) || []).forEach(function(x){ var n = semAc(x.nome); if(n && (r===n || r.indexOf(n+" · ")===0 || r.indexOf(" · "+n)>=0)){ var m = alvo ? semAc(alvo.nome).length : -1; if(!alvo || n.length>m || (n.length===m && pts(x)>pts(alvo))) alvo = x; } });
  return alvo;
}

// "CNPJ 46 · Mayz · Sicredi" (rótulo curto do registro antigo): a conta DESSE banco nesse CNPJ. Antes não era achada, ou saía a primeira chave do CNPJ, de outro banco (17/12/2026).
// undefined = o texto não é CNPJ + banco (segue a leitura comum); sem uma conta só nesse banco = sem chave, nunca a de outro banco.
function contaPorBancoDoCnpj(s, txt){
  var segs = txt.split(" · "), m = segs[0].match(/^CNPJ\s+(\d{2}|H&O)$/i); if(!m || segs.length<2) return undefined;
  var sc = (s && s.saldosContas) || {}, d = ((s && s.cp && s.cp.destinos) || []).filter(function(x){ return x.tipo==="CNPJ" && x.cnpjId && semAc(x.nome).indexOf(semAc(segs[0])+" ")===0; })[0], bloco = d ? d.cnpjId : m[1];
  var base = bancoBase(segs[segs.length-1]), cs = (sc.contas||[]).filter(function(c){ return c.bloco===bloco && c.tipo!=="CAIXA" && !c.bloqueada && !/rotativo|garantida/i.test(c.nome) && bancoBase(c.nome)===base; });
  if(!cs.length) return undefined;
  var ks = cs.map(function(c){ return dadosPixDaConta(s, c.nome); }).filter(function(x){ return x && x.chave; });
  return ks.length && ks.every(function(x){ return x.chave===ks[0].chave; }) ? ks[0] : null;
}

// 11/12/2026 (rodada 1 dos cadastros): A CONTA ESCOLHIDA DETERMINA A CHAVE. `ref` (opcional) = a parte ou a divisão do direcionamento: {destinoId, contaId, contaOrigem, pix}.
//   - ref.pix = a instrução que foi definida na hora do direcionamento (chave, favorecido, banco, numerário). Instrução já definida NÃO muda quando o cadastro muda; só um direcionamento novo troca.
//   - ref.contaId = identidade da conta (lib/conta-identidade.js). Sem ref (registro antigo), a conta é achada pelo texto, como sempre.
//   - conta da família: lib/conta-escolhida.js (a mesma regra do servidor). Antes a tela pegava "a primeira chave com o nome do sócio".
export function dadosDaConta(s, rotulo, ref){
  var txt = String(rotulo||"").trim(); if(!txt || txt==="—") return null;
  var r = ref && typeof ref==="object" && !instrucaoVencida(ref) ? ref : null;   // conta trocada depois de direcionada: vale a conta de agora, nunca a chave da anterior (17/12/2026)
  if(r && r.pix && r.pix.chave) return {chave:r.pix.chave, tipo:r.pix.tipo || "", empresa:r.pix.favorecido || "", numerario:r.pix.numerario || "", ehEmpresa:!!r.pix.empresa, banco:r.pix.banco || "", nome:r.pix.nome || "", publico:r.pix.publico || "", guardada:true};
  var fam = contaEscolhidaFamilia(s, txt, r);
  if(fam!==undefined){ if(!fam) return null; if(fam.semChave) return {semChave:true, semPix:!!fam.semPix, numerario:fam.numerario || "", empresa:fam.empresa || ""}; var dF = r && r.destinoId ? ((s && s.cp && s.cp.destinos) || []).filter(function(x){ return x.id===r.destinoId; })[0] : null; return {chave:fam.chave, tipo:fam.tipo, empresa:fam.empresa, numerario:fam.numerario || "", ehEmpresa:false, banco:fam.banco || "", nome:(dF && dF.nome) || txt.split(" · ")[txt.indexOf("PF · ")===0 ? 1 : 0], contaId:fam.contaId, contaOrigem:fam.contaOrigem, publico:fam.publico || "", prest:fam.prest || null}; }
  // conta da empresa pela identidade: o nome atual da conta vale mesmo se o texto guardado ficou antigo
  if(r && r.contaId && r.contaOrigem==="sc"){ var cSc = (((s && s.saldosContas) || {}).contas || []).filter(function(c){ return c.id===r.contaId; })[0], empId = cSc ? dadosPixDaConta(s, cSc.nome) : null; if(empId && empId.chave) return {chave:empId.chave, tipo:empId.tipo, empresa:empId.empresa, numerario:empId.numerario || "", ehEmpresa:true, banco:empId.banco || "", contaId:r.contaId, contaOrigem:"sc"}; }
  var emp = dadosPixDaConta(s, txt);
  if(emp && emp.chave) return {chave:emp.chave, tipo:emp.tipo, empresa:emp.empresa, numerario:emp.numerario || "", ehEmpresa:true, banco:emp.banco || ""};
  var porBanco = contaPorBancoDoCnpj(s, txt); if(porBanco) return {chave:porBanco.chave, tipo:porBanco.tipo, empresa:porBanco.empresa, numerario:porBanco.numerario || "", ehEmpresa:true, banco:porBanco.banco || ""};
  if(porBanco===null) return {semChave:true, numerario:"", empresa:""};
  var d = destinoDoRotulo(s, txt); if(!d) return null;
  var nCtx = numerarioDoContexto(s, d), num = nCtx.nome || nCtx.cod || "";   // 18/12/2026 (rodada 9): numerário pelo contexto financeiro (Produção Casa PPP, prestador PS, representante RP, prestador da família = o do sócio)
  var ch = chavesDoDestino(s, d)[0]; if(!ch || !ch.chave) return {semChave:true, numerario:num, empresa:d.nome};
  return {chave:ch.chave, tipo:ch.tipo, empresa:ch.fav || d.nome, numerario:num, ehEmpresa:false, banco:ch.banco || "", nome:d.nome, destinoId:d.id};
}

// O QUE A PARTE NOVA GUARDA (11/12/2026): a identidade da conta (destinoId, contaId, contaOrigem) e, no Pix, a INSTRUÇÃO definida agora (chave, favorecido, banco, numerário do cadastro deste momento).
// Mudança de chave no cadastro vale para os direcionamentos novos; a parte já definida mostra o que foi definido até um direcionamento novo. Parte antiga (sem estes campos) segue lida do cadastro, como sempre.
// d = divisão do Direcionar ({destinoId, conta, contaId, contaOrigem, via}). Devolve só os campos a juntar na parte.
export function identidadeEInstrucao(s, descricao, d){
  var o = {}; if(!d) return o;
  if(d.destinoId) o.destinoId = d.destinoId;
  if(d.contaId){ o.contaId = d.contaId; o.contaOrigem = d.contaOrigem || ""; }
  if((d.via || "pix")!=="pix") return o;
  var x = dadosDaConta(s, descricao, {destinoId:d.destinoId, contaId:d.contaId, contaOrigem:d.contaOrigem});
  if(x && !x.semChave && x.chave) o.pix = {chave:x.chave, tipo:x.tipo || "", favorecido:x.empresa || "", banco:x.banco || "", numerario:x.numerario || "", empresa:!!x.ehEmpresa, nome:x.nome || "", em:Date.now()};
  if(o.pix){ var pub = pagamentoPublico(s, x, {destinoId:d.destinoId}); if(pub && pub.titulo) o.pix.publico = pub.titulo; }   // 17/12/2026: o nome que a revendedora pode ver (lib/pagamento-publico.js)
  return o;
}

// CONTA ESCOLHIDA NUMA EDIÇÃO → O QUE SE GRAVA (Lucas, 22/12/2026, acerto 1309). A tela mostra o nome organizado ("Itaú • Marco PJ"); o Editar acerto gravava esse nome na parte, sem identidade e sem chave,
// e a representante via "ela não foi achada no cadastro". Aqui o SERVIDOR monta o mesmo que o Direcionar grava: o texto do cadastro, a identidade da conta e a instrução do Pix.
// conta = {id (cp.destinos), cta (nome gravado da conta), rot (texto que a tela mostrou)}. Devolve {rot, guarda} ou null (destino fora do cadastro: fica o que veio).
export function contaDoCadastro(s, conta, forma){
  var d = conta && conta.id ? (((s && s.cp) || {}).destinos || []).filter(function(x){ return x && x.id===conta.id; })[0] : null; if(!d) return null;
  var cta = String(conta.cta || "");
  if(forma!=="pix"){ var pad = rotuloPixPadrao(s, d, cta), rot = String(conta.rot || ""), mqP = maquinaDaPontual(cta); if(mqP) return {rot:mqP, guarda:null}; return {rot:pad ? rot.split(pad).join(rotuloDestino(d, cta)) : rot, guarda:null}; }   // link e maquininha: só o texto, nunca chave
  var ident = identidadeDaConta(s, d, cta) || {}, dv = Object.assign({destinoId:d.id, conta:cta, via:"pix"}, ident);
  return {rot:descricaoDaConta(d.nome, cta), guarda:Object.assign({destinoId:d.id}, identidadeEInstrucao(s, cta ? d.nome+" · "+cta : d.nome, dv))};
}

export function chaveDaParte(s, descricao, ref){
  var x = dadosDaConta(s, descricao, ref); if(!x || x.semChave) return null;
  return {chave:x.chave, tipo:x.tipo, dados:x.ehEmpresa ? null : {nome:x.nome, banco:x.banco, favorecido:x.empresa, tipo:x.tipo}, empresa:x.ehEmpresa, numerario:x.numerario, favorecido:x.empresa};
}

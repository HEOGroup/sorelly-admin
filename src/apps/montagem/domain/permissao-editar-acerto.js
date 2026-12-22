// Sorelly Admin · montagem — domain/permissao-editar-acerto.js
// PERMISSÃO DO "EDITAR ACERTO" (Marcus, 19/12/2026). Uma lista só, usada pela tela (botão) e pelo servidor (rota editar-acerto).
// Vale SÓ para o Editar acerto. Não concede nenhuma outra ação exclusiva do Marcus (mover etapa à mão, reabrir conferência, corrigir valor, trocar comprovante etc.):
// essas continuam em ehMarcus (domain/correcao-valor.js).
// Identificação: pelo id oficial da pessoa no sistema (pessoaId = o mesmo id de domain/equipe.js). Nunca por nome, apelido ou parte do nome.
// Conferido na equipe oficial em 19/12/2026, sem homônimos entre os sete: Ana Maria (id 24, Agendamento) NÃO é Anamaria (id 29); só existe uma Bruna (36, Financeiro).
export var EDITORES_DE_ACERTO = [
  {id:16, nome:"Marcus Hess"},
  {id:17, nome:"Nickolas"},
  {id:28, nome:"Lucas"},
  {id:27, nome:"Nayale"},
  {id:29, nome:"Anamaria"},
  {id:36, nome:"Bruna (Financeiro)"},
  {id:30, nome:"Ana Beatriz"}];

var achar = function(eu){ if(!eu || eu.repCod) return null; var id = eu.pessoaId; if(id===null || id===undefined || id==="" || !isFinite(Number(id))) return null; id = Number(id);
  return EDITORES_DE_ACERTO.filter(function(x){ return x.id===id; })[0] || null; };

export var podeEditarAcerto = function(eu){ return !!achar(eu); };
// nome que vai para o histórico das alterações (quem editou)
// 20/12/2026: quem edita pela regra do setor não está na lista; vale o nome da própria conta (nunca o de outra pessoa)
export var nomeDoEditor = function(eu){ var x = achar(eu); return x ? x.nome : String((eu && (eu.nome || eu.login)) || "").trim() || (eu && eu.id ? "Conta "+eu.id : ""); };

// ---------- EQUIPE DO FINANCEIRO NA CONFERÊNCIA (Marcus, 20/12/2026) ----------
// Duas permissões, sem misturar:
//   todas       = a lista individual acima: edita em qualquer etapa (como já era);
//   conferencia = a conta tem o SETOR Financeiro: edita só o acerto que está na etapa Conferência, e só depois de Assumir.
// Regra por setor, nunca por nome: quem entrar no Financeiro passa a editar sem mudar código. Representante nunca. Confirmar continua à parte (server/trava-confirmar-marcus.js).
export var ehEquipeFinanceiro = function(eu){ return !!eu && !eu.repCod && Array.isArray(eu.setores) && eu.setores.indexOf("financeiro")>=0; };
export var permissaoEditarAcerto = function(eu){ var todas = podeEditarAcerto(eu); return {todas:todas, conferencia:todas || ehEquipeFinanceiro(eu)}; };

// ETAPA DO ACERTO VISTA PELO SERVIDOR. A etapa nunca é gravada: a tela deriva (pages/DirecionarPix.js, etapaAuto). Aqui vale só o que está gravado no lançamento (lf) e nos pedidos do acerto:
//   "confirmado"  = nenhum pagamento pendente;
//   "conferencia" = há pagamento pendente e TODO pendente já foi informado (comprovante na parte ou no pedido, pagamento que não passa pela fila, ou acerto movido à mão para a Conferência);
//   "antes"       = ainda na fila ou em Direcionados.
// Link pendente conta como informado: a situação do link fica em outro módulo e o servidor não recusa o que não consegue ler (a tela mostra o botão pela etapa exibida).
var temArquivo = function(c){ return !!c && typeof c==="object" && !!String(c.nome || c.url || c.key || c.anexoKey || "").trim(); };
export function etapaServidor(lf, pedidos){
  var ps = (pedidos || []).filter(function(d){ return d && d.status!=="cancelado"; }), porPid = {}, noLf = {};
  ps.forEach(function(d){ if(d.pid) porPid[String(d.pid)] = d; });
  var manual = ps.filter(function(d){ return d.status!=="confirmado" && d.etapaManual && d.etapaManual.et>=0 && d.etapaManual.et<=2; }).map(function(d){ return d.etapaManual.et; });
  var informado = function(d){ return !!d && (temArquivo(d.comprovante) || (d.semDirecionamento && d.forma!=="maquininha") || d.forma==="link" || (d.etapaManual && d.etapaManual.et===2)); };
  var conferido = !!(lf && lf.conferido), pend = 0, semInfo = 0, total = 0;   // pend = pagamentos sem confirmar; semInfo = pendentes sem nenhuma informação
  ((lf && lf.linhas) || []).forEach(function(q){ if(!q || q.tipo!=="pagamento" || q.isento) return; if(q.pid) noLf[String(q.pid)] = 1;
    (q.partes || []).forEach(function(p){ if(!p) return; total++; if(p.ok || conferido) return; pend++; if(!(temArquivo(p.comprovante) || q.forma==="link" || informado(porPid[String(q.pid || "")]))) semInfo++; }); });
  ps.forEach(function(d){ if((d.pid && noLf[String(d.pid)]) || (d.status!=="fila" && d.status!=="direcionado")) return;
    if(lf && !lf.semLf && !d.pid && d.internoId) return;   // pedido do atendimento interno: as linhas dele já estão no lançamento
    total++; pend++; if(!informado(d)) semInfo++; });   // pedido que não é linha do lançamento não herda o Confirmado do acerto
  if(!pend) return conferido || total ? "confirmado" : "antes";
  if(manual.length) return Math.min.apply(null, manual)<2 ? "antes" : "conferencia";   // a etapa escolhida à mão pela direção vale sobre a automática
  if(lf && lf.etapaComprovantes && lf.finalizado && !lf.viaConfere) return "conferencia";
  return semInfo ? "antes" : "conferencia";
}

// GUARDA COMPLETA do Editar acerto (pura: a tela, o servidor e o teste scripts/testar-permissao-editar-acerto-servidor.mjs usam a mesma).
// etapa = etapaServidor(...); vez = {minha:true|false, outro:"nome de quem está com o acerto" ou ""}. Devolve {ok:true} ou {ok:false, status, erro} com o motivo escrito.
export var MOTIVOS_EDITAR = {
  semPermissao:"Sua conta não tem permissão para editar os pagamentos de um acerto. Editam a equipe do Financeiro (na Conferência) e as contas liberadas pela direção.",
  foraConferencia:"A equipe do Financeiro edita só o acerto que está na etapa Conferência. Este acerto ainda não chegou lá.",
  confirmado:"Este acerto já está confirmado. Pagamento confirmado não se edita: a direção reabre a conferência antes.",
  semVez:"Clique em Assumir neste acerto antes de editar. Só quem assumiu edita.",
  mudou:"O acerto mudou depois que esta tela foi aberta. Atualize a tela e faça a edição de novo: nada foi alterado.",
  outro:function(nome){ return (nome || "Outra pessoa")+" está com este acerto agora. Só uma pessoa edita por vez."; }};
export function guardaEditarAcerto(eu, etapa, vez){
  var p = permissaoEditarAcerto(eu), nega = function(status, erro){ return {ok:false, status:status, erro:erro}; };
  if(!p.conferencia) return nega(403, MOTIVOS_EDITAR.semPermissao);
  if(vez && vez.outro) return nega(409, MOTIVOS_EDITAR.outro(vez.outro));   // vale para todos: duas pessoas nunca editam o mesmo acerto
  if(p.todas) return {ok:true};   // lista individual: qualquer etapa, como já era (a tela pede o Assumir; lote e rotina do servidor seguem sem ele)
  if(etapa!=="conferencia") return nega(403, etapa==="confirmado" ? MOTIVOS_EDITAR.confirmado : MOTIVOS_EDITAR.foraConferencia);
  if(!(vez && vez.minha)) return nega(409, MOTIVOS_EDITAR.semVez);
  return {ok:true};
}

// MARCA DO ACERTO (20/12/2026): texto curto que muda quando os pagamentos do lançamento mudam (linhas, partes, valores em centavos, conta, forma, parcelas, confirmação).
// A tela guarda a marca ao ABRIR o editor e manda no Salvar (campo `base`). O servidor compara com o que está gravado: marca diferente = a tela está parada
// (outra pessoa, o robô ou a representante mexeram depois) e a edição é recusada com MOTIVOS_EDITAR.mudou. Sem isso, a edição de uma tela parada aponta para a linha errada
// (o pedido diz "linha i, parte j") ou retira o pagamento que a outra pessoa acabou de criar. Pura, sem depender da ordem das chaves; arquivo anexado não muda a marca.
export function marcaDoAcerto(lf){
  var c = function(v){ return Math.round((Number(v)||0)*100); }, txt = [];
  ((lf && lf.linhas) || []).forEach(function(q){
    if(!q){ txt.push("-"); return; }
    txt.push([String(q.tipo||""), String(q.forma||""), c(q.valor), Number(q.parcelas)||1, String(q.pid||""), q.isento ? 1 : 0].join("~"));
    (Array.isArray(q.partes) ? q.partes : []).forEach(function(p){ txt.push(p ? [c(p.valor), String(p.descricao||""), p.ok ? 1 : 0].join("~") : "-"); });
    txt.push("/"); });
  var s = txt.join("|"), h1 = 0x811c9dc5, h2 = 0x01000193, i, ch;
  for(i=0; i<s.length; i++){ ch = s.charCodeAt(i); h1 = Math.imul(h1 ^ ch, 0x01000193) >>> 0; h2 = Math.imul(h2 + ch, 0x5bd1e995) >>> 0; h2 = (h2 ^ (h2 >>> 13)) >>> 0; }
  return ("0000000"+h1.toString(16)).slice(-8)+("0000000"+h2.toString(16)).slice(-8)+"-"+s.length.toString(36);
}

// MOTIVO DA LINHA TRAVADA no Editar acerto (a tela mostra na própria linha). "" = a linha pode ser editada.
export function motivoParteTravada(q, p){
  if(!q || !p) return "";
  if(q.isento) return "Pagamento isento: não se edita aqui.";
  if(q.tipo==="brinde" && !p.ok) return (q.partes||[]).length>1 ? "Diferença do brinde dividida em mais de uma conta: não se edita aqui." : !p.descricao ? "Diferença do brinde ainda sem conta: escolha a conta no Direcionar." : "";
  if(q.tipo!=="pagamento" && q.tipo!=="brinde") return "Esta linha não é um pagamento comum: não se edita aqui.";
  if(p.ok) return (p.conc || p.extrato || p.lote || p.verificacaoBancaria ? "Pagamento conciliado com o banco" : "Pagamento confirmado")+": não se edita. A direção reabre a conferência antes.";
  return "";
}

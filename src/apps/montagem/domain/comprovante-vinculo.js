// Sorelly Admin · montagem — domain/comprovante-vinculo.js
// REGRA DO COMPROVANTE (Marcus, 19/12/2026): pagamento com comprovante válido anexado e vinculado a ele avança para Conferência,
// mesmo sem conta identificada. A conta o Financeiro identifica na Conferência, sem pedir novo pagamento e sem nova instrução.
// Peça pura (sem tela e sem banco). Não depende da leitura por IA: olha só se existe arquivo anexado ao próprio pagamento.
// Nunca confirma nada: confirmar continua sendo ação do Financeiro (ok/confPor nas partes).
// Três situações separadas (nunca misturar):
//   1) acerto em andamento, aguardando direcionamento          -> Na fila
//   2) acerto finalizado, aguardando o comprovante             -> Direcionados (sem conta inventada)
//   3) pagamento com comprovante, aguardando conferência       -> Conferência

// comprovante "válido": tem nome ou arquivo, não é {nome:""} (removido) e não é o arquivo marcado como incorreto
export var compValido = function(c, nomeIncorreto){
  if(!c || typeof c!=="object") return false;
  var nome = String(c.nome||"").trim(), arq = String(c.url||c.key||c.anexoKey||"").trim();
  if(!nome && !arq) return false;
  if(nomeIncorreto && nome && nome===nomeIncorreto) return false;
  return true; };

var ehPag = function(q){ return !!q && (q.tipo==="pagamento" || q.tipo==="brinde") && !q.isento && !q.desconto; };

// linhas do lançamento que pertencem a ESTE pedido: representante pelo código do pagamento (pid); interno pelas posições gravadas no pedido
export var linhasDoPedido = function(x, l){
  if(!x || !l || !Array.isArray(l.linhas)) return [];
  if(x.pid) return l.linhas.filter(function(q){ return ehPag(q) && q.pid===x.pid; });
  if(x.internoId && Array.isArray(x.linhas)) return x.linhas.map(function(i){ return l.linhas[i]; }).filter(ehPag);
  return []; };

// situação dos comprovantes do pedido
//   n = partes que contam; comComp = partes com comprovante válido ou já confirmadas; ok = partes confirmadas
//   todas = TODAS as partes têm comprovante (ou estão confirmadas); algum = pelo menos uma; todasOk = todas confirmadas
//   semConta = partes com comprovante e sem conta identificada (o Financeiro identifica na Conferência)
export function situacaoComprovantes(x, l){
  var inc = x && x.comprovanteIncorreto ? x.comprovanteIncorreto.nome : "";
  var ped = !!(x && x.comprovante && compValido(x.comprovante, inc));
  var ps = []; linhasDoPedido(x, l).forEach(function(q){ (q.partes||[]).forEach(function(p){ if(p) ps.push(p); }); });
  var comComp = ps.filter(function(p){ return !!p.ok || compValido(p.comprovante, inc); }).length;
  var ok = ps.filter(function(p){ return !!p.ok; }).length;
  var semConta = ps.filter(function(p){ return !p.ok && compValido(p.comprovante, inc) && !String(p.descricao||"").trim(); }).length;
  // pedido da representante: o nome do arquivo no pedido vale para a única parte dele (a linha do lançamento pode chegar um instante depois)
  var soPedido = ped && !!x.pid && ps.length<=1 && !(ps[0] && ps[0].ok);
  var todas = ps.length ? (comComp===ps.length || soPedido) : ped;
  return {n:ps.length, comComp:comComp, ok:ok, semConta:semConta + (ps.length===0 && ped ? 1 : 0) + (soPedido && ps.length===1 && comComp===0 && !String(ps[0].descricao||"").trim() ? 1 : 0),
    todas:!!todas, algum:comComp>0 || ped, todasOk:ps.length>0 && ok===ps.length, pedidoComComp:ped}; }

// acerto finalizado: representante = registro de acerto gravado e não cancelado (rpf, tipo acerto); interno = lançamento finalizado.
// Finalizar o acerto NÃO é confirmar o pagamento: só diz que o pedido não vai mais mudar e que falta o comprovante.
export function acertoFinalizadoDe(x, l, acertos){
  if(!x) return false;
  if(x.origem==="rep" && x.kitId) return (acertos||[]).some(function(r){ return r && r.kitId===x.kitId && r.tipo==="acerto" && !r.cancelado && !r._apagado; });
  return !!(l && l.finalizado); }

// rótulo da situação do pedido que ainda está na fila no banco (para a linha da tela e para os testes)
export function situacaoPedidoFila(x, l, acertos){
  var sc = situacaoComprovantes(x, l);
  if(sc.todas) return "conferencia";
  if(acertoFinalizadoDe(x, l, acertos)) return "aguarda_comprovante";
  return "na_fila"; }

// ETAPA do pedido que ainda está "fila" no banco (a etapa é derivada, nunca gravada): 3 = já conferido no lançamento; 2 = com comprovante; 1 = acerto finalizado sem comprovante; 0 = acerto em andamento
export function etapaPedidoFila(x, l, acertos){
  var sc = situacaoComprovantes(x, l);
  if((l && l.conferido) || sc.todasOk) return 3;
  if(sc.todas) return 2;
  if(acertoFinalizadoDe(x, l, acertos)) return 1;
  return 0; }

// REGRA DE CONFIRMAÇÃO (Marcus, 19/12/2026): só confirma com comprovante válido. Pix, maquininha (Getnet, Cielo...) e link exigem o arquivo anexado ao PRÓPRIO pagamento,
// mesmo que o setor de links já tenha registrado. Dinheiro vale confirmado (outro setor confere depois). Isenção não tem pagamento. Prestadores ficam fora desta tela.
export function formaExigeComprovante(forma){ var f = String(forma||"").toLowerCase(); return !/^(dinheiro|especie|espécie|isencao|isenção|desconto)$/.test(f); }
// partes (de uma linha do lançamento) que ainda NÃO podem ser confirmadas por falta de comprovante válido; devolve rótulos curtos para o aviso
export function partesSemComprovante(linha, nomeIncorreto){
  if(!linha || linha.isento || !formaExigeComprovante(linha.forma)) return [];
  return (linha.partes||[]).filter(function(p){ return p && !p.ok && !compValido(p.comprovante, nomeIncorreto); }); }

// PEDIDO SEM LANÇAMENTO (Marcus, 20/12/2026, caso Bruna 000642): pedido ativo da representante cujo código (pid) não tem linha no lançamento do acerto NÃO herda o "conferido" do acerto.
// O acerto pode estar conferido pelas linhas dele; o pedido solto ainda não foi confirmado por ninguém.
export function pedidoSemLinhaNoLancamento(x, l){
  if(!x || x.status==="cancelado" || x.origem!=="rep" || !x.pid || !l || !Array.isArray(l.linhas)) return false;
  var comPid = l.linhas.filter(function(q){ return ehPag(q) && q.pid; });
  return comPid.length>0 && !comPid.some(function(q){ return q.pid===x.pid; }); }

// parte confirmada por conciliação, extrato ou lote da direção: o registro histórico vale, não pede comprovante de novo
export var parteConciliada = function(p){ return !!p && !!(p.conc || p.extrato || p.lote || p.verificacaoBancaria); };

// COMPROVANTE INDISPONÍVEL (Marcus, 20/12/2026): para linhas já confirmadas devolve "" (tudo certo), "Sem comprovante" (nunca houve registro) ou "Verificar comprovante" (há registro, mas o arquivo não abre).
// achouArquivo = o visualizador achou o arquivo. Dinheiro, isenção e parte conciliada ficam de fora.
export function verificacaoComprovante(linhas, achouArquivo, nomeIncorreto){
  var ps = []; (linhas||[]).forEach(function(q){ if(!q || q.isento || !formaExigeComprovante(q.forma)) return; (q.partes||[]).forEach(function(p){ if(p && p.ok && !parteConciliada(p)) ps.push(p); }); });
  if(!ps.length) return "";
  if(ps.some(function(p){ return !compValido(p.comprovante, nomeIncorreto); })) return "Sem comprovante";
  return achouArquivo ? "" : "Verificar comprovante"; }

// Sorelly Admin — domain/atendimento-interno.js
// Regras de tempo do atendimento interno (a revendedora vem até a Sorelly). Valores aqui, nunca dentro de tela.

// Chegou até 30 min depois do horário marcado = no horário. Passou disso, perde 10% do brinde.
var TOLERANCIA_CHEGADA_MIN = 30;
var DESCONTO_BRINDE_ATRASO = 0.10;

// Tempo máximo para a revendedora escolher o kit, pelo valor do kit
var TEMPO_ESCOLHA_KIT = [{ate:7000, min:30}, {ate:12000, min:45}, {ate:17000, min:60}, {ate:Infinity, min:120}];
function tempoMaxEscolhaMin(valorKit){
  if(!(valorKit>0)) return null;
  var f = TEMPO_ESCOLHA_KIT.find(function(x){ return valorKit<=x.ate; });
  return f ? f.min : null;
}

// TEXTOS DO TEMPO DE ESCOLHA (Marcus, 09/11/2026): aparecem no meio da tela quando ela começa a escolher e quando o tempo acaba; a FUNCIONÁRIA LÊ EM VOZ ALTA para a revendedora.
// Escritos para não soar chatos: simples, educados e sem culpa. O tempo vem do valor do kit (TEMPO_ESCOLHA_KIT).
function minutosTxt(min){ return min>=120 && min%60===0 ? (min/60)+" horas" : min===60 ? "1 hora" : min+" minutos"; }
function textoAntesEscolha(min){
  return "Agora você vai escolher as peças do seu kit. "+(min>0 ? "Você tem "+minutosTxt(min)+" para escolher, e esse tempo é suficiente para ver tudo com calma. " : "Existe um tempo combinado para a escolha, suficiente para ver tudo com calma. ")+"Esse tempo ajuda a atender todas as revendedoras do dia sem ninguém esperar demais. Eu aviso você quando o tempo acabar. Combinado?";
}
function textoFimEscolha(min){
  return "O tempo da escolha "+(min>0 ? "("+minutosTxt(min)+") " : "")+"chegou ao fim. Tem outras revendedoras esperando o atendimento, por isso vou pedir para você finalizar a escolha agora. Se já separou tudo, é só me entregar as peças que eu confiro. Muito obrigada pela compreensão!";
}

export { TOLERANCIA_CHEGADA_MIN, DESCONTO_BRINDE_ATRASO, TEMPO_ESCOLHA_KIT, tempoMaxEscolhaMin, minutosTxt, textoAntesEscolha, textoFimEscolha };

// Pagamentos enviados ao financeiro: cada linha (forma + valor) é dividida em "partes" (uma por conta). Estado da linha:
// aguardando (falta definir as contas) → conta (contas definidas, falta comprovante/OK) → ok (tudo conferido) · ou isento (só diferença de brinde).
// O financeiro define as contas e dá "OK, enviar ao atendimento" (l.enviada); só então o atendimento vê as contas e anexa os comprovantes.
// Mexeu nas contas depois de enviar = volta a precisar de novo OK. Linhas antigas, já com comprovante ou OK, valem como enviadas.
function contasDefinidas(l){
  var ps = l.partes || [];
  var soma = ps.reduce(function(t,p){ return t+(p.valor||0); }, 0);
  return ps.length>0 && !ps.some(function(p){ return !p.descricao || p.pend===true; }) && Math.abs(soma-l.valor)<=0.009;   // pend = conta ainda não confirmada na tela do financeiro
}
// 03/12/2026 (Lucas, Ketlyn/Edna): pagamento que NÃO espera conta do Financeiro não vai para a fila do Direcionar. "Acerto na loja" (a revendedora paga depois, na loja) ia como Pix.
var FORA_DO_DIRECIONAR = ["acerto_loja"];
function vaiAoDirecionar(l){ return !!l && FORA_DO_DIRECIONAR.indexOf(l.forma)<0; }
function contasEnviadas(l){ return l.enviada===true || (l.partes||[]).some(function(p){ return p.comprovante || p.ok; }); }
function statusLinhaFin(l){
  if(l.isento) return "isento";
  if(!contasDefinidas(l) || !contasEnviadas(l)) return "aguardando";
  return (l.partes||[]).every(function(p){ return p.ok; }) ? "ok" : "conta";
}
function lancamentoConferido(linhas){ return linhas.length>0 && linhas.every(function(l){ var s = statusLinhaFin(l); return s==="ok" || s==="isento"; }); }

// etapa de uma linha do ponto de vista de quem acompanha o pedido
function etapaLinhaFin(l){
  if(l.isento) return "isento";
  if(!contasDefinidas(l)) return "definir";
  if(statusLinhaFin(l)==="ok") return "ok";
  if(!contasEnviadas(l)) return "enviar";
  return (l.partes||[]).every(function(q){ return q.comprovante; }) ? "recebido" : "enviado";
}
// status do pedido inteiro, na ordem do fluxo: aguardando conta → conta definida → aguardando pagamento → comprovante enviado → pagamento confirmado (ou cancelado)
function statusPedidoFin(lf){
  if(lf.cancelado) return {k:"cancelado", t:"Cancelado", cor:"#9CA3AF"};
  if(lf.conferido) return {k:"confirmado", t:"Pagamento confirmado", cor:"#22C55E"};
  var et = lf.linhas.filter(function(l){ return !l.isento; }).map(etapaLinhaFin);
  if(et.indexOf("definir")>=0) return {k:"definir", t:"Aguardando definição de conta", cor:"#F59E0B"};
  if(et.indexOf("enviar")>=0) return {k:"definida", t:"Conta definida", cor:"#A78BFA"};
  if(et.indexOf("enviado")>=0) return {k:"pagamento", t:"Aguardando pagamento", cor:"#38BDF8"};
  return {k:"comprovante", t:"Comprovante enviado", cor:"#38BDF8"};
}
// DIFERENÇA DO BRINDE RESOLVIDA À PARTE (direção, 07/12/2026): quanto da linha "brinde" do lançamento já está pago (parte conferida pelo Financeiro ou com o comprovante anexado,
// a mesma medida de "sem pendência" da tela do atendimento) e quanto foi isento ou virou desconto no Direcionar (linha isenta, ou a parte isenta de uma isenção parcial).
// Linha sem conta, sem comprovante e sem conferência não conta: continua sendo valor em aberto do acerto. Quem grava o resultado no registro do acerto (brindeAParte) é SÓ o servidor (src/server/brinde-a-parte.js); a conta fica em comissoes.js.
function brindeAParteDoLanc(lf){
  var pago = 0, isento = 0, total = 0;   // total = a diferença cobrada no lançamento (valor de antes de qualquer isenção): o servidor usa para saber se o lançamento é DESTE registro de acerto
  ((lf && !lf.cancelado && lf.linhas) || []).forEach(function(l){ if(!l || l.tipo!=="brinde") return;
    total += Number(l.valorOriginal!=null ? l.valorOriginal : l.valor)||0;
    if(l.isento){ isento += Number(l.valorOriginal!=null ? l.valorOriginal : l.valor)||0; return; }
    if(l.valorOriginal!=null && l.valorOriginal>l.valor+0.004) isento += l.valorOriginal-l.valor;
    (l.partes||[]).forEach(function(q){ if(q && (q.ok || q.comprovante)) pago += Number(q.valor)||0; }); });
  return {pago:Math.round(pago*100)/100, isento:Math.round(isento*100)/100, total:Math.round(total*100)/100};
}
export { etapaLinhaFin, statusPedidoFin, statusLinhaFin, lancamentoConferido, contasDefinidas, contasEnviadas, vaiAoDirecionar, brindeAParteDoLanc };

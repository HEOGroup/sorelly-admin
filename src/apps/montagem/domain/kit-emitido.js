// Sorelly Admin · montagem — domain/kit-emitido.js
// KIT EMITIDO NA DEVMASTER = KIT FEITO (07/12/2026, regra da direção, Marcus).
// Existe uma condicional NOVA na DevMaster, no código da revendedora do kit (afi_cliente = kit.codRev; nunca o nome), com mercadoria acima de R$ 5.000,00,
// emitida dentro do ciclo da listagem: o kit está feito, mesmo que ninguém tenha iniciado, contado ou concluído nada no Admin.
// CONCILIAÇÃO POR REVENDEDORA, NÃO POR DATA (07/12/2026, Marcus: "a data da Listagens é a data do atendimento, NÃO a data obrigatória de emissão do novo kit"):
// 1. condicional ANTERIOR = a principal que ela está devolvendo (kit.cond.nums; sem lista, a última principal emitida antes do ciclo atual);
// 2. condicional NOVA = principal (acima de R$ 5.000,00, sem reposição) emitida DEPOIS da anterior na sequência da DevMaster (número maior),
//    não é uma das que voltam e foi emitida no ciclo atual (no máximo DIAS_CICLO antes do atendimento; emissão antecipada de dias ou semanas conta);
// 3. uma nova = FEITO; duas ou mais = DIVERGÊNCIA (não se escolhe); nenhuma = PENDENTE (ou EM MONTAGEM, se alguém está montando).
// Funções PURAS: só leem, não gravam e não chamam nada. O servidor (src/server/kits-emitidos.js) lê a DevMaster e grava a marca `emitidoDm` no kit.
import { maisDias, naOperacao } from "./listagem-regras";

export var VALOR_MINIMO_EMISSAO = 5000;   // "valor superior a R$ 5.000": R$ 5.000,00 exatos não contam
export var DIAS_CICLO = 20;            // a anterior (ciclo passado) foi emitida cerca de 30 dias antes do atendimento
export var JANELA_EMISSAO_DIAS = 45;    // quanto do histórico o servidor lê (acha a anterior)
export var DIAS_PARA_TRAS = 30;           // listagens antigas ainda abertas que o servidor confere
export var STATUS_A_FAZER = ["semvalor", "precond", "condicional", "pendente", "montando", "ajuste"];

var dia = function(x){ return String(x || "").slice(0, 10); };
var s = function(v){ return String(v == null ? "" : v).trim(); };

var num = function(c){ return Number(s(c)) || 0; };
var resumo = function(c){ return c ? {numero:s(c.afi_codigo), emissao:dia(c.afi_data), valor:Number(c.afi_valormerc) || 0, pecas:Number(c.afi_qtditens) || 0} : null; };
var principal = function(c){ return Number(c.afi_valormerc) > VALOR_MINIMO_EMISSAO && s(c.afi_xreposicao)!=="S"; };

// situação do kit pela DevMaster: {situacao: FEITO | PENDENTE | EM_MONTAGEM | DIVERGENCIA, anterior, nova, novas, motivo}.
// conds = linhas da dmafi da revendedora (afi_codigo, afi_cliente, afi_status, afi_data, afi_valormerc, afi_qtditens, afi_xreposicao)
export function analisarKit(kit, dataListagem, conds){
  var cod = s(kit && kit.codRev), d = dia(dataListagem);
  if(!cod) return {situacao:"DIVERGENCIA", anterior:null, nova:null, novas:[], motivo:"kit sem código da revendedora"};
  if(!/^\d{4}-\d{2}-\d{2}$/.test(d)) return {situacao:"DIVERGENCIA", anterior:null, nova:null, novas:[], motivo:"listagem sem data"};
  var dela = (conds || []).filter(function(c){ return s(c.afi_cliente)===cod && (s(c.afi_status)==="A" || s(c.afi_status)==="F"); })
    .sort(function(x, y){ return num(x.afi_codigo) - num(y.afi_codigo); });
  // ATENÇÃO (auditoria de 07/12/2026): kit.cond.nums é a lista de condicionais ABERTAS da revendedora e já traz a condicional NOVA assim que ela é emitida
  // (ex.: atendimento 03/12 com a 098574 de 02/12 na lista). Por isso a lista NÃO decide o que é novo: decide a sequência e o ciclo.
  // ANTERIOR = a principal mais recente emitida ANTES do ciclo atual (de preferência uma que está na lista; número da lista sem dado lido = antiga).
  // NOVA = principal emitida no ciclo atual (a partir de DIAS_CICLO antes do atendimento, sem limite depois) e com número maior que a anterior.
  var naLista = {}, nums = ((kit.cond && kit.cond.nums) || []).map(s).filter(Boolean);
  nums.forEach(function(n){ naLista[n] = true; });
  var piso = maisDias(d, -DIAS_CICLO);
  var antigas = dela.filter(function(c){ return principal(c) && dia(c.afi_data) < piso; });
  var antigasNaLista = antigas.filter(function(c){ return naLista[s(c.afi_codigo)]; });
  var lidos = {}; dela.forEach(function(c){ lidos[s(c.afi_codigo)] = true; });
  var semDado = nums.filter(function(n){ return !lidos[n]; }).sort(function(x, y){ return num(x) - num(y); });
  var ant = antigasNaLista.length ? resumo(antigasNaLista[antigasNaLista.length-1])
    : antigas.length ? resumo(antigas[antigas.length-1])
    : semDado.length ? {numero:semDado[semDado.length-1], emissao:"", valor:0, pecas:0} : null;
  var novas = dela.filter(function(c){
    return principal(c) && dia(c.afi_data) >= piso && (!ant || num(c.afi_codigo) > num(ant.numero));
  }).map(resumo);
  var emMontagem = kit.status==="montando";
  if(novas.length===1) return {situacao:"FEITO", anterior:ant, nova:novas[0], novas:novas, motivo:"condicional nova depois da anterior"};
  if(novas.length > 1) return {situacao:"DIVERGENCIA", anterior:ant, nova:null, novas:novas, motivo:"mais de uma condicional nova: " + novas.map(function(c){ return c.numero; }).join(", ")};
  return {situacao:emMontagem ? "EM_MONTAGEM" : "PENDENTE", anterior:ant, nova:null, novas:[], motivo:ant ? "sem condicional nova depois da " + ant.numero : "sem condicional nova"};
}

// condicional nova (FEITO inequívoco) ou null
export function condicionalNova(kit, dataListagem, conds){
  var r = analisarKit(kit, dataListagem, conds);
  return r.situacao==="FEITO" ? r.nova : null;
}

// kits que o servidor confere: listagem aberta, de DIAS_PARA_TRAS atrás até hoje + 3, kit ainda a fazer, com código da revendedora e ainda sem a marca
export function kitsParaConferir(conteudo, hoje){
  var ls = {}, ini = maisDias(hoje, -DIAS_PARA_TRAS);   // 07/12/2026: sem limite para a frente (a emissão pode ser antecipada e a fila mostra datas futuras)
  ((conteudo && conteudo.listagens) || []).forEach(function(l){ var d = dia(l && l.data); if(l && !l.fechada && d >= ini) ls[l.id] = d; });
  return ((conteudo && conteudo.kits) || []).filter(function(k){
    return k && ls[k.lid] && STATUS_A_FAZER.indexOf(k.status) >= 0 && s(k.codRev) && !k.emitidoDm;
  }).map(function(k){ return {kit:k, data:ls[k.lid]}; });
}

// {kitId: condicional} para os kits conferidos. Correspondência INEQUÍVOCA: a mesma condicional servindo a dois kits (revendedora em duas listagens abertas)
// não marca nenhum dos dois; os ids vão para `ambiguos` (lista opcional) para a supervisão resolver.
export function acharEmitidos(lista, conds, ambiguos){
  var porNumero = {}, achados = {};
  (lista || []).forEach(function(x){ var c = condicionalNova(x.kit, x.data, conds); if(c) (porNumero[c.numero] = porNumero[c.numero] || []).push({id:x.kit.id, c:c}); });
  Object.keys(porNumero).forEach(function(n){
    var v = porNumero[n];
    if(v.length===1) achados[v[0].id] = v[0].c;
    else if(ambiguos) v.forEach(function(x){ ambiguos.push({kitId:x.id, numero:n}); });
  });
  return achados;
}

// SITUAÇÃO OFICIAL (07/12/2026, Marcus: "a Pamela e a Deysiane devem consultar a mesma situação oficial"): {kitId: {s, n, e, c}} para todo kit a fazer
// das listagens abertas de DIAS_PARA_TRAS atrás em diante (sem limite para a frente). s = FEITO | PENDENTE | EM_MONTAGEM | DIVERGENCIA; n/e = número e emissão da condicional nova;
// c = a condicional inteira (só o servidor usa, para gravar a marca). Kit já marcado = FEITO pela marca. Condicional nova repetida em dois kits = DIVERGENCIA no que não tem marca.
export function situacoesDaFila(conteudo, hoje, conds){
  var ls = {}, ini = maisDias(hoje, -DIAS_PARA_TRAS), out = {}, uso = {};
  ((conteudo && conteudo.listagens) || []).forEach(function(l){ var d = dia(l && l.data); if(l && !l.fechada && d >= ini) ls[l.id] = d; });
  ((conteudo && conteudo.kits) || []).forEach(function(k){
    if(!k || !ls[k.lid] || STATUS_A_FAZER.indexOf(k.status) < 0) return;
    if(k.emitidoDm){ out[k.id] = {s:"FEITO", n:k.emitidoDm.numero, e:k.emitidoDm.emissao || ""}; (uso[k.emitidoDm.numero] = uso[k.emitidoDm.numero] || []).push(k.id); return; }
    var r = analisarKit(k, ls[k.lid], conds);
    out[k.id] = {s:r.situacao, n:r.nova ? r.nova.numero : null, e:r.nova ? r.nova.emissao : "", c:r.nova || null};
    if(r.nova) (uso[r.nova.numero] = uso[r.nova.numero] || []).push(k.id);
  });
  Object.keys(uso).forEach(function(n){ if(uso[n].length > 1) uso[n].forEach(function(id){ if(out[id].c) out[id] = {s:"DIVERGENCIA", n:n, e:out[id].e, c:null}; }); });
  // 09/12/2026 (Marcus: "uns feito mas não tem condicional da DevMaster"): kit já separado ou bipado no Admin também mostra a situação da DevMaster.
  // Só leitura (c:null: nunca grava marca) e fora da conta de repetidas (não muda a situação dos kits a fazer).
  kitsSoParaVer(conteudo, hoje).forEach(function(x){
    if(out[x.kit.id]) return;
    var r = analisarKit(x.kit, x.data, conds);
    out[x.kit.id] = {s:r.situacao, n:r.nova ? r.nova.numero : null, e:r.nova ? r.nova.emissao : "", c:null};
  });
  return out;
}

// 09/12/2026: kits já separados, em conferência ou bipados (ainda não retirados) das mesmas listagens: o servidor lê a DevMaster deles SÓ para mostrar a situação
var SO_VER = {supervisao:1, montado:1, bipando:1, bipado:1};
export function kitsSoParaVer(conteudo, hoje){
  var ls = {}, ini = maisDias(hoje, -DIAS_PARA_TRAS);
  ((conteudo && conteudo.listagens) || []).forEach(function(l){ var d = dia(l && l.data); if(l && !l.fechada && d >= ini) ls[l.id] = d; });
  var ini7 = maisDias(hoje, -7);   // retirado ou acertado: só das listagens da última semana (a leitura da DevMaster não cresce com o histórico)
  return ((conteudo && conteudo.kits) || []).filter(function(k){ return k && ls[k.lid] && (SO_VER[k.status] || ((k.status==="retirado" || k.status==="acertado") && ls[k.lid] >= ini7)) && s(k.codRev) && !k.emitidoDm; })
    .map(function(k){ return {kit:k, data:ls[k.lid]}; });
}

// AUDITORIA (só leitura): todos os kits das listagens de `de` até `ate` (qualquer situação no Admin), com a situação real pela DevMaster.
// A mesma condicional nova em dois kits vira DIVERGÊNCIA nos dois.
export function auditarKits(conteudo, de, ate, conds){
  var ls = {};
  ((conteudo && conteudo.listagens) || []).forEach(function(l){ var d = dia(l && l.data); if(l && d >= de && d <= ate) ls[l.id] = l; });
  var linhas = ((conteudo && conteudo.kits) || []).filter(function(k){ return k && ls[k.lid]; }).map(function(k){
    var l = ls[k.lid], r = analisarKit(k, dia(l.data), conds);
    return {kitId:k.id, nome:k.rev || "", codigo:s(k.codRev), data:dia(l.data), representante:l.rep || "", admin:k.status || "", montId:k.montId == null ? null : k.montId,
      marcado:k.emitidoDm ? k.emitidoDm.numero : null, situacao:r.situacao, anterior:r.anterior, nova:r.nova, novas:r.novas, motivo:r.motivo};
  });
  var uso = {};
  linhas.forEach(function(x){ if(x.nova) uso[x.nova.numero] = (uso[x.nova.numero] || 0) + 1; });
  linhas.forEach(function(x){ if(x.nova && uso[x.nova.numero] > 1){ x.situacao = "DIVERGENCIA"; x.motivo = "condicional " + x.nova.numero + " serve a mais de um kit"; } });
  return linhas.sort(function(x, y){ return x.data.localeCompare(y.data) || x.representante.localeCompare(y.representante) || x.nome.localeCompare(y.nome); });
}

// grava a marca nos kits achados (cópia nova; status, quantidades e histórico do kit não mudam). Kit já marcado não muda: nada duplica.
export function marcarEmitidos(kits, achados, agora){
  var n = 0;
  var novos = (kits || []).map(function(k){
    var c = k && achados[k.id];
    if(!c || k.emitidoDm || STATUS_A_FAZER.indexOf(k.status) < 0) return k;
    n++;
    return Object.assign({}, k, {emitidoDm:Object.assign({}, c, {conferidoEm:agora})});
  });
  return {kits:novos, marcados:n};
}

// feito na DevMaster: marca gravada no kit, ou achado agora pelo servidor (mapa da última conferência)
// mapa = situação oficial do servidor ({kitId:{s, n, e}}) ou, no formato antigo, {kitId:condicional}
export function situacaoDm(k, mapa){
  if(!k) return "";
  if(k.emitidoDm) return "FEITO";
  var x = mapa && mapa[k.id];
  return x ? (x.s || (x.numero ? "FEITO" : "")) : "";
}
export function kitFeito(k, mapa){ return situacaoDm(k, mapa)==="FEITO"; }

// POR QUE O KIT AINDA NÃO TEM VALOR (07/12/2026, Marcus: "só quando faltar realmente um dado obrigatório"): o valor é automático (reducer KIT_COND_NUMS);
// aqui só se explica o dado que falta, sem inventar valor.
export function motivoSemValor(k){
  var c = (k && k.cond) || {};
  if(k && k.tipoKit && String(k.tipoKit).indexOf("kit_novo")===0) return "Valor com o setor Kit novo";
  if(!(k && k.codRev)) return "Sem código da revendedora · supervisão define o valor";
  if(c.histIncompleto) return "Histórico incompleto · supervisão define o valor";
  var pc = k && k.primeiroCiclo;   // 08/12/2026 (direção): primeira venda abaixo do mínimo
  if(pc && pc.status==="aguardando") return "Aguardando confirmação da representante · vendeu R$ "+Number(pc.vendeu).toLocaleString("pt-BR",{minimumFractionDigits:2})+", faltam R$ "+Number(pc.falta).toLocaleString("pt-BR",{minimumFractionDigits:2});
  if(pc && pc.status==="recusado") return "Recusado pela representante · montagem bloqueada";
  if(c.mediaRegra===4 && !c.mediaN) return "Sem acertos anteriores · supervisão define o valor";
  return "Calculando o valor do kit";
}

// o que ainda pede ação da montagem (inclui a conferência da supervisão)
export var PENDENTE_MONTAGEM = STATUS_A_FAZER.concat(["supervisao"]);

// FILA OPERACIONAL DA MONTADORA (07/12/2026, 3ª decisão do Marcus: "a Pamela deve receber somente a fila operacional efetiva"; substitui "toda pendência antiga").
// Só TAREFA REAL de montagem, da listagem VIGENTE de cada revendedora (código do cadastro, kit.codRev), de hoje em diante:
//   - tarefa = kit liberado para montar (pendente), de volta para ajuste, em montagem, ou à espera só do valor (semvalor, com o motivo na linha).
//     "Aguardando condicionais" (precond, condicional) é pendência do acerto, não da montagem: não entra. Conferência da supervisão e bipagem também não.
//   - kit feito na DevMaster (marca ou situação oficial FEITO) nunca entra;
//   - CICLO: kit de listagem anterior da MESMA revendedora, a menos de DIAS_CICLO dias da listagem mais nova dela, foi substituído (o mesmo ciclo nunca vira duas tarefas);
//   - listagem PASSADA não entra na fila principal (o histórico e as pendências administrativas ficam nas Listagens do Admin). Montagem antiga de verdade em andamento
//     (status montando, não emitida) fica acessível em `excecoes`, à parte, para não perder montagem legítima.
var TAREFA_MONTAGEM = {pendente:1, ajuste:1, montando:1, semvalor:1};
var SEM_KIT_NOVO = {condicional:1, saiu:1};   // o mesmo SEM_KIT de domain/status.js (acerto sem kit novo); copiado aqui porque o servidor também lê este arquivo
export function filaDaMontadora(s0, hoje, mapa){
  var ini = maisDias(hoje, -DIAS_PARA_TRAS);
  var ls = {}; (s0.listagens || []).forEach(function(l){ var d = dia(l.data); if(l && !l.fechada && naOperacao(l) && (!d || d >= ini)) ls[l.id] = l; });
  var dataDe = function(k){ var l = k && ls[k.lid]; return l ? dia(l.data) : ""; };
  // listagem mais nova de cada revendedora (pelo código do cadastro), entre as listagens abertas
  var maisNova = {}; (s0.kits || []).forEach(function(k){ var c = s(k && k.codRev), d = dataDe(k); if(c && d && (!maisNova[c] || d > maisNova[c])) maisNova[c] = d; });
  var substituido = function(k){ var c = s(k.codRev), d = dataDe(k), m = c && maisNova[c]; return !!(m && d && m > d && maisDias(d, DIAS_CICLO) > m); };
  // 07/12/2026 (direção, DOIS FLUXOS): `kits` continua só a TAREFA (Montar, próximo kit); `acompanhar` traz TODAS as revendedoras das mesmas listagens
  // (também aguardando Condicionais, na bipagem e prontas), só para ver o progresso. Nada em `acompanhar` libera montagem.
  var kits = [], excecoes = [], todos = [];
  (s0.kits || []).forEach(function(k){
    if(!k || !ls[k.lid]) return;
    var tarefa = !!TAREFA_MONTAGEM[k.status] && !SEM_KIT_NOVO[k.tipoKit] && situacaoDm(k, mapa)!=="FEITO", d = dataDe(k);   // sem kit novo (só condicional, saída): aparece, nunca vira tarefa
    if(d && d < hoje){ if(tarefa && k.status==="montando") excecoes.push(k); return; }
    if(substituido(k) && k.status!=="montando") return;
    todos.push(k);
    if(tarefa) kits.push(k);
  });
  var naJanela = {}; kits.forEach(function(k){ naJanela[k.lid] = true; });
  var listagens = Object.keys(naJanela).map(function(id){ return ls[id]; });
  var kn = kitsNovosAgendados(s0, hoje, ls);
  var comKit = {}; todos.concat(kn.kits).forEach(function(k){ comKit[k.lid] = true; });
  return {listagens:listagens, kits:kits, naJanela:naJanela, excecoes:excecoes, kitsNovos:kn.resumo,
    acompanhar:{kits:todos.concat(kn.kits), listagens:Object.keys(comKit).map(function(id){ return ls[id] || kn.listagens[id]; })}};
}

// KITS NOVOS AGENDADOS NA TELA DA MONTADORA (07/12/2026, Marcus: "onde estão os kits novos?"). Desde 03/12 (v0.21.398) o Agendar da representante só marca o dia
// da entrega no módulo kn e NÃO cria kit nas Listagens (o kit novo vinha montado pelo setor Kits novos). Aqui o kit novo direcionado e agendado, ainda não entregue
// e sem kit nas Listagens, APARECE (só leitura, nada é gravado) na listagem da representante do dia agendado; agendamento vencido vai para hoje; sem listagem
// nesse dia, um grupo só de leitura. Fica na etapa Condicionais e NUNCA vira tarefa (Montar exige o kit real nas Listagens: sem ele não há trava de concorrência).
var nomeN = function(x){ return String(x || "").normalize("NFD").replace(/[̀-ͯ]/g, "").trim().toLowerCase().replace(/\s+/g, " "); };
export function kitsNovosAgendados(s0, hoje, ls){
  var fonte = (s0.novas && s0.novas.length) ? s0.novas : Object.keys(s0.kn || {}).filter(function(c){ return c.indexOf("k_")===0; }).map(function(c){ return s0.kn[c]; });
  var jaTem = {}; (s0.kits || []).forEach(function(k){ if(k && k.rev) jaTem[nomeN(k.rev)] = true; if(k && k.knId) jaTem["#"+k.knId] = true; });
  var out = [], vls = {}, visto = {}, resumo = {agendados:0, vinculados:0, aparecem:0};
  // o kn guarda o nome curto ("Lysie"); a listagem, o do Agendamento ("Lysie Karine"). Nome curto só vale se UMA representante combinar ("Vanessa" ≠ "Vanessa Alves").
  var reps = {}; (s0.listagens || []).forEach(function(l){ if(l && l.rep) reps[nomeN(l.rep)] = l.rep; });
  var repDe = function(r){ var n = nomeN(r); if(reps[n]) return n;
    var c = Object.keys(reps).filter(function(x){ return x.indexOf(n+" ")===0 || n.indexOf(x+" ")===0; }); return c.length===1 ? c[0] : n; };
  fonte.forEach(function(n){
    if(!n || !n.id || visto[n.id]) return; visto[n.id] = true;
    if(n.status==="na listagem"){ resumo.vinculados++; return; }
    var ag = n.agendamentoApp && dia(n.agendamentoApp.data);
    if(n.status!=="direcionada" || !ag) return;
    resumo.agendados++;
    if(jaTem[nomeN(n.nome)] || jaTem["#"+n.id]){ resumo.vinculados++; return; }   // já tem kit nas Listagens: nunca em dobro
    var alvo = ag < hoje ? hoje : ag, rep = repDe(n.rep);
    var l = Object.keys(ls).map(function(id){ return ls[id]; }).find(function(x){ return nomeN(x.rep)===rep && dia(x.data)===alvo; });
    if(!l){ var vid = "kn|"+rep+"|"+alvo; l = vls[vid] || (vls[vid] = {id:vid, rep:reps[rep] || n.rep, data:alvo, horario:"", virtualKn:true}); }
    out.push({id:"kn:"+n.id, knId:n.id, virtualKn:true, rev:n.nome, tipoKit:n.expositor ? "kit_novo_exp" : "kit_novo", valor:Number(n.valor) || 0, status:"precond", lid:l.id, agendadoPara:ag, repKn:n.rep});
    resumo.aparecem++;
  });
  return {kits:out, listagens:vls, resumo:resumo};
}

// DOIS FLUXOS (07/12/2026, direção da Sorelly; não existe terceiro fluxo "kit pronto"):
//   1) kit novo / kit + acerto: Condicionais → Montagem → Bipagem → Condicionais separadas (referência R$ 7.000 kit novo, R$ 12.000 kit + acerto)
//   2) reposição:               Condicionais → Montagem → Bipagem → Reposição pronta
// A etapa vem do STATUS que já existe (nenhum estado novo). Condicionais é etapa ANTERIOR à montagem: semvalor, precond e condicional ficam nela.
// Emitido na DevMaster (FEITO) não é separação física: mostra à parte e nunca libera Montar (bloqueio contra kit em dobro).
var ETAPA_DO_STATUS = {semvalor:0, precond:0, condicional:0, pendente:1, ajuste:1, montando:1, supervisao:1, montado:2, bipando:2, bipado:3, retirado:3, acertado:3};
export var FIM_DO_FLUXO = {kit:"Condicionais separadas", reposicao:"Reposição pronta"};
export var VALOR_REFERENCIA = {kit_novo:7000, acerto_kit:12000};
export function fluxoDoKit(k, mapa){
  var rep = !!k && k.tipoKit==="reposicao", fim = rep ? FIM_DO_FLUXO.reposicao : FIM_DO_FLUXO.kit, c = (k && k.cond) || {};
  var i = k && ETAPA_DO_STATUS[k.status]!=null ? ETAPA_DO_STATUS[k.status] : 0;
  var etapas = [{rot:"Condicionais", por:c.liberadoPor!=null ? c.liberadoPor : null, ini:null, em:c.liberadoEm || null},
    {rot:"Montagem", por:k && k.montId!=null ? k.montId : null, ini:k && k.iniM || null, em:k && k.fimM || null},
    {rot:"Bipagem", por:k && k.bipId!=null ? k.bipId : null, ini:k && k.iniB || null, em:k && k.fimB || null},
    {rot:fim, por:null, ini:null, em:i===3 ? (k.fimB || null) : null}];
  etapas.forEach(function(x, j){ x.feito = j < i || (j===3 && i===3); x.atual = j===i && i < 3; });
  var semMontagem = !!(k && SEM_KIT_NOVO[k.tipoKit]);   // só condicional / saída: nenhuma etapa inventada
  return {fluxo:rep ? "reposicao" : "kit", fim:fim, etapas:etapas, atual:i, concluido:!semMontagem && i===3, etapaAtual:semMontagem ? "Sem montagem" : i===3 ? fim : etapas[i].rot,
    emitidoDm:situacaoDm(k, mapa)==="FEITO", semMontagem:semMontagem, liberadoParaMontar:!semMontagem && i===1 && k.status!=="supervisao", condicionais:situacaoCondicionais(k)};
}
// SITUAÇÃO DE CONDICIONAIS (07/12/2026, direção): Aguardando condicionais | Condicionais em preparação | Condicionais liberadas.
// Em preparação = alguém já marcou algo na conferência (achei, falta, impressa, pegas). A simples existência de condicional na DevMaster NÃO conta como etapa feita.
var temMarca = function(o){ return !!o && typeof o==="object" && Object.keys(o).some(function(x){ return !!o[x]; }); };
export function situacaoCondicionais(k){
  if(!k) return "";
  if(ETAPA_DO_STATUS[k.status] > 0) return "Condicionais liberadas";
  var c = k.cond || {};
  return c.pegas || temMarca(c.chkB) || temMarca(c.chkM) || temMarca(c.impressas) || temMarca(c.faltas) ? "Condicionais em preparação" : "Aguardando condicionais";
}

// LISTAGENS DO ADMIN (07/12/2026, Marcus: "separação, bipagem e emissão DevMaster são distintas"; "uma condicional não significa bipado").
// etapaMontagem: a etapa da MONTAGEM (separação das peças) e a situação na DEVMASTER, cada uma no seu campo, a partir da MESMA situação oficial da tela da montadora (mapa).
//   montagem: Pendente | Montando | Separado (montado, conferência da supervisão e tudo depois: bipagem, retirada)
//   dm: Feito · cond. N | Conferir (identificação ambígua) | Não emitido (conferido e ainda sem a condicional nova) | Não verificado (DevMaster fora do ar) | "" (fora da conferência)
//   grupo (para os contadores, um por kit): feitos > conferir > montando > separados > pendentes
var SEPARADO = {supervisao:1, montado:1, bipando:1, bipado:1, retirado:1, acertado:1};
export var GRUPOS_MONTAGEM = [["pendentes", "Pendentes"], ["montando", "Montando"], ["separados", "Separados"], ["feitos", "Feitos"], ["conferir", "Conferir"]];
export function etapaMontagem(k, mapa, fora){
  var st = situacaoDm(k, mapa), x = mapa && k ? mapa[k.id] : null, n = k && k.emitidoDm ? k.emitidoDm.numero : x && x.n;
  var montagem = !k ? "" : k.status==="montando" ? "Montando" : SEPARADO[k.status] ? "Separado" : "Pendente";
  var dm = st==="FEITO" ? "Feito"+(n ? " · cond. "+n : "") : st==="DIVERGENCIA" ? "Conferir"
    : st==="PENDENTE" || st==="EM_MONTAGEM" ? "Não emitido" : fora && k && STATUS_A_FAZER.indexOf(k.status) >= 0 ? "Não verificado" : "";
  var grupo = st==="FEITO" ? "feitos" : st==="DIVERGENCIA" ? "conferir" : montagem==="Montando" ? "montando" : montagem==="Separado" ? "separados" : "pendentes";
  return {montagem:montagem, dm:dm, grupo:grupo, sit:st};
}
// contadores das Listagens: contam os MESMOS kits que a lista mostra (cada kit em um grupo só; a soma = total de kits)
export function contarMontagem(kits, mapa, fora){
  var c = {pendentes:0, montando:0, separados:0, feitos:0, conferir:0};
  (kits || []).forEach(function(k){ c[etapaMontagem(k, mapa, fora).grupo]++; });
  return c;
}

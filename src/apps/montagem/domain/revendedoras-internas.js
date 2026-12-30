import { feriadosDe } from "@/apps/montagem/domain/feriados";
// Sorelly Admin — domain/revendedoras-internas.js
// Kits → Atendimento interno → Revendedoras internas. Controle das revendedoras que acertam na própria Sorelly:
// ciclo de acerto (30/45/60 dias), próxima data, agendamento (feito pela agendadora) e mensagens prontas.
// A data do próximo acerto = último acerto + ciclo, a não ser que alguém digite uma data à mão (proximoManual).

var CICLOS = [30, 45, 60];
var SITUACOES = [
  {k:"contatar", t:"A contatar", cor:"bg-muted/60 text-foreground ring-border"},
  {k:"contato", t:"Entrei em contato", cor:"bg-info/15 text-info ring-info/40"},
  {k:"agendada", t:"Agendada", cor:"bg-primary/20 text-primary ring-primary/40"},
  {k:"confirmada", t:"Confirmada na véspera", cor:"bg-success/15 text-success ring-success/40"},
  {k:"lembrete", t:"Lembrete enviado", cor:"bg-success/25 text-success ring-success/50"}
];
var DIAS_ALERTA = 5;   // até 5 dias do vencimento sem contato = linha em alerta

function parteData(iso){ var p = iso.split("-"); return new Date(+p[0], +p[1]-1, +p[2]); }
function isoDe(d){ return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0"); }
function somaDias(iso, n){ var d = parteData(iso); d.setDate(d.getDate()+n); return isoDe(d); }
function diasEntre(deIso, ateIso){ return Math.round((parteData(ateIso).getTime() - parteData(deIso).getTime())/86400000); }
function fmtDataBR(iso){ return iso ? iso.split("-").reverse().join("/") : ""; }

// sem histórico (revendedora nova): vale a data da agenda; ao acertar, o sistema passa a calcular último + ciclo
// Ordem: data digitada à mão › previsão de devolução do kit na DevMaster (já considera fim de semana e feriado) › último acerto + ciclo.
function proximoAcerto(r){ if(r.proximoManual) return r.proximoManual; if(r.proximoDm) return r.proximoDm; var h = r.hist && r.hist[0]; if(h && h.data) return somaDias(h.data, r.ciclo); return r.agend ? r.agend.data : isoDe(new Date()); }
function emAlerta(r, hojeIso){ return r.situacao==="contatar" && diasEntre(hojeIso, proximoAcerto(r)) <= DIAS_ALERTA; }
function primeiroNome(nome){ var p = (nome||"").trim().split(/\s+/)[0] || ""; return p.charAt(0).toUpperCase()+p.slice(1).toLowerCase(); }

// Textos prontos (a agendadora só copia e cola no WhatsApp)
function mensagens(r, hojeIso){
  var nome = primeiroNome(r.nome), venc = fmtDataBR(proximoAcerto(r));
  var ag = r.agend || {}, dataAg = fmtDataBR(ag.data), hora = ag.hora || "";
  return [
    {k:"contato", t:"1º contato (até 5 dias antes)", x:"Olá, "+nome+"! Tudo bem? Aqui é da Sorelly Joias. O seu acerto vence em "+venc+". Vamos agendar o seu atendimento? Me diga qual dia e horário ficam melhores para você."},
    {k:"vespera", t:"Confirmação na véspera", x:"Olá, "+nome+"! Passando para confirmar o seu acerto amanhã"+(dataAg ? ", "+dataAg : "")+(hora ? ", às "+hora : "")+", aqui na Sorelly Joias. Posso confirmar o seu horário?"},
    {k:"dia", t:"Lembrete do dia", x:"Bom dia, "+nome+"! Lembrete: o seu acerto é hoje"+(hora ? ", às "+hora : "")+", aqui na Sorelly Joias. Te esperamos!"}
  ];
}

// Revendedoras internas: agora com dados REAIS (planilha de 14/10/2026), carregados de revendedoras-reais.js; sem o arquivo local a lista fica vazia.
// 28/10/2026 (Marcus): a lista nasce VAZIA. As revendedoras do vendedor Sorelly (02, FE e BY) entram pelo botão "Buscar da DevMaster"; a lista geral vem da aba Revendedoras.
function revInternasDemo(){ return []; }

// Regra do kit novo pela média (14/10/2026): média dos últimos 5 meses (a venda de agora + os 4 meses anteriores; vendas do mesmo mês somam),
// mínimo de R$ 500 de média, e duas vendas seguidas abaixo de R$ 500 já bloqueiam mesmo com média alta. Números vêm do Configurador (cfg.mediaMeses / cfg.mediaMinima).
// Histórico de demonstração (5 meses) para a revendedora que ainda não tem vendas lançadas: valores estáveis a partir do nome. Quando a DevMaster/app informar, vale o real.
function histDemoDe(nome){
  var h = 0; String(nome||"").split("").forEach(function(ch){ h = (h*31 + ch.charCodeAt(0)) % 100003; });
  var base = 1800 + (h%2400), out = [], d = new Date();
  for(var i=1;i<=5;i++){ var m = new Date(d.getFullYear(), d.getMonth()-i, 15); out.push({data:m.toISOString().slice(0,10), venda:Math.round((base*(0.8+((h>>i)%9)/20))/10)*10, demo:true}); }
  return out;
}
// Regra de 27/10/2026 (Marcus): média das 3 últimas vendas = a de agora + as 2 anteriores (ou as 3 mais novas do histórico quando ainda não há venda de agora),
// divide pelas que existem; abaixo de R$ 700 (atendimento Sorelly) o kit novo não libera. Substitui a regra de 5 meses (14/10/2026).
function avaliarKit(hist, vendaAtual, cfg, mesAtual){
  var nVendas = 3, minimo = MEDIA_MINIMA_SORELLY;
  var antes = (hist||[]).filter(function(h){ return h && h.data && h.venda>0 && !(vendaAtual>0 && h.data.slice(0,7)===mesAtual); }).sort(function(a,b){ return b.data.localeCompare(a.data); });   // venda de agora já é deste mês: não conta duas vezes
  var lista = (vendaAtual>0 ? [{mes:mesAtual, venda:vendaAtual, atual:true}] : []).concat(antes.map(function(h){ return {mes:h.data.slice(0,7), venda:h.venda}; })).slice(0, nVendas);
  var media = lista.length ? lista.reduce(function(t,x){ return t+x.venda; }, 0)/lista.length : null;
  var motivo = media===null ? "Sem vendas para calcular" : media<minimo ? "Média abaixo de "+minimo+": não libera" : null;
  return {lista:lista, media:media, liberado:media!==null && !motivo, motivo:motivo, minimo:minimo, nMeses:nVendas};
}

// Média das 3 últimas vendas (regra de 27/10/2026, docs/negocio/MEDIA-DE-VENDAS.md): do histórico, só vendas > 0, divide pelas que existem.
// Valor do próximo kit = faixa da tabela do Configurador (a que estiver em uso) para essa média. Sem média: null.
function mediaTres(hist){
  var v = (hist||[]).filter(function(h){ return h && h.venda>0; }).slice(0,3).map(function(h){ return h.venda; });
  return v.length ? {media:v.reduce(function(t,x){ return t+x; }, 0)/v.length, n:v.length} : null;
}
var MEDIA_MINIMA_SORELLY = 700;   // atendimento Sorelly: média das 3 últimas vendas abaixo de R$ 700 = kit novo não liberado (MEDIA-DE-VENDAS.md)
function kitDaMedia(media, cfg){
  cfg = cfg || {}; if(media==null || media<MEDIA_MINIMA_SORELLY) return null;
  var tab = ((cfg.tabelaAtiva==="baixo" ? cfg.tabelaKitBaixo : cfg.tabelaKit) || []).slice().sort(function(a,b){ return b.min-a.min; });
  var f = tab.find(function(x){ return media>=x.min; }); return f ? f.kit : null;
}

// ── Registro de contatos (Tamara, 28/10/2026) ──
// Hoje a Tamara escreve no campo "Obs. Gerais" de CADA condicional da DevMaster, uma linha por contato: "27/10 TAMARA: ACERTO FICOU AGENDADO PARA DIA 28/11 ÀS 08H".
// Aqui o registro é UM SÓ por revendedora (cadastro da cliente, com todas as condicionais dentro) e ESTRUTURADO: tipo + motivo em caixas, sem escrever.
// Análise de 6.329 anotações de 798 revendedoras: docs/negocio/REGISTRO-DE-CONTATOS-ANALISE.md. As linhas antigas da DevMaster entram como histórico (origem "devmaster")
// já classificadas nas mesmas opções; os registros novos (origem "sistema") são feitos aqui. A mesma frase em várias condicionais da mesma cliente entra uma vez só.
var TIPOS_REG = [
  {k:"contato", t:"Entrei em contato", cor:"k-out"},
  {k:"t1", t:"1ª tentativa de contato para acerto", cor:"k-t"}, {k:"t2", t:"2ª tentativa de contato para acerto", cor:"k-t"}, {k:"t3", t:"3ª tentativa de contato para acerto", cor:"k-t"},
  {k:"sem_retorno", t:"Sem retorno", cor:"k-falt"},
  {k:"marcado", t:"Acerto marcado", cor:"k-ag", pedeData:true},
  {k:"remarcado", t:"Remarcado", cor:"k-des", pedeData:true, pedeMotivo:true, multa:true},
  {k:"nao_veio", t:"Não veio / faltou", cor:"k-falt", pedeMotivo:true, multa:true},
  {k:"desmarcado", t:"Desmarcado", cor:"k-des", pedeMotivo:true, multa:true},
  {k:"quer_vir", t:"Quer vir na empresa (sem data)", cor:"k-out"},
  {k:"rep_kit", t:"Representante pediu o kit", cor:"k-rep"},
  {k:"ciclo", t:"Mudou o ciclo", cor:"k-extra", pedeCiclo:true},
  {k:"troca", t:"Troca pendente", cor:"k-out"},
  {k:"passou", t:"Passou para outra pessoa", cor:"k-out"},
  {k:"regras", t:"Regras novas enviadas", cor:"k-ag"},
  {k:"marca", t:"Marca da cliente (funcionária, Veneziana…)", cor:"k-out"},
  {k:"outro", t:"Outro", cor:"k-out"}
];
var MOTIVOS_REG = ["Saúde","Família ou filho","Viagem","Trabalho","Transporte","Esqueceu ou imprevisto","Sem dinheiro","Clima","Mudança","Outro"];
var AUTORIZADORES = ["Marcus","Lucas","Nickolas","Ana Maria"];
var tipoReg = function(k){ return TIPOS_REG.find(function(x){ return x.k===k; }) || TIPOS_REG[TIPOS_REG.length-1]; };

var RX_LINHA = /^\s*(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\s+([A-Za-zÀ-ÿ]{2,20})\s*[;:]+\s*(.*)$/;
function dataDaLinha(dia, mes, ano, hojeIso){
  var h = parteData(hojeIso), a = ano ? (ano.length===2 ? 2000+Number(ano) : Number(ano)) : h.getFullYear();
  var d = new Date(a, mes-1, dia);
  if(!ano && d.getTime() > h.getTime()+7*86400000) d = new Date(a-1, mes-1, dia);   // sem ano e no futuro distante = é do ano passado
  return isoDe(d);
}
function semAcento(t){ return String(t||"").toUpperCase().normalize("NFD").replace(/[̀-ͯ]/g, ""); }
var MOTIVO_RX = [["Saúde",/DOENT|DOENCA|SAUDE|HOSPITAL|\bUTI\b|TRATAMENTO|CIRURGIA|MEDIC|REMEDIO|INTERNAD|COVID|GRIPE|ATESTADO|GESTANT|GRAVIDA|BEBE|NASCEU|PARTO|ACIDENTE/],["Clima",/CHUV|TEMPO (ESTA )?(FEIO|RUIM)|TEMPORAL|ALAGAD/],
  ["Família ou filho",/FILH[OA]|CRIANCA|FAMILIA|FALEC|LUTO|VELORIO|ENTERRO|MARIDO|ESPOSO|\bMAE\b|\bPAI\b/],["Viagem",/VIAGEM|VIAJ|FORA DA CIDADE|FERIAS|CARNAVAL/],["Trabalho",/TRABALH|SERVICO|PLANTAO|ESCALA|EXPEDIENTE|FOLGA/],
  ["Transporte",/CARRO|ONIBUS|MOTO\b|TRANSPORTE|ESTRAGOU|PNEU|SEM CONDUCAO/],["Sem dinheiro",/SEM DINHEIRO|NAO TEM DINHEIRO|NAO TERIA O DINHEIRO|PAGAMENTO DAS CLIENTES|FINANCEIR/],["Esqueceu ou imprevisto",/ESQUEC|CONFUND|COMPROMISSO|IMPREVISTO/],["Mudança",/MUDANCA|MUDOU|MUDANDO/]];
var RX_AUT = /AUT\w*\.? (?:POR )?(MARCUS|LUCAS|NICKOLAS|ANAMARIA|ANA MARIA|MARCO)|(MARCUS|LUCAS|NICKOLAS|ANAMARIA) AUTORIZ|AUTO (MARCUS|LUCAS)|PEDIU (?:ESSA DATA )?PARA (MARCUS|LUCAS)/;
// dia e hora de um texto: "PARA O DIA 28/11 AS 14:30H", "VEM NA EMPRESA 06/03 - 13:00", "VEM HOJE DIA 10/08 ÀS 13H", "AGENDAR PARA 19/02"
var RX_DIA = /(?:AGEND\w*|PARA|VEM NA EMPRESA|VEM HOJE|VEM AMANHA|DIA)\s*(?:O\s+)?(?:AMANHA\s+)?(?:DIA\s+)?(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?/;
function diaHoraDoTexto(texto, baseIso){
  var t = semAcento(texto), m = t.match(RX_DIA); if(!m) return null;
  var base = parteData(baseIso || isoDe(new Date())), ano = m[3] ? (m[3].length===2 ? 2000+Number(m[3]) : Number(m[3])) : base.getFullYear();
  var d = new Date(ano, m[2]-1, m[1]); if(!m[3] && baseIso && d.getTime() < base.getTime()-30*86400000) d = new Date(ano+1, m[2]-1, m[1]);   // linha sem data: ano de hoje, sem virar o ano
  var resto = t.slice(m.index+m[0].length), h = resto.match(/(\d{1,2})\s*(?::\s*(\d{2}))?\s*(?:H\b|HORAS?)|\bAS\s*(\d{1,2})(?:\s*:\s*(\d{2}))?|^\W*(\d{1,2})\s*:\s*(\d{2})/);
  var hh = h ? (h[1]||h[3]||h[5]) : null, mm = h ? (h[2]||h[4]||h[6]||"00") : "00";
  return {dia:isoDe(d), hora:hh ? String(hh).padStart(2,"0")+":"+String(mm).padStart(2,"0") : ""};
}
// Classifica UMA linha de anotação nas opções do card (tipo, motivo, autorizado por, isenta, dia/hora, ciclo)
function classificarLinha(texto, dataIso){
  var t = semAcento(texto), dh = diaHoraDoTexto(texto, dataIso), r = {tipo:"outro", motivo:"", autorizado:"", isenta:false, dia:"", hora:"", ciclo:0};
  var multaTxt = /MULTA|\+ ?\d+ ?%/.test(t);
  if(/DESMARC|CANCEL/.test(t)) r.tipo = "desmarcado";
  else if(/NAO CONSEGU\w+ (VIR|CHEGAR|COMPARECER)|NAO (VEIO|COMPARECEU|VAI CONSEGUIR VIR|PODE VIR)|FALTOU|NAO APARECEU|NAO CONSEGUE VIR/.test(t) && !/REAGEND|REMARC/.test(t)) r.tipo = dh && /AGENDAD|AGENDAO|VEM NA EMPRESA/.test(t) ? "remarcado" : "nao_veio";
  // 22/12/2026 (caso Heliton): "CLIENTE 45 DIAS - DATA ALTERADA" é a data mudada pelo ciclo da cliente (30/45/60/90 dias ou mais prazo), não remarcação: não tem multa
  else if(/\b(30|45|60|90) DIAS\b|MAIS PRAZO|MAIOR PRAZO/.test(t) && /DATA ALTERADA|ALTERAD[OA] (A )?DATA|ALTERACAO DE DATA|MUDOU (A )?DATA/.test(t) && !/REAGEND|REMARC|ADIAD/.test(t)) r.tipo = "ciclo";
  else if(/REAGEND|REMARC|DATA ALTERADA|ALTERAD[OA] (A )?DATA|ALTERACAO DE DATA|MUDOU (A )?DATA|ADIAD|REAGENDAO/.test(t)) r.tipo = "remarcado";
  else if(/REP\.? (SOLICITOU|SOLITOU|PEDIU)|KIT COM A REP|REPRESENTANTE (VAI|FARA|INFORMOU)/.test(t)) r.tipo = "rep_kit";
  else if(/AGENDAD|AGENDAO|AGENDOU|VEM NA EMPRESA|VAI VIR|VEM HOJE|VEM AMANHA|\bAGENDAR\b/.test(t) && dh) r.tipo = "marcado";
  else if(/\b(30|45|60|90) DIAS\b|MAIS PRAZO|MAIOR PRAZO|SOLICITOU ALTERACAO/.test(t)) r.tipo = "ciclo";
  else if(/TEM TROCA|TROCA/.test(t)) r.tipo = "troca";
  else if(/PASSEI PARA|PASSADO PARA|REPASSADO PARA|TRANSFERIDO PARA|ALTERAD[OA] DE/.test(t)) r.tipo = "passou";
  else if(/QUER VIR|QUER VIM|VIR NA EMPRESA|VEM NA EMPRESA|VEM FAZER|ACERTO NA EMPRESA/.test(t)) r.tipo = "quer_vir";
  else if(/NAO (RESPONDE|ATENDE|RETORN|VISUALIZ|RESPONDEU|ATENDEU|DA RETORNO)|SEM RETORNO|SEM RESPOSTA|CAIXA POSTAL|NUMERO (ERRADO|NAO EXISTE|INEXISTENTE)/.test(t)) r.tipo = "sem_retorno";
  else if(/ENTREI EM CONTATO|ENTROU EM CONTATO|JA ENTREI|CONTATO/.test(t)) r.tipo = "contato";
  else if(/^\W*(FUNC|FUCION|VENEZIANA)/.test(t)) r.tipo = "marca";
  if(dh && (r.tipo==="marcado" || r.tipo==="remarcado")){ r.dia = dh.dia; r.hora = dh.hora; }
  var cm = t.match(/\b(30|45|60|90) DIAS\b/); if(cm) r.ciclo = Number(cm[1]);
  var am = t.match(RX_AUT); if(am){ var n = am[1]||am[2]||am[3]||am[4]; r.autorizado = n==="ANAMARIA" || n==="ANA MARIA" ? "Ana Maria" : n==="MARCO" ? "Marcus" : n.charAt(0)+n.slice(1).toLowerCase(); }
  var ms = MOTIVO_RX.find(function(x){ return x[1].test(t); }); if(ms) r.motivo = ms[0];
  r.isenta = !!r.autorizado && (r.tipo==="remarcado" || r.tipo==="nao_veio" || r.tipo==="desmarcado") && !multaTxt;
  return r;
}
// Separa o texto de uma ou mais condicionais em contatos estruturados. Linha sem data continua o contato anterior.
function parseObs(textos, hojeIso){
  var vistos = {}, out = [];
  [].concat(textos||[]).forEach(function(tx){
    var atual = null;
    String(tx||"").split(/\r?\n/).forEach(function(l){
      if(!l.trim()) return;
      var m = l.match(RX_LINHA);
      if(m){ atual = {data:dataDaLinha(+m[1], +m[2], m[3], hojeIso), autor:m[4].charAt(0).toUpperCase()+m[4].slice(1).toLowerCase(), texto:m[5].trim(), origem:"devmaster"}; out.push(atual); }
      else if(atual){ atual.texto += " "+l.trim(); }
      else { atual = {data:null, autor:"", texto:l.trim(), origem:"devmaster"}; out.push(atual); }
    });
  });
  out.forEach(function(c){ Object.assign(c, classificarLinha(c.texto, c.data || null), {por:c.autor, quem:c.autor}); });
  return out.filter(function(c){ var k = (c.data||"")+"|"+c.autor.toLowerCase()+"|"+c.texto.toLowerCase(); if(vistos[k]) return false; vistos[k] = 1; return true; })
    .sort(function(a,b){ return (b.data||"").localeCompare(a.data||""); });   // mais novo primeiro
}
// Marcação em vigor: vale o contato mais novo entre marcado, remarcado, desmarcado e não veio (os dois últimos limpam a data). Contato sem campos usa o texto.
function agendadoDe(contatos){
  var lista = (contatos||[]).slice().sort(function(a,b){ return (b.data||"").localeCompare(a.data||""); });
  for(var i=0;i<lista.length;i++){
    var c = lista[i], tp = c.tipo, dia = c.dia, hora = c.hora;
    if(!tp){ var cl = classificarLinha(c.texto, c.data); tp = cl.tipo; dia = cl.dia; hora = cl.hora; }
    if(tp==="desmarcado" || tp==="nao_veio") return null;
    if((tp==="marcado" || tp==="remarcado") && dia) return {data:dia, hora:hora || "08:00"};
  }
  return null;
}
// Situação sugerida pelo que está registrado: agendada (data futura), entrei em contato ou a contatar. Só vale para quem a agendadora ainda não mexeu.
function situacaoDoRegistro(contatos, hojeIso){
  var ag = agendadoDe(contatos);
  if(ag && ag.data >= hojeIso) return "agendada";
  return (contatos||[]).length ? "contato" : "contatar";
}
// Remarcações que pesam no acerto: remarcado, não veio e desmarcado SEM isenção, desde o último acerto (sem acerto na lista: últimos 60 dias).
var TIPOS_MULTA = {remarcado:1, nao_veio:1, desmarcado:1};
function remarcacoesDoCiclo(registro, desdeIso, hojeIso){
  var corte = desdeIso || somaDias(hojeIso || isoDe(new Date()), -60);
  // A MESMA ocorrência gravada duas vezes (mesmo dia, tipo, nova data e hora) conta UMA vez só: caso da Carolina, 12/11/2026, em que o "desmarcado" de 10/11 foi cobrado como 1ª e 2ª vez (−8% e −50% em vez de −5% e −15%).
  var visto = {};
  var l = (registro||[]).filter(function(c){ if(!(TIPOS_MULTA[c.tipo] && (c.data||"") >= corte)) return false;
    var k = [c.data, c.tipo, c.dia||"", c.hora||""].join("|"); if(visto[k]) return false; visto[k] = true; return true; });
  // 21/12/2026 (caso Eduarda Portella): a linha da DevMaster e a do sistema do MESMO dia e tipo são a mesma ocorrência, mesmo com a hora mudada depois
  // (sistema 21/12 13:30 isenta x DevMaster 21/12 12:30 com multa = cobrava −5% e −15% de uma remarcação autorizada). Vale a do sistema; isenta se uma das duas for.
  var chave = function(c){ return (c.data||"")+"|"+c.tipo; }, doSistema = {}, dmIsenta = {};
  l.forEach(function(c){ if(c.origem==="devmaster"){ if(c.isenta) dmIsenta[chave(c)] = 1; } else doSistema[chave(c)] = 1; });
  return l.filter(function(c){ return !(c.origem==="devmaster" && doSistema[chave(c)]); })
    .map(function(c){ return c.origem!=="devmaster" && !c.isenta && dmIsenta[chave(c)] ? Object.assign({}, c, {isenta:true}) : c; });
}
// Escada da regra do sistema (domain/consignado.js, REMARCACAO; Marcus confirmou em 28/10/2026): 1ª −5 pontos de comissão e −15% de brinde; 2ª −8 e −50%; 3ª ou mais −15 e −100%. Isenta não conta nem sobe a escada.
var ESCADA = [{comissaoPct:5, brindePct:15}, {comissaoPct:8, brindePct:50}, {comissaoPct:15, brindePct:100}];
function multaDaVez(vez){ return vez<1 ? {comissaoPct:0, brindePct:0} : ESCADA[Math.min(vez, ESCADA.length)-1]; }
function resumoMulta(registro, desdeIso, hojeIso){
  var l = remarcacoesDoCiclo(registro, desdeIso, hojeIso), cobr = l.filter(function(c){ return !c.isenta; }).length;
  return {total:l.length, cobraveis:cobr, isentas:l.length-cobr, atual:multaDaVez(cobr), proxima:multaDaVez(cobr+1)};
}
// Remarcações que valem no ATENDIMENTO interno (Majorry, 10/12/2026, COR-1012-ZC6C: a ficha da revendedora mostrava "1 com multa" e o atendimento cobrava a comissão cheia).
// O atendimento só copiava a lista ao ser criado por "Incluir na listagem"; criado pela agenda (REVINT_ATENDER) ou com a remarcação vinda da DevMaster depois, ficava vazio.
// Agora a fonte é a mesma da ficha (registro da agendadora + linhas da DevMaster, desde a última venda ANTES do dia do atendimento). Atendimento já acertado: vale a lista guardada nele.
function remarcacoesDoAtendimento(it, revInternas){
  if(!it) return [];
  var guardada = it.remarcacoesLista || [];
  if(it.status==="acertado") return guardada;
  var r = (revInternas||[]).find(function(x){ return x.id===it.revIntId || (!!x.internoId && x.internoId===it.id); });
  if(!r) return guardada;
  var dia = it.data || isoDe(new Date()), ant = (r.hist||[]).filter(function(h){ return h && h.data && h.data<dia; })[0];
  // 28/12/2026 (caso Kauane Belizario): o atendimento criado em outubro, nunca finalizado no admin, foi reaproveitado em dezembro e trazia a remarcação de 27/10 (−5% e −15%).
  // Remarcação guardada de antes da última venda é de um ciclo que já fechou: não vale neste acerto.
  if(ant) guardada = guardada.filter(function(g){ return !(g && g.em>0) || g.em >= Date.parse(ant.data+"T00:00:00"); });
  var lista = remarcacoesDoCiclo(r.registro, ant ? ant.data : null, dia).map(function(c){ return {isenta:!!c.isenta, motivo:c.isenta ? (c.motivo||c.autorizado||"autorizada") : "", em:Date.parse((c.data||dia)+"T12:00:00"), origem:c.origem||""}; });
  return lista.length>=guardada.length ? lista : guardada;   // nunca perde uma remarcação que já estava no atendimento
}
// Textos prontos que a Tamara copia: aviso de remarcação (com a multa) e envio das regras novas
function avisoRemarcacao(r, c, hojeIso){
  var nome = primeiroNome(r.nome), res = resumoMulta(r.registro, (r.hist && r.hist[0] && r.hist[0].data) || null, hojeIso);
  var quando = c && c.dia ? fmtDataBR(c.dia)+(c.hora ? " às "+c.hora : "") : "a nova data combinada";
  // Desmarcou ou não veio: texto próprio. Os horários são apertados, por isso cancelar no dia ou faltar tem multa (mesma escada da remarcação).
  if(c && (c.tipo==="desmarcado" || c.tipo==="nao_veio")){
    var vez = res.cobraveis, mm = res.atual, pp = res.proxima, fato = c.tipo==="nao_veio" ? "Você não veio no horário combinado do seu acerto." : "Seu acerto foi desmarcado.";
    var ini = "Olá, "+nome+"! "+fato+" Na Sorelly Joias os horários são muito apertados, e cada horário é reservado só para você. ";
    if(c.isenta) return ini+"Este caso foi autorizado"+(c.autorizado ? " por "+c.autorizado : "")+" e não tem multa. Vamos combinar agora a sua nova data?";
    return ini+"Pelas regras do consignado, esta é a "+vez+"ª ocorrência (remarcação, falta ou cancelamento) e tem multa de "+mm.comissaoPct+"% na comissão e "+mm.brindePct+"% no brinde. A próxima terá multa de "+pp.comissaoPct+"% na comissão e "+pp.brindePct+"% no brinde. Motivo de saúde ou emergência com comprovante não tem multa: é só enviar o comprovante. Vamos combinar agora a sua nova data?";
  }
  var base = "Olá, "+nome+"! Seu acerto foi remarcado para "+quando+", aqui na Sorelly Joias. ";
  if(c && c.isenta) return base+"Esta remarcação foi autorizada"+(c.autorizado ? " por "+c.autorizado : "")+" e não tem multa. Combinado? Te esperamos!";
  var m = res.atual, p = res.proxima;
  return base+"Pelas regras do consignado, esta é a "+res.cobraveis+"ª remarcação e tem multa de "+m.comissaoPct+"% na comissão e "+m.brindePct+"% no brinde. Se não vier nesta data, a próxima remarcação terá multa de "+p.comissaoPct+"% na comissão e "+p.brindePct+"% no brinde. Posso confirmar o seu horário?";
}
function mensagemRegras(r, origem){
  return "Olá, "+primeiroNome(r.nome)+"! As regras do consignado foram atualizadas e já valem para o seu acerto. O que mudou:\n\n• *Prazo do acerto:* depois da data marcada você tem 5 dias úteis. A partir do 6º, perde 1% de comissão e 1% de brinde por dia.\n• *Remarcar ou cancelar:* avisando com 10 dias ou mais de antecedência não tem multa (uma vez por kit).\n• *Valor pendente:* multa de 10%. Para levar kit novo, pague 80% ou mais e negocie o resto na hora (até 2 parcelas).\n\nO guia completo está aqui: "+(origem||"")+"/regras/GUIA-DA-REVENDEDORA.pdf\nQualquer dúvida, é só me chamar!";
}

// ── Regras da agenda (Marcus, 28/10/2026) ──
// Até 3 revendedoras no MESMO horário e até 15 por dia, horários de 1 hora das 08h às 18h (inclui 11h–12h e 12h–13h).
// Sábado: marca até as 17h (era até as 11h), no máximo 15 no dia (era 9) — ambos mudados em 03/12/2026. Domingo: sem atendimento, não marca nada.
var CAP_HORA = 3;
// horários de meia em meia hora (Tamara, 03/11/2026: 08:00, 08:30, 09:00...). Os limites (3 por horário, 15 por dia) ficam como estavam e serão revistos com ela.
var HORAS_AGENDA = ["08:00","08:30","09:00","09:30","10:00","10:30","11:00","11:30","12:00","12:30","13:00","13:30","14:00","14:30","15:00","15:30","16:00","16:30","17:00","17:30"];
function diaDaSemana(iso){ return parteData(iso).getDay(); }
// Feriados (Deysiane, 01/11/2026): vêm do RH (config.feriados) e fecham a agenda como o domingo. App.js chama definirFeriadosAgenda a cada mudança do RH.
var FERIADOS_AG = {};
function definirFeriadosAgenda(lista){ var m = {}; (lista||[]).forEach(function(f){ if(f && f.data) m[f.data] = f.nome || "Feriado"; }); FERIADOS_AG = m; }
function feriadoDe(iso){ return FERIADOS_AG[iso] || ""; }
// 03/12/2026 (Marcus): sábado vai até as 17h (último horário 16:30–17:00); antes só até as 11h
var FIM_SABADO = "17:00";
// DOMINGO ABERTO (suporte, 18/12/2026: o Atendimento pediu a agenda de domingo 20/12 aberta). Domingo listado aqui abre como o sábado: 08:00 às 17h, 15 no dia, 3 por horário.
// Só a agenda abre: o prazo do acerto continua contando só dias úteis (ehDiaUtil não muda).
var DOMINGOS_ABERTOS = {"2026-12-20":"Domingo aberto (atendimento de dezembro)"};
function domingoAberto(iso){ return DOMINGOS_ABERTOS[iso] || ""; }
function fechadoDomingo(iso){ return diaDaSemana(iso)===0 && !domingoAberto(iso); }
function horasDoDia(iso){ var w = diaDaSemana(iso); return fechadoDomingo(iso) || feriadoDe(iso) ? [] : w===6 || w===0 ? HORAS_AGENDA.filter(function(h){ return h<FIM_SABADO; }) : HORAS_AGENDA; }
// 03/12/2026 (Marcus): sábado passou de 9 para 15 no dia, igual aos outros dias (3 por horário)
function capacidadeDia(iso){ return fechadoDomingo(iso) || feriadoDe(iso) ? 0 : 15; }
// marcadas num dia: [{r, hora}] vindas de r.agend (dia e hora marcados na revendedora)
function marcadasDoDia(lista, iso){ return (lista||[]).filter(function(r){ return r.agend && r.agend.data===iso; }).map(function(r){ return {r:r, hora:r.agend.hora}; }); }
function vagasDoDia(lista, iso){ return capacidadeDia(iso) - marcadasDoDia(lista, iso).length; }
// pode marcar naquele dia e horário? Devolve "" se pode, ou o motivo de não poder. "ignorarId" = a própria revendedora (remarcar o mesmo horário não conta duas vezes)
// ── PRAZO DO ACERTO EM DIAS ÚTEIS (regra de 11/11/2026; docs/negocio/REGRA-CANCELAMENTO-E-REMARCACAO.md) ──
// Dia útil = segunda a sexta, sem feriado (os feriados vêm do RH, definirFeriadosAgenda). O relógio conta do PRIMEIRO dia marcado do ciclo; sem dia marcado, da data do kit (acerto previsto).
var PRAZO_UTEIS = 5, JURIDICO_UTEIS = 30, ANTECEDENCIA_LIVRE = 10;
function ehDiaUtil(iso){ var w = diaDaSemana(iso); return w!==0 && w!==6 && !feriadoDe(iso) && !feriadosDe(String(iso).slice(0, 4))[iso]; }   // 28/11/2026: além dos feriados lançados no RH, valem os de Curitiba (nacionais, do Paraná e da cidade), mesmo que o RH não tenha lançado
function diasUteisDepois(deIso, ateIso){ if(!deIso || !ateIso || ateIso<=deIso) return 0; var n = 0, d = deIso, guarda = 0; while(d<ateIso && guarda++<800){ d = somaDias(d, 1); if(ehDiaUtil(d)) n++; } return n; }   // conta os dias úteis DEPOIS de "de", até "ate" (inclusive)
function somaDiasUteis(iso, n){ var d = iso, guarda = 0; while(n>0 && guarda++<800){ d = somaDias(d, 1); if(ehDiaUtil(d)) n--; } return d; }
// o ciclo começa na data do KIT ATUAL (condicional aberto) ou no último acerto, o que for mais novo. Correção de 11/11/2026: quem já fez o acerto e pegou kit novo continua com a data marcada antiga guardada;
// sem olhar a data do kit, o sistema contava atraso de um acerto que já tinha acontecido.
function kitDesde(r){ var c = (r.conds||[]).filter(function(x){ return x.t!=="Expositor" && x.e; }).sort(function(a, b){ return (a.e||"").localeCompare(b.e||""); }), kp = c.find(function(x){ return x.t==="Kit principal"; }) || c[0]; return kp ? kp.e : ""; }
function cicloDe(r){ var h = (r.hist && r.hist[0] && r.hist[0].data) || "", k = kitDesde(r); return k>h ? k : h; }
// primeiro dia marcado deste ciclo: o guardado (r.primeira), senão o registro mais antigo com data marcada, senão o que está agendado agora
function primeiroMarcado(r){
  // 30/12/2026 (caso Evellyn): "marcado" registrado na ficha para visita de reposição/indicação guarda o tipo (atend) e não conta como dia marcado do acerto
  var desde = cicloDe(r); if(r.primeira && r.primeira.dia && (r.primeira.desde||"")===desde && r.primeira.dia>desde && (!r.primeira.atend || tipoContaPrazo(r.primeira.atend))) return r.primeira.dia;   // só vale data marcada DEPOIS do começo do ciclo
  var l = (r.registro||[]).filter(function(c){ return (c.tipo==="marcado" || c.tipo==="remarcado") && c.dia && c.dia>desde && (c.data||"")>=desde && (!c.atend || tipoContaPrazo(c.atend)); }).sort(function(a, b){ return (a.data||"").localeCompare(b.data||"") || (a.ts||0)-(b.ts||0); });
  return l.length ? l[0].dia : (r.agend && r.agend.data && r.agend.data>desde && tipoContaPrazo(r.tipoAtend) ? r.agend.data : "");   // 14/12/2026: visita de reposição/indicação agendada não é dia marcado de acerto
}
// 14/12/2026 (caso Maria Luysa): só atendimento que acerta o kit conta como dia marcado do prazo. Reposição, indicação, kit novo, troca e atacado não.
function tipoContaPrazo(tipo){ var t = tipo || "acerto"; return t==="acerto" || t==="acerto_kit" || t==="retornando"; }
function referenciaPrazo(r){ return primeiroMarcado(r) || proximoAcerto(r); }
// dias úteis de atraso de um acerto feito em dataAcerto (0 = dentro da data)
function atrasoUteisDe(r, dataAcerto){ var ref = referenciaPrazo(r); return ref ? diasUteisDepois(ref, dataAcerto) : 0; }
// para a lista: até quando o acerto sai sem acréscimo e como está hoje. k: futuro | prazo (1º e 2º dia) | alerta (3º ao 5º) | estourou | juridico
function prazoAcerto(r, hojeIso){
  var ref = referenciaPrazo(r); if(!ref) return null; var ate = somaDiasUteis(ref, PRAZO_UTEIS), u = diasUteisDepois(ref, hojeIso);
  if(hojeIso<=ref) return {ref:ref, ate:ate, uteis:0, k:"futuro", txt:fmtDataBR(ate).slice(0, 5)};
  if(u>JURIDICO_UTEIS) return {ref:ref, ate:ate, uteis:u, k:"juridico", txt:"Jurídico · "+u+"º dia útil"};
  if(u>PRAZO_UTEIS) return {ref:ref, ate:ate, uteis:u, k:"estourou", txt:fmtDataBR(ate).slice(0, 5)+" · passou "+(u-PRAZO_UTEIS)+" (−"+(u-PRAZO_UTEIS)+"%)"};
  return {ref:ref, ate:ate, uteis:u, k:u>=3 ? "alerta" : "prazo", txt:fmtDataBR(ate).slice(0, 5)+" · "+(PRAZO_UTEIS-u===0 ? "último dia" : "faltam "+(PRAZO_UTEIS-u))};
}
// remarcar ou desmarcar com 10 dias ou mais de antecedência não tem multa, UMA vez por ciclo
function remarcacaoLivre(r, tipo, hojeIso){
  if((tipo!=="remarcado" && tipo!=="desmarcado") || !r.agend || !r.agend.data) return false;
  if(diasEntre(hojeIso, r.agend.data)<ANTECEDENCIA_LIVRE) return false; var desde = cicloDe(r);
  return !(r.registro||[]).some(function(c){ return c.livre && (c.data||"")>=desde; });
}

function motivoNaoMarcar(lista, iso, hora, ignorarId){
  var w = diaDaSemana(iso); if(feriadoDe(iso)) return "Feriado ("+feriadoDe(iso)+"): sem atendimento."; if(fechadoDomingo(iso)) return "Domingo: sem atendimento.";
  if(horasDoDia(iso).indexOf(hora)<0) return w===6 ? "Sábado só marca até as 17h." : w===0 ? "Domingo aberto só marca até as 17h." : "Horário fora do atendimento.";
  var outros = marcadasDoDia((lista||[]).filter(function(r){ return r.id!==ignorarId; }), iso);
  if(outros.length>=capacidadeDia(iso)) return "Dia lotado ("+capacidadeDia(iso)+" marcadas).";
  if(outros.filter(function(x){ return x.hora===hora; }).length>=CAP_HORA) return "Horário cheio ("+CAP_HORA+" no mesmo horário).";
  return "";
}

// Condicionais REAIS da DevMaster para a calculadora (Marcus, 18/11/2026): vêm todas (kit principal e expositor), com data de saída, peças e valor; a funcionária marca (cobrar) só as que está cobrando.
function condsDaDevmaster(conds){ return (conds||[]).map(function(c){ return {numero:String(c.n||""), valor:c.v||0, pecas:c.p||0, saida:c.e||"", prevista:c.d||"", tipo:c.t||"", cobrar:false, dm:true}; }); }
// Item da agenda da Atendimento Sorelly criado a partir de uma agendada (a condicional vem da DevMaster; aqui é inventada para testar a calculadora)
function internoDeAgendada(r, versaoId, agora, extra){
  var n = r.id.replace("RI","");
  var venda = (r.hist[1] && r.hist[1].venda) || (r.hist[0] && r.hist[0].venda) || 1500;
  return Object.assign({id:"I"+agora+n, nome:r.nome, fone:(r.contatos[0]||{}).fone||"", devmaster:"", data:r.agend.data, hora:r.agend.hora,
    condicionais:[{numero:String(90000+Number(n)*173), valor:Math.round(venda*1.35/10)*10, pecas:30+Number(n)*3}], obs:"Agendada em Revendedoras internas", remarcacoesLista:[],
    status:"agendado", regrasVersaoId:versaoId||null, criadoPor:"Agendamento", criadoEm:agora, vendaApp:0, vendaFonte:"app_revendedora",
    vendasAnt:[r.hist[1] && r.hist[1].venda, r.hist[2] && r.hist[2].venda].filter(function(v){ return v>0; }), revIntId:r.id}, extra||{});
}
// UM ATENDIMENTO POR DIA (Leonardo, 08/12/2026; relatório do Atendimento de 28/11 a 08/12, itens 17, 18 e 20).
// Antes o código do atendimento era só "IRV" + código da revendedora. No mês seguinte a agenda abria o atendimento do mês ANTERIOR (já acertado, com outros valores,
// "atendido por outra atendente") e o servidor recusava o acerto novo (mesmo atendimento). Agora o dia entra no código: IRV + código + D + AAAAMMDD.
function idAtendimentoDoDia(revId, dataIso){ return "IRV"+revId+"D"+String(dataIso||"").replace(/-/g, ""); }
// o que a atendente marca ao começar (hora, quem abriu, quem bipou, formulário em andamento): não passa de um dia para outro
var CAMPOS_INICIO = ["inicio", "inicioTs", "chegada", "chegadaTs", "iniciadoPor", "bipou", "atendeu", "escolhaIni", "escolhaFim", "escolhaAvisoIni", "escolhaAvisoFim", "rascunho", "condOk", "pagAberto", "vendidasTotal"];
// atendimento começado num dia e depois levado para outro (remarcação): o começo antigo não vale para o dia novo
function inicioDeOutroDia(x){ return !!x && x.status!=="acertado" && x.status!=="cancelado" && !!x.inicioTs && !!x.data && isoDe(new Date(Number(x.inicioTs)))!==x.data; }
// devolve o atendimento SEM o começo antigo; o que havia fica guardado em `reinicios` (nada se perde). Sem começo marcado, devolve o mesmo objeto.
function semInicioAntigo(x, novaData, agora){
  var antes = {}; CAMPOS_INICIO.forEach(function(k){ if(x[k]!=null && x[k]!=="" && x[k]!==false) antes[k] = x[k]; });
  if(!Object.keys(antes).length) return x;
  var out = Object.assign({}, x, {reinicios:(x.reinicios||[]).concat([{de:x.data||"", para:novaData||x.data||"", em:agora||Date.now(), antes:antes}]).slice(-5)});
  CAMPOS_INICIO.forEach(function(k){ out[k] = null; });
  return out;
}
// Atendimento JÁ começado em outro dia e levado para a data de hoje (13 casos em 08/12/2026, ex.: Camilla, começada em 11/11): separa em dois.
// O antigo volta para o dia em que foi começado, como está (com o pedido de pagamento dele). O novo nasce limpo, com código próprio do dia, para o atendimento de agora.
// Devolve {antigo, novo} ou null. Mesmo resultado em qualquer computador (código do dia fixo): duas telas que separam ao mesmo tempo gravam a mesma coisa.
var CAMPOS_DO_ACERTO = ["formSnapshot", "acerto", "acertoId", "fimTs", "fim", "reinicios", "creditoGuardado", "pecasInd", "formaDifInd", "anotacao", "atrasoIsento", "atrasoIsentoPor", "vendasDm", "vendasDmErro"];
function separarDoDia(x, agora){
  if(!inicioDeOutroDia(x)) return null;
  var diaIni = isoDe(new Date(Number(x.inicioTs))), idNovo = x.revIntId ? idAtendimentoDoDia(x.revIntId, x.data) : x.id+"D"+String(x.data).replace(/-/g, "");
  var novo = Object.assign({}, x, {id:idNovo, criadoEm:agora, separadoDe:x.id});
  CAMPOS_INICIO.concat(CAMPOS_DO_ACERTO).forEach(function(k){ delete novo[k]; });
  var antigo = Object.assign({}, x, {data:diaIni, separadoPara:idNovo, remarcadoPara:x.data});
  return {antigo:antigo, novo:novo};
}
// 4 atendimentos já marcados para hoje (pedido do Marcus: poder testar a Atendimento Sorelly e a calculadora)
var HOJE_DEMO = [["KETLYN","09:30"],["BRUNA","11:00"],["KATIA","13:30"],["MARIA LUYSA","15:00"]];
function agendaHojeDemo(lista, hojeIso, versaoId, agora){
  var itens = [];
  HOJE_DEMO.forEach(function(h, i){
    var r = lista.find(function(x){ return x.nome.indexOf(h[0])===0; }); if(!r) return;
    r.agend = {data:hojeIso, hora:h[1]}; r.situacao = "agendada";
    var it = internoDeAgendada(r, versaoId, agora+i, {demoHoje:true}); r.internoId = it.id; itens.push(it);
  });
  return itens;
}

export { condsDaDevmaster, definirFeriadosAgenda, feriadoDe, domingoAberto, fechadoDomingo, CAP_HORA, HORAS_AGENDA, diaDaSemana, horasDoDia, capacidadeDia, marcadasDoDia, vagasDoDia, motivoNaoMarcar, TIPOS_REG, MOTIVOS_REG, AUTORIZADORES, tipoReg, classificarLinha, remarcacoesDoCiclo, multaDaVez, resumoMulta, remarcacoesDoAtendimento, avisoRemarcacao, mensagemRegras, parseObs, agendadoDe, situacaoDoRegistro, MEDIA_MINIMA_SORELLY, mediaTres, kitDaMedia, histDemoDe, avaliarKit, internoDeAgendada, idAtendimentoDoDia, inicioDeOutroDia, semInicioAntigo, separarDoDia, agendaHojeDemo, CICLOS, SITUACOES, DIAS_ALERTA, parteData, isoDe, somaDias, diasEntre, fmtDataBR, proximoAcerto, emAlerta, primeiroNome, mensagens, revInternasDemo, PRAZO_UTEIS, JURIDICO_UTEIS, ANTECEDENCIA_LIVRE, ehDiaUtil, diasUteisDepois, somaDiasUteis, primeiroMarcado, tipoContaPrazo, referenciaPrazo, atrasoUteisDe, prazoAcerto, remarcacaoLivre, cicloDe, kitDesde };

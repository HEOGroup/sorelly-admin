// Sorelly Admin · montagem — domain/acerto-manual.js
// ACERTO LANÇADO À MÃO (28/12/2026, Marcus): acerto, kit novo e reposição das representantes que não usam o admin das representantes. Sem peças: o foco é o dinheiro e a comissão.
// Vira um registro igual aos outros em s.acertosConsignado (módulo aci, chave a_<id>), com a marca `manual`. O motor de Comissões lê sem mudar nada.
//   · quem lança é quem conferiu os papéis (recebimento.por); quem recebeu o kit fica à parte (manual.recebeu), nunca como se tivesse conferido;
//   · a comissão ainda depende do OK do Financeiro em Comissões; promissória não assinada segura a comissão, como em qualquer acerto;
//   · não entra na fila de bipagem, no Próximo mês nem cria pedido em Pagamentos.
// Arquivo puro: a tela, o reducer e o servidor (src/server/trava-manual.js) usam as mesmas funções.
import { analisar, comisEfetiva, grupoDaRep, pctRepNoAcerto, r2, remessaPorData, unico } from "@/apps/montagem/domain/comissoes";

export var TIPOS_MANUAL = [["acerto", "Acerto"], ["saiu", "Acerto + saiu"], ["kit_novo", "Kit novo"], ["reposicao", "Reposição"]];
export var GRUPOS_MANUAL = ["familia", "supervisora", "supervisao", "agendamento", "financeiro"];   // quem lança: Agendamento, Financeiro, supervisão e Diretoria
export function temAcerto(tipo){ return tipo==="acerto" || tipo==="saiu"; }
export function temCondNova(tipo){ return tipo!=="saiu"; }
export function pedePromissoria(tipo){ return tipo==="acerto" || tipo==="kit_novo"; }
var limpa = function(t){ return String(t||"").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim(); };
var numero = function(t){ return String(t||"").replace(/\D/g, "").replace(/^0+/, ""); };
export var vivoManual = function(r){ return !!r && !r._apagado && !r.cancelado; };

export function condicionaisDoRegistro(r){ var rec = (r && r.recebimento) || {}, cn = rec.condNova && rec.condNova.numero;
  return (r.condicionaisSelecionadas||[]).concat((r.condicionais||[]).map(function(c){ return c && typeof c==="object" ? c.numero : c; }), rec.condNums||[], cn ? [cn] : []).map(numero).filter(function(x, i, a){ return x && a.indexOf(x)===i; }); }

// Formulário → lista do que falta (vazia = pode salvar)
export function faltasDoManual(f, hoje){
  var o = [];
  if(!/^\d{4}-\d{2}-\d{2}$/.test(f.data||"")) o.push("Informe a data de entrega"); else if(f.data>hoje) o.push("A data de entrega está no futuro");
  if(f.recebeuId==null || f.recebeuId==="") o.push("Escolha quem recebeu");
  if(!f.rep) o.push("Escolha a representante");
  if(limpa(f.rev).split(" ").filter(Boolean).length<2) o.push("Escreva nome e sobrenome da revendedora");
  if(temAcerto(f.tipo) && !numero(f.cond)) o.push("Informe a condicional do acerto");
  if((f.tipo==="kit_novo" || f.tipo==="reposicao") && !numero(f.condNova)) o.push("Informe a condicional nova");
  if(numero(f.cond) && temAcerto(f.tipo) && temCondNova(f.tipo) && numero(f.cond)===numero(f.condNova)) o.push("As duas condicionais têm o mesmo número");
  if(pedePromissoria(f.tipo) && f.prom!=="sim" && f.prom!=="nao") o.push("Informe se a promissória está assinada");
  if(temAcerto(f.tipo)){
    if(!(f.valor>0)) o.push("Informe o valor do acerto");
    var ps = f.pagamentos||[], soma = r2(ps.reduce(function(t, p){ return t+(p.valor||0); }, 0));
    if(!ps.length || ps.some(function(p){ return !p.forma || !p.descricao; })) o.push("Escolha a forma de pagamento");
    if(ps.some(function(p){ return !(p.valor>0); })) o.push("Há pagamento sem valor");
    if(f.valor>0 && soma>r2(f.valor)+0.009) o.push("Os pagamentos passam do valor do acerto");
  }
  return o;
}
// Já existe? {bloqueia, txt, id}. Mesma condicional do acerto ou nova = bloqueia. Mesma revendedora com lançamento a até 5 dias = só avisa.
export function repetidoDoManual(lista, f, exceto){
  var nums = [temAcerto(f.tipo) ? numero(f.cond) : "", temCondNova(f.tipo) ? numero(f.condNova) : ""].filter(Boolean), rev = limpa(f.rev), perto = null, igual = null;
  var dia = function(d){ return new Date(String(d||"")+"T12:00:00").getTime()/86400000; };
  (lista||[]).forEach(function(r){ if(!vivoManual(r) || String(r.id)===String(exceto||"") || r.tipo==="manual_excluido") return;
    var acR = r.tipo==="acerto", ds = condicionaisDoRegistro(r), nova = numero(((r.recebimento||{}).condNova||{}).numero);
    // a condicional nova de um acerto é a condicional do acerto SEGUINTE: isso não é repetição. Só repete quando o papel dela é o mesmo.
    var papelAc = acR ? ds.filter(function(n){ return n!==nova; }) : [], papelNovo = acR ? (nova ? [nova] : []) : ds;
    var bate = (temAcerto(f.tipo) && papelAc.indexOf(numero(f.cond))>=0 && numero(f.cond)) || (temCondNova(f.tipo) && papelNovo.indexOf(numero(f.condNova))>=0 && numero(f.condNova));
    if(!igual && nums.length && bate) igual = {id:r.id, n:bate, r:r};
    if(!perto && rev && limpa(r.rev)===rev && acR===temAcerto(f.tipo) && Math.abs(dia(r.data)-dia(f.data))<=5) perto = r; });
  var br = function(d){ return String(d||"").split("-").reverse().join("/"); };
  if(igual) return {bloqueia:true, id:igual.id, txt:"A condicional "+igual.n+" já está no lançamento de "+br(igual.r.data)};
  if(perto) return {bloqueia:false, id:perto.id, txt:"Esta revendedora já tem lançamento em "+br(perto.data)};
  return null;
}
// Data de pagamento em que a comissão cai
export function pagamentoDoManual(s, rep, data){ if(!rep || !/^\d{4}-\d{2}-\d{2}$/.test(data||"")) return ""; var c = comisEfetiva(s); return remessaPorData(c, grupoDaRep(c, unico(c, rep)), data) || ""; }

// Formulário → registro. quem = {id, nome} de quem está logada. antes = registro que está sendo corrigido.
export function registroManual(s, f, quem, agora, antes){
  var iso = new Date(agora).toISOString(), ac = temAcerto(f.tipo), cond = ac ? numero(f.cond) : "", nova = temCondNova(f.tipo) ? numero(f.condNova) : "", ass = f.prom==="sim", promAntes = antes && antes.recebimento && antes.recebimento.prom;
  var achada = (s.acertosConsignado||[]).find(function(r){ return r && limpa(r.rev)===limpa(f.rev); }), rev = achada ? achada.rev : String(f.rev||"").replace(/\s+/g, " ").trim();   // mesma grafia do cadastro: a dívida e o histórico são pelo nome
  var principal = cond || nova, condAss = {}; if(principal && pedePromissoria(f.tipo)) condAss[principal] = ass;
  var rec = {ok:true, em:antes && antes.recebimento ? antes.recebimento.em : iso, fimTs:antes && antes.recebimento ? antes.recebimento.fimTs : iso, por:antes && antes.recebimento ? antes.recebimento.por : quem.id, quem:antes && antes.recebimento ? antes.recebimento.quem : quem.nome, entrega:f.data,
    condNums:principal ? [principal] : [], condAss:condAss};
  if(antes && antes.recebimento && antes.recebimento.din) rec.din = antes.recebimento.din;
  if(pedePromissoria(f.tipo)) rec.prom = {ok:ass, em:ass ? (promAntes && promAntes.ok ? promAntes.em : iso) : null, por:ass ? (promAntes && promAntes.ok ? promAntes.por : quem.id) : null};
  if(nova) rec.condNova = {numero:nova, por:quem.id, em:iso};
  var m0 = antes && antes.manual, r = {id:antes ? antes.id : "AC"+agora, origem:"manual", rev:rev, rep:f.rep, repCod:f.repCod||"", data:f.data, hora:"", recebimento:rec,
    manual:{por:m0 ? m0.por : quem.nome, porId:m0 ? m0.porId : quem.id, em:m0 ? m0.em : iso, tipo:f.tipo, recebeu:{id:f.recebeuId, nome:f.recebeuNome||""}, corrigido:antes ? {por:quem.nome, porId:quem.id, em:iso} : null}};
  if(ac) return Object.assign(r, {tipo:"acerto", tipoKit:f.tipo==="saiu" ? "saiu" : "acerto_kit", valorAcerto:r2(f.valor), condicionaisSelecionadas:[cond], comissaoRepPct:pctRepNoAcerto(s, f.rep, f.repCod),
    pagamentos:f.pagamentos.map(function(p){ return {forma:p.forma, descricao:p.descricao, valor:r2(p.valor)}; })});
  return Object.assign(r, {tipo:f.tipo==="kit_novo" ? "kit_novo_entrega" : "reposicao", tipoKit:f.tipo==="kit_novo" ? "kit_novo" : "reposicao", valorAcerto:0, vendaLiquida:0, pagamentos:[], condicionaisSelecionadas:[nova]});
}
// Registro → formulário (corrigir)
export function formDoManual(r){
  var m = r.manual||{}, rec = r.recebimento||{}, ac = r.tipo==="acerto";
  return {data:r.data, recebeuId:m.recebeu ? m.recebeu.id : "", recebeuNome:m.recebeu ? m.recebeu.nome : "", rep:r.rep, repCod:r.repCod||"", rev:r.rev, tipo:m.tipo || "acerto", cond:ac ? (r.condicionaisSelecionadas||[])[0]||"" : "", condNova:(rec.condNova||{}).numero||"",
    prom:rec.prom ? (rec.prom.ok ? "sim" : "nao") : "", valor:r.valorAcerto||0, pagamentos:(r.pagamentos||[]).map(function(p){ return Object.assign({}, p); })};
}
export function temOkFinanceiro(r){ return Object.keys((r && r.fin) || {}).some(function(k){ return !!r.fin[k]; }); }
// Texto da coluna Etapa atual: o que ainda segura a comissão
export function etapaManual(c, r, termoOk){
  var rec = r.recebimento||{};
  if(pedePromissoria((r.manual||{}).tipo) && !(rec.prom && rec.prom.ok)) return "Falta promissória";
  if(r.tipo==="kit_novo_entrega" && !termoOk) return "Falta o termo do kit novo";
  if(r.tipo==="acerto" ? analisar(c, r).finPend>0 : !(r.fin && r.fin.k)) return "Aguardando o Financeiro";
  return "Finalizado";
}

// Sorelly Admin · montagem — domain/acerto-manual.js
// ACERTO LANÇADO À MÃO (28/12/2026, Marcus): acerto, kit novo e reposição das representantes que não usam o admin das representantes. Sem peças: o foco é o dinheiro e a comissão.
// Vira um registro igual aos outros em s.acertosConsignado (módulo aci, chave a_<id>), com a marca `manual`. O motor de Comissões lê sem mudar nada.
//   · quem lança é quem conferiu os papéis (recebimento.por); quem recebeu o kit fica à parte (manual.recebeu), nunca como se tivesse conferido;
//   · a comissão ainda depende do OK do Financeiro em Comissões; promissória não assinada segura a comissão, como em qualquer acerto;
//   · 29/12/2026: a revendedora vem do cadastro da DevMaster (manual.codRev), o acerto pode ter várias condicionais, a data do atendimento é separada da entrega (manual.atendimento)
//     e toda correção fica em manual.hist (quem, quando, o que mudou). A conferência das condicionais mora em domain/acerto-condicionais.js;
//   · 29/12/2026 (2ª parte): cinco modalidades (acerto com kit novo, sem kit novo, + saiu, entrega de kit novo, reposição). Quem lança é sempre a conta que está logada e a hora é a do servidor;
//     cada condicional ENTREGUE diz se voltou assinada (manual.entregues); o termo de entrega em papel fica em manual.termo;
//   · IMPORTAÇÃO HISTÓRICA (manual.lote): a linha da planilha vira registro sem conferência (recebimento.ok = false, promissória sem resposta). Só vira conferido quando uma pessoa abre, confere e salva;
//   · não entra na fila de bipagem, no Próximo mês nem cria pedido em Pagamentos.
// Arquivo puro: a tela, o reducer e o servidor (src/server/trava-manual.js) usam as mesmas funções.
import { numero, numerosDe } from "@/apps/montagem/domain/acerto-condicionais";
import { nomePropio } from "@/apps/montagem/lib/nome-conta";
import { analisar, comisEfetiva, grupoDaRep, pctRepNoAcerto, r2, remessaPorData, unico } from "@/apps/montagem/domain/comissoes";

export var TIPOS_MANUAL = [["acerto", "Acerto com kit novo"], ["sem_kit", "Acerto sem kit novo"], ["saiu", "Acerto + saiu"], ["kit_novo", "Entrega de kit novo"], ["reposicao", "Reposição"]];
export var TIPO_CURTO = {acerto:"Acerto + kit", sem_kit:"Acerto sem kit", saiu:"Acerto + saiu", kit_novo:"Kit novo", reposicao:"Reposição"};
export var GRUPOS_MANUAL = ["familia", "supervisora", "supervisao", "agendamento", "financeiro"];   // quem lança: Agendamento, Financeiro, supervisão e Diretoria
export function temAcerto(tipo){ return tipo==="acerto" || tipo==="sem_kit" || tipo==="saiu"; }
export function temCondNova(tipo){ return tipo!=="saiu" && tipo!=="sem_kit"; }
export function pedePromissoria(tipo){ return tipo==="acerto" || tipo==="sem_kit" || tipo==="kit_novo"; }   // mesma regra do motor (exigirProm): só o Acerto + saiu e a reposição não pedem
export var totalDoForm = function(f){ return r2((f.valor||0)+(f.cobrancas||0)); };   // acerto + materiais e cobranças: a comissão é só sobre o acerto (motor), a dívida é sobre o total
export function pedeTermo(tipo){ return tipo==="kit_novo"; }
export function pagaParcelas(forma){ return forma==="credito" || forma==="link"; }
var simNao = function(v){ return v===true || v===false; };
export var assDe = function(f, n){ var a = f.ass||{}, k = numero(n); return simNao(a[k]) ? a[k] : null; };   // assinada: true, false ou null (sem resposta)
var limpa = function(t){ return String(t||"").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim(); };
export var condsDoForm = function(f){ return temAcerto(f.tipo) ? numerosDe(f.conds).map(numero) : []; };
export var novaDoForm = function(f){ return temCondNova(f.tipo) ? numerosDe(f.novas).map(numero) : []; };
export var vivoManual = function(r){ return !!r && !r._apagado && !r.cancelado; };

export function condicionaisDoRegistro(r){ var rec = (r && r.recebimento) || {}, cn = rec.condNova && rec.condNova.numero, en = ((r && r.manual && r.manual.entregues)||[]).map(function(x){ return x.n; });
  return (r.condicionaisSelecionadas||[]).concat((r.condicionais||[]).map(function(c){ return c && typeof c==="object" ? c.numero : c; }), rec.condNums||[], cn ? [cn] : [], en).map(numero).filter(function(x, i, a){ return x && a.indexOf(x)===i; }); }

export var entreguesDe = function(r){ var en = ((r && r.manual && r.manual.entregues)||[]).map(function(x){ return numero(x.n); }).filter(Boolean), cn = numero((((r||{}).recebimento||{}).condNova||{}).numero); return en.length ? en : cn ? [cn] : []; };

// Formulário → lista do que falta (vazia = pode salvar). o = {lote:true}: linha de planilha entra sem os documentos conferidos; o resto é a mesma exigência.
export function faltasDoManual(f, hoje, opc){
  var o = [], lote = !!(opc && opc.lote);   // na planilha a data anotada é a da entrega na Sorelly: sem data do atendimento, o campo fica vazio e quem conferir preenche
  if(!/^\d{4}-\d{2}-\d{2}$/.test(f.data||"")) o.push("Informe a data de entrega"); else if(f.data>hoje) o.push("A data de entrega está no futuro");
  if(lote && !f.atendimento); else if(!/^\d{4}-\d{2}-\d{2}$/.test(f.atendimento||"")) o.push("Informe a data do atendimento"); else if(f.data && f.atendimento>f.data) o.push("O atendimento está depois da entrega");
  if(!f.rep) o.push("Escolha a representante");
  if(!numero(f.codRev) || !limpa(f.rev)) o.push("Escolha a revendedora na lista");
  var cs = condsDoForm(f), ns = novaDoForm(f);
  if(temAcerto(f.tipo) && !cs.length) o.push("Marque a condicional que voltou");
  if(temCondNova(f.tipo) && !ns.length) o.push("Marque a condicional entregue");
  if(cs.some(function(n){ return ns.indexOf(n)>=0; })) o.push("A mesma condicional está como retorno e como entregue");
  var semAss = ns.filter(function(n){ return assDe(f, n)==null; }); if(!lote && semAss.length) o.push("Informe se a condicional "+semAss[0].padStart(6, "0")+" está assinada");
  if(!lote && pedePromissoria(f.tipo) && f.prom!=="sim" && f.prom!=="nao") o.push("Informe se a promissória está assinada");
  if(!lote && pedeTermo(f.tipo) && f.termo!=="sim" && f.termo!=="nao") o.push("Informe se o termo de entrega está assinado");
  if(temAcerto(f.tipo)){
    if(!(f.valor>0)) o.push("Informe o valor do acerto");
    var ps = f.pagamentos||[], soma = r2(ps.reduce(function(t, p){ return t+(p.valor||0); }, 0));
    if(!ps.length || ps.some(function(p){ return !p.forma || !p.descricao; })) o.push("Escolha a forma de pagamento");
    if(ps.some(function(p){ return !(p.valor>0); })) o.push("Há pagamento sem valor");
    if(f.valor>0 && soma>totalDoForm(f)+0.009) o.push("Os pagamentos passam do total do acerto");
  }
  if((f.divergencias||[]).length && limpa(f.motivo).length<4) o.push("Escreva o motivo da divergência");
  return o;
}
// Já existe? {bloqueia, txt, id}. Mesma condicional do acerto ou nova = bloqueia. Mesma revendedora com lançamento a até 5 dias = só avisa.
export function repetidoDoManual(lista, f, exceto){
  var cs = condsDoForm(f), ns = novaDoForm(f), rev = limpa(f.rev), cod = numero(f.codRev), perto = null, igual = null;
  var dia = function(d){ return new Date(String(d||"")+"T12:00:00").getTime()/86400000; };
  (lista||[]).forEach(function(r){ if(!vivoManual(r) || String(r.id)===String(exceto||"") || r.tipo==="manual_excluido") return;
    var acR = r.tipo==="acerto", ds = condicionaisDoRegistro(r), ent = entreguesDe(r);
    // a condicional nova de um acerto é a condicional do acerto SEGUINTE: isso não é repetição. Só repete quando o papel dela é o mesmo.
    var papelAc = acR ? ds.filter(function(n){ return ent.indexOf(n)<0; }) : [], papelNovo = acR ? ent : ds;
    var bate = cs.find(function(n){ return papelAc.indexOf(n)>=0; }) || ns.find(function(n){ return papelNovo.indexOf(n)>=0; });
    if(!igual && bate) igual = {id:r.id, n:bate, r:r};
    // duas pessoas com o mesmo nome: quando os dois registros têm o código da cliente, vale o código
    var m = r.manual||{}, mesma = cod && numero(m.codRev) ? numero(m.codRev)===cod : rev && limpa(r.rev)===rev;
    if(!perto && mesma && acR===temAcerto(f.tipo) && [r.data, m.atendimento].some(function(x){ return x && [f.data, f.atendimento].some(function(y){ return y && Math.abs(dia(x)-dia(y))<=5; }); })) perto = r; });
  var br = function(d){ return String(d||"").split("-").reverse().join("/"); };
  if(igual) return {bloqueia:true, id:igual.id, txt:"A condicional "+igual.n.padStart(6, "0")+" já está no "+(igual.r.manual ? "lançamento" : "atendimento")+" de "+br(igual.r.data)+", de "+nomePropio(igual.r.rev)};
  if(perto) return {bloqueia:false, id:perto.id, txt:"Esta revendedora já tem "+(perto.manual ? "lançamento" : "atendimento")+" em "+br(perto.data)};
  return null;
}
// Lançamentos à mão cuja condicional também está em outro acerto (o do admin das representantes pode chegar depois). {id: texto}
export function manuaisRepetidos(lista){
  var o = {}; (lista||[]).forEach(function(r){ if(!vivoManual(r) || !r.manual || r.tipo==="manual_excluido") return; var x = repetidoDoManual(lista, formDoManual(r), r.id); if(x && x.bloqueia) o[r.id] = x.txt; }); return o;
}
// Data de pagamento em que a comissão cai
export function pagamentoDoManual(s, rep, data){ if(!rep || !/^\d{4}-\d{2}-\d{2}$/.test(data||"")) return ""; var c = comisEfetiva(s); return remessaPorData(c, grupoDaRep(c, unico(c, rep)), data) || ""; }

// Formulário → registro. quem = {id, nome} de quem está logada. antes = registro que está sendo corrigido.
// lote = {id, linha, arquivo, sha, chave, recebeu, assinado}: linha de planilha, sem conferência de documentos (ver o cabeçalho).
export function registroManual(s, f, quem, agora, antes, lote){
  var iso = new Date(agora).toISOString(), ac = temAcerto(f.tipo), conds = condsDoForm(f), novas = novaDoForm(f), nova = novas[0] || "", ass = f.prom==="sim", lt = lote || (antes && antes.manual && antes.manual.lote) || null, jaOk = !!(antes && antes.recebimento && antes.recebimento.ok), promAntes = antes && antes.recebimento && antes.recebimento.prom;
  var achada = (s.acertosConsignado||[]).find(function(r){ return r && limpa(r.rev)===limpa(f.rev); }), rev = achada ? achada.rev : String(f.rev||"").replace(/\s+/g, " ").trim();   // mesma grafia do cadastro: a dívida e o histórico são pelo nome
  var usadas = conds.length ? conds : nova ? [nova] : [], condAss = {}; novas.forEach(function(n){ var a = assDe(f, n); if(a!=null) condAss[n] = a; });   // só o que a pessoa respondeu, e só da condicional entregue
  var rec = lote ? {ok:false} : jaOk ? {ok:true, em:antes.recebimento.em, fimTs:antes.recebimento.fimTs, por:antes.recebimento.por, quem:antes.recebimento.quem} : {ok:true, em:iso, fimTs:iso, por:quem.id, quem:quem.nome};
  Object.assign(rec, {entrega:f.data, condNums:usadas, condAss:condAss});
  if(antes && antes.recebimento && antes.recebimento.din) rec.din = antes.recebimento.din;
  if(f.tipo==="kit_novo") ass = ass && novas.every(function(n){ return assDe(f, n)===true; });   // kit novo só paga com a condicional assinada
  if(pedePromissoria(f.tipo) && (f.prom==="sim" || f.prom==="nao")) rec.prom = {ok:ass, em:ass ? (promAntes && promAntes.ok ? promAntes.em : iso) : null, por:ass ? (promAntes && promAntes.ok ? promAntes.por : quem.id) : null};
  if(nova) rec.condNova = {numero:nova, por:quem.id, em:iso};
  var m0 = antes && antes.manual, r = {id:antes ? antes.id : "AC"+agora, origem:"manual", rev:rev, rep:f.rep, repCod:f.repCod||"", data:f.data, hora:"", recebimento:rec,
    manual:{por:m0 ? m0.por : quem.nome, porId:m0 ? m0.porId : quem.id, em:m0 ? m0.em : iso, tipo:f.tipo, codRev:numerosDe(f.codRev)[0]||"", atendimento:f.atendimento,
      divergencias:(f.divergencias||[]).map(function(x){ return {k:x.k, txt:x.txt}; }), motivo:(f.divergencias||[]).length ? String(f.motivo||"").trim().slice(0, 200) : "",
      entregues:novas.map(function(n){ return {n:n, ass:assDe(f, n)}; }), prom:pedePromissoria(f.tipo) ? f.prom||"" : "",
      corrigido:antes ? {por:quem.nome, porId:quem.id, em:iso} : null, hist:((m0 && m0.hist)||[]).concat(antes ? [{em:iso, por:quem.nome, porId:quem.id, mudou:mudancasDoManual(formDoManual(antes), f)}] : [])}};
  var t0 = m0 && m0.termo; if(pedeTermo(f.tipo) && f.termo) r.manual.termo = t0 && t0.ok===(f.termo==="sim") ? t0 : {ok:f.termo==="sim", por:quem.nome, porId:quem.id, em:iso};
  var rcb = (lote && lote.recebeu) || (m0 && m0.recebeu); if(rcb) r.manual.recebeu = rcb;   // só histórico: quem recebeu na época, separado de quem lança
  if(lt) r.manual.lote = {id:lt.id, linha:lt.linha, arquivo:lt.arquivo, sha:lt.sha, chave:lt.chave, assinado:lt.assinado||"", obs:lt.obs||""};
  if(lote){ r.id = "AC"+lote.chave; }
  if(f.tipo==="sem_kit") r.semNovoKit = (antes && antes.semNovoKit) || {motivo:"Acerto sem kit novo", texto:"", em:iso, por:quem.id};   // o status e o motor já leem esta marca (Acerto sem novo kit)
  if(ac) return Object.assign(r, {tipo:"acerto", tipoKit:f.tipo==="saiu" ? "saiu" : "acerto_kit", valorAcerto:r2(f.valor), totalAPagar:totalDoForm(f), condicionaisSelecionadas:conds, comissaoRepPct:pctRepNoAcerto(s, f.rep, f.repCod),
    contaUnica:f.cobrancas>0 ? true : undefined, cobrancasAParte:f.cobrancas>0 ? r2(f.cobrancas) : undefined,
    pagamentos:f.pagamentos.map(function(p){ var o = {forma:p.forma, descricao:p.descricao, valor:r2(p.valor)}; if(pagaParcelas(p.forma) && p.parcelas>1) o.parcelas = p.parcelas; if(p.anexo) o.anexo = p.anexo; if(p.dataPagamento) o.dataPagamento = p.dataPagamento; return o; })});
  return Object.assign(r, {tipo:f.tipo==="kit_novo" ? "kit_novo_entrega" : "reposicao", tipoKit:f.tipo==="kit_novo" ? "kit_novo" : "reposicao", valorAcerto:0, vendaLiquida:0, pagamentos:[], condicionaisSelecionadas:novas});
}
// O que mudou na correção: [[campo, antes, depois]] em texto, para o histórico
export function mudancasDoManual(a, b){
  var br = function(d){ return String(d||"").split("-").reverse().join("/"); }, rs = function(v){ return "R$ "+Number(v||0).toLocaleString("pt-BR", {minimumFractionDigits:2, maximumFractionDigits:2}); };
  var tipo = function(t){ return (TIPOS_MANUAL.find(function(x){ return x[0]===t; })||["", ""])[1]; }, c6 = function(l){ return l.map(function(n){ return n.padStart(6, "0"); }).join(", "); };
  var ver = function(f){ return {"Atendimento":br(f.atendimento), "Entrega":br(f.data), "Representante":nomePropio(f.rep), "Revendedora":nomePropio(f.rev)+(numero(f.codRev) ? " · "+numerosDe(f.codRev)[0] : ""), "Tipo":tipo(f.tipo),
    "Retorno":c6(condsDoForm(f)), "Entregue":novaDoForm(f).map(function(n){ var a = assDe(f, n); return n.padStart(6, "0")+(a==null ? "" : a ? " assinada" : " não assinada"); }).join(", "), "Termo de entrega":!pedeTermo(f.tipo) || !f.termo ? "" : f.termo==="sim" ? "Assinado" : "Não assinado", "Promissória":!pedePromissoria(f.tipo) || !f.prom ? "" : f.prom==="sim" ? "Assinada" : "Não assinada", "Valor do acerto":temAcerto(f.tipo) ? rs(f.valor) : "", "Materiais e cobranças":f.cobrancas>0 ? rs(f.cobrancas) : "",
    "Pagamento":temAcerto(f.tipo) ? (f.pagamentos||[]).map(function(p){ return p.descricao+" "+rs(p.valor)+(p.parcelas>1 ? " em "+p.parcelas+"x" : "")+(p.anexo ? " com comprovante" : ""); }).join(", ") : ""}; };
  var x = ver(a), y = ver(b); return Object.keys(y).filter(function(k){ return x[k]!==y[k]; }).map(function(k){ return [k, x[k] || "—", y[k] || "—"]; });
}
// Registro → formulário (corrigir)
export function formDoManual(r){
  var m = r.manual||{}, rec = r.recebimento||{}, ac = r.tipo==="acerto";
  var ent = entreguesDe(r), ass = {}; ent.forEach(function(n){ var x = (m.entregues||[]).find(function(y){ return numero(y.n)===n; }), a = x ? x.ass : (rec.condAss||{})[n]; if(simNao(a)) ass[n] = a; });
  return {data:r.data, rep:r.rep, repCod:r.repCod||"", rev:r.rev, tipo:m.tipo || "acerto", codRev:m.codRev||"", atendimento:m.atendimento||"", conds:ac ? numerosDe(r.condicionaisSelecionadas).join(", ") : "", novas:numerosDe(ent).join(", "), ass:ass, termo:m.termo ? (m.termo.ok ? "sim" : "nao") : "", divergencias:m.divergencias||[], motivo:m.motivo||"",
    prom:m.prom || (rec.prom ? (rec.prom.ok ? "sim" : "nao") : ""), valor:r.valorAcerto||0, cobrancas:r.contaUnica ? r.cobrancasAParte||0 : 0, pagamentos:(r.pagamentos||[]).map(function(p){ return Object.assign({}, p); })};
}
export function temOkFinanceiro(r){ return Object.keys((r && r.fin) || {}).some(function(k){ return !!r.fin[k]; }); }
// Texto da coluna Etapa atual: o que ainda segura a comissão
export function etapaManual(c, r, termoOk){
  var rec = r.recebimento||{}, m = r.manual||{};
  if(m.lote && !rec.ok) return "Conferir documentos";   // veio da planilha: ninguém conferiu ainda
  if(m.tipo==="kit_novo" && m.prom==="sim" && (m.entregues||[]).some(function(x){ return x.ass===false; })) return "Condicional não assinada";
  if(pedePromissoria((r.manual||{}).tipo) && !(rec.prom && rec.prom.ok)) return "Falta promissória";
  if(r.tipo==="kit_novo_entrega" && !termoOk && !(m.termo && m.termo.ok)) return "Falta o termo do kit novo";
  if(r.tipo==="acerto" ? analisar(c, r).finPend>0 : !(r.fin && r.fin.k)) return "Aguardando o Financeiro";
  return "Finalizado";
}

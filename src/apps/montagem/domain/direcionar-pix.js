// Sorelly Admin · montagem — domain/direcionar-pix.js
// Financeiro → Contas → Pagamentos → "Direcionar" (23/10/2026). O Lucas recebe os PEDIDOS DE CONTA do Pix: os de DENTRO da Sorelly (atendimento interno; nunca têm conta fixa, sempre se define) e os das
// REPRESENTANTES (chegam do app). Cada pedido pode ser dividido em vários destinos. O sistema SUGERE com o motivo escrito; o Lucas CONFIRMA SEMPRE (até o sistema ficar bem feito, decisão do Marcus).
// Regras em lista, na ordem de prioridade, com liga/desliga (s.dp.regras); texto em REGRAS-DE-PIX.md. Estado s.dp = {v, pix:[...], regras:[...]}.
// DADOS DE TESTE: os pedidos internos vieram das mensagens que as atendentes mandaram ao Marcus em 23/10/2026 (sem CPF nem chave Pix).
import { reduzirDirecionado } from "@/apps/montagem/domain/valor-atendimento";   // 23/12/2026: valor reduzido no atendimento depois de direcionado
import { chavePago } from "@/apps/montagem/domain/edicao-acerto";
import { nomeRepPadrao } from "@/apps/montagem/lib/nome-conta";
import { identidadeDaConta } from "@/apps/montagem/lib/conta-identidade";
import { divisaoPixElegivel } from "@/apps/montagem/domain/elegibilidade-pix";
import { contaTempVenceu, resolverContaRep, rotuloVence } from "@/apps/montagem/domain/validade-conta";
import { descricaoDaConta } from "@/apps/montagem/domain/rep-rotulo-conta";
var r2 = function(n){ return Math.round((n||0)*100)/100; };
var uid = function(p){ return p+Date.now().toString(36)+Math.floor(Math.random()*46656).toString(36); };

var REGRAS0 = [
  {id:"r1", n:1, se:"Venda no link ou no cartão (CNPJ definido)", entao:"Pix vai para o mesmo CNPJ do link", ativa:true},
  {id:"r2", n:2, se:"Pix de dentro da Sorelly (atendimento interno)", entao:"Sem conta fixa: o Lucas escolhe; o sistema só ajuda", ativa:true},
  {id:"r3", n:3, se:"Pix de representante, com meta de Pix direto aberta em outra representante", entao:"Direciona para a outra representante, nunca para ela mesma", ativa:true},
  {id:"r4", n:4, se:"Valor acima de R$ 3.000", entao:"Pontual ou Point", ativa:true},
  {id:"r5", n:5, se:"Cartão Getnet na empresa e Pix acima de R$ 750", entao:"Pontual", ativa:true},
  {id:"r6", n:6, se:"Valor abaixo de R$ 750", entao:"Prestadores menores (Higor, Camilly)", ativa:true},
  {id:"r7", n:7, se:"Todo o resto", entao:"CNPJ mais perto do limite do cheque especial, com mais contas para pagar hoje e amanhã", ativa:true},
  {id:"r9", n:22, se:"Pix abaixo de R$ 200,00 para prestador, fornecedor, representante ou outro terceiro, ou em acerto com Getnet de terceiros (decisão da direção, 06/12/2026; antes R$ 50,00)", entao:"DESLIGADA em 21/12/2026 (Lucas): o Pix segue as regras normais. Antes: ia para o Itaú Marco PJ", ativa:false},
  {id:"r8", n:8, se:"Qualquer valor (inclusive abaixo de R$ 500)", entao:"A sugestão é sempre UMA conta só, com o valor inteiro (a conta que mais receberia na sugestão). Dividir em mais de uma conta é escolha do Lucas, nunca da sugestão", ativa:true}];

// partes (opcional): como ela vai pagar o que falta, por forma: [{forma:"maquininha"|"link"|"pix", valor}] (soma = valor). Sem partes vale uma parte só, a forma do pedido.
// pagos: o que a revendedora já pagou por outras formas {forma:"dinheiro"|"link"|"getnet"|"credito"|"pix", valor, cnpj?, parc?, obs?}; valor = o Pix que falta definir a conta
function dpDemo(){
  var agora = Date.now(), min = function(m){ return agora-m*60000; };
  var it = function(quem, atend, vendas, aPagar, pagos, valor, mAtras, obs){ return {id:uid("p"), origem:"interno", atendente:atend, quem:quem, vendas:vendas, aPagar:aPagar, pagos:pagos, valor:valor, obs:obs||"", recebidoEm:min(mAtras), status:"fila", divisoes:[], forma:"pix", demo:true}; };
  var rp = function(quem, maq, valor, mAtras, repOrigem){ return {id:uid("p"), origem:"rep", atendente:"", quem:quem, repOrigem:repOrigem, vendas:0, aPagar:valor, pagos:[], valor:valor, maq:maq, obs:"", recebidoEm:min(mAtras), status:"fila", divisoes:[], forma:"pix", demo:true}; };
  return {v:1, regras:JSON.parse(JSON.stringify(REGRAS0)), pix:[
    it("Ingrid Martins dos Santos", "Edna", 1556.00, 1011.40, [{forma:"dinheiro", valor:190}], 821.40, 52),
    it("Bianka dos Santos Sutil", "Kawany", 1838.00, 1102.80, [], 1102.80, 47),
    it("Emanoelle Nicolle Dias", "Kawany", 2272.00, 1363.20, [{forma:"link", valor:648, cnpj:"59"}, {forma:"link", valor:144, cnpj:"59"}, {forma:"link", valor:164, cnpj:"59"}], 407.20, 41),
    it("Maria Eduarda Peres Pedroso", "Edna", 1326.00, 795.60, [], 795.60, 38),
    it("Cristiane do Rocio Skora", "Sthefany", 716.00, 501.20, [{forma:"credito", valor:301.20, parc:4}], 200.00, 33),
    it("Jean Soares da Costa", "Kawany", 1817.00, 1090.20, [{forma:"dinheiro", valor:270}], 820.20, 29),
    it("Tatiane Cristina Pinati", "Kawany", 2270.00, 1362.00, [{forma:"getnet", valor:112}], 1250.00, 24),
    it("Josiele Azevedo Trindade", "Kawany", 252.00, 252.00, [{forma:"dinheiro", valor:110}], 142.00, 19, "Não vai renovar o kit: está fraco e ela não quer peças paradas em casa."),
    it("Jhenifer Vitória de Morais Jacob", "Sthefany", 1714.00, 1028.00, [{forma:"link", valor:468, cnpj:"59"}, {forma:"credito", valor:360.40, parc:2}], 200.00, 12, "Vai pausar as vendas deste mês (mudança de estúdio) e volta no mês que vem."),
    Object.assign(it("Ana Paula Ribeiro Lima", "Edna", 6200.00, 3720.00, [{forma:"link", valor:700, cnpj:"59"}, {forma:"link", valor:500, cnpj:"59"}, {forma:"link", valor:520, cnpj:"59"}], 2000.00, 58, ""), {partes:[{forma:"pix", valor:800}, {forma:"maquininha", valor:700}, {forma:"maquininha", valor:500}]}),
    Object.assign(it("Karina Moraes Duarte", "Kawany", 4100.00, 2460.00, [{forma:"dinheiro", valor:300}], 2160.00, 8, "Vai pagar por link de pagamento."), {forma:"link"}),
    rp("Representante Thalita", "maquininha do CNPJ 46", 3700.00, 18, "Thalita"),
    rp("Representante Marciane", "maquininha do CNPJ 34", 1900.00, 9, "Marciane"),
    rp("Representante Nagela", "maquininha do CNPJ 59", 533.75, 5, "Nagela")]};
}

// ── contexto por CNPJ (contas a pagar de hoje/amanhã/atrasadas + disponível) montado pela tela
// Conta fixa a partir da maquininha ou do link (Marcus, 03/11/2026: "você já tem as maquininhas, aplique alguma regra; amanhã o Lucas verifica"). Quem já tem conta marcada não muda.
// Marca extra.auto (veio do sistema) até o Lucas conferir. Quem não tem maquininha nem link fica sem conta fixa: o pedido pergunta à empresa.
function dpAplicarMaquininhas(s){
  var dp = JSON.parse(JSON.stringify(s.dp || dpDemo())), cp = s.cp, lp = s.lp, n = 0;
  dp.contasRep = dp.contasRep || {}; dp.contasRepExtra = dp.contasRepExtra || {};
  if(!cp || !lp) return {dp:dp, n:0};
  var nn = function(t){ return String(t||"").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim(); }, mesma = function(a, b){ a = nn(a); b = nn(b); return a===b || a.indexOf(b+" ")===0 || b.indexOf(a+" ")===0; };
  (lp.vinculos||[]).forEach(function(v){
    var rep = String(v.representante||"").replace(/^Representante\s+/i, "").trim(); if(!rep) return;
    if(Object.keys(dp.contasRep).some(function(k){ return mesma(k, rep); })) return;
    var m = (lp.meios||[]).find(function(x){ return x.id===v.maquininhaId || x.id===v.linkId; }), q = m ? String(m.cnpjId||"").match(/(34|46|59|67)/) : null; if(!q) return;
    var d = cp.destinos.find(function(x){ return x.ativo && x.nome.indexOf("CNPJ "+q[1])===0; }); if(!d) return;
    var tmpOld = (dp.contasRepExtra[rep] || {}).temp; dp.contasRep[rep] = d.id; dp.contasRepExtra[rep] = Object.assign({auto:true, de:(m.nome||"Maquininha")+" · CNPJ "+q[1]}, tmpOld ? {temp:tmpOld} : {}); n++; });   // a conta temporária não se perde ao reaplicar
  dp.maqV = 1;
  return {dp:dp, n:n};
}
// ── PAGAMENTOS AUTOMÁTICOS (Marcus, 05/12/2026): regras que decidem o destino sem esperar o Financeiro. Ficam em dp.auto (módulo dpc) e são editadas em Financeiro › Pagamentos › Pagamentos Automáticos.
// Autorizar o destino NÃO é confirmar o recebimento: o pedido fica "direcionado" e o recebimento segue pelo comprovante.
var AUTO0 = {maqUnica:true, linkCnpj:true, pixExclusivo:true, getnetFixa:false, servidor:false};   // 06/12/2026: linkCnpj vale para maquininha E link do acerto; pixExclusivo = conta do Pix exclusivo da representante; getnetFixa = conta fixa da Getnet da Sorelly; servidor = o servidor direciona na hora do pedido (nasce desligado)
var AUTO_NOMES = {maqUnica:"Maquininha única", linkCnpj:"Pix associado à maquininha ou link", pixExclusivo:"Pix exclusivo", getnetFixa:"Conta fixa da Getnet", servidor:"Direcionamento automático"};   // linkCnpj (05/12/2026): Link CNPJ 59 + Pix na fila vai para a conta do 59 mais negativa
function dpAutoCfg(dp){ return Object.assign({}, AUTO0, (dp && dp.auto) || {}); }
function ca2Hist(dp, por, chave, valor){ dp.ca2 = Object.assign({}, dp.ca2); dp.ca2.hist = (dp.ca2.hist||[]).concat([{ts:Date.now(), por:por, chave:chave, valor:valor}]).slice(-80); }   // histórico curto de quem mexeu na configuração 2.0
var nnAuto = function(t){ return String(t||"").replace(/^Representante\s+/i, "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim(); };
var mesmaAuto = function(a, b){ a = nnAuto(a); b = nnAuto(b); return !!a && !!b && (a===b || a.indexOf(b+" ")===0 || b.indexOf(a+" ")===0); };
// maquininhas cadastradas para a representante (Link de pagamento › vínculos): [{id, nome, cnpj, ativo}]
function dpMaqsDaRep(lp, rep){ if(!lp) return []; var ids = [];
  (lp.vinculos||[]).forEach(function(v){ if(v.maquininhaId && mesmaAuto(v.representante, rep) && ids.indexOf(v.maquininhaId)<0) ids.push(v.maquininhaId); });
  return ids.map(function(id){ var m = (lp.meios||[]).find(function(x){ return x.id===id; }); if(!m) return null; var q = String(m.cnpjId||"").match(/(34|46|59|67)/); return {id:id, nome:m.nome||"Maquininha", cnpj:q ? q[1] : "", ativo:m.ativo!==false}; }).filter(Boolean); }
// plano do cartão da representante com UMA maquininha ativa: {ok:true, divisoes, maq} ou {ok:false, motivo} (o motivo aparece em Exceções)
function dpPlanoMaqUnica(s, id){
  var dp = s.dp, p = dp ? (dp.pix||[]).find(function(x){ return x.id===id; }) : null;
  if(!p || p.origem!=="rep" || p.status!=="fila") return {ok:false, motivo:""};
  var pv = dpPreviaAuto(p), partes = ((pv.partes||[]).length ? pv.partes : [{forma:pv.forma||"pix", valor:pv.valor}]).map(function(z, i){ return {id:(z.forma||"pix")+"#"+i, forma:z.forma||"pix", valor:r2(z.valor)}; }).filter(function(z){ return z.forma!=="desconto" && z.valor>0.004; });
  if(!partes.length || !partes.every(function(z){ return z.forma==="maquininha"; })) return {ok:false, motivo:""};   // só cartão: Pix e link seguem as outras regras
  if(!dpAutoCfg(dp).maqUnica) return {ok:false, motivo:"Regra da maquininha única desligada"};
  if(vivos(p.recebimentos).length) return {ok:false, motivo:"Já tem pagamento recebido"};
  var ms = dpMaqsDaRep(s.lp, p.repOrigem), at = ms.filter(function(m){ return m.ativo; });
  if(!ms.length) return {ok:false, motivo:"Representante sem maquininha cadastrada"};
  if(!at.length) return {ok:false, motivo:"Maquininha da representante está inativa"};
  if(at.length>1) return {ok:false, motivo:"Representante com "+at.length+" maquininhas ativas"};
  if(!at[0].cnpj) return {ok:false, motivo:"Maquininha sem CNPJ cadastrado"};
  var d = ((s.cp && s.cp.destinos) || []).find(function(x){ return x.ativo!==false && x.tipo==="CNPJ" && x.cnpjId===at[0].cnpj; });
  if(!d) return {ok:false, motivo:"Sem destino ativo para o CNPJ "+at[0].cnpj};
  return {ok:true, maq:at[0], divisoes:partes.map(function(z){ return {destinoId:d.id, valor:z.valor, regra:12, conta:"", via:"maquininha", parte:z.id}; })};
}
// ── sugestão: devolve {opcoes:[{destinoId, nome, motivo, valor}], regras:[{n, texto, estado:"usada"|"nao_se_aplica"|"info"}], semContaFixa}
// Regras editáveis do Pix (s.px.regras, tela Pagamentos → Regras e contas): casam pelo que a venda já pagou (dinheiro, link, cartão) e pelo valor do Pix. Marcus, 02/11/2026.
function cenarioPix(pix){
  var pg = pix.pagos||[], soma = function(fn){ return r2(pg.filter(fn).reduce(function(t, p){ return t+(p.valor||0); }, 0)); };
  var din = soma(function(p){ return p.forma==="dinheiro"; }), link = soma(function(p){ return p.forma==="link"; }), cartao = soma(function(p){ return p.forma==="getnet" || p.forma==="credito" || p.forma==="debito" || p.forma==="maquininha"; });
  return {din:din, pix:pix.valor||0, total:r2(din+link+cartao+(pix.valor||0)), comLink:link>0 || cartao>0};
}
function regraPixCasa(r, c){
  var q = r.quando||{}, tem = function(k){ return q[k]!==undefined && q[k]!==null && q[k]!==""; };
  if(q.comLink && !c.comLink) return false;
  if(tem("pixMin") && !(c.pix>=Number(q.pixMin))) return false;
  if(tem("pixMax") && !(c.pix<Number(q.pixMax))) return false;
  if(tem("dinheiroPctMin") && !(c.total>0 && c.din/c.total*100>=Number(q.dinheiroPctMin)-0.0001)) return false;
  if(tem("totalMin") && !(c.total>=Number(q.totalMin))) return false;
  return tem("pixMin") || tem("pixMax") || tem("dinheiroPctMin") || tem("totalMin");
}
function sugerir(pix, ctx){
  var cp = ctx.cp, regras = (ctx.regras || []).filter(function(r){ return r.ativa; }), resumo = [], opcoes = [], usada = null;
  var dest = function(nome){ return cp.destinos.find(function(d){ return d.ativo && d.nome.indexOf(nome)===0; }); };
  var porTipo = function(t){ return cp.destinos.filter(function(d){ return d.ativo && d.tipo===t; }); };
  var link = (pix.pagos||[]).filter(function(p){ return (p.forma==="link") && p.cnpj; })[0], temGetnet = (pix.pagos||[]).some(function(p){ return p.forma==="getnet"; });
  var urg = (ctx.cnpjs || []).slice().sort(function(a, b){ return ((b.hoje+b.amanha)-b.disp) - ((a.hoje+a.amanha)-a.disp); });
  var add = function(d, motivo, valor, n, conta){ if(!d || opcoes.some(function(o){ return o.destinoId===d.id; })) return; opcoes.push({destinoId:d.id, nome:d.nome, motivo:motivo, valor:valor==null ? pix.valor : r2(valor), regra:n, conta:conta || ""}); };
  // conta fixa da representante (24/10/2026): a que o Lucas marcou; sem marca, o CNPJ da maquininha ou do link dela. Valor fora do normal NÃO usa conta fixa: sobe para o Lucas definir.
  var limite = ctx.limiteAlto || LIMITE_ALTO_PADRAO, alto = pix.valor>=limite;
  var normN = function(x){ return String(x||"").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, ""); };
  var ex = ctx.regrasPx||[], cen = cenarioPix(pix);
  for(var ix=0; ix<ex.length; ix++){
    var rx = ex[ix]; if(rx.ativa===false || !regraPixCasa(rx, cen)) continue;
    if(rx.acao==="perguntar"){
      resumo.push({n:20, texto:"Regra do Pix: "+rx.nome+". Perguntar à empresa antes de definir a conta.", estado:"usada"});
      return {opcoes:[], regras:resumo, semContaFixa:pix.origem==="interno", alto:alto, perguntar:true, motivoPergunta:rx.nome};
    }
    if(rx.destino){   // conta da regra: acha o destino cujo nome tem as palavras da conta (ex.: "PIX - ITAÚ PJ - MARCO")
      var pal = normN(rx.destino).replace(/^pix\s*-\s*/, "").split(/[^a-z0-9]+/).filter(function(w){ return w.length>=2; }), dx = cp.destinos.find(function(d){ var nn = normN(d.nome); return d.ativo && pal.length && pal.every(function(w){ return nn.indexOf(w)>=0; }); });
      if(dx){ add(dx, "Regra do Pix: "+rx.nome+".", null, 21); resumo.push({n:21, texto:"Regra do Pix: "+rx.nome, estado:"usada"}); break; }
      resumo.push({n:21, texto:"Regra do Pix: "+rx.nome+" manda para "+rx.destino+" (sem destino igual cadastrado)", estado:"info"}); break;
    }
  }
  if(pix.origem==="rep"){
    if(alto) resumo.push({n:13, texto:"Valor fora do normal (R$ "+limite.toLocaleString("pt-BR")+" ou mais): o Lucas define a conta", estado:"info"});
    else {
      // "Thalita" (pedido) e "Thalita Torazzi" (Link de pagamento) são a mesma pessoa: o nome curto casa com o começo do completo
      var nm = function(t){ return String(t||"").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim(); }, mesma = function(a, b){ a = nm(a); b = nm(b); return a===b || a.indexOf(b+" ")===0 || b.indexOf(a+" ")===0; };
      var chaveFixa = Object.keys(ctx.contasRep||{}).filter(function(k){ return mesma(k, pix.repOrigem); })[0];
      var fixa = chaveFixa ? ctx.contasRep[chaveFixa] : "", xt = (ctx.contasRepExtra||{})[chaveFixa] || {};
      // conta temporária válida substitui a fixa; vencida, volta à fixa (domain/validade-conta.js: a mesma lógica da tela; formato antigo com data continua como era)
      var rc = resolverContaRep(fixa, xt), d0 = rc.id ? cp.destinos.find(function(d){ return d.id===rc.id && d.ativo; }) : null;
      if(rc.vencida && fixa){ resumo.push({n:11, texto:"Conta fixa de "+pix.repOrigem+" venceu em "+rotuloVence(xt), estado:"info"}); }
      else if(d0 && rc.origem==="fixa" && xt.limite>0 && pix.valor>xt.limite){ d0 = null; resumo.push({n:11, texto:"Pix acima do limite da conta fixa de "+pix.repOrigem+" ("+brl(xt.limite)+")", estado:"info"}); }
      if(d0){ var tmp = rc.origem==="temporaria"; add(d0, (tmp ? "Conta temporária de " : "Conta fixa de ")+pix.repOrigem+", marcada pelo Lucas.", null, 11, rc.conta); resumo.push({n:11, texto:(tmp ? "Conta temporária de " : "Conta fixa de ")+pix.repOrigem, estado:"usada"}); }
      else { var cn = ctx.cnpjDaRep ? ctx.cnpjDaRep(pix.repOrigem) : ""; var dc0 = cn ? dest("CNPJ "+cn) : null;
        if(dc0){ add(dc0, "A maquininha ou o link de "+pix.repOrigem+" é do CNPJ "+cn+".", null, 12); resumo.push({n:12, texto:"Maquininha ou link de "+pix.repOrigem+": CNPJ "+cn, estado:"usada"}); } }
    }
  }

  regras.forEach(function(r){
    var antes = opcoes.length, estado = "nao_se_aplica", txt = r.se;
    if(r.n===1 && link){ var dc = dest("CNPJ "+link.cnpj); add(dc, "A venda foi paga no link do CNPJ "+link.cnpj+": o Pix vai para o mesmo CNPJ.", null, 1); estado = "usada"; }
    else if(r.n===2 && pix.origem==="interno"){ estado = "info"; txt = "Pix de dentro da Sorelly: não tem conta fixa, o Lucas escolhe"; }
    else if(r.n===3 && pix.origem==="rep"){
      var abertas = (cp.orientacoes||[]).filter(function(o){ var d = cp.destinos.find(function(x){ return x.id===o.destinoId; }); return o.status==="aberta" && d && d.tipo==="REPRESENTANTE" && d.nome!==pix.repOrigem; });
      var rest = pix.valor; abertas.forEach(function(o){ var d = cp.destinos.find(function(x){ return x.id===o.destinoId; }), falta = r2(o.valor-(o.lanc||[]).reduce(function(t, l){ return t+l.valor; }, 0)); if(rest>0.004 && falta>0){ var v = Math.min(rest, falta); add(d, "Meta de Pix direto aberta: faltam "+brl(falta)+" para "+d.nome+" (ela não recebe o próprio Pix).", v, 3); rest = r2(rest-v); } });
      if(opcoes.length>antes) estado = "usada";
    }
    else if(r.n===4 && pix.valor>3000){ add(dest("Pontual"), "Pix acima de R$ 3.000 vai para Pontual ou Point."+detPontual(pix, ctx.pontual), null, 4); add(dest("Point"), "Alternativa para Pix acima de R$ 3.000.", null, 4); if(opcoes.length>antes) estado = "usada"; }
    else if(r.n===5 && temGetnet && pix.valor>750){ add(dest("Pontual"), "Cartão Getnet na empresa e Pix acima de R$ 750: mesmo fornecedor da maquininha."+detPontual(pix, ctx.pontual), null, 5); if(opcoes.length>antes) estado = "usada"; }
    else if(r.n===6 && pix.valor<750 && (!PIX_PEQUENO_ATIVO || pix.valor>=LIMITE_PIX_PEQUENO)){ porTipo("PRESTADOR").filter(function(d){ return !d.prestFamId; }).forEach(function(d){ add(d, "Pix abaixo de R$ 750: prestador menor.", null, 6); }); if(opcoes.length>antes) estado = "usada"; }
    else if(r.n===7 && urg.length){ var c = urg[0], d7 = dest("CNPJ "+c.id); var fr = function(x){ return "CNPJ "+x.id+": "+((x.hoje+x.amanha)>0 ? "vencem "+brl(x.hoje+x.amanha)+" hoje e amanhã" : "nada vence hoje e amanhã")+"; disponível "+(x.disp<0 ? "−"+brl(-x.disp) : brl(x.disp))+"."; };
      add(d7, fr(c), null, 7); if(urg[1]) add(dest("CNPJ "+urg[1].id), fr(urg[1]), null, 7); if(opcoes.length>antes) estado = "usada"; }
    resumo.push({n:r.n, texto:txt, estado:estado});
  });
  // REGRA 22 (direção, 06/12/2026; limite subiu de R$ 50,00 para R$ 200,00): Pix pequeno não vai para prestador, fornecedor, representante nem acompanha a Getnet de terceiros: vai para o Itaú Marco PJ. Tem prioridade sobre as outras regras. Olha o acerto inteiro (opções, divisões já feitas e os outros pagamentos).
  if(PIX_PEQUENO_ATIVO && pix.valor>0.004 && pix.valor<LIMITE_PIX_PEQUENO-0.004 && (pix.forma||"pix")==="pix"){   // desligada em 21/12/2026
    var extId = function(id){ return ehContaExterna(cp.destinos.find(function(d){ return d.id===id; })); }, nomesExt = cp.destinos.filter(ehContaExterna).map(function(d){ return semAcento(d.nome).split(/[^a-z0-9]+/)[0]; }).filter(function(w){ return w.length>=4; });
    var pagoExt = (pix.pagos||[]).some(function(p){ var o = semAcento(p.obs||p.conta||""); return p.forma==="getnet" || nomesExt.some(function(w){ return o.indexOf(w)>=0; }); });
    if(pagoExt || temGetnet || opcoes.some(function(o){ return extId(o.destinoId); }) || (pix.divisoes||[]).some(function(d){ return extId(d.destinoId); })){
      var dI = destinoItauMarcoPJ(cp); opcoes = opcoes.filter(function(o){ return !extId(o.destinoId) && !(dI && o.destinoId===dI.id); });
      if(dI){ opcoes.unshift({destinoId:dI.id, nome:dI.nome, motivo:"Pix abaixo de R$ 200,00 não vai para prestador, fornecedor nem terceiro: vai para o Itaú Marco PJ.", valor:pix.valor, regra:REGRA_PIX_PEQUENO, conta:""}); resumo.push({n:REGRA_PIX_PEQUENO, texto:"Pix abaixo de R$ 200,00: Itaú Marco PJ, nunca terceiro", estado:"usada"}); }
      else resumo.push({n:REGRA_PIX_PEQUENO, texto:"Pix abaixo de R$ 200,00 não vai para terceiro, mas o Itaú Marco PJ não está disponível: decisão pendente", estado:"info"}); } }
  return {opcoes:opcoes.slice(0, 4), regras:resumo, semContaFixa:pix.origem==="interno", alto:alto};
}
// Pontual: o Pix quita a parcela aberta mais antiga; o que passa vai para a próxima (Marcus, 24/10/2026)
function detPontual(pix, parcelas){
  var rest = pix.valor, partes = []; (parcelas||[]).forEach(function(p){ if(rest>0.004){ var v = Math.min(rest, p.total); partes.push("quita "+p.nome+" ("+brl(v)+")"); rest = r2(rest-v); } });
  return partes.length ? " Na Pontual: "+partes.join(", depois ")+(rest>0.004 ? "; sobram "+brl(rest)+" para a próxima parcela" : "")+"." : "";
}
var brl = function(v){ return "R$ "+(Math.round((v||0)*100)/100).toLocaleString("pt-BR", {minimumFractionDigits:2, maximumFractionDigits:2}); };

// formas que o Direcionar aceita numa parte do pedido (02/12/2026)
var FORMAS_DP = ["pix", "maquininha", "link", "desconto"];
var NOME_FORMA_DP = {pix:"Pix", maquininha:"cartão", link:"link", desconto:"desconto"};
// quem pediu trocou a forma: guarda quem, quando e de qual para qual; o alerta do Direcionar toca de novo (02/12/2026)
function marcaMudou(p, por, de, para){ var ts = Date.now(); p.formaMudouEm = ts; p.formaMudouPor = por; p.mudouTipo = "forma";
  p.historico = (p.historico||[]).concat([{ts:ts, por:por, acao:"trocou a forma: "+NOME_FORMA_DP[de]+" para "+NOME_FORMA_DP[para]}]); }
// 03/12/2026 (Lucas): quem pediu mudou o VALOR com o pedido na fila: avisa de novo quem responde ("Valor do pagamento alterado"), como na troca de forma
var reaisDp = function(n){ return "R$ "+Number(n||0).toLocaleString("pt-BR", {minimumFractionDigits:2, maximumFractionDigits:2}); };
function marcaValor(p, por, de, para){ var ts = Date.now(); p.formaMudouEm = ts; p.formaMudouPor = por; p.mudouTipo = "valor";
  p.historico = (p.historico||[]).concat([{ts:ts, por:por, acao:"alterou o valor: "+de+" para "+para}]); }
var valoresTxt = function(ps){ return (ps||[]).map(function(z){ return reaisDp(z.valor); }).join(" + ") || reaisDp(0); };
// ── PAGAMENTO JÁ REALIZADO E ISENÇÃO (Marcus, 05/12/2026, P0) ──
// Recebimento = dinheiro que entrou de verdade (valor, data real, conta que recebeu, comprovante). Isenção = valor que a empresa abre mão (nunca é dinheiro recebido).
// Valor devido, recebido, isentado e saldo ficam separados. Estornar e desfazer não apagam: marcam quem, quando e por quê (estornadoEm / desfeitaEm).
var vivos = function(l){ return (l||[]).filter(function(z){ return !z.estornadoEm && !z.desfeitaEm; }); };
var hojeLocalDp = function(){ var n = new Date(); return n.getFullYear()+"-"+String(n.getMonth()+1).padStart(2, "0")+"-"+String(n.getDate()).padStart(2, "0"); };
var meioDiaDp = function(iso){ var q = String(iso).split("-"); return new Date(Number(q[0]), Number(q[1])-1, Number(q[2]), 12, 0, 0).getTime(); };
var dmDp = function(iso){ var q = String(iso).split("-"); return q[2]+"/"+q[1]; };
var partesDoPedido = function(p){ return (p.partes && p.partes.length) ? p.partes : [{forma:p.forma||"pix", valor:p.valor}]; };
// devido (antes de qualquer isenção parcial) = valorOriginal; isentado = isenções vivas + partes em desconto; saldo = o que ainda falta receber
function saldoPedido(x){
  var base = r2(x.valorOriginal!=null ? x.valorOriginal : x.valor), desc = r2((x.partes||[]).reduce(function(t, z){ return t+(z.forma==="desconto" ? z.valor : 0); }, 0));
  var parc = r2(vivos(x.isencoes).filter(function(i){ return !i.total; }).reduce(function(t, i){ return t+i.valor; }, 0));
  var isent = r2(parc+desc), rec = r2(vivos(x.recebimentos).reduce(function(t, z){ return t+z.valor; }, 0));
  return {devido:base, recebido:rec, isentado:isent, saldo:r2(base-isent-rec)};
}
// o recebido é distribuído pelas partes do pedido, na ordem; cada parte recebe uma divisão por conta (parte = forma#n, a mesma chave da tela)
function distribuirRecebido(p){
  var ps = partesDoPedido(p), falta = ps.map(function(z){ return z.forma==="desconto" ? 0 : r2(z.valor); }), out = [];
  vivos(p.recebimentos).slice().sort(function(a, b){ return (a.data||"").localeCompare(b.data||"") || (a.ts||0)-(b.ts||0); }).forEach(function(rc){
    var resto = rc.valor; for(var n = 0; n<ps.length && resto>0.004; n++){ if(falta[n]<=0.004) continue; var v = r2(Math.min(resto, falta[n]));
      out.push({destinoId:rc.destinoId, valor:v, regra:0, conta:rc.conta||"", via:rc.via||"pix", parte:(ps[n].forma||"pix")+"#"+n, casa:"", recId:rc.id}); falta[n] = r2(falta[n]-v); resto = r2(resto-v); } });
  return out;
}
// saldo zero: o pedido sai da fila (direcionado) e guarda tudo; a data do pagamento é a do último recebimento
function fechaPeloSaldo(p, por){
  if(saldoPedido(p).saldo>0.009) return false;
  var rec = vivos(p.recebimentos); p.divisoes = distribuirRecebido(p); p.status = "direcionado"; p.confirmadoPor = por; p.fechadoPorSaldo = true; p.confirmadoRegistroEm = Date.now();
  p.confirmadoEm = rec.length ? meioDiaDp(rec.map(function(z){ return z.data; }).sort().pop()) : Date.now();
  var cm = rec.filter(function(z){ return z.comprovante; })[0]; if(cm && !p.comprovante) p.comprovante = {nome:cm.comprovante.nome||"Comprovante"};   // pedido da representante: o comprovante anexado aqui vale para o acerto
  return true;
}
// ISENÇÃO AUTOMÁTICA até R$ 10,00 (Marcus, 05/12/2026): diferença de brinde, parte pequena ao lado de outra parte e saldo residual de pedido com pagamento já recebido viram "Isentar - Vender como Brinde"
// sem pedir confirmação; efetiva ao concluir (confirma, realizado, concluir_saldo). Teto de R$ 10,00 por pedido somando TODAS as isenções vivas (sem fracionar), nunca em pagamento já recebido, nunca duplica.
var LIMITE_ISENCAO_AUTO = 10, MOTIVO_ISENCAO_AUTO = "Isenção automática até R$ 10,00 · Vender como brinde";
function isentaPedido(pIs, nIs, vIs, mtIs, por, auto){
  if(!(pIs.partes||[]).length) pIs.partes = partesDoPedido(pIs).map(function(z){ return {forma:z.forma||"pix", valor:r2(z.valor)}; });
  var ptIs = pIs.partes[nIs]; if(!ptIs) return "Pagamento não encontrado no pedido."; if(ptIs.forma==="desconto") return "Este pagamento já está isento.";
  if(vIs>ptIs.valor+0.009) return "A isenção passa do valor do pagamento ("+brl(ptIs.valor)+").";
  if(vIs>saldoPedido(pIs).saldo+0.009) return "A isenção passa do saldo ("+brl(saldoPedido(pIs).saldo)+").";
  if(pIs.valorOriginal==null) pIs.valorOriginal = pIs.valor;
  var totIs = vIs>=ptIs.valor-0.009, tsIs = Date.now();
  if(totIs){ ptIs.formaAntes = ptIs.forma; ptIs.forma = "desconto"; ptIs.isenta = true; vIs = r2(ptIs.valor); } else { ptIs.valor = r2(ptIs.valor-vIs); pIs.valor = r2(pIs.valor-vIs); }
  var antes = pIs.divisoes||[], formaAntes = ptIs.formaAntes || ptIs.forma; pIs.divisoes = auto && totIs ? antes.filter(function(d){ return d.parte!==formaAntes+"#"+nIs; }) : auto ? antes : [];   // automática: as contas já escolhidas das outras partes ficam
  pIs.isencoes = (pIs.isencoes||[]).concat([{id:uid("is"), n:nIs, valor:vIs, total:totIs, motivo:mtIs, por:por, ts:tsIs, auto:!!auto}]);
  pIs.historico = (pIs.historico||[]).concat([{ts:tsIs, por:por, acao:"isentou "+reaisDp(vIs)+(totIs ? " (total do pagamento)" : " (parcial)")+(auto ? " · automático" : ""), motivo:mtIs}]);
  return "";
}
function autoIsenta(p, por){
  if(!p || p.status!=="fila") return 0;
  var room = r2(LIMITE_ISENCAO_AUTO-vivos(p.isencoes).reduce(function(t, z){ return t+z.valor; }, 0)), n = 0; if(room<0.005) return 0;
  var partes = (p.partes||[]).length ? p.partes : partesDoPedido(p), sd = saldoPedido(p);
  if(vivos(p.recebimentos).length){   // saldo residual de pagamento já recebido
    if(sd.saldo>0.009 && sd.saldo<=room+0.004){ var i = partes.findIndex(function(z){ return z.brinde && z.forma!=="desconto" && z.valor>=sd.saldo-0.009; }); if(i>=0 && !isentaPedido(p, i, sd.saldo, MOTIVO_ISENCAO_AUTO, por, true)) n++; }   // 08/12/2026 (Marcus): só diferença do brinde; pagamento comum nunca é isentado pelo valor
    return n; }
  var abertas = partes.filter(function(z){ return z.forma!=="desconto"; }).length;
  partes.forEach(function(z, i){ if(z.forma==="desconto" || !(z.valor>0.004) || z.valor>room+0.004 || !z.brinde) return;   // 08/12/2026 (Marcus, acerto 000485): parte pequena ao lado de outra NÃO é brinde (R$ 9,00 de maquininha é pagamento)
    var v = z.valor; if(!isentaPedido(p, i, v, MOTIVO_ISENCAO_AUTO, por, true)){ room = r2(room-v); abertas--; n++; } });
  return n;
}
function dpPreviaAuto(p){ if(!p || p.status!=="fila") return p; var c = JSON.parse(JSON.stringify(p)); autoIsenta(c, "Automático"); return c; }   // performance-ok: copia UM pedido só (prévia da isenção automática; autoIsenta muda a cópia, nunca o estado)
// REGRA DA DIREÇÃO (06/12/2026; no mesmo dia o limite subiu de R$ 50,00 para R$ 200,00): Pix abaixo de R$ 200,00 NUNCA vai para prestador, fornecedor, representante ou outro terceiro: vai para o Itaú Marco PJ. Vale só para parte ainda não paga (pedido na fila); não mexe no histórico nem em conta já informada ao cliente. R$ 199,99 redireciona; R$ 200,00 segue as regras normais.
// 21/12/2026 (Lucas, diretoria): REGRA DESLIGADA para o futuro. Pix abaixo de R$ 200,00 segue as regras normais (pode ir para prestador, fornecedor ou representante).
// O que já foi redirecionado antes fica como está (divisões gravadas com regra 22 não mudam). Para religar: PIX_PEQUENO_ATIVO = true.
var PIX_PEQUENO_ATIVO = false;
var LIMITE_PIX_PEQUENO = 200, REGRA_PIX_PEQUENO = 22;
var semAcento = function(x){ return String(x||"").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, ""); };
function destinoItauMarcoPJ(cp){ return ((cp && cp.destinos) || []).find(function(d){ var n = semAcento(d.nome); return d.ativo!==false && n.indexOf("itau")>=0 && n.indexOf("marco")>=0 && n.indexOf("pj")>=0; }) || null; }
function ehPrestadorServico(d){ return !!d && d.tipo==="PRESTADOR" && !d.prestFamId; }
// conta de fora da Sorelly: prestador (da empresa ou da família), fornecedor e representante. CNPJ da Sorelly e conta da família (direção) não entram
function ehContaExterna(d){ return !!d && (d.tipo==="PRESTADOR" || d.tipo==="FORNECEDOR" || d.tipo==="REPRESENTANTE"); }
// parte Pix de conta externa com valor abaixo de R$ 200,00 vira Itaú Marco PJ (soma do pedido intacta). cobra(d) = false pula a parte que a isenção automática de brinde vai zerar. Devolve {divisoes, trocadas} ou {erro} quando o Itaú Marco PJ não está disponível (a parte fica pendente, nunca vai ao terceiro)
function aplicaPixPequeno(cp, divisoes, cobra){
  var out = [], trocadas = [], itau = null;
  if(!PIX_PEQUENO_ATIVO) return {divisoes:(divisoes||[]).slice(), trocadas:trocadas};   // regra desligada (21/12/2026): nada é redirecionado
  for(var i=0; i<(divisoes||[]).length; i++){ var d = divisoes[i], dest = ((cp && cp.destinos)||[]).find(function(x){ return x.id===d.destinoId; });
    if(ehContaExterna(dest) && (!cobra || cobra(d)) && (d.via||"pix")==="pix" && d.valor>0.004 && d.valor<LIMITE_PIX_PEQUENO-0.004){
      itau = itau || destinoItauMarcoPJ(cp); if(!itau) return {erro:"Itaú Marco PJ indisponível: o Pix de "+brl(d.valor)+" abaixo de R$ 200,00 não pode ir para conta de terceiro. Fica pendente para decisão."};
      trocadas.push({de:dest.nome, para:itau.nome, valor:d.valor}); out.push(Object.assign({}, d, {destinoId:itau.id, regra:REGRA_PIX_PEQUENO, conta:"", redirecionadoDe:dest.nome}));
    } else out.push(d); }
  return {divisoes:out, trocadas:trocadas};
}
// ação do reducer: {type:"DP", op, ...}
function dpReduz(s, a){
  var dp = JSON.parse(JSON.stringify(s.dp || dpDemo())), por = a.por || "—", recusa = function(t){ return {patch:{}, msg:t}; }, ok = function(msg){ return {patch:{dp:dp}, msg:msg}; };
  var pix = function(id){ return dp.pix.find(function(x){ return x.id===id; }); };
  switch(a.op){
    case "divisao": { var p = pix(a.id); if(!p) return recusa("Pix não encontrado."); p.divisoes = (a.divisoes||[]).map(function(d){ var o = {destinoId:d.destinoId, valor:r2(d.valor), regra:d.regra||0, conta:d.conta||"", via:d.via||"pix", parte:d.parte||"", casa:d.casa||""}; if(d.janela) o.janela = d.janela; if(d.contaId){ o.contaId = String(d.contaId); o.contaOrigem = String(d.contaOrigem||""); } return o; });
      // 11/12/2026 (rodada 1 dos cadastros): a divisão guarda a IDENTIDADE da conta escolhida (contaId, contaOrigem; lib/conta-identidade.js), além do texto. Antes esta lista de campos descartava qualquer id.
      // Vale o que o texto da conta aponta no cadastro de agora; sem conta escolhida, nenhuma identidade fica. A ordem das divisões não muda (o vínculo pedido + índice continua valendo).
      var comIdentidade = function(o){ var dz = ((s.cp && s.cp.destinos) || []).filter(function(z){ return z.id===o.destinoId; })[0], idc = identidadeDaConta(s, dz, o.conta), n = Object.assign({}, o); if(idc){ n.contaId = idc.contaId; n.contaOrigem = idc.contaOrigem; } else if(!o.conta){ delete n.contaId; delete n.contaOrigem; } return n; };
      p.divisoes = p.divisoes.map(comIdentidade);
      if(p.status==="fila"){ var pvIs = dpPreviaAuto(p), vivasIs = {}; (pvIs.divisoes||[]).forEach(function(d){ vivasIs[d.parte||""] = 1; }); var pq = aplicaPixPequeno(s.cp, p.divisoes, function(d){ return !d.parte || !!vivasIs[d.parte]; }); if(pq.erro) return recusa(pq.erro); if(pq.trocadas.length){ p.divisoes = pq.divisoes.map(comIdentidade); (p.hist = p.hist||[]).push({ts:Date.now(), por:por, txt:"Regra automática: Pix abaixo de R$ 200,00 não vai para prestador, fornecedor nem terceiro. "+pq.trocadas.map(function(t){ return brl(t.valor)+" de "+t.de+" para "+t.para; }).join("; ")+"."}); return ok("Pix abaixo de R$ 200,00 redirecionado para "+pq.trocadas[0].para); } } return ok(); }   // janela = data de pagamento do fornecedor escolhida em "Adiantar próximo mês" (30/11/2026)   // parte (forma#n) liga a divisão à linha do pedido do atendimento interno
    case "confirma": { var p2 = pix(a.id); if(!p2) return recusa("Pix não encontrado."); autoIsenta(p2, por); var soma = r2((p2.divisoes||[]).reduce(function(t, d){ return t+d.valor; }, 0));
      // 01/12/2026 (Lucas): diferença do brinde em DESCONTO não leva conta; o resto do pedido fecha com os destinos
      var desc2 = r2((p2.partes||[]).reduce(function(t, z){ return t+(z.forma==="desconto" ? z.valor : 0); }, 0)), alvo2 = r2(p2.valor-desc2);
      if(vivos(p2.recebimentos).length && !p2.fechadoPorSaldo) return recusa("Este pedido já tem pagamento recebido. Use Pagamento já realizado para o que falta.");
      if(!(p2.divisoes||[]).length && alvo2>0.009) return recusa("Escolha pelo menos um destino."); if(Math.abs(soma-alvo2)>0.009) return recusa("A soma dos destinos precisa fechar com "+brl(alvo2)+".");
      // 18/12/2026 (rodada 9): Pix novo só em conta elegível (ativa, com chave, numerário visível no PDV; nunca Garantida, Rotativo, caixa interno nem conta de controle). Reconfirmação que mantém o horário (a.manter) não é direcionamento novo.
      if(!a.manter && !p2.fechadoPorSaldo && !vivos(p2.recebimentos).length){ var inel = (p2.divisoes||[]).filter(function(d){ return String(d.via || p2.forma || "pix")==="pix"; }).map(function(d){ return divisaoPixElegivel(s, d); }).filter(function(x){ return !x.ok; })[0]; if(inel) return recusa("Conta indisponível para Pix novo. "+inel.motivo+". Escolha outra conta."); }
      p2.status = "direcionado"; p2.confirmadoPor = por; if(!a.manter) p2.confirmadoEm = Date.now();
      if(a.auto){ p2.autoRegra = String(a.auto); p2.historico = (p2.historico||[]).concat([{ts:Date.now(), por:"Automático", acao:"direcionou sozinho · "+a.auto}]); return ok(); }   // 05/12/2026: destino decidido pela regra, sem aviso na tela de quem pediu
      return ok("Pix direcionado"); }
    // 05/12/2026 (Marcus): robô noturno. Liga/desliga e janela (hora em Brasília) ficam em dp.auto.noite (módulo dpc); o servidor lê de lá (domain/robo-noturno.js, roboCfg)
    case "auto_noite": { var nt = Object.assign({}, (dp.auto && dp.auto.noite) || {}), pt = a.patch || {}; if(pt.ligada!==undefined) nt.ligada = !!pt.ligada;
      ["inicio", "fim"].forEach(function(k){ if(pt[k]===undefined) return; var h = Math.floor(Number(pt[k])); if(h>=0 && h<=23) nt[k] = h; });
      dp.auto = Object.assign({}, dpAutoCfg(dp), {noite:nt}); dp.autoHist = (dp.autoHist||[]).concat([{ts:Date.now(), por:por, chave:"noite", valor:JSON.stringify(nt)}]).slice(-50); return ok(nt.ligada ? "Robô noturno ligado" : "Robô noturno atualizado"); }
    case "auto_cfg": { if(!a.chave || !(a.chave in AUTO0)) return recusa("Regra não encontrada."); dp.auto = Object.assign({}, dpAutoCfg(dp)); dp.auto[a.chave] = !!a.valor; dp.autoHist = (dp.autoHist||[]).concat([{ts:Date.now(), por:por, chave:a.chave, valor:!!a.valor}]).slice(-50); return ok(AUTO_NOMES[a.chave]+(a.valor ? ": ligado" : ": desligado")); }
    // 06/12/2026: conta fixa da Getnet da Sorelly (destino do cadastro; vazio = Itaú Marco PJ)
    case "auto_getnet": { dp.auto = Object.assign({}, dpAutoCfg(dp)); if(a.destinoId) dp.auto.getnetDestino = {destinoId:a.destinoId, conta:a.conta || ""}; else delete dp.auto.getnetDestino; dp.autoHist = (dp.autoHist||[]).concat([{ts:Date.now(), por:por, chave:"getnetDestino", valor:a.destinoId || ""}]).slice(-50); return ok("Conta fixa da Getnet salva"); }
    // 06/12/2026: liga ou desliga as regras automáticas de UMA representante (dp.contasRepExtra[rep].desligada)
    case "rep_auto": { if(!a.rep) return recusa("Representante não encontrada."); dp.contasRepExtra = dp.contasRepExtra || {}; var xa = Object.assign({}, dp.contasRepExtra[a.rep]); if(a.ligada===false) xa.desligada = true; else delete xa.desligada; if(Object.keys(xa).length) dp.contasRepExtra[a.rep] = xa; else delete dp.contasRepExtra[a.rep];
      dp.autoHist = (dp.autoHist||[]).concat([{ts:Date.now(), por:por, chave:"rep:"+a.rep, valor:a.ligada!==false}]).slice(-50); return ok(a.rep+(a.ligada===false ? ": desligado" : ": ligado")); }
    // CONTAS AUTOMÁTICAS 2.0 (direção, 07/12/2026): a configuração mora em dp.ca2 (módulo dpc). As regras ficam em domain/contas-automaticas.js; aqui só se grava o que a tela escolheu.
    case "ca2_ativa": { dp.ca2 = Object.assign({}, dp.ca2, {ativa:!!a.valor}); ca2Hist(dp, por, "motor", !!a.valor); return ok(a.valor ? "Contas Automáticas 2.0: motor ligado" : "Contas Automáticas 2.0: motor desligado"); }
    case "ca2_faixa": { if(!a.rep || (a.faixa!=="f1" && a.faixa!=="f2")) return recusa("Faixa não encontrada."); var c2 = dp.ca2 = Object.assign({}, dp.ca2), rp2 = c2.reps = Object.assign({}, c2.reps), rr = rp2[a.rep] = Object.assign({}, rp2[a.rep]), pt2 = a.patch || {}, fx = Object.assign({}, rr[a.faixa]);
      if(pt2.destino!==undefined){ var dd = pt2.destino || {}; if(["auto", "cnpj", "conta", "prestador", "prestAuto"].indexOf(dd.tipo)<0) return recusa("Conta inválida."); fx.destino = {tipo:dd.tipo, destinoId:dd.destinoId || "", conta:dd.conta || "", cnpj:dd.cnpj || ""}; if(dd.tipo==="prestador" && dd.titulo) fx.destino.titulo = String(dd.titulo); }   // titulo = chave da obrigação de Negociações escolhida pelo Financeiro (07/12/2026)
      if(pt2.hora!==undefined) fx.hora = pt2.hora==="horario" ? "horario" : "24h";
      if(pt2.ativa!==undefined) fx.ativa = !!pt2.ativa;
      rr[a.faixa] = fx; ca2Hist(dp, por, a.rep+":"+a.faixa, JSON.stringify(fx)); return ok(); }
    case "ca2_vig": { var c3 = dp.ca2 = Object.assign({}, dp.ca2), ini = Number(a.ini)||0, fim = Number(a.fim)||0;
      if(a.modo==="desativar" || !a.modo){ c3.vig = {modo:"", ini:0, fim:0, por:por, em:Date.now()}; ca2Hist(dp, por, "vigencia", "desativada"); return ok("Automação por horário desativada"); }
      if(!(ini>0) || !(fim>ini)) return recusa("Informe o início e o término da vigência (o término vem depois do início).");
      c3.vig = {modo:String(a.modo), ini:ini, fim:fim, por:por, em:Date.now()}; ca2Hist(dp, por, "vigencia", a.modo+" "+ini+"-"+fim); return ok("Vigência salva"); }
    case "ca2_titulo": { if(!a.tituloId) return recusa("Título não encontrado."); var c4 = dp.ca2 = Object.assign({}, dp.ca2), tb = c4.titulosBloq = Object.assign({}, c4.titulosBloq); if(a.bloqueado) tb[a.tituloId] = {por:por, em:Date.now()}; else delete tb[a.tituloId]; ca2Hist(dp, por, "titulo:"+a.tituloId, !!a.bloqueado); return ok(a.bloqueado ? "Título bloqueado para o automático" : "Título liberado para o automático"); }
    // pedido de conta feito no app da representante (acerto): entra na fila do Direcionar; quando o financeiro confirma, a conta volta para o app (reducer DP)
    case "rep_pedir": { if(!a.pid || !(a.valor>0)) return recusa("Pedido sem valor."); if(dp.pix.some(function(x){ return x.pid===a.pid; })) return ok();
      dp.pix.push({id:"r"+a.pid, origem:"rep", atendente:"", quem:"Representante "+nomeRepPadrao(a.rep||""), repOrigem:nomeRepPadrao(a.rep||""), revendedora:a.rev||"", kitId:a.kitId, pid:a.pid, vendas:0, aPagar:a.valor, pagos:[], valor:a.valor, divida:r2(a.divida||0), maq:"", obs:a.obs||"", recebidoEm:Date.now(), status:"fila", divisoes:[], forma:a.forma==="link" ? "link" : (a.forma==="credito" || a.forma==="debito") ? "maquininha" : "pix", modo:a.forma==="credito" || a.forma==="debito" ? a.forma : "", parcelas:a.forma==="debito" ? 1 : a.forma==="credito" && Number(a.parcelas)>=1 ? Math.floor(Number(a.parcelas)) : null, comprovante:a.comprovante||null});   // 08/12/2026: maquininha leva Crédito ou Débito e as parcelas informadas (nunca presumidas)
      // 07/12/2026 (Marcus): maquininha já foi paga na máquina: vai direto para Conferência, sem fila e sem instrução de Pix (mesma regra do servidor, src/server/rep-pag.js)
      var nvM = dp.pix[dp.pix.length-1]; if(nvM.forma==="maquininha"){ nvM.status = "direcionado"; nvM.semDirecionamento = true; nvM.confirmadoPor = "Automático · maquininha já paga"; nvM.confirmadoEm = Date.now(); }
      return ok(); }
    // vendas, valor a pagar e demais pagamentos do acerto (dinheiro, link, cartão, Pix já direcionado) para o financeiro ver tudo, como no Interno
    case "rep_ctx": { dp.pix.forEach(function(x){ if(x.kitId!==a.kitId || x.origem!=="rep") return; var ctx = a.ctx || {};
        x.vendas = ctx.vendas>0 ? ctx.vendas : 0; x.aPagar = ctx.aPagar>0 ? ctx.aPagar : x.valor;
        var fora = {}; dp.pix.forEach(function(y){ if(y.kitId===a.kitId) (y.pagosExcluidos||[]).forEach(function(z){ fora[z.chave] = 1; }); });   // 10/12/2026: forma de pagamento excluída do acerto não volta
        x.pagos = (ctx.pagos||[]).filter(function(p){ return !fora[chavePago(p)] && p.pid!==x.pid && !dp.pix.some(function(y){ return y.pid && y.pid===p.pid && y.status==="fila"; }); }).map(function(p){ return {forma:p.forma, valor:p.valor, cnpj:p.cnpj||"", parc:p.parc||0, obs:p.obs||"", pid:p.pid||"", pagId:p.pid ? "PG"+p.pid : "", modo:p.modo||"", parcInf:Number(p.parcInf)||0, data:p.data||"", linkSolId:p.linkSolId||"", bandeira:p.bandeira||"", maqId:p.maqId||"", comp:p.comp||null}; }); }); return ok(); }   // 08/12/2026 (Marcus): modo, parcelas, data, link do setor e comprovante não se perdem mais no caminho   // 01/12/2026: pid/pagId = vínculo do Pix pago com o pedido que o direcionou
    // CORRIGIR TIPO E PARCELAS (Marcus, 08/12/2026): Pix, Maquininha (Crédito ou Débito) ou Link e as parcelas. Guarda o original e o histórico; não muda valor, conta, etapa nem confirmação.
    case "edita_pag": { var pEp = pix(a.id); if(!pEp) return recusa("Pagamento não encontrado."); if(["pix", "maquininha", "link"].indexOf(a.forma)<0) return recusa("Forma de pagamento inválida.");
      if(a.forma==="maquininha" && a.modo!=="credito" && a.modo!=="debito") return recusa("Escolha Crédito ou Débito.");
      var deEp = {forma:pEp.forma || "pix", modo:pEp.modo || "", parcelas:pEp.parcelas==null ? null : pEp.parcelas}, paraEp = {forma:a.forma, modo:a.forma==="maquininha" ? a.modo : "", parcelas:a.forma==="maquininha" && a.modo==="debito" ? 1 : Number(a.parcelas)>=1 ? Math.floor(Number(a.parcelas)) : null};
      pEp.edPag = {orig:(pEp.edPag && pEp.edPag.orig) || deEp, hist:((pEp.edPag && pEp.edPag.hist) || []).concat([{ts:Date.now(), por:por, de:deEp, para:paraEp}])};
      // 08/12/2026: pagamento dividido que o Marcus juntou numa conta (valor corrigido em seguida pela rota da correção): uma divisão só, o histórico guarda as anteriores
      if(Array.isArray(a.divisoes) && a.divisoes.length===1 && a.divisoes[0] && a.divisoes[0].destinoId){ var dv0 = a.divisoes[0]; pEp.edPag.hist[pEp.edPag.hist.length-1].de.divisoes = pEp.divisoes || []; pEp.divisoes = [{destinoId:String(dv0.destinoId), valor:r2(Number(pEp.valor)||0), regra:0, conta:String(dv0.conta||""), via:["pix", "maquininha", "link"].indexOf(dv0.via)>=0 ? dv0.via : "pix"}]; }
      pEp.forma = paraEp.forma; pEp.modo = paraEp.modo; pEp.parcelas = paraEp.parcelas; return ok("Pagamento corrigido"); }
    case "rep_comp": { dp.pix.forEach(function(x){ if(x.pid===a.pid) x.comprovante = a.nome ? {nome:a.nome} : null; }); return ok(); }   // 04/12/2026 (Anne/Viviane): comprovante removido ficava {nome:""} e o pedido parecia ter comprovante: não saía mais do acerto   // a representante pagou na conta e anexou o comprovante
    // um pedido por pagamento (Lucas, 26/11/2026): trocou, o antigo sai. 20/12/2026 (rodada DIRECIONAR): o antigo NUNCA é apagado. Sem comprovante vira "cancelado" com histórico, igual ao servidor (src/server/rep-pag.js, 07/12/2026);
    // com comprovante continua ativo (pode ser dinheiro pago) e fica marcado "pagamentoExcluido": é o histórico de substituição que domain/pedidos-substituidos.js lê. Antes o pedido sumia sem registro, ou ficava ativo sem linha no lançamento e voltava para a fila.
    case "rep_remover": { var tsRr = Date.now();
      dp.pix.forEach(function(x){ if(x.pid!==a.pid || x.status==="cancelado") return;
        if(x.comprovante && x.comprovante.nome){ if(!x.pagamentoExcluido){ x.pagamentoExcluido = {ts:tsRr, por:x.repOrigem||por}; x.historico = (x.historico||[]).concat([{ts:tsRr, por:x.repOrigem||por, acao:"pagamento excluído do acerto", motivo:"O pedido tem comprovante: continua ativo para o Financeiro conferir"}]); } return; }
        var motRr = "Pagamento excluído do acerto pela representante "+(x.repOrigem||"");
        x.historico = (x.historico||[]).concat([{ts:tsRr, por:"Automático", acao:"cancelou", motivo:motRr, antes:{valor:x.valor, status:x.status, divisoes:x.divisoes||[]}}]);
        x.status = "cancelado"; x.canceladoEm = tsRr; x.canceladoPor = "Automático · pagamento excluído"; x.motivoCancelamento = motRr; x.divisoes = []; });
      return ok(); }
    // forma da DIFERENÇA DO BRINDE (Lucas, 19/11/2026): entra como Pix, mas a revendedora pode pagar no cartão ou no link. Troca só enquanto está na fila.
    // a.n = posição da parte no pedido, a.forma = "pix" | "maquininha" | "link". As contas já escolhidas para a forma antiga saem.
    // 02/12/2026 (Lucas: "libere para quem responde sempre a opção de todas as formas de pagamento"): QUALQUER parte do pedido troca entre Pix, cartão e link; Desconto continua só na diferença do brinde.
    // Pedido sem partes (representante) ganha uma parte só, com a forma do pedido. A forma que quem pediu informou fica em formaPedida (o reenvio do atendimento não desfaz a troca).
    case "parte_forma": { var pFm = pix(a.id); if(!pFm || pFm.status!=="fila") return recusa("Pedido não está mais na fila.");
      if(!(pFm.partes||[]).length) pFm.partes = [{forma:pFm.forma||"pix", valor:pFm.valor}];
      var nFm = parseInt(a.n, 10), ptFm = pFm.partes[nFm]; if(!ptFm) return recusa("Pagamento não encontrado no pedido."); if(a.brinde) ptFm.brinde = true;   // a.brinde: pedido antigo, a diferença se reconhece pela linha do lançamento
      if(FORMAS_DP.indexOf(a.forma)<0) return recusa("Forma de pagamento inválida.");
      if(a.forma!==(ptFm.formaPedida || ptFm.forma || "pix")) return recusa("O Financeiro não troca a forma de pagamento da revendedora. Só pode isentar.");   // 05/12/2026 (Marcus): forma travada; só a original ou a isenção
      if(a.forma==="desconto" && !ptFm.brinde) return recusa("Desconto só na diferença do brinde.");   // desconto (Lucas, 01/12/2026): a diferença não é cobrada; vira linha isenta no atendimento
      var velhaFm = (ptFm.forma||"pix")+"#"+nFm; if((ptFm.forma||"pix")===a.forma) return ok();
      if(!ptFm.formaPedida) ptFm.formaPedida = ptFm.forma||"pix";
      ptFm.forma = a.forma; pFm.divisoes = (pFm.divisoes||[]).filter(function(d){ return d.parte!==velhaFm; }); pFm.forma = (pFm.partes[0] && pFm.partes[0].forma) || "pix";
      pFm.historico = (pFm.historico||[]).concat([{ts:Date.now(), por:por, acao:"trocou a forma no Direcionar: "+NOME_FORMA_DP[velhaFm.split("#")[0]]+" para "+NOME_FORMA_DP[a.forma]}]);
      return ok(ptFm.brinde && a.forma==="desconto" ? "Diferença do brinde em desconto" : "Pagamento agora em "+NOME_FORMA_DP[a.forma]); }
    // QUEM PEDIU troca a forma enquanto o pedido espera na fila (Lucas, 02/12/2026): a.n = parte, a.forma = pix|maquininha|link. As contas já escolhidas para a forma antiga saem
    // e formaMudouEm avisa de novo quem responde (alerta "Nova venda" com "Forma alterada").
    case "forma_pedido": { var pFp = pix(a.id); if(!pFp || pFp.status!=="fila") return recusa("O Financeiro já respondeu este pedido. Peça para reabrir.");
      if(["pix", "maquininha", "link"].indexOf(a.forma)<0) return recusa("Forma de pagamento inválida.");
      if(!(pFp.partes||[]).length) pFp.partes = [{forma:pFp.forma||"pix", valor:pFp.valor}];
      var nFp = parseInt(a.n||0, 10), ptFp = pFp.partes[nFp]; if(!ptFp) return recusa("Pagamento não encontrado no pedido.");
      var velhaFp = ptFp.forma||"pix"; if(velhaFp===a.forma && !ptFp.formaPedida) return ok();
      ptFp.forma = a.forma; delete ptFp.formaPedida; pFp.divisoes = (pFp.divisoes||[]).filter(function(d){ return d.parte!==velhaFp+"#"+nFp; }); pFp.forma = (pFp.partes[0] && pFp.partes[0].forma) || "pix";
      marcaMudou(pFp, por, velhaFp, a.forma); return ok("Forma de pagamento trocada. O Financeiro foi avisado"); }
    // JUNTAR / SEPARAR (Marcus, 02/12/2026: "ela pagou junto, então tem que ter a opção de juntar ou dividir contas, mesmo depois"): os Pix do mesmo pedido (ex.: R$ 851,20 + R$ 5,00 da diferença do brinde)
    // viram UM pagamento em uma conta só (junto) ou voltam a ter conta cada um. Só na fila; depois de direcionado, Reabrir e juntar de novo. As contas já escolhidas saem: a tela converte o rascunho.
    case "junta": { var pJt = pix(a.id); if(!pJt) return recusa("Pix não encontrado."); if(pJt.status!=="fila") return recusa("Só pedido na fila junta ou separa os Pix. Reabra o pedido primeiro.");
      pJt.junto = !!a.junto; pJt.divisoes = []; return ok(a.junto ? "Pix juntos em um pagamento" : "Pix separados de novo"); }
    // CANCELAR COM HISTÓRICO (Marcus, 01/12/2026): o pedido não some. Vira status "cancelado" com quem cancelou, quando e por quê; sai da fila e NÃO registra recebimento. Se é repetição de outro pedido (ref), o comprovante do cancelado passa para o mantido.
    // JUNTAR PEDIDOS do mesmo acerto (Marcus, 05/12/2026: dois Pix da representante viram UM Pix): só pedidos Pix de representante, mesmo acerto, na fila, sem recebimento nem isenção.
    // O pedido principal soma os valores; os outros saem da fila com histórico (nunca apaga). Contas já escolhidas saem (o valor mudou). Valor total do acerto não muda.
    // UNIFICAR PAGAMENTOS (Marcus, 05/12/2026): pedidos Pix direcionados do MESMO acerto pagos em UMA transferência viram uma linha com composição. Só marca (uni = {gid, ts, por}); não muda valor, divisão, comprovante,
    // recebimento nem confirmação, e não confirma nada. Recusa: menos de 2, outro acerto, forma que não é Pix, contas diferentes, comprovantes diferentes, já unificado. Desagrupar só tira a marca.
    case "unifica": { var idsU = (a.ids||[]).filter(function(i, k, l){ return l.indexOf(i)===k; }); if(idsU.length<2) return recusa("Escolha dois ou mais pagamentos.");
      var psU = idsU.map(pix); if(psU.some(function(z){ return !z; })) return recusa("Pagamento não encontrado.");
      if(psU.some(function(z){ return z.status!=="direcionado" || z.auto; })) return recusa("Só pagamento já direcionado pode ser unificado.");
      if(psU.some(function(z){ return z.uni && z.uni.gid; })) return recusa("Um dos pagamentos já está unificado. Desagrupe antes.");
      var chU = function(z){ return String(z.kitId || z.internoId || ""); }; if(!chU(psU[0]) || psU.some(function(z){ return chU(z)!==chU(psU[0]); })) return recusa("Só pagamentos do mesmo acerto podem ser unificados.");
      if(psU.some(function(z){ return partesDoPedido(z).some(function(q){ return (q.forma||"pix")!=="pix"; }) || (z.divisoes||[]).some(function(d){ return (d.via||"pix")!=="pix"; }); })) return recusa("Só Pix com Pix. A forma de pagamento não muda.");
      var ctU = {}; psU.forEach(function(z){ (z.divisoes||[]).forEach(function(d){ ctU[(d.destinoId||"")+"|"+(d.conta||"")] = 1; }); }); if(Object.keys(ctU).length!==1) return recusa("As contas dos pagamentos são diferentes: não é a mesma transferência.");
      var cpU = {}; psU.forEach(function(z){ if(z.comprovante && z.comprovante.nome) cpU[z.comprovante.nome] = 1; }); if(Object.keys(cpU).length>1) return recusa("Os comprovantes são diferentes: não é a mesma transferência.");
      var gU = uid("ug"), tsU = Date.now(), totU = r2(psU.reduce(function(t, z){ return t+(z.divisoes||[]).reduce(function(u, d){ return u+d.valor; }, 0); }, 0));
      psU.forEach(function(z){ z.uni = {gid:gU, ts:tsU, por:por}; z.historico = (z.historico||[]).concat([{ts:tsU, por:por, acao:"unificou "+psU.length+" pagamentos em uma transferência de R$ "+totU.toFixed(2).replace(".", ",")}]); });
      return ok("Pagamentos unificados"); }
    case "desagrupa": { var psD = dp.pix.filter(function(z){ return z.uni && z.uni.gid===a.gid; }); if(!psD.length) return recusa("Grupo não encontrado.");
      psD.forEach(function(z){ delete z.uni; z.historico = (z.historico||[]).concat([{ts:Date.now(), por:por, acao:"desagrupou a transferência unificada (registros originais mantidos)"}]); });
      return ok("Pagamentos desagrupados"); }
    case "juntar_pedidos": { var pJ = pix(a.id), idsJ = (a.ids||[]).filter(function(i){ return i!==a.id; }); if(!pJ) return recusa("Pedido não encontrado."); if(!idsJ.length) return recusa("Escolha o pedido a juntar.");
      var outJ = idsJ.map(pix); if(outJ.some(function(z){ return !z; })) return recusa("Pedido a juntar não encontrado.");
      var todosJ = [pJ].concat(outJ);
      if(todosJ.some(function(z){ return z.status!=="fila" && z.status!=="direcionado"; })) return recusa("Só pedido na fila ou com a conta já enviada pode ser juntado.");   // 05/12/2026: depois de receber a conta também junta, sem cancelar nem recomeçar
      if(todosJ.some(function(z){ return z.origem!=="rep" || !z.kitId || z.kitId!==pJ.kitId; })) return recusa("Só pedidos do mesmo acerto da representante podem ser juntados.");
      if(todosJ.some(function(z){ return partesDoPedido(z).some(function(q){ return (q.forma||"pix")!=="pix"; }); })) return recusa("Só Pix com Pix. A forma de pagamento não muda.");
      if(todosJ.some(function(z){ return vivos(z.recebimentos).length || vivos(z.isencoes).length; })) return recusa("Pedido com recebimento ou isenção registrado não pode ser juntado. Estorne antes.");
      var tsJ = Date.now(), somaJ = 0, principalDir = pJ.status==="direcionado", divAntes = (pJ.divisoes||[]).map(function(z){ return Object.assign({}, z); }), divExtra = [];
      if(!(pJ.partes||[]).length) pJ.partes = partesDoPedido(pJ).map(function(z){ return {forma:z.forma||"pix", valor:r2(z.valor)}; });
      pJ.juntados = pJ.juntados || [];
      outJ.forEach(function(o){ somaJ = r2(somaJ+o.valor); pJ.juntados.push({id:o.id, pid:o.pid||"", valor:o.valor, ts:tsJ, por:por});
        if(o.status==="direcionado") divExtra = divExtra.concat((o.divisoes||[]).map(function(z){ return Object.assign({}, z); }));   // a conta que ele já tinha segue para o Pix único
        o.status = "cancelado"; o.canceladoEm = tsJ; o.canceladoPor = por; o.motivoCancelamento = "Juntado ao pedido "+pJ.id; o.juntadoA = pJ.id; o.divisoes = [];
        if(o.comprovante && !pJ.comprovante){ pJ.comprovante = o.comprovante; o.comprovanteMovidoPara = pJ.id; }
        o.historico = (o.historico||[]).concat([{ts:tsJ, por:por, acao:"juntado ao pedido "+pJ.id+" ("+reaisDp(o.valor)+")", motivo:"Dois Pix viraram um"}]); });
      var iPix = pJ.partes.findIndex(function(z){ return (z.forma||"pix")==="pix" && !z.brinde; }); if(iPix<0) iPix = 0;
      pJ.partes[iPix].valor = r2(pJ.partes[iPix].valor+somaJ); pJ.valor = r2(pJ.valor+somaJ); pJ.divisoes = [];
      if(principalDir && divAntes.length){   // conta já enviada: o valor novo entra na MESMA conta (ou nas contas do outro Pix) e a reserva é refeita com o valor somado
        divExtra.forEach(function(z){ var igual = divAntes.filter(function(x){ return x.destinoId===z.destinoId && (x.conta||"")===(z.conta||"") && (x.via||"pix")===(z.via||"pix"); })[0]; if(igual) igual.valor = r2(igual.valor+z.valor); else divAntes.push(z); });
        var totDiv = r2(divAntes.reduce(function(t, z){ return t+z.valor; }, 0)), difDiv = r2(pJ.valor-totDiv); if(Math.abs(difDiv)>0.009) divAntes[0].valor = r2(divAntes[0].valor+difDiv);
        pJ.divisoes = divAntes; pJ.historico = (pJ.historico||[]).concat([{ts:tsJ, por:por, acao:"conta revalidada e reserva atualizada para "+reaisDp(pJ.valor), motivo:"Valor mudou depois de receber a conta"}]); }
      else if(principalDir) pJ.status = "fila";   // sem divisão guardada, volta para escolher a conta
      pJ.historico = (pJ.historico||[]).concat([{ts:tsJ, por:por, acao:"juntou "+outJ.length+" pedido"+(outJ.length>1 ? "s" : "")+" (+"+reaisDp(somaJ)+"): Pix de "+reaisDp(pJ.valor), motivo:"Dois Pix viraram um"}]);
      return ok("Pix juntados: "+brl(pJ.valor)); }
    case "cancelar": { var pC = pix(a.id); if(!pC) return recusa("Pix não encontrado."); if(pC.status!=="fila") return recusa("Só pedido que ainda espera na fila pode ser cancelado.");
      var motC = String(a.motivo||"").trim(); if(!motC) return recusa("Diga o motivo do cancelamento.");
      var refC = a.ref ? pix(a.ref) : null; if(a.ref && !refC) return recusa("Pedido mantido não encontrado."); if(refC && refC.id===pC.id) return recusa("O pedido mantido não pode ser o mesmo que se cancela.");
      var tsC = Date.now(); pC.historico = (pC.historico||[]).concat([{ts:tsC, por:por, acao:"cancelou", motivo:motC, mantido:refC ? refC.id : ""}]);
      pC.status = "cancelado"; pC.canceladoEm = tsC; pC.canceladoPor = por; pC.motivoCancelamento = motC; delete pC.divisoes; pC.divisoes = [];
      if(refC){ pC.duplicadoDe = refC.id; if(pC.comprovante && !refC.comprovante){ refC.comprovante = pC.comprovante; refC.historico = (refC.historico||[]).concat([{ts:tsC, por:por, acao:"recebeu o comprovante do pedido cancelado "+pC.id, motivo:motC}]); pC.comprovanteMovidoPara = refC.id; } }
      return ok("Pedido cancelado. O histórico fica guardado"); }
    // 02/12/2026 (Marcus: Alessandra voltou à fila com R$ 928,20 já direcionado): o app da representante manda o mesmo acerto mais de uma vez (pid diferente, mesmo kit e valor, em poucos minutos).
    // Pedido na fila igual a um já direcionado vira "cancelado" com histórico (nunca apaga, nunca dá baixa, não mexe no caixa) e o comprovante passa para o direcionado.
    case "dup_fila": { var dups = duplicadosNaFila(dp), tsD = Date.now(); if(!dups.length) return ok();
      dups.forEach(function(d){ var pD = pix(d.id), refD = pix(d.mantido); if(!pD || !refD) return;
        pD.historico = (pD.historico||[]).concat([{ts:tsD, por:"Sistema", acao:"cancelou", motivo:"Pedido repetido (mesmo kit, valor e minuto de um já direcionado)", mantido:refD.id}]);
        pD.status = "cancelado"; pD.canceladoEm = tsD; pD.canceladoPor = "Sistema"; pD.motivoCancelamento = "Pedido repetido"; pD.divisoes = []; pD.duplicadoDe = refD.id;
        if(pD.comprovante && !refD.comprovante){ refD.comprovante = pD.comprovante; refD.historico = (refD.historico||[]).concat([{ts:tsD, por:"Sistema", acao:"recebeu o comprovante do pedido cancelado "+pD.id, motivo:"Pedido repetido"}]); pD.comprovanteMovidoPara = refD.id; } });
      return ok(); }
    // PAGAMENTO JÁ REALIZADO (Marcus, 05/12/2026): a revendedora já pagou; o financeiro registra o valor, a data real, a conta que recebeu e o comprovante. Pode ser parcial; no saldo zero o pedido sai da fila.
    // Nunca pede pagamento de novo: o valor não passa do saldo e um recebimento igual (valor, data e conta) não entra duas vezes.
    // a.ids = pedidos do MESMO acerto (representante, mesmo kitId) que dividem um pagamento só (ex.: R$ 986,70 + R$ 22,00 da diferença do brinde pagos em um Pix de R$ 1.008,70): o valor enche o primeiro pedido, o resto vai para o seguinte
    case "realizado": { var idsRz = (a.ids && a.ids.length) ? a.ids : [a.id], pcsRz = idsRz.map(pix); if(pcsRz.some(function(z){ return !z; })) return recusa("Pedido não encontrado.");
      if(pcsRz.some(function(z){ return z.status!=="fila"; })) return recusa("Só pedido na fila recebe pagamento já realizado. Reabra o pedido primeiro.");
      if(pcsRz.length>1 && !pcsRz.every(function(z){ return z.origem==="rep" && z.kitId && z.kitId===pcsRz[0].kitId; })) return recusa("Só pedidos do mesmo acerto dividem um pagamento.");
      var vRz = r2(a.valor); if(!(vRz>0)) return recusa("Informe o valor recebido.");
      if(!/^\d{4}-\d{2}-\d{2}$/.test(String(a.data||""))) return recusa("Informe a data do pagamento."); if(a.data>hojeLocalDp()) return recusa("A data do pagamento não pode ser no futuro.");
      if(!a.destinoId) return recusa("Escolha a conta que recebeu o pagamento.");
      var totRz = r2(pcsRz.reduce(function(t, z){ return t+saldoPedido(z).saldo; }, 0)); if(vRz>totRz+0.009) return recusa("O valor passa do saldo ("+brl(totRz)+"). Nada foi registrado.");
      var cRz = a.conta||"", vzRz = ["pix", "maquininha", "link"].indexOf(a.via)>=0 ? a.via : "pix", restoRz = vRz, planoRz = [];
      pcsRz.forEach(function(z){ var v = r2(Math.min(restoRz, saldoPedido(z).saldo)); if(v>0.004){ planoRz.push({p:z, v:v}); restoRz = r2(restoRz-v); } });
      if(planoRz.some(function(q){ return vivos(q.p.recebimentos).some(function(z){ return Math.abs(z.valor-q.v)<0.005 && z.data===a.data && z.destinoId===a.destinoId && (z.conta||"")===cRz; }); })) return recusa("Esse recebimento já está registrado neste pedido (mesmo valor, data e conta).");
      var tsRz = Date.now(), fechRz = 0, gRz = uid("pg");
      planoRz.forEach(function(q){ q.p.recebimentos = (q.p.recebimentos||[]).concat([{id:uid("rc"), grupo:gRz, valor:q.v, data:a.data, destinoId:a.destinoId, conta:cRz, via:vzRz, comprovante:a.comprovante||null, por:por, ts:tsRz}]);
        q.p.historico = (q.p.historico||[]).concat([{ts:tsRz, por:por, acao:"registrou pagamento já realizado de "+reaisDp(q.v)+" em "+dmDp(a.data)+(planoRz.length>1 ? " (pagamento único de "+reaisDp(vRz)+" dividido entre os pedidos do acerto)" : "")}]);
        autoIsenta(q.p, por); if(fechaPeloSaldo(q.p, por)) fechRz++; });
      return ok(fechRz ? "Pagamento registrado. "+(fechRz>1 ? fechRz+" pedidos saíram" : "O pedido saiu")+" da fila" : "Pagamento registrado. Ainda falta "+brl(saldoPedido(planoRz[0].p).saldo)); }
    // pedido com saldo zero que voltou para a fila (Reabrir): fecha de novo sem registrar nada novo
    case "concluir_saldo": { var pCs = pix(a.id); if(!pCs || pCs.status!=="fila") return recusa("Pedido não está na fila."); autoIsenta(pCs, por);
      if(!fechaPeloSaldo(pCs, por)) return recusa("Ainda falta "+brl(saldoPedido(pCs).saldo)+"."); return ok("O pedido saiu da fila"); }
    // ISENTAR (Marcus, 05/12/2026): total ou parcial, em qualquer valor, só com motivo e por escolha de quem isenta. a.n = posição do pagamento no pedido. Isenção NÃO é dinheiro recebido.
    // REGRAS NA CHEGADA, 1ª ETAPA (direção, 07/12/2026): diferença de BRINDE até R$ 10,00 é isentada quando o pedido chega, sem clique em Confirmar (mesma isentaPedido, marcada automática).
    // Só parte marcada como brinde de pedido de representante ou do atendimento interno; nunca dívida, pagamento comum ou pedido com pagamento já recebido. Teto de R$ 10,00 por pedido (somando as isenções vivas).
    case "isenta_brinde_auto": { var pBa = pix(a.id); if(!pBa || pBa.status!=="fila" || (pBa.origem!=="rep" && pBa.origem!=="interno") || vivos(pBa.recebimentos).length) return recusa("");
      var roomBa = r2(LIMITE_ISENCAO_AUTO-vivos(pBa.isencoes).reduce(function(t, z){ return t+z.valor; }, 0)), nBa = 0, ptsBa = partesDoPedido(pBa);
      ptsBa.forEach(function(z, i){ if(!z.brinde || z.forma==="desconto" || !(z.valor>0.004) || z.valor>roomBa+0.004) return; var vBa = r2(z.valor); if(!isentaPedido(pBa, i, vBa, MOTIVO_ISENCAO_AUTO, por, true)){ roomBa = r2(roomBa-vBa); nBa++; } });
      if(!nBa) return recusa(""); fechaPeloSaldo(pBa, por); return ok(); }
    // EFETIVAR A ISENÇÃO SEM DIRECIONAR (Marcus, 19/12/2026, acerto 001143 Giovanna): a isenção automática do brinde (até R$ 10,00) só era gravada no pedido quando o robô da chegada rodava ou no Direcionar; a tela mostrava "Isentado" mas o pedido e o lançamento seguiam sem isenção.
    // Esta op é chamada ao CONFIRMAR um pagamento que já tem conta e comprovante (sem novo direcionamento): grava a mesma isenção automática (autoIsenta: só parte marcada como brinde, teto R$ 10,00 por pedido, nunca em pedido com pagamento recebido, nunca duplica).
    // O reducer leva a isenção para a linha do lançamento (efetivaIsencaoNasLinhas). Sem nada a isentar, não muda nada.
    case "efetiva_isencao": { var pEf = pix(a.id); if(!pEf || pEf.status!=="fila") return recusa(""); var nEf = autoIsenta(pEf, por); if(!nEf) return recusa(""); fechaPeloSaldo(pEf, por); return ok(); }
    // MOVER ETAPA À MÃO (Marcus, 08/12/2026): só a conta do Marcus (a tela só mostra para ele; o servidor devolve de outra conta). Guarda a etapa escolhida (0 Na fila, 1 Direcionados, 2 Conferência) e o histórico.
    // Não confirma, não dá baixa e não abate: Confirmados entra e sai só pelas operações oficiais (Confirmar e Reabrir conferência). et null = volta à etapa automática.
    case "etapa_manual": { var pEm = pix(a.id); if(!pEm) return recusa("Pedido não encontrado."); var etEm = a.et===null || a.et===undefined ? null : parseInt(a.et, 10); if(etEm!==null && !(etEm>=0 && etEm<=2)) return recusa("Etapa inválida.");
      var tsEm = Date.now(); if(etEm===null) delete pEm.etapaManual; else pEm.etapaManual = {et:etEm, por:por, ts:tsEm};
      pEm.historico = (pEm.historico||[]).concat([{ts:tsEm, por:por, acao:etEm===null ? "etapa voltou ao automático" : "moveu à mão para "+["Na fila", "Direcionados", "Conferência"][etEm]+(a.de!=null ? " (estava em "+["Na fila", "Direcionados", "Conferência", "Confirmados"][a.de]+")" : "")}]);
      return ok(); }
    case "isentar": { var pIs = pix(a.id); if(!pIs) return recusa("Pedido não encontrado."); if(pIs.status!=="fila") return recusa("Só pedido na fila recebe isenção. Reabra o pedido primeiro.");
      var vIs = r2(a.valor), mtIs = String(a.motivo||"").trim(); if(!(vIs>0)) return recusa("Informe o valor a isentar."); if(mtIs.length<3) return recusa("Escreva o motivo da isenção.");
      var nIs0 = parseInt(a.n||0, 10), ptB = partesDoPedido(pIs)[nIs0]; if(!(ptB && (ptB.brinde || a.brinde))) return recusa("Isentar vale só para a diferença do brinde. Pix, crédito ou maquininha comum não é isentado, de qualquer valor.");   // 08/12/2026 (Marcus); o servidor confere de novo (src/server/trava-etapa-isencao.js)
      var erIs = isentaPedido(pIs, nIs0, vIs, mtIs, por, false); if(erIs) return recusa(erIs); if(a.brinde && pIs.partes[nIs0]) pIs.partes[nIs0].brinde = true;
      var fzIs = fechaPeloSaldo(pIs, por); return ok(fzIs ? "Isenção registrada. O pedido saiu da fila" : "Isenção registrada. Saldo "+brl(saldoPedido(pIs).saldo)); }
    case "isenta_desfaz": { var pId = pix(a.id); if(!pId) return recusa("Pedido não encontrado."); if(pId.status!=="fila") return recusa("Reabra o pedido antes de desfazer a isenção.");
      var iId = vivos(pId.isencoes).filter(function(z){ return z.id===a.iid; })[0]; if(!iId) return recusa("Isenção não encontrada ou já desfeita.");
      var ptId = (pId.partes||[])[iId.n]; if(!ptId) return recusa("Pagamento da isenção não encontrado.");
      if(iId.total){ ptId.forma = ptId.formaAntes || "pix"; delete ptId.formaAntes; delete ptId.isenta; } else { ptId.valor = r2(ptId.valor+iId.valor); pId.valor = r2(pId.valor+iId.valor); }
      iId.desfeitaEm = Date.now(); iId.desfeitaPor = por; if(!vivos(pId.isencoes).some(function(z){ return !z.total; })) delete pId.valorOriginal;      pId.historico = (pId.historico||[]).concat([{ts:iId.desfeitaEm, por:por, acao:"desfez a isenção de "+reaisDp(iId.valor), motivo:String(a.motivo||"").trim()}]); return ok("Isenção desfeita. O valor voltou a ser cobrado"); }
    case "estorna_recebimento": { var pEs = pix(a.id); if(!pEs) return recusa("Pedido não encontrado."); if(pEs.status!=="fila") return recusa("Reabra o pedido antes de estornar o recebimento.");
      var rEs = vivos(pEs.recebimentos).filter(function(z){ return z.id===a.rid; })[0]; if(!rEs) return recusa("Recebimento não encontrado ou já estornado.");
      rEs.estornadoEm = Date.now(); rEs.estornadoPor = por; rEs.estornoMotivo = String(a.motivo||"").trim();
      pEs.historico = (pEs.historico||[]).concat([{ts:rEs.estornadoEm, por:por, acao:"estornou o recebimento de "+reaisDp(rEs.valor)+" de "+dmDp(rEs.data), motivo:rEs.estornoMotivo}]); return ok("Recebimento estornado. O valor voltou ao saldo"); }
    case "reabre": { var p3 = pix(a.id); if(!p3) return recusa("Pix não encontrado."); p3.status = "fila"; p3.filaDesde = Date.now(); delete p3.confirmadoPor; delete p3.confirmadoEm;   // filaDesde: o prazo de 10 minutos conta de quando o pedido voltou a esperar conta
      if(p3.fechadoPorSaldo){ delete p3.fechadoPorSaldo; delete p3.confirmadoRegistroEm; p3.divisoes = []; }   // fechado pelo saldo: as divisões são refeitas dos recebimentos ao concluir de novo
      return ok("Pix voltou para a fila"); }
    case "regra": { var r = dp.regras.find(function(x){ return x.id===a.id; }); if(!r) return recusa("Regra não encontrada."); Object.assign(r, a.patch); return ok(); }
    case "fixa": { dp.contasRep = dp.contasRep || {}; dp.contasRepExtra = dp.contasRepExtra || {}; if(a.destinoId){ dp.contasRep[a.rep] = a.destinoId; dp.contasRepExtra[a.rep] = Object.assign({}, dp.contasRepExtra[a.rep] || {}, {conta:a.conta || ""}); } else { delete dp.contasRep[a.rep]; delete dp.contasRepExtra[a.rep]; } return ok(a.destinoId ? "Conta fixa de "+a.rep+" salva" : "Conta fixa de "+a.rep+" solta"); }
    case "aplicar_maq": { var rm = dpAplicarMaquininhas(s); dp.contasRep = rm.dp.contasRep; dp.contasRepExtra = rm.dp.contasRepExtra; dp.maqV = 1; return ok(rm.n ? rm.n+" representante(s) com a conta fixa da maquininha ou do link" : "Nenhuma representante nova para aplicar"); }
    case "fixa_extra": { dp.contasRepExtra = dp.contasRepExtra || {}; var xe = dp.contasRepExtra[a.rep] = Object.assign({}, dp.contasRepExtra[a.rep], a.patch||{}); if(!xe.ate && !xe.duracao && !xe.temp && !xe.origem && !(xe.limite>0) && !xe.auto && !xe.conferida && !xe.desligada && !xe.pixAssoc) delete dp.contasRepExtra[a.rep]; return ok(); }
    // CONTA FIXA MANUAL (direção, 07/12/2026): qualquer representante pode ter conta fixa, com ou sem maquininha ou link. Fica em contasRep[rep] (o destino) e contasRepExtra[rep] (origem:"manual", auto:false, conferida:true).
    // destinoId vazio = tira a manual (volta à derivada do equipamento, se houver); a conta temporária (extra.temp) e o limite ficam. Não liga nenhuma regra de maquininha ou link.
    case "fixa_manual": { dp.contasRep = dp.contasRep || {}; dp.contasRepExtra = dp.contasRepExtra || {}; var xm = Object.assign({}, dp.contasRepExtra[a.rep]);
      if(a.destinoId){ dp.contasRep[a.rep] = a.destinoId; dp.contasRepExtra[a.rep] = Object.assign(xm, {origem:"manual", auto:false, de:"", conta:a.conta || "", conferida:true, por:a.por || "", em:Date.now()}); return ok("Conta fixa de "+a.rep+" salva"); }
      if(xm.origem!=="manual") return ok();
      delete dp.contasRep[a.rep]; ["origem", "auto", "de", "conta", "conferida", "por", "em"].forEach(function(k){ delete xm[k]; });
      if(xm.ate || xm.duracao || xm.temp || xm.limite>0) dp.contasRepExtra[a.rep] = xm; else delete dp.contasRepExtra[a.rep];
      return ok("Conta fixa manual de "+a.rep+" retirada"); }
    case "limite": { dp.limiteAlto = Math.max(0, Number(a.valor)||0) || LIMITE_ALTO_PADRAO; if(a.marca) dp.limite3000 = true; return ok("Valor fora do normal salvo"); }
    case "demo": { dp.pix = dpDemo().pix; return ok("Pedidos de teste recarregados"); }
    // pedido do ATENDIMENTO INTERNO (Marcus, 09/11/2026): a funcionária deu "OK, enviar ao financeiro" e algum pagamento ainda não tem conta (Pix, link).
    // Entra na fila do Direcionar para TODO o Financeiro (servidor, módulo "pag"); ao confirmar, a conta volta para a Atendimento Sorelly (reducer DP).
    // a.abertas = [{forma, valor, linha}] (linha = posição no lançamento s.lancFin), a.pagos = o que já está resolvido (dinheiro, cartão na maquininha única...)
    // a forma do brinde escolhida no Direcionar continua quando o Atendimento reenvia (19/11/2026)
    case "int_pedir": { var idI = a.idPedido || "PI"+a.internoId, pI = pix(idI);
      // 01/12/2026: pedido cancelado com histórico não volta para a fila quando o atendimento sincroniza de novo.
      // 18/12/2026 (Lucas, caso Gabrielle 1064): cancelado À MÃO pelo Financeiro e o atendimento reenviou com OUTROS valores = volta para a fila; mesmo valor continua cancelado.
      var reabreI = false;
      if(pI && pI.status==="cancelado"){
        var aMaoI = !!pI.canceladoPor && pI.canceladoPor!=="Sistema" && !pI.juntadoA && !pI.duplicadoDe && !pI.excluidoDoAcerto && !pI.lote;
        var vNovoI = (a.abertas||[]).map(function(l){ return r2(l.valor||0); }).join("|"), vVelhoI = (pI.partes||[]).map(function(z){ return r2(z.valor||0); }).join("|");
        if(!aMaoI || !(a.abertas||[]).length || vNovoI===vVelhoI) return ok();
        reabreI = true;
      }
      // 02/12/2026 (Marcus: Bárbara voltou para a fila depois de direcionada): reenviar o acerto NUNCA apaga um direcionamento. O que já está direcionado fica como está;
      // só o que é novo (linha que o pedido direcionado não cobre, ex.: a diferença do brinde acrescentada depois) vira um pedido pendente à parte.
      if(pI && pI.status==="direcionado"){
        var pR = reduzirDirecionado(pI, a.abertas, a.atendente||por, Date.now()); if(pR!==pI){ dp.pix = dp.pix.map(function(x){ return x.id===idI ? pR : x; }); pI = pR; }   // 23/12/2026 (Lucas, acerto 001363): o valor caiu no atendimento; conta e destino ficam
        var cobertas = Array.isArray(pI.linhas) ? pI.linhas : null, novas = (a.abertas||[]).filter(function(l){ return !cobertas || cobertas.indexOf(l.linha)<0; });
        if(!novas.length || !cobertas) return ok();
        var idN = idI+"~2", pN = pix(idN); if(pN && pN.status!=="fila") return ok();
        var valN = r2(novas.reduce(function(t, l){ return t+l.valor; }, 0));
        var novoN = {id:idN, origem:"interno", internoId:a.internoId, atendente:a.atendente||"", quem:a.nome||"", vendas:a.vendas||0, aPagar:a.aPagar||valN, pagos:a.pagos||[], valor:valN, partes:novas.map(function(l){ return l.brinde ? {forma:l.forma||"pix", valor:l.valor, brinde:true} : {forma:l.forma, valor:l.valor}; }), linhas:novas.map(function(l){ return l.linha; }), obs:"", recebidoEm:pN ? pN.recebidoEm : Date.now(), status:"fila", divisoes:[], forma:novas[0].forma};
        dp.pix = pN ? dp.pix.map(function(x){ return x.id===idN ? novoN : x; }) : dp.pix.concat([novoN]); return ok(); }
      if(pI && pI.status==="fila" && (vivos(pI.recebimentos).length || vivos(pI.isencoes).length)) return ok();   // 05/12/2026: pedido em regularização (recebimento ou isenção) não é refeito pelo reenvio do atendimento: não duplica nem desfaz
      if(!(a.abertas||[]).length){ if(pI && pI.status==="fila") dp.pix = dp.pix.filter(function(x){ return x.id!==idI; }); return ok(); }
      var valI = r2(a.abertas.reduce(function(t, l){ return t+l.valor; }, 0));
      // 02/12/2026 (Lucas): na fila, a funcionária pode trocar a forma e reenviar. Forma diferente da que ela tinha pedido = troca dela (avisa o Financeiro de novo);
      // forma igual = vale a troca que o Financeiro fez no Direcionar (formaPedida guarda o que ela pediu).
      var naFila = pI && pI.status==="fila", mudou = null;
      var partesI = a.abertas.map(function(l){ var fl = l.forma||"pix", nAnt = naFila ? (pI.linhas||[]).indexOf(l.linha) : -1, ant = nAnt>=0 ? (pI.partes||[])[nAnt] : null;
        var bAnt = l.brinde && naFila ? (pI.partes||[]).filter(function(z){ return z.brinde; })[0] : null, pt = l.brinde ? {forma:fl, valor:l.valor, brinde:true} : {forma:fl, valor:l.valor};
        if(ant && ant.formaPedida){ if(ant.formaPedida===fl){ pt.forma = ant.forma; pt.formaPedida = fl; } else mudou = mudou || {de:ant.formaPedida, para:fl}; }
        else if(ant && (ant.forma||"pix")!==fl && !l.brinde) mudou = mudou || {de:ant.forma||"pix", para:fl};
        else if(l.brinde && fl==="pix" && bAnt && bAnt.forma) pt.forma = bAnt.forma;   // pedido antigo: a forma do brinde escolhida no Direcionar continua
        else if(l.brinde && ant && (ant.forma||"pix")!==fl) mudou = mudou || {de:ant.forma||"pix", para:fl};
        return pt; });
      var novoI = {id:idI, origem:"interno", internoId:a.internoId, atendente:a.atendente||"", quem:a.nome||"", vendas:a.vendas||0, aPagar:a.aPagar||valI, pagos:a.pagos||[], valor:valI,
        partes:partesI, linhas:a.abertas.map(function(l){ return l.linha; }), obs:"", recebidoEm:pI ? pI.recebidoEm : Date.now(), status:"fila", divisoes:[], forma:partesI[0].forma};
      if(pI && pI.historico) novoI.historico = pI.historico;
      if(reabreI){ novoI.historico = (pI.historico||[]).concat([{ts:Date.now(), por:a.atendente||por, acao:"reabriu", motivo:"Reenviado pelo atendimento com outro valor: "+valoresTxt(partesI)}]); if(pI.numeroAcerto) novoI.numeroAcerto = pI.numeroAcerto; }
      if(naFila && pI.formaMudouEm){ novoI.formaMudouEm = pI.formaMudouEm; novoI.formaMudouPor = pI.formaMudouPor; if(pI.mudouTipo) novoI.mudouTipo = pI.mudouTipo; }
      var valsDe = function(ps){ return (ps||[]).map(function(z){ return r2(z.valor||0); }).join("|"); };
      if(mudou) marcaMudou(novoI, a.atendente||por, mudou.de, mudou.para);
      else if(naFila && valsDe(pI.partes)!==valsDe(partesI)) marcaValor(novoI, a.atendente||por, valoresTxt(pI.partes), valoresTxt(partesI));   // valor de algum pagamento mudou (ou um pagamento saiu ou entrou)
      if(pI && pI.junto) novoI.junto = true;   // reenviar o acerto não desfaz o "Pix juntos" escolhido no Direcionar
      dp.pix = pI ? dp.pix.map(function(x){ return x.id===idI ? novoI : x; }) : dp.pix.concat([novoI]); return ok(); }
    // Pedido de kit novo (11/11/2026): média das vendas abaixo do mínimo no atendimento interno. A atendente pede; o Financeiro aceita ou não no Direcionar.
    // Fica em dp.kits (chave kp_<id> no módulo pag): a atendente grava o pedido e o Financeiro grava a decisão, cada um a sua vez, sem um apagar o outro.
    case "kit_pedir": { if(!a.internoId || !a.nome) return recusa("Pedido de kit sem atendimento."); dp.kits = dp.kits || []; var idK = "KP"+a.internoId; if(dp.kits.some(function(x){ return x.id===idK && x.status!=="negado"; })) return ok();
      dp.kits = dp.kits.filter(function(x){ return x.id!==idK; }).concat([{id:idK, internoId:a.internoId, nome:a.nome, vendas:(a.vendas||[]).slice(0, 3), media:r2(a.media), minimo:a.minimo||700, divida:r2(a.divida||0), status:"pedido", pedidoPor:por, pedidoEm:Date.now()}]); return ok("Pedido de kit novo enviado ao Financeiro"); }
    case "kit_decidir": { var kD = (dp.kits||[]).find(function(x){ return x.id===a.id; }); if(!kD) return recusa("Pedido de kit não encontrado."); if(!a.aceito && !String(a.motivo||"").trim()) return recusa("Escreva o motivo para não autorizar.");
      kD.status = a.aceito ? "aceito" : "negado"; kD.decididoPor = por; kD.decididoEm = Date.now(); kD.motivo = a.aceito ? "" : String(a.motivo).trim(); return ok(a.aceito ? "Kit novo autorizado" : "Kit novo não autorizado"); }
    // 27/11/2026 (Marcus): limpa a fila inteira de "aguardando" (os já direcionados ficam)
    case "limpar_fila": { dp.pix = (dp.pix||[]).filter(function(x){ return x.status!=="fila"; }); return ok("Fila do Direcionar limpa"); }
    case "rep_apagar": { dp.pix = (dp.pix||[]).filter(function(x){ return x.pid!==a.pid; }); return ok("Pedido apagado do Direcionar"); }   // apaga pelo pid em qualquer estado (Marcus, 27/11/2026)
    case "zerar_testes": { dp.pix = (dp.pix||[]).filter(function(x){ return !x.demo; }); return ok(); }
  }
  return recusa("Ação desconhecida.");
}
// pedidos de representante na fila que repetem um já direcionado (mesmo kit, representante, forma e valor, recebidos em até 10 minutos um do outro); devolve [{id, mantido}]
function duplicadosNaFila(dp){
  var pix = (dp && dp.pix) || [], out = [];
  pix.forEach(function(x){
    if(x.status!=="fila" || x.origem!=="rep" || !x.kitId || (x.divisoes||[]).length) return;
    var ref = pix.filter(function(y){ return y.id!==x.id && y.origem==="rep" && y.status==="direcionado" && y.kitId===x.kitId && String(y.repOrigem||"")===String(x.repOrigem||"") && (y.forma||"pix")===(x.forma||"pix") && Math.abs((y.valor||0)-(x.valor||0))<0.005 && Math.abs((y.recebidoEm||0)-(x.recebidoEm||0))<=10*60000; })[0];
    if(ref) out.push({id:x.id, mantido:ref.id});
  });
  return out;
}
// Pix a partir deste valor é "fora do normal": não usa a conta fixa e sobe para a fila do Direcionar (Marcus, 12/11/2026: R$ 3.000,00; antes R$ 7.000,00).
var LIMITE_ALTO_PADRAO = 3000;
// RÓTULO "destino · conta" SEM REPETIR (20/12/2026): quando o nome do destino e o da conta são o mesmo texto, sai uma vez só. Antes a linha repetia o mesmo nome dos dois lados do ponto ("X · X").
// Peça pura para quem monta o texto da parte (state/reducer.js, DP confirma) usar no lugar da soma direta dos dois textos.
// 20/12/2026: uma função só para o projeto. A regra mora em domain/rep-rotulo-conta.js (descricaoDaConta, peça pura, sem import); aqui fica o nome antigo, para quem já importava daqui.
var rotuloDestinoConta = descricaoDaConta;
export {rotuloDestinoConta, aplicaPixPequeno, ehContaExterna, LIMITE_PIX_PEQUENO, PIX_PEQUENO_ATIVO, LIMITE_ALTO_PADRAO, LIMITE_ISENCAO_AUTO, autoIsenta, dpPreviaAuto, saldoPedido, vivos, duplicadosNaFila,  REGRAS0, dpDemo, dpReduz, sugerir, dpAplicarMaquininhas, dpAutoCfg, dpMaqsDaRep, dpPlanoMaqUnica, destinoItauMarcoPJ };

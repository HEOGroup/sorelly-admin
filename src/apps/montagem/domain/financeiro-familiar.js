import { globLocal } from "@/lib/glob-local";
// Sorelly Admin · montagem — domain/financeiro-familiar.js
// Financeiro Familiar trazido do SorellyAdmin: finanças pessoais/familiares dos sócios. Por pessoa (sócio ou "Casa/Família"): contas a pagar (parcelas, pagamento parcial), pró-labore,
// PIX das revendedoras, prestadores (dívidas e repasses), transferências, alertas, relatório mensal com fechamento e histórico. Estado s.ff, SÓ neste navegador (dados pessoais: nunca vão para o GitHub).
// Todas as contas ficam aqui; as telas em pages/FinFamiliar.js.

var MESES = ["Janeiro","Fevereiro","Março","Abril","Maio","Junho","Julho","Agosto","Setembro","Outubro","Novembro","Dezembro"];
var FORMAS = ["PIX","Dinheiro","Cartão de crédito","Cartão de débito","Transferência","Boleto","Débito em conta","PIX revendedoras","A confirmar"];
// dados reais importados do admin antigo (arquivo local, fora do GitHub); sem o arquivo o sistema nasce vazio
var LOCAL = (function(){ try { var m = globLocal("apps/montagem/domain/ff-dados.local.js"); var k = Object.keys(m)[0]; return k ? m[k].default : null; } catch(e){ return null; } })();
function ffLocal(){ if(!LOCAL) return null; var o = JSON.parse(JSON.stringify(LOCAL)), tira = o.removerDividas||[]; if(tira.length) o.dividas = o.dividas.filter(function(x){ return tira.indexOf(x.id)<0; }); return o; }
var FORMAS_REPASSE = ["PIX","Dinheiro","Cartão de crédito"];
var TIPOS_REGRA = [["CONTAS_MES_ACIMA","Contas do mês acima de (R$)"], ["ATRASADAS_ACIMA","Contas atrasadas acima de (R$)"], ["PIX_ABAIXO_META","PIX abaixo da meta (%)"], ["SALDO_PRESTADOR_ACIMA","Saldo de prestador acima de (R$)"]];
var ACESSO_FF = [16, 28, 29, 37, 44, 27, 36, 32];   // Amanda de Miranda (32, jurídico e cobrança) liberada em 21/12/2026 (Leonardo). Bruna (36) igual à Nayale (11/11/2026, Marcus). quem abre o Financeiro Familiar: Marcus, Lucas e Anamaria (sócios), Priscila (37), Leonardo (44) e Nayale (27, liberada em 29/10/2026 no corte do admin antigo: ela lança a rotina). Nem a família nem outras pessoas de acesso total.

var r2 = function(n){ return Math.round((n||0)*100)/100; };
var p2 = function(n){ return String(n).padStart(2,"0"); };
var hojeIso = function(){ var d = new Date(); return d.getFullYear()+"-"+p2(d.getMonth()+1)+"-"+p2(d.getDate()); };
var hojeYm = function(){ return hojeIso().slice(0,7); };
var somaMes = function(ym, n){ var a = ym.split("-").map(Number), t = a[0]*12+(a[1]-1)+n; return Math.floor(t/12)+"-"+p2(t%12+1); };
var ultimoDia = function(ym){ return new Date(Number(ym.slice(0,4)), Number(ym.slice(5,7)), 0).getDate(); };
var vencIso = function(ym, dia){ return ym+"-"+p2(Math.min(Number(dia)||1, ultimoDia(ym))); };   // dia 31 em fevereiro vira 28/29
var nomeMes = function(ym){ return MESES[Number(ym.slice(5,7))-1]+"/"+ym.slice(0,4); };
var br = function(iso){ return iso ? iso.split("-").reverse().join("/") : "—"; };
var diasEntre = function(a, b){ var u = function(i){ var x = i.split("-").map(Number); return Date.UTC(x[0], x[1]-1, x[2]); }; return Math.round((u(b)-u(a))/86400000); };
var semanaDoDia = function(dia){ return dia<=10 ? 1 : dia<=15 ? 2 : dia<=20 ? 3 : dia<=25 ? 4 : 5; };
var chaveCategoria = function(nome){ return String(nome||"").normalize("NFD").replace(/[̀-ͯ]/g,"").toUpperCase().replace(/[^A-Z0-9]+/g,"_").replace(/^_|_$/g,""); };
var uid = function(p){ return p+Date.now().toString(36)+Math.floor(Math.random()*46656).toString(36); };

// ---------- estado inicial (vazio: nada é inventado; o Marcus/Lucas lançam as contas reais) ----------
function ffDemo(){
  var real = ffLocal(); if(real) return real;
  return {v:1,
    personas:[{id:"marcus", nome:"Marcus", cor:"#EC4899", tipo:"SOCIO", ativo:true, mostrarProlabore:true, mostrarContas:true, mostrarPix:true}, {id:"lucas", nome:"Lucas", cor:"#3B82F6", tipo:"SOCIO", ativo:true, mostrarProlabore:true, mostrarContas:true, mostrarPix:true},
      {id:"familia", nome:"Casa / Família", cor:"#22C55E", tipo:"FAMILIAR", ativo:true, mostrarProlabore:false, mostrarContas:true, mostrarPix:true}],
    categorias:[{chave:"PRO_LABORE", nome:"Pró-labore", sistema:true}, {chave:"MORADIA", nome:"Moradia"}, {chave:"ALIMENTACAO", nome:"Alimentação"}, {chave:"SAUDE", nome:"Saúde"}, {chave:"EDUCACAO", nome:"Educação"}, {chave:"TRANSPORTE", nome:"Transporte"}, {chave:"CARTAO", nome:"Cartão de crédito"}, {chave:"LAZER", nome:"Lazer"}, {chave:"OUTROS", nome:"Outros"}],
    contasBanc:[], contas:[], parcelas:{}, transf:[], liberados:[], prolabore:{}, pixMeta:{}, pix:[], prest:[], dividas:[], repasses:[], regras:[], fechamentos:{}, hist:[]};
}

// ---------- derivações ----------
var pagoDe = function(p){ return r2((p.pagamentos||[]).reduce(function(t, x){ return t+x.valor; }, 0)); };
var statusDe = function(valor, pago){ return valor>0 && pago>=valor-0.005 ? "PAGO" : pago>0 ? "PARCIAL" : "PENDENTE"; };
// parcelas (uma por conta e mês) já com pago, restante, status e atraso. filtro: {ym} ou {yms:[...]}
function parcelasDe(ff, filtro, hoje){
  var h = hoje||hojeIso(), out = [], f = filtro||{};
  ff.contas.forEach(function(c){ var ps = ff.parcelas[c.id]||{};
    Object.keys(ps).forEach(function(ym){ if(f.ym && f.ym!==ym) return; if(f.yms && f.yms.indexOf(ym)<0) return; var p = ps[ym], pago = pagoDe(p), st = statusDe(p.valor, pago), venc = vencIso(ym, c.dia);
      out.push({chave:c.id+"|"+ym, conta:c, ym:ym, valor:p.valor, pago:pago, restante:r2(p.valor-pago), status:st, venc:venc, atrasada:st!=="PAGO" && venc<h, pagamentos:p.pagamentos||[]}); }); });
  return out.sort(function(a, b){ return a.venc.localeCompare(b.venc) || a.conta.descricao.localeCompare(b.conta.descricao); });
}
var janela = function(){ var h = hojeYm(), l = []; for(var i=-6; i<=12; i++) l.push(somaMes(h, i)); return l; };   // 6 meses para trás e 12 para a frente

// CASA (Lucas, 05/11/2026; igual ao sistema antigo): PIX lançado na pessoa "Casa/Família" (personaId familia) é da Casa e não entra nos números dos sócios. Conferido com o antigo em outubro: Ana Beatriz 2 PIX R$ 2.691,00, Anamaria (Caixa) 7 PIX R$ 10.956,20, Itaú Black 16 PIX R$ 16.511,90. CASA_CONTAS só dá o nome do favorecido na tela da Casa.
var CASA_CONTAS = {cmsorluqk000102juthewf8x5:"Ana Beatriz", cb4:"Anamaria", cb7:"Itaú Black", cmtcyoby6000002l8un1db5h7:"Itaú Black"};
function casaDe(ff, contaId){ var b = (ff.contasBanc||[]).find(function(y){ return y.id===contaId; }); return (b && b.casaNome) || CASA_CONTAS[contaId] || ""; }
function pixCasa(ff, x){ return x.personaId==="familia"; }
// PARA QUAL CASA o Pix da Casa foi (Marcus, 22/11/2026): campo só do nosso sistema (o DevMaster e as funcionárias não veem); vazio = ainda sem casa definida
var CASAS_PIX = [["casaalphaville", "Casa Alphaville"], ["juan", "Casa Praia"], ["casajardine", "Casa Jardine"], ["familia", "Casa/Família (geral)"]];
// A conta escolhida no Direcionar é de um PRESTADOR do sócio (e não do próprio sócio)? Mesma regra do rótulo da tela (Marcus, 23/11/2026).
var contaDePrestador = function(ff, personaId, conta){ if(!conta) return false; var cb = (ff.contasBanc||[]).find(function(z){ return z.nome===conta && z.prestadorId; }); return !!(cb ? (ff.prest||[]).find(function(z){ return z.id===cb.prestadorId; }) : (ff.prest||[]).find(function(z){ return z.nome===conta && z.responsavelId===personaId; })); };
// CONTA DE OUTRA PESSOA NO CARTÃO DO SÓCIO (Lucas, 25/11/2026: "no Marcus tenha a opção Anamaria Sicredi PF"): o Pix entra na relação do sócio, mas caiu na conta de outra pessoa da família
var CONTAS_EXTRA_PIX = {marcus:["cmt80ap3b000002lc5q8a09e0"]};   // Conta Anamaria - Sicredi (PF)
var contaExtraPix = function(personaId, contaId){ return (CONTAS_EXTRA_PIX[personaId] || []).indexOf(contaId)>=0; };
var contaPrestadorDe = function(ff, personaId, conta){ if(!conta) return null; var cb = (ff.contasBanc||[]).find(function(z){ return z.nome===conta && z.prestadorId; }); if(cb) return cb; var pr = (ff.prest||[]).find(function(z){ return z.nome===conta && z.responsavelId===personaId; }); return pr ? ((ff.contasBanc||[]).find(function(z){ return z.prestadorId===pr.id && z.ativo!==false; }) || null) : null; };
var casaPixOk = function(v){ return CASAS_PIX.some(function(c){ return c[0]===v; }) ? v : ""; };
function pixDoMes(ff, pid, ym){
  var a = ff.pix.filter(function(x){ return x.personaId===pid && x.data.slice(0,7)===ym && x.auditoria!=="REJEITADO" && x.auditoria!=="NAOIDENT" && !pixCasa(ff, x); }).reduce(function(t, x){ return t+x.valor; }, 0);
  var b = ff.repasses.filter(function(x){ return x.origemPixPersonaId===pid && !x.origemPixLancId && x.data.slice(0,7)===ym; }).reduce(function(t, x){ return t+x.valor; }, 0);
  return r2(a+b);
}
function pixDivisao(ff, pid, ym){   // direto × repassado a prestadores
  var pres = ff.repasses.filter(function(x){ return x.origemPixPersonaId===pid && x.data.slice(0,7)===ym; }).reduce(function(t, x){ return t+x.valor; }, 0), tot = pixDoMes(ff, pid, ym);
  return {direto:r2(Math.max(0, tot-pres)), prestadores:r2(pres)};
}
// "Para quem entra": uma pessoa, ou "Família" = divide em partes iguais entre os 4 (Marcus, Anamaria, Marco Antonio, Ana Beatriz)
var FAMILIA4 = "__familia4";
var MEMBROS_FAMILIA = ["marcus","anamaria","marco","anabeatriz"];
function membrosFamilia(ff){ var l = MEMBROS_FAMILIA.filter(function(id){ return ff.personas.some(function(p){ return p.id===id; }); }); return l.length ? l : ff.personas.filter(function(p){ return p.tipo==="SOCIO" && p.ativo; }).map(function(p){ return p.id; }); }
// CASAS (Marcus, 22/11/2026): a conta lançada numa casa guarda a casa como "pessoa" (é o centro de gasto) e divide entre os DONOS dela: Casa Praia e Casa Jardine = Anamaria e Marco Antonio (50% cada); Casa Alphaville = os 4 sócios (25% cada); Marco / Anamaria = os dois. Conta antiga que já está numa casa e ainda não tem divisão guardada divide pelos donos da casa, sem mexer no dado.
var CASAS_DONOS = {juan:["anamaria", "marco"], casajardine:["anamaria", "marco"], casaalphaville:["marcus", "anamaria", "marco", "anabeatriz"], marco_ana:["anamaria", "marco"]};
var ehCasa = function(pid){ return Object.prototype.hasOwnProperty.call(CASAS_DONOS, pid); };
// o que mostrar em "Para quem entra": Família ÷4 só quando a divisão é a da Família; casa e pessoa aparecem pelo próprio id
var paraQuemDe = function(conta){ return conta.rateio && conta.rateio.length && !ehCasa(conta.personaId) ? FAMILIA4 : conta.personaId; };
function destinoConta(ff, pid){ if(ehCasa(pid)){ var donos = CASAS_DONOS[pid].filter(function(id){ return ff.personas.some(function(p){ return p.id===id; }); }); return {personaId:pid, rateio:donos}; } if(pid!==FAMILIA4) return {personaId:pid, rateio:null}; var casa = ff.personas.find(function(p){ return p.id==="familia"; }); return {personaId:casa ? casa.id : (ff.personas[0]||{}).id, rateio:membrosFamilia(ff)}; }
// quem divide a conta: o que está guardado nela (rateio) ou, se for conta de casa sem divisão guardada, os donos da casa; null = uma pessoa só
var donosDe = function(conta){ return conta.rateio && conta.rateio.length ? conta.rateio : (ehCasa(conta.personaId) ? CASAS_DONOS[conta.personaId] : null); };
var daPessoa = function(conta, pid){ var d = donosDe(conta); return d ? d.indexOf(pid)>=0 : conta.personaId===pid; };
var parteDe = function(conta){ var d = donosDe(conta); return d ? 1/d.length : 1; };
function totaisPersona(ff, pid, ym){
  var ps = parcelasDe(ff, {ym:ym}).filter(function(x){ return daPessoa(x.conta, pid); }).map(function(x){ var f = parteDe(x.conta); return f===1 ? x : Object.assign({}, x, {valor:r2(x.valor*f), pago:r2(x.pago*f), restante:r2(x.restante*f)}); }), soma = function(l, k){ return r2(l.reduce(function(t, x){ return t+x[k]; }, 0)); };
  var contas = ps.filter(function(x){ return x.conta.categoria!=="PRO_LABORE"; }), pro = ps.filter(function(x){ return x.conta.categoria==="PRO_LABORE"; });
  var meta = ff.pixMeta[pid+"|"+ym]||0, rec = pixDoMes(ff, pid, ym);
  return {contas:{total:soma(contas,"valor"), pago:soma(contas,"pago"), restante:soma(contas,"restante"), pendentes:contas.filter(function(x){ return x.status!=="PAGO"; }).length, atrasado:r2(contas.filter(function(x){ return x.atrasada; }).reduce(function(t, x){ return t+x.restante; }, 0))},
    pro:{total:soma(pro,"valor"), recebido:soma(pro,"pago"), restante:soma(pro,"restante")}, pix:{meta:meta, recebido:rec, restante:r2(Math.max(0, meta-rec)), pendentesAud:ff.pix.filter(function(x){ return x.personaId===pid && x.data.slice(0,7)===ym && x.auditoria==="PENDENTE" && !pixCasa(ff, x); }).length},
    todasContas:soma(ps,"valor")};
}
// Baixa das dívidas de um prestador: o que foi enviado (ou descontado) com divId vai direto naquela dívida; o que está sem divId baixa a mais antiga em aberto.
// Devolve {porId:{pago, falta, fechouEm, cred:[{v,d,rid,tipo}]}, falta (soma do que ainda falta, sem compensar dívida paga a mais), sobra (pago a mais), liga:{repasseId: divId}}
var baixaDividas = function(ff, prestId){
  var dvs = ff.dividas.filter(function(y){ return y.prestId===prestId && y.valor>0; }).sort(function(a, b){ return a.data.localeCompare(b.data) || a.id.localeCompare(b.id); });
  var por = {}, liga = {}, pool = [];
  dvs.forEach(function(y){ por[y.id] = {pago:0, falta:y.valor, fechouEm:"", cred:[]}; });
  var cred = ff.repasses.filter(function(r){ return r.prestId===prestId && !(r.semDestino && !r.divId); }).map(function(r){ return {v:r.valor, d:r.data, rid:r.id, div:r.divId, tipo:"pix"}; })
    .concat(ff.dividas.filter(function(y){ return y.prestId===prestId && y.valor<0; }).map(function(y){ return {v:-y.valor, d:y.data, rid:y.id, div:y.divId, tipo:"desc"}; }));
  cred.sort(function(a, b){ return a.d.localeCompare(b.d); });
  cred.forEach(function(c){ if(c.div && por[c.div]){ por[c.div].cred.push({v:c.v, d:c.d, rid:c.rid, tipo:c.tipo}); if(c.tipo==="pix") liga[c.rid] = c.div; } else pool.push(c); });
  var aplica = function(){ Object.keys(por).forEach(function(k){ var p = por[k], dv = ff.dividas.find(function(y){ return y.id===k; }), acum = 0; p.cred.sort(function(a, b){ return a.d.localeCompare(b.d); }); p.cred.forEach(function(c){ acum = r2(acum+c.v); if(!p.fechouEm && acum>=dv.valor-0.005) p.fechouEm = c.d; }); p.pago = acum; p.falta = r2(dv.valor-acum); }); };
  aplica();
  var sobra = 0;
  pool.forEach(function(c){ var rest = c.v; dvs.forEach(function(y){ var p = por[y.id]; if(rest<=0.005 || p.falta<=0.005) return; var u = Math.min(rest, p.falta); p.cred.push({v:u, d:c.d, rid:c.rid, tipo:c.tipo, auto:true}); p.pago = r2(p.pago+u); p.falta = r2(p.falta-u); if(p.falta<=0.005 && !p.fechouEm) p.fechouEm = c.d; rest = r2(rest-u); if(c.tipo==="pix" && !liga[c.rid]) liga[c.rid] = y.id; }); if(rest>0.005) sobra = r2(sobra+rest); });
  var falta = 0; dvs.forEach(function(y){ var p = por[y.id]; if(p.falta>0.005) falta = r2(falta+p.falta); else if(p.falta<-0.005) sobra = r2(sobra-p.falta); });
  return {porId:por, falta:falta, sobra:sobra, liga:liga, lista:dvs};
};
var saldoPrestador = function(ff, id){ return baixaDividas(ff, id).falta; };
// Prazo da dívida de prestador (18/11/2026, Marcus: "data de pagamento até o final do mês"): o prazo gravado vale; sem prazo, vale o ÚLTIMO DIA DO MÊS DE HOJE. Assim a dívida em aberto sempre aparece em Contas a pagar.
var prazoDaDivida = function(d, hoje){ if(d && d.prazo) return d.prazo; var h = String(hoje || hojeIso()).slice(0, 7).split("-").map(Number); return h[0]+"-"+String(h[1]).padStart(2, "0")+"-"+String(new Date(h[0], h[1], 0).getDate()).padStart(2, "0"); };
var vigenciaEm = function(ff, pid, ym){ var pr = ff.prolabore[pid]; if(!pr) return null; return (pr.vigencias||[]).filter(function(v){ return v.desde<=ym; }).sort(function(a, b){ return b.desde.localeCompare(a.desde); })[0] || null; };
var liquidoDe = function(bruto, inss, irrf){ return r2((bruto||0)-(inss||0)-(irrf||0)); };

// DÍVIDAS DOS PRESTADORES DA FAMÍLIA (Greicy, Rebel Mode, 68 Gang...) como linhas da lista (Marcus, 18/11/2026: "todos poderiam estar no contas a pagar, de cada sócio, com data... e conforme vai entrando pagamento vai liquidando a dívida").
// Cada dívida é UMA linha: Dono = sócio responsável pelo prestador; vence no prazo gravado (sem prazo, no último dia do mês); o valor é o que AINDA FALTA depois dos repasses (Pix do Direcionar e lançados no Financeiro familiar); quitada vira Paga. SÓ LEITURA.
function itensDividasPrestadores(ff, hj){
  if(!ff || !ff.dividas || !ff.prest) return [];
  var pers = {}; (ff.personas || []).forEach(function(p){ pers[p.id] = p.nome; });
  hj = hj || hojeIso(); var out = [];
  ff.prest.forEach(function(pr){
    var bx = baixaDividas(ff, pr.id);
    if(!pr.ativo && !(bx.falta>0.005)) return;   // prestador desativado com dívida em aberto continua aparecendo
    (bx.lista || []).forEach(function(d){
      var b = bx.porId[d.id]; if(!b) return;
      var falta = Math.round((b.falta || 0)*100)/100, quitada = falta<=0.005, venc = prazoDaDivida(d, hj), ult = quitada ? (b.fechouEm || d.data) : "";
      // comprovantes dos pagamentos que abateram esta dívida (Marcus, 19/11/2026: o comprovante aparece também em Contas a pagar): do Pix (ff.pix) ou do próprio repasse
      var comps = (b.cred || []).filter(function(c){ return c.tipo==="pix"; }).map(function(c){ var rp = ff.repasses.find(function(q){ return q.id===c.rid; }) || {}, px = rp.origemPixLancId ? (ff.pix || []).find(function(q){ return q.id===rp.origemPixLancId; }) : null, f = px || rp; return f.compKey ? {key:f.compKey, valor:c.v, data:c.d} : null; }).filter(Boolean);
      var credRids = (b.cred || []).filter(function(c){ return c.tipo==="pix"; }).map(function(c){ return c.rid; });   // 29/12/2026: os pagamentos da dívida, para a busca central de comprovantes
      var atraso = !quitada && venc<hj ? Math.max(1, Math.round((new Date(hj+"T00:00:00") - new Date(venc+"T00:00:00")) / 86400000)) : 0;
      out.push({id:"ffd|"+d.id, chave:"ffd|"+d.id, ff:true, ffAba:"ffprest", nome:pr.nome+" · "+(d.titulo || d.descricao || d.codigo || "Dívida"), nat:"", natNome:"Prestador"+(pr.servico ? " · "+pr.servico : ""), filial:"fam", pref:"FAM", num:"", parc:"", nota:"sem", grupo:"Família",
        venc:venc, emissao:d.data || "", valor:quitada ? d.valor : falta, valorTitulo:d.valor, status:quitada ? "pago" : "apagar", baixa:ult, mes:String(quitada ? ult : venc).slice(0, 7), atraso:atraso, rateioTxt:pers[pr.responsavelId] || "", saidaTxt:"—", formaTxt:"Pix", comps:comps, credRids:credRids, pagoPorPix:(b.cred || []).some(function(c){ return c.tipo==="pix"; })});
    });
  });
  return out;
}
// alertas (só do mês corrente) e regras
function alertasDe(ff, hoje){
  var h = hoje||hojeIso(), ym = h.slice(0,7), out = [], nome = function(id){ var p = ff.personas.find(function(x){ return x.id===id; }); return p ? p.nome : "—"; };
  ff.dividas.forEach(function(d){ var pr = ff.prest.find(function(x){ return x.id===d.prestId; }); if(!pr || !pr.ativo || !d.prazo || saldoPrestador(ff, pr.id)<=0) return; var dias = diasEntre(h, d.prazo);
    if(dias<=7) out.push({tipo:"prazo", grave:dias<0, titulo:(dias<0 ? "Prazo vencido" : "Prazo em "+dias+" dia(s)")+" · "+pr.nome, texto:"Dívida de "+d.valor.toLocaleString("pt-BR",{style:"currency", currency:"BRL"})+" com prazo em "+br(d.prazo)+" · saldo "+saldoPrestador(ff, pr.id).toLocaleString("pt-BR",{style:"currency", currency:"BRL"})}); });
  ff.personas.filter(function(p){ return p.ativo; }).forEach(function(p){ var t = totaisPersona(ff, p.id, ym);
    if(t.contas.atrasado>0) out.push({tipo:"atrasada", grave:true, titulo:"Contas atrasadas · "+p.nome, texto:"Falta pagar "+t.contas.atrasado.toLocaleString("pt-BR",{style:"currency", currency:"BRL"})+" de contas já vencidas neste mês."});
    if(t.pix.pendentesAud>0) out.push({tipo:"pix", grave:false, titulo:"PIX aguardando conferência · "+p.nome, texto:t.pix.pendentesAud+" PIX do mês esperando a conciliação com o extrato."}); });
  (ff.regras||[]).filter(function(r){ return r.ativo; }).forEach(function(r){ var ps = r.personaId ? ff.personas.filter(function(p){ return p.id===r.personaId; }) : ff.personas.filter(function(p){ return p.ativo; }), R = function(v){ return v.toLocaleString("pt-BR",{style:"currency", currency:"BRL"}); };
    if(r.tipo==="SALDO_PRESTADOR_ACIMA"){ ff.prest.filter(function(x){ return x.ativo && (!r.personaId || x.responsavelId===r.personaId); }).forEach(function(x){ var s = saldoPrestador(ff, x.id); if(s>r.limite) out.push({tipo:"regra", grave:false, titulo:"Saldo de prestador alto · "+x.nome, texto:"Saldo "+R(s)+" acima do limite de "+R(r.limite)+"."}); }); return; }
    ps.forEach(function(p){ var t = totaisPersona(ff, p.id, ym);
      if(r.tipo==="CONTAS_MES_ACIMA" && t.todasContas>r.limite) out.push({tipo:"regra", grave:false, titulo:"Contas do mês acima do limite · "+p.nome, texto:R(t.todasContas)+" no mês, limite "+R(r.limite)+"."});
      if(r.tipo==="ATRASADAS_ACIMA" && t.contas.atrasado>r.limite) out.push({tipo:"regra", grave:true, titulo:"Atrasadas acima do limite · "+p.nome, texto:R(t.contas.atrasado)+" atrasado, limite "+R(r.limite)+"."});
      if(r.tipo==="PIX_ABAIXO_META" && t.pix.meta>0 && t.pix.recebido/t.pix.meta*100<r.limite) out.push({tipo:"regra", grave:false, titulo:"PIX abaixo da meta · "+p.nome, texto:Math.round(t.pix.recebido/t.pix.meta*100)+"% da meta, limite "+r.limite+"%."}); }); });
  return out;
}
// relatório do mês por pessoa (sem PRO_LABORE nas contas, para não contar em dobro)
function relatorioMes(ff, ym){
  return ff.personas.filter(function(p){ return p.ativo; }).map(function(p){ var t = totaisPersona(ff, p.id, ym), v = vigenciaEm(ff, p.id, ym);
    return {id:p.id, nome:p.nome, cor:p.cor, contas:t.contas, pix:{meta:t.pix.meta, recebido:pixDoMes(ff, p.id, ym)}, proLiquido:t.pro.recebido || (v ? v.liquido : 0), saldoPrest:r2(ff.prest.filter(function(x){ return x.responsavelId===p.id && x.ativo; }).reduce(function(t2, x){ return t2+saldoPrestador(ff, x.id); }, 0))}; });
}

// ---------- ações ----------
// devolve {patch, msg}; patch vazio + msg = recusado. Cada ação que dá certo vira uma linha do Histórico.
function ffReduz(s, a){
  var ff = JSON.parse(JSON.stringify(s.ff)), por = a.por||"—", recusa = function(t){ return {patch:{}, msg:t}; }, hojeI = hojeIso(), hym = hojeYm();
  var ok = function(msg, area, acao, alvo, detalhe){ ff.hist.unshift({id:uid("h"), em:Date.now(), por:por, area:area||"Outros", acao:acao||a.op, alvo:alvo||"", detalhe:detalhe||""}); if(ff.hist.length>2000) ff.hist.length = 2000; return {patch:{ff:ff}, msg:msg+(avisoVinculo ? " "+avisoVinculo : "")}; };
  var editavel = function(ym){ return ym>=hym || ff.liberados.indexOf(ym)>=0; };
  var nomeP = function(id){ var p = ff.personas.find(function(x){ return x.id===id; }); return p ? p.nome : "—"; };
  var conta = function(id){ return ff.contas.find(function(c){ return c.id===id; }); };
  var parc = function(id, ym){ return ff.parcelas[id] && ff.parcelas[id][ym]; };
  var money = function(v){ return Number(v||0).toLocaleString("pt-BR",{style:"currency", currency:"BRL"}); };
  // 19/12/2026 (item 6 do Marcus): o repasse automático do Pix é ATUALIZADO NO LUGAR (mesmo id, divId, obs, origemDirecionar, comprovante e demais campos). Só valor, data, conta e chave mudam.
  // Troca de prestador ou de responsável (persona) NÃO leva a dívida junto: o vínculo anterior fica guardado em vinculoAnterior, o repasse novo nasce com semDestino (não abate dívida nenhuma até definir) e a mensagem avisa.
  // Nunca fica mais de um repasse por Pix. Pix sem conta de prestador: o repasse sai e o vínculo fica registrado no próprio Pix (vinculoRepasseRemovido).
  var avisoVinculo = "";
  var syncRepasse = function(l){
    var cb = ff.contasBanc.find(function(c){ return c.id===l.contaId; }), alvo = cb && cb.prestadorId ? cb.prestadorId : "";
    var antes = ff.repasses.filter(function(r){ return r.origemPixLancId===l.id; });
    var base = antes.filter(function(r){ return r.divId; })[0] || antes[0] || null;
    ff.repasses = ff.repasses.filter(function(r){ return r.origemPixLancId!==l.id; });
    var marca = function(r){ return {repasseId:r.id, prestId:r.prestId, divId:r.divId||"", em:new Date().toISOString().slice(0,10), por:por}; };
    if(!alvo){ if(base && base.divId){ l.vinculoRepasseRemovido = marca(base); avisoVinculo = "A conta deixou de ser de prestador: o repasse saiu e a dívida voltou a faltar."; } return; }
    var campos = {valor:l.valor, data:l.data, conta:cb.nome, chavePixDestino:cb.chavePix||"", origemPixPersonaId:l.personaId, origemPixLancId:l.id};
    if(base && base.prestId===alvo && (!base.origemPixPersonaId || base.origemPixPersonaId===l.personaId)){
      ff.repasses.push(Object.assign({}, base, campos)); return; }
    var novo = Object.assign({id:uid("rp"), prestId:alvo, origem:"PIX revendedora", forma:"PIX"}, campos);
    if(base){ novo.vinculoAnterior = marca(base); if(base.divId){ novo.semDestino = true; avisoVinculo = "O prestador ou o responsável mudou: a dívida anterior NÃO foi levada. Defina em Prestadores a dívida que este PIX abate."; } }
    ff.repasses.push(novo); };
  switch(a.op){
    // ---- configurações
    case "persona_add": { var nm = String(a.nome||"").trim(); if(!nm) return recusa("Informe o nome."); var id = chaveCategoria(nm).toLowerCase().replace(/_/g,"-")||uid("p"); if(ff.personas.some(function(p){ return p.id===id; })) id = id+"-"+Math.floor(Math.random()*99);
      ff.personas.push({id:id, nome:nm, cor:a.cor||"#E8B84B", tipo:a.tipo||"SOCIO", ativo:true, mostrarProlabore:a.tipo!=="FAMILIAR", mostrarContas:true, mostrarPix:true}); return ok("Pessoa criada", "Configurações", "Criou pessoa", nm); }
    case "persona_set": { var pp = ff.personas.find(function(p){ return p.id===a.id; }); if(!pp) return recusa("Pessoa não encontrada."); Object.assign(pp, a.patch); return ok("Salvo", "Configurações", "Editou pessoa", pp.nome); }
    case "cat_add": { var cn = String(a.nome||"").trim(); if(!cn) return recusa("Informe o nome."); var ch = chaveCategoria(cn), k = ch, n = 2; while(ff.categorias.some(function(c){ return c.chave===k; })) k = ch+"_"+(n++); ff.categorias.push({chave:k, nome:cn}); return ok("Categoria criada", "Configurações", "Criou categoria", cn); }
    case "cat_set": { var ct = ff.categorias.find(function(c){ return c.chave===a.chave; }); if(!ct) return recusa("Categoria não encontrada."); ct.nome = String(a.nome||"").trim() || ct.nome; return ok("Salvo", "Configurações", "Renomeou categoria", ct.nome); }
    case "cat_del": { var cd = ff.categorias.find(function(c){ return c.chave===a.chave; }); if(!cd) return recusa("Categoria não encontrada."); if(cd.sistema) return recusa("Categoria do sistema não se exclui."); if(ff.contas.some(function(c){ return c.categoria===a.chave; })) return recusa("Há contas nessa categoria."); ff.categorias = ff.categorias.filter(function(c){ return c.chave!==a.chave; }); return ok("Excluída", "Configurações", "Excluiu categoria", cd.nome); }
    case "cb_add": { var bn = String(a.nome||"").trim(); if(!bn) return recusa("Informe o nome da conta."); ff.contasBanc.push({id:uid("cb"), nome:bn, banco:a.banco||"", tipo:a.tipo||"PF", chavePixTipo:a.chavePixTipo||"", chavePix:a.chavePix||"", personaId:a.personaId||"", prestadorId:a.prestadorId||"", ativo:true}); return ok("Conta criada", "Contas bancárias", "Criou conta bancária", bn); }
    case "cb_set": { var cb = ff.contasBanc.find(function(c){ return c.id===a.id; }); if(!cb) return recusa("Conta não encontrada."); Object.assign(cb, a.patch); return ok("Salvo", "Contas bancárias", "Editou conta bancária", cb.nome); }
    case "cb_del": { var cx = ff.contasBanc.find(function(c){ return c.id===a.id; }); if(!cx) return recusa("Conta não encontrada."); if(ff.contas.some(function(c){ return c.contaBancId===a.id; }) || ff.transf.some(function(t){ return t.origem===a.id || t.destino===a.id; })) return recusa("Está em uso por conta a pagar ou transferência.");
      ff.contasBanc = ff.contasBanc.filter(function(c){ return c.id!==a.id; }); ff.pix.forEach(function(l){ if(l.contaId===a.id) l.contaId = ""; }); return ok("Excluída", "Contas bancárias", "Excluiu conta bancária", cx.nome); }
    case "mes_liberar": { if(ff.liberados.indexOf(a.ym)<0) ff.liberados.push(a.ym); return ok("Mês liberado", "Configurações", "Liberou mês para edição", nomeMes(a.ym)); }
    case "mes_revogar": { ff.liberados = ff.liberados.filter(function(x){ return x!==a.ym; }); return ok("Liberação removida", "Configurações", "Tirou a liberação do mês", nomeMes(a.ym)); }
    // ---- contas a pagar
    case "conta_add": {
      var dst = destinoConta(ff, a.personaId); a.personaId = dst.personaId;
      var ds = String(a.descricao||"").trim(), vl = r2(a.valor); if(!a.personaId || !ds) return recusa("Informe a pessoa e a descrição."); if(!(vl>0)) return recusa("Informe o valor."); if(!a.mesInicio) return recusa("Informe o mês de início.");
      var dia = Math.min(31, Math.max(1, Number(a.dia)||1)), rec = a.recorrencia||"unica", fim = rec==="fixa" ? somaMes(a.mesInicio, 23) : rec==="parcelada" ? a.mesFim : a.mesInicio; if(!fim || fim<a.mesInicio) return recusa("O mês final precisa ser igual ou depois do início.");
      var cid = uid("c"); ff.contas.push({id:cid, personaId:a.personaId, descricao:ds, categoria:a.categoria||"OUTROS", contaBancId:a.contaBancId||"", dia:dia, forma:a.forma||"PIX", beneficiario:a.beneficiario||"", obs:a.obs||"", encerraEm:rec==="fixa" ? null : fim, rateio:dst.rateio});
      ff.parcelas[cid] = {}; for(var m=a.mesInicio; m<=fim; m=somaMes(m, 1)) ff.parcelas[cid][m] = {valor:vl, pagamentos:[]};
      // LANÇAR E JÁ PAGAR (Marcus, 22/11/2026, formato 7C): se veio o pagamento, a 1ª parcela já nasce com ele
      var pgIni = a.pago ? r2(a.pago.valor) : 0; if(a.pago){ if(!(pgIni>0)) return recusa("Informe o valor pago."); if(pgIni>vl+0.005) return recusa("O valor pago passa do valor da conta ("+money(vl)+")."); ff.parcelas[cid][a.mesInicio].pagamentos.push({id:uid("pg"), valor:pgIni, em:a.pago.em||hojeI, forma:a.pago.forma||a.forma||"PIX", conta:a.pago.contaTxt||"", obs:a.pago.obs||"", por:por}); }
      return ok(pgIni>0 ? "Conta lançada e paga" : "Conta lançada", "Contas a pagar", pgIni>0 ? "Lançou e pagou conta" : "Lançou conta", ds, nomeP(a.personaId)+" · "+money(vl)+(rec==="unica" ? "" : rec==="fixa" ? " · fixa (24 meses)" : " · parcelada até "+nomeMes(fim))+(pgIni>0 ? " · pago "+money(pgIni) : "")); }
    case "conta_set": { var cs = conta(a.id); if(!cs) return recusa("Conta não encontrada."); var pch = Object.assign({}, a.patch); if(pch.personaId!==undefined){ var dst2 = destinoConta(ff, pch.personaId); pch.personaId = dst2.personaId; pch.rateio = dst2.rateio; } Object.assign(cs, pch); return ok("Conta atualizada", "Contas a pagar", "Editou conta", cs.descricao); }
    // OBSERVAÇÕES DA CONTA (Marcus, 22/11/2026): dentro da janela da conta dá para anotar uma observação nova, com data e quem anotou; a observação antiga (obs) fica como a primeira
    case "conta_nota": { var cnt = conta(a.id); if(!cnt) return recusa("Conta não encontrada."); var tn = String(a.txt||"").replace(/[ \t\r\n]+/g, " ").trim().slice(0, 500); if(!tn) return recusa("Escreva a observação.");
      (cnt.notas = cnt.notas||[]).push({id:uid("n"), em:new Date().toISOString(), por:por, txt:tn}); return ok("Observação anotada", "Contas a pagar", "Anotou observação", cnt.descricao, tn.slice(0, 80)); }
    case "conta_del": { var cdl = conta(a.id); if(!cdl) return recusa("Conta não encontrada."); ff.contas = ff.contas.filter(function(c){ return c.id!==a.id; }); delete ff.parcelas[a.id]; return ok("Conta excluída", "Contas a pagar", "Excluiu conta", cdl.descricao, "com todas as parcelas"); }
    case "conta_encerrar": { var cen = conta(a.id); if(!cen) return recusa("Conta não encontrada."); var pen = ff.parcelas[a.id] || {}, restam = [], tiradas = 0; Object.keys(pen).sort().forEach(function(m){ var pp = pen[m]; if((pp.pagamentos||[]).length){ restam.push(m); } else { delete pen[m]; tiradas++; } }); if(!tiradas) return recusa("Não há parcela em aberto para tirar."); if(!restam.length){ ff.contas = ff.contas.filter(function(c){ return c.id!==a.id; }); delete ff.parcelas[a.id]; return ok("Conta encerrada", "Contas a pagar", "Encerrou conta", cen.descricao, tiradas+" parcelas em aberto tiradas · sem pagamento anterior, a conta saiu"); } cen.encerraEm = restam[restam.length-1]; return ok("Conta encerrada", "Contas a pagar", "Encerrou conta", cen.descricao, tiradas+" parcelas em aberto tiradas · histórico pago mantido ("+restam.length+")"); }
    case "conta_estender": { var ce = conta(a.id); if(!ce) return recusa("Conta não encontrada."); var ps = Object.keys(ff.parcelas[a.id]||{}).sort(), ult = ps[ps.length-1], vv = r2(a.valor); if(!(vv>0)) return recusa("Informe o valor das novas parcelas.");
      var ate = a.ateMes || somaMes(ult, 24); if(ate<=ult) return recusa("O mês final precisa ser depois da última parcela ("+nomeMes(ult)+")."); for(var m2=somaMes(ult, 1); m2<=ate; m2=somaMes(m2, 1)) ff.parcelas[a.id][m2] = {valor:vv, pagamentos:[]}; ce.encerraEm = a.ateMes ? ate : null;
      return ok("Conta estendida", "Contas a pagar", "Estendeu conta", ce.descricao, "até "+nomeMes(ate)); }
    case "parc_valor": { var pv = parc(a.id, a.ym), cv = conta(a.id); if(!pv) return recusa("Parcela não encontrada."); if(!editavel(a.ym)) return recusa("Mês passado travado. Libere em Configurações para corrigir."); var nv = r2(a.valor);
      if(nv<pagoDe(pv)-0.005) return recusa("O valor não pode ficar abaixo do que já foi pago."); var antes = pv.valor; pv.valor = nv; return ok("Valor corrigido", "Contas a pagar", "Corrigiu valor da parcela", cv.descricao+" · "+nomeMes(a.ym), money(antes)+" → "+money(nv)); }
    case "parc_baixa": { var pb = parc(a.id, a.ym), cb2 = conta(a.id); if(!pb) return recusa("Parcela não encontrada."); var pg = pagoDe(pb), rest = r2(pb.valor-pg), vb = r2(a.valor); if(statusDe(pb.valor, pg)==="PAGO") return recusa("Parcela já paga.");
      if(!(vb>0)) return recusa("Informe o valor pago."); if(vb>rest+0.005) return recusa("O valor passa do que falta ("+money(rest)+")."); pb.pagamentos = (pb.pagamentos||[]).concat([{id:uid("pg"), valor:vb, em:a.em||hojeI, forma:a.forma||"PIX", conta:a.contaTxt||"", obs:a.obs||"", por:por}]);
      return ok(statusDe(pb.valor, pagoDe(pb))==="PAGO" ? "Parcela paga" : "Pagamento parcial registrado", "Contas a pagar", "Deu baixa", cb2.descricao+" · "+nomeMes(a.ym), money(vb)+" em "+(a.forma||"PIX")); }
    case "parc_baixa_multipla": { var pm = parc(a.id, a.ym), cm = conta(a.id); if(!pm) return recusa("Parcela não encontrada."); var rest2 = r2(pm.valor-pagoDe(pm)), ls = (a.linhas||[]).filter(function(l){ return r2(l.valor)>0; });
      if(ls.length<2) return recusa("Use ao menos duas formas de pagamento."); if(Math.abs(ls.reduce(function(t, l){ return t+r2(l.valor); }, 0)-rest2)>0.005) return recusa("As formas precisam somar exatamente "+money(rest2)+".");
      var maior = ls.slice().sort(function(x, y){ return y.valor-x.valor; })[0]; pm.pagamentos = (pm.pagamentos||[]).concat([{id:uid("pg"), valor:rest2, em:a.em||hojeI, forma:maior.forma, conta:ls.map(function(l){ return l.contaTxt||l.forma; }).join(" + "), obs:ls.map(function(l){ return l.forma+" "+money(l.valor); }).join(" + "), por:por}]);
      return ok("Parcela paga (dividida)", "Contas a pagar", "Deu baixa dividida", cm.descricao+" · "+nomeMes(a.ym), ls.map(function(l){ return l.forma+" "+money(l.valor); }).join(" + ")); }
    case "parc_pago_edit": { var pe = parc(a.id, a.ym), cpe = conta(a.id); if(!pe) return recusa("Parcela não encontrada."); if(statusDe(pe.valor, pagoDe(pe))!=="PAGO") return recusa("Só se edita pagamento de parcela totalmente paga."); if(!editavel(a.ym)) return recusa("Mês passado travado. Libere em Configurações.");
      var ve = r2(a.valor); if(!(ve>0)) return recusa("Informe o valor."); pe.valor = ve; pe.pagamentos = [{id:uid("pg"), valor:ve, em:a.em||hojeI, forma:a.forma||"PIX", conta:a.contaTxt||"", obs:a.obs||"", por:por}]; return ok("Pagamento editado", "Contas pagas", "Editou pagamento", cpe.descricao+" · "+nomeMes(a.ym), money(ve)); }
    case "pag_edit": { var pa = parc(a.id, a.ym), cpa = conta(a.id); if(!pa || !cpa) return recusa("Pagamento não encontrado."); if(!editavel(a.ym)) return recusa("Mês travado. Libere o mês para corrigir.");
      var pgx = (pa.pagamentos||[]).find(function(g){ return g.id===a.pagId; }); if(!pgx) return recusa("Pagamento não encontrado."); var vp = r2(a.valor); if(!(vp>0)) return recusa("Informe o valor pago."); var eraPago = statusDe(pa.valor, pagoDe(pa))==="PAGO", antesV = pgx.valor;
      pgx.valor = vp; if(a.em) pgx.em = a.em; if(a.forma) pgx.forma = a.forma; if(a.contaTxt!==undefined) pgx.conta = a.contaTxt; if(a.obs!==undefined) pgx.obs = a.obs; var pagoNovo = pagoDe(pa); if(eraPago || pagoNovo>pa.valor) pa.valor = pagoNovo;
      if(a.categoria && a.categoria!==cpa.categoria) cpa.categoria = a.categoria; return ok("Pagamento editado", "Contas pagas", "Editou pagamento", cpa.descricao+" · "+nomeMes(a.ym), money(antesV)+" → "+money(vp)); }
    case "pag_del": { var pd2 = parc(a.id, a.ym), cd2 = conta(a.id); if(!pd2 || !cd2) return recusa("Pagamento não encontrado."); if(!editavel(a.ym)) return recusa("Mês travado. Libere o mês para corrigir."); var gdel = (pd2.pagamentos||[]).find(function(g){ return g.id===a.pagId; }); if(!gdel) return recusa("Pagamento não encontrado.");
      pd2.pagamentos = pd2.pagamentos.filter(function(g){ return g.id!==a.pagId; }); return ok("Pagamento excluído: a parcela voltou para Contas a pagar", "Contas pagas", "Excluiu pagamento", cd2.descricao+" · "+nomeMes(a.ym), money(gdel.valor)); }
    case "parc_reverter": { var pr2 = parc(a.id, a.ym), cr = conta(a.id); if(!pr2) return recusa("Parcela não encontrada."); if(!editavel(a.ym)) return recusa("Mês passado travado. Libere em Configurações."); pr2.pagamentos = []; return ok("Pagamento excluído: a parcela voltou para Contas a pagar", "Contas pagas", "Excluiu pagamento", cr.descricao+" · "+nomeMes(a.ym)); }
    // ---- transferências
    case "transf_add": { var tv = r2(a.valor); if(!a.origem || !a.destino || a.origem===a.destino) return recusa("Escolha contas de origem e destino diferentes."); if(!(tv>0)) return recusa("Informe o valor."); ff.transf.push({id:uid("t"), origem:a.origem, destino:a.destino, valor:tv, data:a.data||hojeI, status:"PENDENTE"}); return ok("Transferência anotada", "Transferências", "Anotou transferência", money(tv)); }
    case "transf_baixa": { var tb = ff.transf.find(function(t){ return t.id===a.id; }); if(!tb) return recusa("Transferência não encontrada."); tb.status = "PAGO"; tb.pagoEm = a.pagoEm||hojeI; tb.forma = a.forma||"PIX"; return ok("Transferência concluída", "Transferências", "Deu baixa em transferência", money(tb.valor)); }
    case "transf_del": { var td = ff.transf.find(function(t){ return t.id===a.id; }); if(!td) return recusa("Transferência não encontrada."); ff.transf = ff.transf.filter(function(t){ return t.id!==a.id; }); return ok("Excluída", "Transferências", "Excluiu transferência", money(td.valor)); }
    // ---- pró-labore
    case "prolab_set": { var pl = ff.prolabore[a.personaId] = Object.assign({empresa:"", cnpj:"", vigencias:[]}, ff.prolabore[a.personaId], {empresa:String(a.empresa||"").trim(), cnpj:String(a.cnpj||"").trim()}); return ok("Empresa salva", "Pró-labore", "Definiu empresa do pró-labore", nomeP(a.personaId), pl.empresa); }
    case "prolab_vig_add": { var pr3 = ff.prolabore[a.personaId]; if(!pr3 || !pr3.empresa) return recusa("Cadastre a empresa antes."); if(!/^\d{4}-\d{2}$/.test(a.desde||"")) return recusa("Informe o mês de início."); if((pr3.vigencias||[]).some(function(v){ return v.desde===a.desde; })) return recusa("Já existe vigência começando em "+nomeMes(a.desde)+".");
      var liq = liquidoDe(Number(a.bruto), Number(a.inss), Number(a.irrf)); if(!(liq>0)) return recusa("O líquido precisa ser maior que zero."); var v = {id:uid("v"), desde:a.desde, bruto:r2(a.bruto), inss:r2(a.inss), irrf:r2(a.irrf), liquido:liq};
      if(a.split){ var v1 = r2(a.valor1), v2 = r2(liq-v1); if(!(v1>0) || !(v2>0)) return recusa("O valor 1 precisa ser maior que zero e menor que o líquido."); v.dia1 = Number(a.dia1)||20; v.valor1 = v1; v.dia2 = Number(a.dia2)||5; v.valor2 = v2; }
      pr3.vigencias.push(v); return ok("Vigência criada", "Pró-labore", "Criou vigência", nomeP(a.personaId)+" · desde "+nomeMes(a.desde), "líquido "+money(liq)); }
    case "prolab_vig_del": { var pr4 = ff.prolabore[a.personaId]; if(!pr4) return recusa("Não encontrado."); pr4.vigencias = pr4.vigencias.filter(function(x){ return x.id!==a.id; }); return ok("Vigência excluída (as contas já geradas ficam)", "Pró-labore", "Excluiu vigência", nomeP(a.personaId)); }
    case "prolab_gerar": { var ym = a.ym, criadas = 0, bancoPad = function(pid){ return ff.contasBanc.filter(function(c){ return c.ativo && c.personaId===pid; }).sort(function(x, y){ return x.nome.localeCompare(y.nome); })[0]; };
      ff.personas.filter(function(p){ return p.ativo && p.tipo==="SOCIO" && ff.prolabore[p.id]; }).forEach(function(p){ var vg = vigenciaEm(ff, p.id, ym); if(!vg) return; var cbp = bancoPad(p.id);
        var parts = vg.valor1 ? [["d1", vg.dia1, vg.valor1, "Pró-labore (adiantamento)"], ["d2", vg.dia2, vg.valor2, "Pró-labore (saldo)"]] : [["d1", 5, vg.liquido, "Pró-labore"]];
        parts.forEach(function(x){ var cid = "prolabore_"+p.id+"_"+x[0], c = conta(cid); if(!c){ c = {id:cid, personaId:p.id, descricao:x[3], categoria:"PRO_LABORE", contaBancId:cbp ? cbp.id : "", dia:x[1], forma:"PIX", beneficiario:p.nome, obs:"", encerraEm:null}; ff.contas.push(c); ff.parcelas[cid] = {}; } else c.dia = x[1];
          if(!ff.parcelas[cid][ym]){ ff.parcelas[cid][ym] = {valor:x[2], pagamentos:[]}; criadas++; } }); });
      return ok(criadas ? criadas+" conta(s) de pró-labore geradas" : "Nada novo para gerar neste mês", "Pró-labore", "Gerou contas do mês", nomeMes(ym), criadas+" nova(s)"); }
    // ---- PIX das revendedoras
    case "pix_meta": { ff.pixMeta[a.personaId+"|"+a.ym] = r2(a.valor); return ok("Meta salva", "PIX revendedoras", "Definiu meta de PIX", nomeP(a.personaId)+" · "+nomeMes(a.ym), money(a.valor)); }
    case "pix_add": { var pv2 = r2(a.valor); if(!a.personaId || !a.data || !(pv2>0)) return recusa("Informe data, valor e pessoa."); var l = {id:uid("px"), personaId:a.personaId, data:a.data, valor:pv2, origem:String(a.origem||"").trim(), contaId:a.contaId||"", forma:a.forma||"PIX", auditoria:"PENDENTE", auditadoPor:""}; if(casaPixOk(a.casa)) l.casa = a.casa; if(a.compKey){ l.compKey = String(a.compKey); l.compNome = String(a.compNome||"").slice(0, 120); l.compTipo = String(a.compTipo||"").slice(0, 60); } ff.pix.push(l); syncRepasse(l);
      return ok("PIX anotado (aguardando conferência)", "PIX revendedoras", "Lançou PIX", (l.origem||"sem nome")+" · "+nomeP(a.personaId), money(pv2)); }
    // MARCAR A CASA DE VÁRIOS PIX DE UMA VEZ (Marcus, 22/11/2026): só os Pix da Casa que ainda estão sem casa
    case "pix_casa_lote": { var czl = casaPixOk(a.casa); if(!czl) return recusa("Escolha a casa."); var nzl = 0; ff.pix.forEach(function(xl){ if(pixCasa(ff, xl) && !xl.casa){ xl.casa = czl; nzl++; } });
      if(!nzl) return recusa("Nenhum Pix da Casa está sem casa."); return ok("Casa marcada", "PIX revendedoras", "Marcou a casa de "+nzl+" Pix", (CASAS_PIX.find(function(k){ return k[0]===czl; }) || [])[1] || czl, nzl+" Pix"); }
    case "pix_set": { var lx = ff.pix.find(function(x){ return x.id===a.id; }); if(!lx) return recusa("PIX não encontrado."); if((ff.pixUsados||{})[lx.id] && a.patch && a.patch.valor!==undefined && r2(a.patch.valor)!==r2(lx.valor)) return recusa("Esse PIX já foi usado no acerto de "+(ff.pixUsados[lx.id].rev||"uma revendedora")+": o valor não muda."); Object.assign(lx, a.patch); if(a.patch.valor!==undefined) lx.valor = r2(lx.valor); syncRepasse(lx); return ok("PIX atualizado", "PIX revendedoras", "Editou PIX", lx.origem||"sem nome"); }
    // editar o PIX anotado (Lucas, 18/11/2026): só enquanto estiver "Aguardando" a conferência
    case "pix_editar": { var le = ff.pix.find(function(x){ return x.id===a.id; }); if(!le) return recusa("PIX não encontrado.");
      if((le.auditoria||"PENDENTE")!=="PENDENTE") return recusa("PIX já conferido não pode ser alterado.");
      var pe = a.patch||{}, ve = pe.valor!==undefined ? r2(pe.valor) : le.valor;
      if(!(ve>0)) return recusa("Informe o valor do PIX.");
      if((ff.pixUsados||{})[le.id] && r2(ve)!==r2(le.valor)) return recusa("Esse PIX já foi usado no acerto de "+(ff.pixUsados[le.id].rev||"uma revendedora")+": o valor não muda.");
      if(pe.data!==undefined && !/^\d{4}-\d{2}-\d{2}$/.test(pe.data)) return recusa("Informe a data do PIX.");
      var antesE = money(le.valor)+" · "+(le.origem||"sem nome")+" · "+le.data;
      if(pe.data!==undefined) le.data = pe.data;
      if(pe.origem!==undefined) le.origem = String(pe.origem).trim();
      if(pe.contaId!==undefined) le.contaId = pe.contaId||"";
      if(pe.casa!==undefined){ if(casaPixOk(pe.casa)) le.casa = pe.casa; else delete le.casa; }
      le.valor = ve;
      (le.hist = le.hist||[]).push({em:new Date().toISOString().slice(0,10), por:por, antes:antesE});
      syncRepasse(le);
      return ok("PIX alterado", "PIX revendedoras", "Editou PIX", (le.origem||"sem nome")+" (antes: "+antesE+")", money(le.valor)); }
    // COMPROVANTE do Pix (Marcus, 19/11/2026): a imagem fica no servidor (/api/anexos, módulo ff); aqui só a chave. Vale em Pix já conferido também (anexar não muda valor nem conta). a.key vazio = tirar o comprovante.
    case "pix_comp": { var lc = ff.pix.find(function(x){ return x.id===a.id; }); if(!lc) return recusa("PIX não encontrado.");
      if(a.key && !/^an_[a-z0-9]{6,40}$/.test(String(a.key))) return recusa("Comprovante inválido.");
      if(a.key){ lc.compKey = String(a.key); lc.compNome = String(a.nome||"").slice(0, 120); lc.compTipo = String(a.tipo||"").slice(0, 60); } else { delete lc.compKey; delete lc.compNome; delete lc.compTipo; }
      return ok(a.key ? "Comprovante anexado" : "Comprovante retirado", "PIX revendedoras", a.key ? "Anexou comprovante" : "Retirou comprovante", lc.origem||"sem nome", money(lc.valor)); }
    // soltar o PIX de um acerto cancelado (a marca "usado no acerto" sai e o PIX volta à lista da revendedora). Só Diretoria/sócios chegam aqui (módulo ff).
    case "pix_soltar": { var lt = ff.pix.find(function(x){ return x.id===a.id; }); if(!lt) return recusa("PIX não encontrado."); if(!(ff.pixUsados||{})[lt.id]) return recusa("");
      var revT = ff.pixUsados[lt.id].rev || ""; delete ff.pixUsados[lt.id]; return ok("PIX solto do acerto", "PIX revendedoras", "Soltou PIX do acerto", (lt.origem||"sem nome")+(revT ? " · acerto de "+revT : ""), money(lt.valor)); }
    // o mesmo para um pago lançado à mão ou vindo do Direcionar (não vem de PIX do ff): o comprovante fica no próprio repasse
    case "repasse_comp": { var rc = ff.repasses.find(function(x){ return x.id===a.id; }); if(!rc) return recusa("Não encontrado.");
      if(rc.origemPixLancId) return recusa("Esse pago veio de um PIX: o comprovante fica no PIX.");
      if(a.key && !/^an_[a-z0-9]{6,40}$/.test(String(a.key))) return recusa("Comprovante inválido.");
      if(a.key){ rc.compKey = String(a.key); rc.compNome = String(a.nome||"").slice(0, 120); rc.compTipo = String(a.tipo||"").slice(0, 60); } else { delete rc.compKey; delete rc.compNome; delete rc.compTipo; }
      return ok(a.key ? "Comprovante anexado" : "Comprovante retirado", "Prestadores", a.key ? "Anexou comprovante" : "Retirou comprovante", rc.origem, money(rc.valor)); }
    case "pix_del": { var ld = ff.pix.find(function(x){ return x.id===a.id; }); if(!ld) return recusa("PIX não encontrado.");
      if((ff.pixUsados||{})[ld.id]) return recusa("Esse PIX já foi usado no acerto de "+(ff.pixUsados[ld.id].rev||"uma revendedora")+": não se exclui. Se o acerto não vale mais, o Atendimento solta o PIX no próprio acerto."); ff.pix = ff.pix.filter(function(x){ return x.id!==a.id; }); ff.repasses = ff.repasses.filter(function(r){ return r.origemPixLancId!==a.id; }); return ok("PIX excluído", "PIX revendedoras", "Excluiu PIX", ld.origem||"sem nome", money(ld.valor)); }
    case "pix_div": { var lv = ff.pix.find(function(x){ return x.id===a.id; }); if(!lv) return recusa("PIX não encontrado."); var tp = a.tipo==="conta" ? "conta" : a.tipo==="data" ? "data" : "valor";
      if(tp==="valor"){ var nv = r2(a.valor); if(!(nv>0)) return recusa("Informe o valor que entrou de verdade."); if(lv.valorOriginal==null) lv.valorOriginal = lv.valor; lv.valor = nv; }
      else if(tp==="data"){ if(!a.data) return recusa("Informe a data em que entrou."); if(lv.dataOriginal==null) lv.dataOriginal = lv.data; lv.data = a.data; }
      else { if(!a.contaId) return recusa("Escolha a conta em que entrou."); if(lv.contaOriginal==null) lv.contaOriginal = lv.contaId; lv.contaId = a.contaId; }
      lv.auditoria = "DIVERG"; lv.auditadoPor = por; lv.div = {tipo:tp, obs:String(a.obs||"").trim()}; syncRepasse(lv); return ok("Divergência salva", "PIX revendedoras", "Marcou divergência de "+tp, lv.origem||"sem nome", money(lv.valor)); }
    case "pix_aud": { var la = ff.pix.find(function(x){ return x.id===a.id; }); if(!la) return recusa("PIX não encontrado."); la.auditoria = a.auditoria; la.auditadoPor = por; return ok("Conferência salva", "PIX revendedoras", a.auditoria==="CONFIRMADO" ? "Confirmou PIX" : a.auditoria==="NAOIDENT" ? "Marcou PIX como não identificado" : "Marcou PIX como aguardando", la.origem||"sem nome", money(la.valor)); }
    // ---- prestadores
    case "prest_add": { var pn = String(a.nome||"").trim(); if(!pn) return recusa("Informe o nome."); ff.prest.push({id:uid("pr"), nome:pn, servico:a.servico||"", chavePix:a.chavePix||"", obs:"", responsavelId:a.responsavelId||"", ativo:true}); if(a.identidade) ff.prest[ff.prest.length-1].identidade = String(a.identidade); /* 15/12/2026: negociação nova de quem já tem cadastro (Central) */ return ok("Prestador criado", "Prestadores", "Criou prestador", pn); }
    case "prest_set": { var pt = ff.prest.find(function(x){ return x.id===a.id; }); if(!pt) return recusa("Prestador não encontrado."); if(pt.encerrado && a.patch && a.patch.ativo===true) return recusa("Este vínculo familiar foi encerrado em definitivo pela direção."); Object.assign(pt, a.patch); return ok("Salvo", "Prestadores", a.patch.ativo===false ? "Finalizou prestador" : a.patch.ativo===true ? "Reabriu prestador" : "Editou prestador", pt.nome); }
    case "prest_del": { var px = ff.prest.find(function(x){ return x.id===a.id; }); if(!px) return recusa("Prestador não encontrado."); ff.prest = ff.prest.filter(function(x){ return x.id!==a.id; }); ff.dividas = ff.dividas.filter(function(x){ return x.prestId!==a.id; }); ff.repasses = ff.repasses.filter(function(x){ return x.prestId!==a.id; }); ff.contasBanc.forEach(function(c){ if(c.prestadorId===a.id) c.prestadorId = ""; }); return ok("Prestador excluído", "Prestadores", "Excluiu prestador", px.nome, "com dívidas e repasses"); }
    case "divida_add": { var dv = r2(a.valor); if(!a.prestId || !a.data || !(dv>0)) return recusa("Informe prestador, data e valor."); if(ff.prest.some(function(x){ return x.id===a.prestId && x.encerrado; })) return recusa("Este vínculo familiar foi encerrado em definitivo pela direção."); var dnovo = {id:uid("dv"), prestId:a.prestId, valor:dv, data:a.data, prazo:a.prazo||"", descricao:String(a.descricao||"").trim(), codigo:String(a.codigo||"").trim(), titulo:String(a.titulo||"").trim()}; if(a.arquivoId){ dnovo.arquivoId = a.arquivoId; dnovo.arquivoNome = a.arquivoNome||""; } ff.dividas.push(dnovo); var pd = ff.prest.find(function(x){ return x.id===a.prestId; }); if(pd && pd.ativo===false) pd.ativo = true; return ok("Dívida lançada", "Prestadores", "Lançou dívida", pd ? pd.nome : "", (dnovo.codigo ? dnovo.codigo+" · " : "")+money(dv)); }
    case "divida_import": { var dvi = r2(a.valor); if(!a.prestId || !a.data || !(dvi>0)) return recusa("Informe prestador, data e valor."); var cod = String(a.codigo||"").trim(); var ja = cod ? ff.dividas.find(function(y){ return y.prestId===a.prestId && y.codigo===cod; }) : null; var did = ja ? ja.id : uid("dv");
      if(!ja) ff.dividas.push({id:did, prestId:a.prestId, valor:dvi, data:a.data, prazo:"", descricao:String(a.descricao||"").trim(), codigo:cod, titulo:String(a.titulo||"").trim(), arquivoId:a.arquivoId||"", arquivoNome:a.arquivoNome||""}); else { ja.valor = dvi; if(a.titulo) ja.titulo = a.titulo; if(a.descricao) ja.descricao = a.descricao; if(a.arquivoId){ ja.arquivoId = a.arquivoId; ja.arquivoNome = a.arquivoNome||""; } }
      var novos = 0; (a.pagamentos||[]).forEach(function(pg){ var v = r2(pg.valor); if(!(v>0) || !pg.data) return; if(ff.repasses.some(function(r){ return r.prestId===a.prestId && r.divId===did && Math.abs(r.valor-v)<0.005 && r.data===pg.data; })) return; var pxi = ff.prest.find(function(x){ return x.id===a.prestId; }); ff.repasses.push({id:uid("rp"), prestId:a.prestId, valor:v, data:pg.data, origem:String(pg.origem||"Não informado"), forma:"PIX", conta:"", chavePixDestino:pxi ? pxi.chavePix : "", origemPixPersonaId:"", socioId:a.socioId||"", divId:did}); novos++; });
      return ok(ja ? "Dívida atualizada" : "Dívida lançada", "Prestadores", ja ? "Atualizou dívida" : "Lançou dívida", cod, money(dvi)+" · "+novos+" pagamento(s)"); }
    case "divida_set": { var ds = ff.dividas.find(function(x){ return x.id===a.id; }); if(!ds) return recusa("Dívida não encontrada."); var pa = a.patch||{}; ["data", "prazo", "codigo", "titulo", "descricao"].forEach(function(k){ if(pa[k]!==undefined) ds[k] = String(pa[k]).trim(); }); if(pa.valor!==undefined){ var vn = r2(pa.valor); if(!vn) return recusa("Valor inválido."); ds.valor = ds.valor<0 ? -Math.abs(vn) : Math.abs(vn); } return ok("Salvo", "Prestadores", "Editou dívida", ds.codigo||ds.descricao||"", money(ds.valor)); }
    case "divida_fechar": { var dfz = ff.dividas.find(function(x){ return x.id===a.id; }); if(!dfz) return recusa("Dívida não encontrada."); var bx = baixaDividas(ff, dfz.prestId).porId[dfz.id]; var sf0 = bx ? bx.falta : 0; if(!(sf0>0.005)) return recusa("Não há valor a fechar."); ff.dividas.push({id:uid("dv"), prestId:dfz.prestId, valor:-sf0, data:hojeIso(), prazo:"", descricao:"Fechada no valor atual", divId:dfz.id, fechamento:true}); return ok("Dívida fechada", "Prestadores", "Fechou dívida", dfz.codigo||dfz.descricao||"", money(sf0)); }
    case "divida_del": { var dd = ff.dividas.find(function(x){ return x.id===a.id; }); if(!dd) return recusa("Não encontrada."); ff.dividas = ff.dividas.filter(function(x){ return x.id!==a.id; }); return ok("Dívida excluída", "Prestadores", "Excluiu dívida", money(dd.valor)); }
    // Pix confirmado no Direcionar para um prestador da família (18/11/2026): vira repasse sozinho (abate a dívida). Chave origemDirecionar = id do Pix#n: não duplica; reabrir o Pix retira.
    case "repasse_dir": { if(!a.origemDirecionar) return recusa("Pix sem identificação."); if(ff.repasses.some(function(x){ return x.origemDirecionar===a.origemDirecionar; })) return recusa("");
      var pxd = ff.prest.find(function(x){ return x.id===a.prestId; }), vd = r2(a.valor); if(!pxd || !(vd>0)) return recusa("");
      // o mesmo Pix já lançado à mão (mesmo prestador, valor, dia e quem pagou) não conta duas vezes (revisão de 18/11/2026)
      var nmO = function(t){ return String(t||"").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").trim(); }, dtD = a.data||hojeIso();
      if(ff.repasses.some(function(x){ return x.prestId===pxd.id && !x.origemDirecionar && Math.abs(x.valor-vd)<0.005 && x.data===dtD && nmO(x.origem)===nmO(a.origem) && nmO(a.origem)!=="" && nmO(a.origem)!=="pix revendedora"; })) return recusa("");
      ff.repasses.push({id:uid("rp"), prestId:pxd.id, valor:vd, data:a.data||hojeIso(), origem:String(a.origem||"").trim()||"PIX revendedora", forma:"PIX", conta:a.contaTxt||"", chavePixDestino:pxd.chavePix||"", origemPixPersonaId:pxd.responsavelId||"", socioId:"", divId:"", origemDirecionar:a.origemDirecionar});
      return ok("Pix do Direcionar lançado como repasse", "Prestadores", "Repasse do Direcionar", pxd.nome, money(vd)); }
    // Pix confirmado no Direcionar para a conta de um sócio vira Pix da Família sozinho, já com a casa (Marcus, 23/11/2026: "Direcionar precisa lançar"). Reabrir retira.
    case "pix_dir": { if(!a.origemDirecionar) return recusa("Pix sem identificação."); if(ff.pix.some(function(x){ return x.origemDirecionar===a.origemDirecionar; })) return recusa("");
      var vpd = r2(a.valor), dtp = a.data||hojeIso(); if(!(vpd>0) || !ff.personas.some(function(x){ return x.id===a.personaId; })) return recusa("");
      var nmP = function(t){ return String(t||"").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim(); };
      var jaPx = ff.pix.find(function(x){ return x.personaId===a.personaId && !x.origemDirecionar && Math.abs(x.valor-vpd)<0.005 && x.data===dtp && nmP(x.origem)===nmP(a.origem); });   // o mesmo Pix já lançado à mão (Contas a receber) não conta duas vezes
      if(jaPx){ if(!jaPx.casa && casaPixOk(a.casa)){ jaPx.casa = a.casa; return ok("Casa marcada no Pix já lançado", "PIX revendedoras", "Marcou a casa", nomeP(a.personaId), money(vpd)); } return recusa(""); }
      var lpd = {id:uid("px"), personaId:a.personaId, data:dtp, valor:vpd, origem:String(a.origem||"").trim(), contaId:"", forma:"PIX", auditoria:"PENDENTE", auditadoPor:"", origemDirecionar:a.origemDirecionar};
      // conta de PRESTADOR do sócio (Lucas, 25/11/2026: o Pix sumia, não ia nem para PIX revendedoras nem para Prestadores): o Pix guarda a conta e o repasse do prestador sai sozinho (syncRepasse), igual ao Anotar PIX
      var cbD = a.contaId ? ff.contasBanc.find(function(z){ return z.id===a.contaId; }) : null; if(cbD) lpd.contaId = cbD.id;
      if(casaPixOk(a.casa)) lpd.casa = a.casa; ff.pix.push(lpd); syncRepasse(lpd);
      return ok("Pix do Direcionar lançado", "PIX revendedoras", "Pix do Direcionar", nomeP(a.personaId), money(vpd)); }
    // Pix já pago (22/12/2026, Lucas, acerto 1170): a conta ou o valor mudou no acerto e o Pix ainda está Aguardando: acompanha no lugar (mesmo id, comprovante e casa). retirar = a conta não é mais de sócio.
    case "pix_dir_ajusta": { var lja = ff.pix.find(function(x){ return x.id===a.id && x.origemDirecionar; }); if(!lja || (lja.auditoria||"PENDENTE")!=="PENDENTE" || (ff.pixUsados||{})[lja.id]) return recusa("");
      var antesJa = nomeP(lja.personaId)+" · "+money(lja.valor);
      if(a.retirar){ ff.pix = ff.pix.filter(function(x){ return x.id!==lja.id; }); ff.repasses = ff.repasses.filter(function(r){ return r.origemPixLancId!==lja.id; }); return ok("Pix retirado", "PIX revendedoras", "Retirou Pix (a conta mudou no acerto)", lja.origem||"sem nome", antesJa); }
      if(a.personaId && ff.personas.some(function(x){ return x.id===a.personaId; })) lja.personaId = a.personaId;
      if(a.contaId!==undefined) lja.contaId = a.contaId;
      if(r2(a.valor)>0) lja.valor = r2(a.valor);
      syncRepasse(lja); return ok("Pix atualizado", "PIX revendedoras", "Atualizou Pix (mudou no acerto)", lja.origem||"sem nome", "antes: "+antesJa); }
    case "pix_dir_desfaz": {   /* o repasse automático do Pix sai junto. a.sobra (22/12/2026): só o que veio de uma divisão ("#0", "#1") e ainda não foi auditado; o Pix já pago ("#p0.0") fica */ var antesX = ff.pix.length, saiX = {}; ff.pix.forEach(function(x){ if(x.origemDirecionar && x.origemDirecionar.indexOf(a.id+"#")===0 && (!a.sobra || (/#\d+$/.test(x.origemDirecionar) && (x.auditoria||"PENDENTE")==="PENDENTE"))) saiX[x.id] = 1; }); ff.pix = ff.pix.filter(function(x){ return !saiX[x.id]; }); ff.repasses = ff.repasses.filter(function(r){ return !(r.origemPixLancId && saiX[r.origemPixLancId]); }); if(ff.pix.length===antesX) return recusa(""); return ok("Pix do Direcionar retirado"); }
    case "repasse_dir_desfaz": { var antesR = ff.repasses.length; ff.repasses = ff.repasses.filter(function(x){ return !(x.origemDirecionar && x.origemDirecionar.indexOf(a.id+"#")===0); }); if(ff.repasses.length===antesR) return recusa(""); return ok("Repasse do Direcionar retirado"); }
    case "repasse_add": { var rv = r2(a.valor); if(!a.prestId || !a.data || !(rv>0)) return recusa("Informe prestador, data e valor."); if(!String(a.origem||"").trim()) return recusa("Informe quem pagou."); var pxr = ff.prest.find(function(x){ return x.id===a.prestId; });
      if(a.pixRevendedora && (!pxr || !pxr.responsavelId)) return recusa("Defina o sócio responsável do prestador para contar como PIX de revendedora.");
      // Pagamento externo (28/12/2026, Marcus): pago por fora, na conta pessoal de alguém. Só abate a dívida escolhida: não é Pix de revendedora. chave = a mesma janela não lança duas vezes.
      if(a.chave && ff.repasses.some(function(x){ return x.chave===a.chave; })) return recusa("Esse pagamento já foi lançado.");
      if(a.externo){ if(a.pixRevendedora || a.origemDirecionar) return recusa("Pagamento externo não entra como Pix de revendedora.");
        if(!ff.dividas.some(function(x){ return x.id===a.divId && x.prestId===a.prestId && x.valor>0; })) return recusa("Escolha a dívida.");
        var sx = (baixaDividas(ff, a.prestId).porId[a.divId] || {}).falta || 0; if(rv>Math.max(0, sx)+0.005 && !a.excedenteOk) return recusa("O valor passa do saldo desta dívida ("+money(Math.max(0, sx))+")."); }
      ff.repasses.push({id:uid("rp"), prestId:a.prestId, valor:rv, data:a.data, origem:String(a.origem).trim(), forma:a.forma||"PIX", conta:a.contaTxt||"", chavePixDestino:a.chavePixDestino||(pxr ? pxr.chavePix : ""), origemPixPersonaId:a.pixRevendedora ? pxr.responsavelId : "", socioId:a.socioId||"", divId:a.divId||"", origemDirecionar:a.origemDirecionar||""});
      var novoRp = ff.repasses[ff.repasses.length-1]; if(a.externo) novoRp.externo = true; if(a.chave) novoRp.chave = a.chave; if(String(a.obs||"").trim()) novoRp.obs = String(a.obs).trim(); if(a.compKey){ novoRp.compKey = a.compKey; novoRp.compNome = a.compNome||""; novoRp.compTipo = a.compTipo||""; }
      return ok(a.externo ? "Pagamento externo lançado" : "Repasse lançado", "Prestadores", a.externo ? "Lançou pagamento externo" : "Lançou repasse", pxr ? pxr.nome : "", money(rv)+(a.externo ? " · pago por "+novoRp.origem : "")); }
    case "repasse_set": { var rs = ff.repasses.find(function(x){ return x.id===a.id; }); if(!rs) return recusa("Não encontrado."); var pr2 = a.patch||{}; if(rs.externo && pr2.valor!==undefined){ var dvE = pr2.divId!==undefined ? pr2.divId : rs.divId, sE = Math.max(0, (baixaDividas(ff, rs.prestId).porId[dvE] || {}).falta || 0) + (dvE===rs.divId ? rs.valor : 0); if(r2(pr2.valor)>sE+0.005 && !a.excedenteOk) return recusa("O valor passa do saldo desta dívida ("+money(sE)+")."); } if(pr2.obs!==undefined) rs.obs = String(pr2.obs).trim(); if(pr2.divId!==undefined){ rs.divId = pr2.divId; delete rs.semDestino; } if(!rs.origemPixLancId){ ["data", "origem", "forma"].forEach(function(k){ if(pr2[k]!==undefined) rs[k] = String(pr2[k]).trim(); }); if(pr2.valor!==undefined){ var vr = r2(pr2.valor); if(!(vr>0)) return recusa("Valor inválido."); rs.valor = vr; } } return ok("Salvo", "Prestadores", "Editou envio", rs.origem, money(rs.valor)); }
    case "repasse_del": { var rd = ff.repasses.find(function(x){ return x.id===a.id; }); if(!rd) return recusa("Não encontrado."); if(rd.origemPixLancId) return recusa("Esse repasse veio de um PIX: edite ou exclua o PIX."); ff.repasses = ff.repasses.filter(function(x){ return x.id!==a.id; }); return ok("Repasse excluído", "Prestadores", "Excluiu repasse", money(rd.valor)); }
    // ---- alertas, fechamento
    case "regra_add": { if(!a.tipo || !(Number(a.limite)>0)) return recusa("Escolha o tipo e um limite maior que zero."); ff.regras.push({id:uid("rg"), tipo:a.tipo, limite:Number(a.limite), personaId:a.personaId||"", ativo:true}); return ok("Regra criada", "Alertas", "Criou regra de alerta", a.tipo, String(a.limite)); }
    case "regra_set": { var rg = ff.regras.find(function(x){ return x.id===a.id; }); if(!rg) return recusa("Regra não encontrada."); Object.assign(rg, a.patch); return ok("Salvo", "Alertas", "Editou regra de alerta", rg.tipo); }
    case "regra_del": { ff.regras = ff.regras.filter(function(x){ return x.id!==a.id; }); return ok("Regra excluída", "Alertas", "Excluiu regra de alerta", ""); }
    case "fechar": { if(ff.fechamentos[a.ym]) return recusa("Esse mês já está fechado. Reabra para fechar de novo."); ff.fechamentos[a.ym] = {snapshot:relatorioMes(ff, a.ym), em:Date.now(), por:por}; return ok("Mês fechado e guardado", "Relatório", "Fechou o mês", nomeMes(a.ym)); }
    case "reabrir": { if(!ff.fechamentos[a.ym]) return recusa("Esse mês não está fechado."); delete ff.fechamentos[a.ym]; return ok("Mês reaberto", "Relatório", "Reabriu o mês", nomeMes(a.ym)); }
  }
  return recusa("Ação desconhecida.");
}

export { CASAS_PIX, casaPixOk, contaExtraPix, contaDePrestador, contaPrestadorDe, CASAS_DONOS, ehCasa, donosDe, parteDe, paraQuemDe, itensDividasPrestadores, prazoDaDivida, casaDe, pixCasa, ultimoDia, MESES, FORMAS, FORMAS_REPASSE, TIPOS_REGRA, ACESSO_FF, r2, hojeIso, hojeYm, somaMes, vencIso, nomeMes, br, diasEntre, semanaDoDia, chaveCategoria, ffDemo, ffLocal, FAMILIA4, daPessoa, membrosFamilia, pagoDe, statusDe, parcelasDe, janela, pixDoMes, pixDivisao,
  totaisPersona, saldoPrestador, baixaDividas, vigenciaEm, liquidoDe, alertasDe, relatorioMes, ffReduz };

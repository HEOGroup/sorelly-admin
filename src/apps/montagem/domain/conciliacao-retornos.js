// Sorelly Admin · montagem — domain/conciliacao-retornos.js
// CONCILIAÇÃO DETERMINÍSTICA ADMIN x DEVMASTER (22/12/2026, Marcus). Funções PURAS (sem rede, sem IA, sem Date.now): recebem os dados já lidos
// e devolvem o estado. Todo dinheiro em CENTAVOS (inteiro). O servidor (src/server/conciliacao-retornos.js) só lê a DevMaster e entrega os dados.
//
// 1) RETORNO: o kit voltou de fato quando, em TODA condicional original do acerto, a soma de dmafk (devolução por peça) + as peças vendidas fecha as peças da condicional.
// 2) PRÓXIMO MÊS: procura, entre as condicionais DA MESMA CLIENTE (abertas ou fechadas, emitidas depois do acerto, em qualquer dia), a que traz exatamente as peças
//    (código + quantidade) e os valores (centavos) das peças que ficaram com a revendedora. Nunca gera condicional.

export function centavos(v){ var n = Number(v); return isFinite(n) ? Math.round(n*100) : null; }
function chave(c){ return String(c||"").trim().toUpperCase(); }
function dia(x){ return String(x||"").slice(0,10); }

// lista de peças esperadas do acerto: [{k:código, c:centavos|null}] (uma por peça; o código pode repetir)
export function pecasEsperadas(r){
  var cod = (r && r.pecasProxCodigos) || [], val = (r && r.pecasProxValores) || [];
  var temVal = Array.isArray(val) && val.length===cod.length;
  return cod.map(function(c, i){ return {k:chave(c), c: temVal ? centavos(val[i]) : null}; }).filter(function(x){ return x.k; });
}
// peças de uma condicional da DevMaster: itens=[{codigo, qtd, valor}] -> [{k, c}] uma por unidade (valor unitário em centavos, SEM agrupar por primeiro preço)
export function pecasDaCond(itens){
  var o = [];
  (itens||[]).forEach(function(x){ var q = Math.max(0, Math.round(Number(x.qtd)||0)), c = centavos(x.valor), k = chave(x.codigo); for(var i=0;i<q;i++) if(k) o.push({k:k, c:c}); });
  return o;
}
function contar(l, comValor){ var m = {}; l.forEach(function(x){ var k = comValor ? x.k+"|"+x.c : x.k; m[k] = (m[k]||0)+1; }); return m; }
function diffMulti(esp, dm){   // {faltam:[], sobram:[]}
  var f = [], s = [];
  Object.keys(esp).forEach(function(k){ var d = esp[k]-(dm[k]||0); for(var i=0;i<d;i++) f.push(k); });
  Object.keys(dm).forEach(function(k){ var d = dm[k]-(esp[k]||0); for(var i=0;i<d;i++) s.push(k); });
  return {faltam:f, sobram:s};
}
function soma(l){ return l.reduce(function(t,x){ return t+(x.c||0); }, 0); }

// compara as peças esperadas com as de UMA condicional. igual = mesmas peças E mesmos valores (centavos).
export function compararPecas(esp, dm){
  var porCod = diffMulti(contar(esp,false), contar(dm,false));
  var codigosIguais = porCod.faltam.length===0 && porCod.sobram.length===0 && dm.length>0;
  var valoresConhecidos = esp.length>0 && esp.every(function(x){ return x.c!=null; });
  var porVal = diffMulti(contar(esp,true), contar(dm,true));
  var valoresIguais = valoresConhecidos && codigosIguais && porVal.faltam.length===0 && porVal.sobram.length===0;
  return {codigosIguais:codigosIguais, valoresConhecidos:valoresConhecidos, valoresIguais:valoresIguais, faltam:porCod.faltam, sobram:porCod.sobram,
    valorEsp: valoresConhecidos ? soma(esp) : null, valorDm: soma(dm), pecasEsp:esp.length, pecasDm:dm.length};
}
// peças em comum (código) entre esperadas e uma condicional: 0..1 da lista esperada
function raiz(k){ return k.replace(/[A-Z]+$/, ""); }   // CL2387 e CL2387D são códigos parecidos: a condicional parece a certa, só que com o código trocado
function cobertura(esp, dm){ if(!esp.length) return 0; var c = {}, n = 0; dm.forEach(function(x){ var r = raiz(x.k); c[r] = (c[r]||0)+1; }); esp.forEach(function(x){ var r = raiz(x.k); if(c[r]>0){ c[r]--; n++; } }); return n/esp.length; }

// ---------- 1) RETORNO ----------
// dmi.conds[n] = {cliente, status, qtditens, qtdvendido, qtdret, fechamento, data}; dmi.ret[n] = {qtd, primeira, ultima, por, local}
// estados: "comprovado" | "parcial" | "nao" | "divergente" | "sem-cond" | "aguardando"
export function retornoDoAcerto(r, kit, dmi){
  var conds = ((r && r.condicionaisSelecionadas)||[]).filter(Boolean).map(String), cod = String((kit && kit.codRev)||"").trim();
  if(!dmi) return {estado:"aguardando", motivos:["Aguardando consulta à DevMaster"]};
  if(!conds.length) return {estado:"sem-cond", motivos:["Acerto sem condicionais registradas"]};
  var motivos = [], tot = 0, comRet = 0, fechadas = 0, ultima = "", por = "", pecas = 0;
  conds.forEach(function(n){
    var c = (dmi.conds||{})[n];
    if(!c){ motivos.push("Condicional "+n+" não achada na DevMaster"); return; }
    if(cod && String(c.cliente).trim()!==cod){ motivos.push("Condicional "+n+" é de outra cliente"); return; }
    tot++;
    var x = (dmi.ret||{})[n] || {qtd:0}, saldo = (Number(c.qtditens)||0) - (Number(c.qtdvendido)||0);
    if(x.qtd>0 && x.qtd >= saldo){ comRet++; pecas += x.qtd; if(dia(x.ultima)>ultima){ ultima = dia(x.ultima); por = x.por||por; } }
    else if(x.qtd>0) motivos.push("Condicional "+n+": retornaram "+x.qtd+" de "+saldo+" peças");
    else if(saldo===0 && c.status==="F") { comRet++; }   // condicional toda vendida: não há o que retornar
    if(c.status==="F") fechadas++;
  });
  if(motivos.some(function(m){ return /não achada|outra cliente/.test(m); })) return {estado:"divergente", motivos:motivos};
  if(tot>0 && comRet===tot) return {estado:"comprovado", data:ultima, por:por, pecas:pecas, fechadas:fechadas===tot, motivos:[]};
  if(comRet>0 || motivos.length) return {estado:"parcial", motivos:motivos.length ? motivos : ["Retorno parcial"]};
  return {estado:"nao", motivos:["Sem retorno registrado na DevMaster"]};
}

// ---------- 2) PRÓXIMO MÊS ----------
// cands = condicionais da MESMA cliente emitidas desde o acerto: [{numero, cliente, data, status, itens:[{codigo,qtd,valor}]}]
// outras = {numero: [ids dos outros acertos que já usam esse número como condicional nova]}
// informada = {numero, itens, cliente} (número digitado/gravado em rec.condNova.numero, lido na DevMaster sem filtrar cliente) ou null
// estados: "nao-aplica" | "localizada" | "incerta" | "duplicidade" | "divergente" | "distribuida" | "pendente" | "sem-retorno" | "aguardando"
export function condNovaDoAcerto(r, kit, cands, opc){
  opc = opc || {};
  var esp = pecasEsperadas(r), cod = String((kit && kit.codRev)||"").trim(), outras = opc.outras || {};
  if(!esp.length) return {estado:"nao-aplica"};
  if(opc.semDm) return {estado:"aguardando", motivos:["Aguardando consulta à DevMaster"]};
  var motivos = [], inf = opc.informada || null;
  if(inf && inf.numero){
    if(cod && inf.cliente && String(inf.cliente).trim()!==cod) motivos.push("O número "+inf.numero+" informado pertence a outra revendedora");
    else if(!inf.itens || !inf.itens.length) motivos.push("O número "+inf.numero+" não tem peças na DevMaster");
  }
  var data0 = dia(r.data), lista = (cands||[]).filter(function(c){ return !c.cancelada && (!cod || String(c.cliente).trim()===cod) && dia(c.data) >= data0; });
  var originais = {}; ((r.condicionaisSelecionadas)||[]).forEach(function(n){ originais[String(n)] = 1; });
  lista = lista.filter(function(c){ return !originais[String(c.numero)]; });
  var avaliadas = lista.map(function(c){ var dm = pecasDaCond(c.itens), cmp = compararPecas(esp, dm); return {numero:String(c.numero), data:dia(c.data), status:c.status, cmp:cmp, cob:cobertura(esp, dm), usada:(outras[String(c.numero)]||[]).filter(function(id){ return id!==r.id; })}; });
  var exatas = avaliadas.filter(function(a){ return a.cmp.codigosIguais && (a.cmp.valoresIguais || !a.cmp.valoresConhecidos); });
  var comValor = exatas.filter(function(a){ return a.cmp.valoresIguais; }), livres = exatas.filter(function(a){ return !a.usada.length; });
  var resumo = function(a){ return {numero:a.numero, data:a.data, status:a.status, pecas:a.cmp.pecasDm, valor:a.cmp.valorDm, faltam:a.cmp.faltam, sobram:a.cmp.sobram}; };
  if(exatas.length===1 && !exatas[0].usada.length){
    var u = exatas[0];
    return {estado: u.cmp.valoresIguais ? "localizada" : "incerta", numero:u.numero, data:u.data, pecas:u.cmp.pecasDm, valor:u.cmp.valorDm, motivos: u.cmp.valoresIguais ? [] : ["Peças iguais, mas o valor do acerto não está registrado: confira"]};
  }
  if(exatas.length>1){
    // várias condicionais com a mesma composição: se só UMA é livre (as outras já pertencem a outro acerto da mesma cliente), vale a livre; senão é duplicidade
    if(livres.length===1) return {estado: livres[0].cmp.valoresIguais ? "localizada" : "incerta", numero:livres[0].numero, data:livres[0].data, pecas:livres[0].cmp.pecasDm, valor:livres[0].cmp.valorDm, motivos:[]};
    return {estado:"duplicidade", candidatas:exatas.map(resumo), motivos:["Mais de uma condicional com as mesmas peças: "+exatas.map(function(a){ return a.numero; }).join(", ")]};
  }
  if(exatas.length===1) return {estado:"duplicidade", candidatas:exatas.map(resumo), motivos:["A condicional "+exatas[0].numero+" já pertence a outro acerto"]};
  // peças certas, mas valor diferente (um centavo que seja) = divergente
  var parecidas = avaliadas.filter(function(a){ return a.cob>=0.5; }).sort(function(x,y){ return y.cob-x.cob; });
  // distribuídas em mais de uma condicional: a união das candidatas cobre tudo, sem sobras
  if(parecidas.length>1){
    var uniao = []; parecidas.forEach(function(a){ uniao = uniao.concat(pecasDaCond(lista.filter(function(c){ return String(c.numero)===a.numero; })[0].itens)); });
    var cu = compararPecas(esp, uniao);
    if(cu.codigosIguais && (cu.valoresIguais || !cu.valoresConhecidos)) return {estado:"distribuida", candidatas:parecidas.map(resumo), motivos:["As peças estão divididas em "+parecidas.length+" condicionais: "+parecidas.map(function(a){ return a.numero; }).join(", ")]};
  }
  if(parecidas.length){
    var b = parecidas[0];
    var m = [];
    if(!b.cmp.codigosIguais) m.push("As peças não batem."+(b.cmp.faltam.length ? " Faltam: "+b.cmp.faltam.join(", ")+"." : "")+(b.cmp.sobram.length ? " A mais: "+b.cmp.sobram.join(", ")+"." : ""));
    else m.push("As peças batem, mas o valor não: DevMaster "+b.cmp.valorDm+" centavos e acerto "+b.cmp.valorEsp+" centavos.");
    return {estado:"divergente", numero:b.numero, candidatas:parecidas.slice(0,3).map(resumo), motivos:m.concat(motivos)};
  }
  if(motivos.length) return {estado:"divergente", numero:inf && inf.numero, candidatas:[], motivos:motivos};
  return {estado:"pendente", candidatas:[], motivos:["Nenhuma condicional da revendedora com essas peças"]};
}

// ---------- 3) ETAPA OPERACIONAL (um lugar só) ----------
// conc = {ret:{estado,data,por,...}, prox:{estado,numero,...}} (derivado da DevMaster) ou null
// Mantém SEPARADOS: conferência, bipagem (início/andamento/conclusão), retorno, faturamento e próximo mês. Nunca mexe em valores nem em estoque.
export function etapaOperacional(r, conc){
  var rec = (r && r.recebimento) || {}, fin = r && r.fin;
  var ret = (conc && conc.ret) || null, prox = (conc && conc.prox) || null;
  var faturado = !!(rec.fat || (fin && (fin.k || (typeof fin==="object" && Object.keys(fin).some(function(k){ return !!fin[k]; })))));
  var retDm = !!(ret && ret.estado==="comprovado") || !!rec.retDm;   // rec.retDm = carimbo gravado pela sincronização
  var bipConcl = !!rec.bip, bipIni = !!rec.bipIni && !bipConcl;
  var retornoFeito = bipConcl || retDm || !!rec.encDm;
  var temProx = ((r && r.pecasProxCodigos)||[]).length>0;
  var proxOk = !temProx || (prox ? (prox.estado==="localizada" || prox.estado==="incerta") : !!(rec.condNova && rec.condNova.numero));
  var etapa;
  if(rec.encDm) etapa = "Finalizado";
  else if(faturado) etapa = "Faturado";
  else if(bipConcl || (retDm && rec.ok)) etapa = "Aguardando faturamento";   // retorno comprovado na DevMaster sem conferência continua em conferência: as etapas são separadas
  else if(bipIni) etapa = "Bipagem em andamento";
  else if(rec.ok) etapa = "Aguardando bipagem";
  else if(rec.inicioTs) etapa = "Em conferência";
  else etapa = "Aguardando conferência";
  return {etapa:etapa, conferido:!!rec.ok, faturado:faturado,
    retorno:{feito:retornoFeito, origem: bipConcl ? "admin" : retDm ? "devmaster" : rec.encDm ? "devmaster" : "", por: bipConcl ? (rec.bip.por||"") : retDm ? ((ret && ret.por) || (rec.retDm && rec.retDm.por) || "") : "", data: bipConcl ? String(rec.bip.ts||"").slice(0,10) : retDm ? ((ret && ret.data) || (rec.retDm && rec.retDm.data) || "") : (rec.encDm && rec.encDm.fechamento) || "", sincronizado: !bipConcl && retornoFeito, andamento:bipIni},
    proxMes:{aplica:temProx, estado: temProx ? (prox ? prox.estado : (rec.condNova && rec.condNova.numero ? "localizada" : "pendente")) : "nao-aplica", numero: (prox && prox.numero) || (rec.condNova && rec.condNova.numero) || "", ok:proxOk},
    naFila: !!(r && r.origem!=="interno" && rec.ok && !retornoFeito)};
}

// bipagem pode CONCLUIR? (retorno comprovado na DevMaster dispensa a bipagem manual; o Próximo mês continua separado)
export function bipagemLiberada(r, rec, conc){
  var prox = (r && r.pecasProxCodigos) || [];
  var retDm = !!(conc && conc.ret && conc.ret.estado==="comprovado");
  if(retDm) return {ok:false, motivo:"O retorno já está comprovado na DevMaster", jaFeito:true};
  if(!rec || !rec.ok) return {ok:false, motivo:"Termine a conferência antes de bipar o retorno"};
  if(prox.length>0){
    var p = conc && conc.prox, st = p && p.estado;
    if(st==="localizada" || st==="incerta") return {ok:true, motivo:""};
    if(rec.condNova && rec.condNova.numero && rec.condNova.conferida) return {ok:true, motivo:""};
    return {ok:false, motivo: st==="sem-retorno" ? "Faça o retorno na DevMaster e gere a condicional nova com as peças do próximo mês. O sistema reconhece sozinho" : st==="divergente" ? "A condicional nova não bate com as peças do próximo mês. Veja a aba Próximo mês" : st==="duplicidade" ? "Há mais de uma condicional com essas peças. Veja a aba Próximo mês" : "Gere a condicional nova na DevMaster. O sistema a reconhece sozinho; se não aparecer, digite o número na aba Próximo mês"};
  }
  return {ok:true, motivo:""};
}

// ---------- ÚLTIMA CONSULTA (memória da aba; a tela carrega de /api/consolidado/conciliacao e a fila lê daqui) ----------
var ATUAL = {};
export function setConciliacao(m){ ATUAL = m || {}; }
export function conciliacaoDe(id){ return ATUAL[id] || null; }
// texto curto do Próximo mês para a tabela e a ficha
export function textoProxMes(rec, conc){
  var p = conc && conc.prox ? conc.prox : null, st = p && p.estado;
  if(st==="localizada") return "Condicional "+p.numero;
  if(st==="incerta") return "Condicional "+p.numero+" · confirmar valor";
  if(st==="divergente") return "Divergente";
  if(st==="duplicidade") return "Possível duplicidade";
  if(st==="distribuida") return "Em várias condicionais";
  if(st==="sem-retorno") return "Aguardando retorno";
  if(st==="aguardando") return "Consultando DevMaster";
  if(rec && rec.condNova && rec.condNova.numero) return "Condicional "+rec.condNova.numero;
  return "Pendente";
}

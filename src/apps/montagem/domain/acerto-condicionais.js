// Sorelly Admin · montagem — domain/acerto-condicionais.js
// CONDICIONAIS DO ACERTO LANÇADO À MÃO (29/12/2026, Marcus). Regras puras: a janela, o servidor (src/server/acerto-condicionais.js) e a futura importação em lote usam as mesmas.
// Números medidos em 1.086 acertos reais de dezembro (só leitura):
//   · as condicionais que fecharam de 1 dia antes a 7 dias depois do atendimento são as do acerto em 1.013 de 1.027 casos: por isso são SUGERIDAS, nunca gravadas sem a pessoa ver;
//   · o valor da nota da DevMaster só é igual ao valor do acerto em 62 de 926: por isso aparece só para conferir e nunca preenche o valor.
// A condicional ABERTA nunca é sugerida como a do acerto.

export var numero = function(t){ return String(t==null ? "" : t).replace(/\D/g, "").replace(/^0+/, ""); };
export var cod6 = function(t){ var n = numero(t); return n ? n.padStart(6, "0") : ""; };   // como a DevMaster escreve
export var numerosDe = function(t){ return (Array.isArray(t) ? t : String(t==null ? "" : t).split(/\D+/)).map(cod6).filter(function(x, i, a){ return x && a.indexOf(x)===i; }); };
export var limpaNome = function(t){ return String(t||"").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim(); };
var dia = function(d){ return Math.round(new Date(String(d||"").slice(0, 10)+"T12:00:00Z").getTime()/86400000); };
var br = function(d){ return String(d||"").slice(0, 10).split("-").reverse().join("/"); };
var ehData = function(d){ return /^\d{4}-\d{2}-\d{2}$/.test(d||""); };
var FORA_DO_KIT = ["Expositor", "Encomenda"], KIT = ["Kit principal", "Kit novo"];
export var ehDeKit = function(c){ return FORA_DO_KIT.indexOf(c.tipo)<0; };
var pedeAcerto = function(tipo){ return tipo==="acerto" || tipo==="sem_kit" || tipo==="saiu"; }, pedeNova = function(tipo){ return tipo!=="saiu" && tipo!=="sem_kit"; };   // sem_kit (29/12/2026): acerto sem kit novo

// A mesma pessoa tem mais de um código na DevMaster (cadastro do Agendamento, campo grupo)
export function mesmaRep(reps, a, b){
  if(String(a||"")===String(b||"")) return true;
  var g = function(c){ var r = (reps||[]).find(function(x){ return x && String(x.codigo)===String(c); }); return r && r.grupo ? r.grupo : ""; };
  return !!g(a) && g(a)===g(b);
}
// Um dígito a mais, a menos, trocado ou dois vizinhos invertidos
export function parecidos(a, b){
  a = numero(a); b = numero(b); if(!a || !b || a===b || Math.abs(a.length-b.length)>1) return false;
  if(a.length===b.length){ var d = []; for(var i = 0; i<a.length; i++) if(a[i]!==b[i]) d.push(i); return d.length===1 || (d.length===2 && d[1]===d[0]+1 && a[d[0]]===b[d[1]] && a[d[1]]===b[d[0]]); }
  var m = a.length>b.length ? a : b, n = a.length>b.length ? b : a; for(var j = 0; j<m.length; j++) if(m.slice(0, j)+m.slice(j+1)===n) return true; return false;
}
// lista = condicionais da revendedora [{n, tipo, st, emissao, fech, rep, repNome, vendido}]
export function sugerirCondicionais(lista, f){
  var o = {conds:[], novas:[]}; if(!ehData(f.atendimento)) return o;
  var D = dia(f.atendimento), kit = (lista||[]).filter(ehDeKit);
  if(pedeAcerto(f.tipo)) o.conds = kit.filter(function(c){ var x = c.fech ? dia(c.fech)-D : 99; return c.st!=="A" && x>=-1 && x<=7 && dia(c.emissao)<D-3; }).map(function(c){ return c.n; }).sort();
  if(pedeNova(f.tipo)){ var ns = kit.filter(function(c){ return (f.tipo==="reposicao" ? c.tipo.indexOf("Reposição")===0 : KIT.indexOf(c.tipo)>=0) && Math.abs(dia(c.emissao)-D)<=7 && o.conds.indexOf(c.n)<0; }); if(ns.length===1) o.novas = [ns[0].n]; }
  return o;
}
// Representante das condicionais escolhidas (ou, sem escolha, das abertas de kit). Só devolve quando todas são da mesma pessoa e ela está no cadastro.
export function repDasCondicionais(lista, conds, novas, reps){
  var esc = (lista||[]).filter(function(c){ return conds.concat(novas).indexOf(c.n)>=0; }), us = (esc.length ? esc : (lista||[]).filter(function(c){ return c.st==="A" && ehDeKit(c); }));
  if(!us.length || !us.every(function(c){ return mesmaRep(reps, c.rep, us[0].rep); })) return "";
  return (reps||[]).some(function(r){ return String(r.codigo)===String(us[0].rep); }) ? us[0].rep : "";
}

// CONFERÊNCIA. f = {codRev, rev, rep, repCod, tipo, atendimento, data, conds, novas, valor}
// base = {cliente:{cod, nome}|null, lista:[condicionais dela], outras:{numero: condicional de outra cliente}, reps}
// → {bloqueios:[txt], divergencias:[{k, txt}], avisos:[txt]}. Bloqueio não salva. Divergência só salva com motivo, que fica no histórico.
export function conferirManual(f, base){
  var B = [], G = [], A = [], lista = base.lista||[], conds = pedeAcerto(f.tipo) ? numerosDe(f.conds) : [], novas = pedeNova(f.tipo) ? numerosDe(f.novas) : [], usa = conds.concat(novas);
  if(!base.cliente) return {bloqueios:["Escolha a revendedora na lista"], divergencias:[], avisos:[]};
  if(limpaNome(f.rev)!==limpaNome(base.cliente.nome)) B.push("O código "+base.cliente.cod+" é de "+base.cliente.nome);
  var achar = function(n){ return lista.find(function(c){ return c.n===n; }); };
  usa.forEach(function(n){ if(achar(n)) return;
    var par = lista.filter(function(c){ return usa.indexOf(c.n)<0 && ehDeKit(c) && parecidos(c.n, n); }).map(function(c){ return c.n; }), o = (base.outras||{})[n];
    B.push((numero(n).length>6 ? "O número "+numero(n)+" não é de condicional" : !o ? "A DevMaster não tem a condicional "+n : "A condicional "+n+" é de "+o.nome+" (cliente "+o.cliente+"), emitida em "+br(o.emissao))+(par.length ? ". Parecida, desta revendedora: "+par.join(", ") : "")); });
  conds.filter(function(n){ return novas.indexOf(n)>=0; }).forEach(function(n){ B.push("A condicional "+n+" está como do acerto e como nova"); });
  var cs = conds.map(achar).filter(Boolean), ns = novas.map(achar).filter(Boolean), D = ehData(f.atendimento) ? dia(f.atendimento) : null, g = function(k, txt){ G.push({k:k, txt:txt}); };
  if(f.repCod) cs.concat(cs.length ? [] : ns).filter(function(c){ return !mesmaRep(base.reps, c.rep, f.repCod); }).slice(0, 1).forEach(function(c){ g("rep", "Na DevMaster, a condicional "+c.n+" é de "+(c.repNome || c.rep || "outra representante")); });
  cs.forEach(function(c){
    if(!ehDeKit(c)) g("tipo:"+c.n, "A condicional "+c.n+" é de "+c.tipo.toLowerCase());
    if(c.st==="A") g("aberta:"+c.n, "A condicional "+c.n+" ainda está aberta na DevMaster");
    if(D!=null && dia(c.emissao)>D) g("depois:"+c.n, "A condicional "+c.n+" foi emitida em "+br(c.emissao)+", depois do atendimento");
    else if(D!=null && c.fech && (dia(c.fech)-D<-1 || dia(c.fech)-D>10)) g("fech:"+c.n, "A condicional "+c.n+" fechou em "+br(c.fech)+", longe do atendimento"); });
  var temKit = ns.some(ehDeKit);   // expositor entregue junto com o kit é normal; sozinho pede motivo
  ns.forEach(function(c){ if(!ehDeKit(c) && !temKit) g("tipo:"+c.n, "A condicional "+c.n+" é de "+c.tipo.toLowerCase());
    if(D!=null && Math.abs(dia(c.emissao)-D)>15) g("nova:"+c.n, "A condicional nova "+c.n+" foi emitida em "+br(c.emissao)+", longe do atendimento"); });
  var vend = cs.reduce(function(t, c){ return t+(c.vendido||0); }, 0);
  if(cs.length && cs.length===conds.length && cs.every(function(c){ return c.st!=="A"; }) && f.valor>vend+0.009) g("valor", "O acerto passa do vendido na DevMaster");
  var junto = lista.filter(function(c){ return ehDeKit(c) && c.fech && usa.indexOf(c.n)<0 && cs.some(function(x){ return x.fech===c.fech; }); }).map(function(c){ return c.n; });
  if(junto.length) A.push(junto.join(", ")+(junto.length>1 ? " fecharam" : " fechou")+" no mesmo dia e "+(junto.length>1 ? "ficaram" : "ficou")+" de fora");
  // acerto lançado sem entrega, mas a DevMaster tem condicional nova dela na mesma data: só avisa
  if(pedeAcerto(f.tipo) && !pedeNova(f.tipo) && D!=null){ var sg = sugerirCondicionais(lista, Object.assign({}, f, {tipo:"acerto"})).novas; if(sg.length) A.push("A DevMaster tem a condicional nova "+sg[0]+", emitida em "+br(achar(sg[0]).emissao)); }
  return {bloqueios:B, divergencias:G, avisos:A};
}
// O que a conferência leu: se um destes muda, precisa conferir de novo
export function assinaturaConferida(f){ return JSON.stringify([numero(f.codRev), limpaNome(f.rev), String(f.repCod||""), f.tipo, f.atendimento||"", numerosDe(f.conds).slice().sort(), numerosDe(f.novas).slice().sort(), Math.round((f.valor||0)*100)]); }

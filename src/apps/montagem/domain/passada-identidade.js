// Sorelly Admin · montagem — domain/passada-identidade.js
// IDENTIDADE DA PASSADA DA MAQUININHA (29/12/2026). Só regra, sem tela e sem estado próprio.
// Defeito corrigido: a passada automática ("Maquininha única: já pago") era reconhecida só pela POSIÇÃO da linha no acerto
// (origem "LF:<acerto>#<posição>"). Apagar ou mover uma linha acima mudava a posição e nascia outra passada; a antiga ficava.
// Um acerto com UMA linha de débito gerou três passadas. E qualquer linha "Maquininha única" virava "Getnet" da Pontual,
// mesmo quando o destino era a maquininha de outra empresa.
// Agora:
//  1) a origem continua "LF:<acerto>#<posição ou pid>" (as outras telas leem esse formato), mas a posição ACOMPANHA a linha:
//     antes de criar, cada linha é casada com a passada que já existe (mesma chave, identidade forte, mesmo valor, mesma posição);
//  2) só nasce passada quando o destino da linha é comprovadamente maquininha da Pontual (cadastro de meios); nunca "se não é Cielo, é Getnet";
//  3) passada automática nova (campo idt) cuja linha deixou de existir sai da lista e fica guardada em pf.mqRetiradas (rastro);
//  4) passada antiga (sem idt), mês já fechado ou caso ambíguo: nada é criado nem apagado; a passada ganha o campo `revisar` com o motivo;
//  5) passada lançada à mão nunca é apagada nem alterada por aqui.
// Nome + valor + data NÃO é prova de duplicidade: duas linhas iguais no mesmo acerto continuam sendo duas passadas.

var ISO = /^\d{4}-\d{2}-\d{2}$/, RE_LF = /^LF:(.+)#([^#]+)$/;
var AUTO_MAQ_UNICA = "Maquininha única: já pago";
var MARCA = {getnet:"Getnet", cielo:"Cielo"};
var OUTRA_EMPRESA = /\bcnpj\s*\d|\b(serenity|sicredi|bradesco|itau|stone|pagseguro|pagbank|sumup|e-?sitef|mercado pago)\b/;
// motivos gravados em `revisar` por este arquivo (só estes são limpos sozinhos quando a passada volta a ter linha)
var REV = {
  orfa:"Linha de origem não existe mais no acerto: conferir e retirar se for cópia",
  outra:"Linha de origem não é maquininha da Pontual: conferir e retirar",
  ambigua:"Mais passadas que linhas com o mesmo valor neste acerto: conferir qual é a verdadeira",
  fechado:"A linha de origem mudou depois do fechamento do mês: conferir o valor",
  cancelado:"Acerto de origem cancelado: conferir e retirar"
};
var MOTIVOS_AUTO = Object.keys(REV).map(function(k){ return REV[k]; });

function cent(v){ return Math.round((Number(v) || 0)*100); }
function norm(t){ return String(t == null ? "" : t).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim(); }
function prim(t){ return norm(t).split(" ")[0]; }
function dias(a, b){ return Math.abs((Date.parse(a+"T12:00:00")-Date.parse(b+"T12:00:00"))/864e5); }
function arquivoDe(u){ var m = /ar_[0-9a-f]{8,}(?:\.[a-z0-9]+)?/i.exec(String(u || "")); return m ? m[0].toLowerCase() : ""; }
function brl(v){ return "R$ "+(Number(v) || 0).toFixed(2).replace(".", ",").replace(/\B(?=(\d{3})+(?!\d))/g, "."); }

// adquirentes das maquininhas ATIVAS da Pontual no cadastro de meios. Sem o cadastro carregado valem as duas conhecidas (Getnet e Cielo).
function adquirentesPontual(meios){
  if(!Array.isArray(meios) || !meios.length) return ["getnet", "cielo"];
  return meios.filter(function(m){ return m && m.tipo==="MAQUININHA" && norm(m.dono)==="pontual" && m.ativo!==false; }).map(function(m){ return norm(m.adquirente || m.nome); }).filter(function(a){ return !!MARCA[a]; });
}
// O destino escrito na linha é maquininha da Pontual? {ok, marca} ou {ok:false, motivo}. Texto de outra empresa (CNPJ, Serenity, Sicredi...) ou sem adquirente da Pontual = não.
function destinoPontual(descricao, meios){
  var t = norm(descricao); if(!t) return {ok:false, motivo:"sem destino"};
  if(OUTRA_EMPRESA.test(t)) return {ok:false, motivo:"destino de outra empresa"};
  var outros = (Array.isArray(meios) ? meios : []).filter(function(m){ return m && (m.tipo==="MAQUININHA" || m.tipo==="LINK") && norm(m.dono)!=="pontual"; }).map(function(m){ return norm(m.nome); }).filter(function(n){ return n.length>=5; });
  if(outros.some(function(n){ return t.indexOf(n)>=0; })) return {ok:false, motivo:"maquininha ou link de outra empresa"};
  var adq = adquirentesPontual(meios).filter(function(a){ return new RegExp("\\b"+a+"\\b").test(t); });
  if(adq.length!==1) return {ok:false, motivo:adq.length ? "duas adquirentes no destino" : "destino sem maquininha da Pontual"};
  return {ok:true, marca:MARCA[adq[0]]};
}
// Marca da passada que o reducer vai gravar. it.marca vem de quem já conferiu o cadastro (sincMaqUnica).
// Cartão confirmado no Direcionar chega sem marca: o destino já é o fornecedor da maquininha; texto de outra empresa não entra, e sem adquirente no texto fica Getnet com `maqPresumida`.
function marcaDoItem(it){
  if(it && (it.marca==="Getnet" || it.marca==="Cielo")) return {marca:it.marca};
  var t = norm(it && it.conta); if(OUTRA_EMPRESA.test(t)) return null;
  if(/\bcielo\b/.test(t)) return {marca:"Cielo"}; if(/\bgetnet\b/.test(t)) return {marca:"Getnet"};
  return {marca:"Getnet", presumida:true};
}

// IDENTIDADE FORTE: autorização ou NSU + adquirente + data (o mesmo código repete entre adquirentes e entre dias), e o arquivo do comprovante.
function fortesDe(o){
  if(!o) return [];
  if(Array.isArray(o.idf)) return o.idf.slice();
  var out = [], adq = norm(o.adquirente || o.maq).replace("link de pagamento ", ""), data = ISO.test(o.data || "") ? o.data : "";
  if(!adq && (o.aut || o.nsu) && o.origemPix && !o.id){ var mO = marcaDoItem(o); if(mO) adq = norm(mO.marca); }   // item do Direcionar com autorização/NSU da origem (rodada 2): a adquirente é a mesma que a passada vai receber
  [o.aut, o.nsu].forEach(function(c){ var k = norm(c).replace(/[^a-z0-9]/g, ""); if(k && adq && data && out.indexOf("aut:"+adq+":"+data+":"+k)<0) out.push("aut:"+adq+":"+data+":"+k); });
  var arq = arquivoDe(o.arq || o.arqData || o.arqNome); if(arq) out.push("arq:"+arq);
  return out;
}
function fortesDaLinha(l, pt, marca, data){
  var ia = (pt && pt.ia) || {}, lote = pt && pt.comprovanteLote;   // comprovante de lote serve a várias linhas: não identifica uma
  return fortesDe({aut:l.aut || (pt && pt.aut) || ia.autorizacao || ia.aut, nsu:l.nsu || (pt && pt.nsu) || ia.nsu, maq:marca, data:data, arq:lote ? "" : pt && pt.comprovante && pt.comprovante.url});
}
function mesmaForte(a, b, soCodigo){ return a.some(function(f){ return (!soCodigo || f.indexOf("aut:")===0) && b.indexOf(f)>=0; }); }

// A passada que vai nascer já existe? Mesma origem, ou mesma autorização/NSU + adquirente + data.
function passadaRepetida(lista, it){
  var f = fortesDe(it);
  return (lista || []).some(function(p){ return !!p && ((!!it.origemPix && p.origemPix===it.origemPix) || (f.length && mesmaForte(f, fortesDe(p), true))); });
}
// campos de identidade que a passada automática nova leva
function extrasPassada(it, m){
  var x = {}; if(it.idt) x.idt = it.idt; var f = fortesDe(it); if(f.length) x.idf = f; if(m && m.presumida) x.maqPresumida = true; return x;
}
// Lançamento à mão (mq_passada_add). Com identidade forte repetida: recusa (código) ou pede confirmação (arquivo: um arquivo pode ter dois cupons).
// Sem identidade forte: nunca bloqueia; devolve só o aviso quando há outra com o mesmo primeiro nome, valor e data.
function conferirNovaPassada(lista, dados, a){
  var f = fortesDe({aut:a && a.aut, nsu:a && a.nsu, arq:a && (a.arq || a.arqData || a.arqNome), maq:dados.maq, data:dados.data}), cod = null, arq = null, par = null;
  (lista || []).forEach(function(p){ if(!p) return; var fp = fortesDe(p);
    if(f.length && !cod && mesmaForte(f, fp, true)) cod = p;
    if(f.length && !arq && mesmaForte(f, fp, false)) arq = p;
    if(!par && p.data===dados.data && cent(p.valor)===cent(dados.valor) && prim(p.rev)===prim(dados.rev)) par = p; });
  if(cod) return {recusa:"Esta autorização já está na passada nº "+cod.id+" ("+brl(cod.valor)+", "+cod.maq+"). Nada foi lançado.", idf:f};
  if(arq && !(a && a.forcar)) return {recusa:"Este comprovante já está na passada nº "+arq.id+" ("+brl(arq.valor)+"). Lançar mesmo assim?", confirmar:true, idf:f};
  return {idf:f, aviso:par ? "Parecida com a passada nº "+par.id+" (mesmo nome, valor e data): conferir se não é a mesma" : ""};
}

// ---------- plano de reconciliação da "Maquininha única" (puro: não muda nada) ----------
// o = {passadas, lancFin, meios, desde, dataDe(acerto), fechado(mes), bandDe(linha), parcDe(linha), soCriar, mudou(acerto)}
// mudou (opcional): diz se ESTA ação mexeu no acerto. Passada sem linha só sai da lista no acerto mexido; nos outros fica marcada para revisão (a cópia do acerto na tela pode estar atrasada).
// Devolve {criar:[itens do pix_dir.mq], reconc:{mover, mudar, retirar, revisar, limpar} | null}.
function planoMaqUnica(o){
  var passadas = o.passadas || [], meios = o.meios || null, desde = o.desde || "", fechado = o.fechado || function(){ return false; };
  var criar = [], mover = [], mudar = [], retirar = [], revisar = [], limpar = [], porAcerto = {};
  passadas.forEach(function(p){ var m = RE_LF.exec(String((p && p.origemPix) || "")); if(m) (porAcerto[m[1]] = porAcerto[m[1]] || []).push({p:p, pos:m[2], cent:cent(p.valor), legado:!p.idt}); });
  var ref = function(p){ return {id:p.id, origemPix:p.origemPix, valor:p.valor, data:p.data}; };
  var marcar = function(z, motivo){ var okR = z.p.revOk && z.p.revOk.revisar; if(okR && okR.valor===motivo) return;   /* conferida e mantida na Revisão: não marca de novo pelo mesmo motivo */ if(z.p.revisar!==motivo) revisar.push(Object.assign(ref(z.p), {motivo:motivo})); };
  (o.lancFin || []).forEach(function(x){
    if(!x || !x.id || /\bteste\b/i.test(x.nome || "")) return;   // lançamento de teste não entra
    var P = porAcerto[x.id] || [], L = [], espera = false, outraEmp = {};
    if(!x.cancelado) (x.linhas || []).forEach(function(l, li){
      if(!l || l.auto!==AUTO_MAQ_UNICA || l.isento || !(l.valor>0) || (l.forma!=="credito" && l.forma!=="debito")) return;
      var pt = (l.partes || [])[0] || {}, pos = String(l.pid || li), dest = destinoPontual(pt.descricao, meios); if(!dest.ok){ outraEmp[pos] = 1; return; }
      var data = ISO.test(l.data || "") ? l.data : o.dataDe(x); if(!ISO.test(data || "") || data<desde) return;
      var pend = l.enviada===false || (l.partes || []).some(function(q){ return q && q.pend; }); if(pend) espera = true;   // linha alterada e ainda pendente espera
      L.push({l:l, li:li, pos:pos, cent:cent(l.valor), data:data, pt:pt, marca:dest.marca, pend:pend, fortes:fortesDaLinha(l, pt, dest.marca, data)});
    });
    if(!P.length && !L.length) return;
    var livreL = L.slice(), livreP = P.slice(), pares = [];
    var casa = function(a, b, tipo){ pares.push({a:a, b:b, tipo:tipo}); livreL.splice(livreL.indexOf(a), 1); livreP.splice(livreP.indexOf(b), 1); };
    // 1) mesma chave: pid (representante) ou mesma posição com o mesmo valor
    livreL.slice().forEach(function(a){ var b = livreP.filter(function(z){ return z.pos===a.pos && (a.l.pid || z.cent===a.cent); })[0]; if(b) casa(a, b, "igual"); });
    // 2) identidade forte (autorização/NSU ou arquivo do comprovante), quando só uma passada tem
    livreL.slice().forEach(function(a){ if(!a.fortes.length) return; var c = livreP.filter(function(z){ return mesmaForte(a.fortes, fortesDe(z.p), false); }); if(c.length===1) casa(a, c[0], "forte"); });
    // 3) mesmo valor: a linha mudou de posição. Mais passadas ANTIGAS que linhas = ambíguo: não cria nem apaga, marca para revisão
    var vistos = {}; livreL.slice().forEach(function(a0){ var c = a0.cent; if(vistos[c]) return; vistos[c] = 1;
      var ls = livreL.filter(function(a){ return a.cent===c; }), ps = livreP.filter(function(z){ return z.cent===c; }); if(!ps.length) return;
      if(ps.length>ls.length && ps.some(function(z){ return z.legado; })){ ps.forEach(function(z){ marcar(z, REV.ambigua); livreP.splice(livreP.indexOf(z), 1); }); ls.forEach(function(a){ livreL.splice(livreL.indexOf(a), 1); }); return; }
      ls.forEach(function(a){ var cs = livreP.filter(function(z){ return z.cent===c; }); if(!cs.length) return;
        cs.sort(function(u, v){ var du = Math.abs((parseInt(u.pos, 10) || 0)-a.li), dv = Math.abs((parseInt(v.pos, 10) || 0)-a.li); return du-dv || (u.p.id-v.p.id); }); casa(a, cs[0], "moveu"); });
    });
    // 4) mesma posição com outro valor: a linha foi editada
    livreL.slice().forEach(function(a){ var b = livreP.filter(function(z){ return z.pos===a.pos; })[0]; if(b) casa(a, b, "valor"); });
    // 5) sobrou uma linha e uma passada: é a mesma, editada e movida
    if(livreL.length===1 && livreP.length===1) casa(livreL[0], livreP[0], "valor");

    pares.forEach(function(q){ var a = q.a, p = q.b.p, chave = "LF:"+x.id+"#"+a.pos, mes = String(p.data || "").slice(0, 7); if(a.pend) return;
      if(p.origemPix!==chave) mover.push(Object.assign(ref(p), {para:chave, lf:lfDe(x, a)}));
      if(cent(p.valor)!==a.cent){ if(fechado(mes)) marcar(q.b, REV.fechado); else mudar.push(Object.assign(ref(p), {novo:a.l.valor})); }
      else if(p.revisar && MOTIVOS_AUTO.indexOf(p.revisar)>=0) limpar.push(ref(p)); });
    livreL.forEach(function(a){ if(a.pend) return;
      var manual = passadas.some(function(p){ return p && !p.origemPix && prim(p.rev)===prim(x.nome) && Math.abs(p.valor-a.l.valor)<=0.15 && dias(p.data, a.data)<=3; }); if(manual) return;   // já lançado à mão: vale o manual
      criar.push({origemPix:"LF:"+x.id+"#"+a.pos, idt:"mu2:"+x.id+":"+(a.l.pid || (a.l.forma==="debito" ? "d" : "c")+a.cent), idf:a.fortes, lf:lfDe(x, a), rev:x.nome, valor:a.l.valor, data:a.data, via:"maquininha", marca:a.marca, conta:a.pt.descricao || "",
        band:a.pt.band || (o.bandDe ? o.bandDe(a.l) : ""), parc:a.pt.parc || (o.parcDe ? o.parcDe(a.l) : "") || (a.l.forma==="debito" ? "DÉBITO" : "")}); });
    if(espera) return;   // há linha em edição neste acerto: as passadas sem linha esperam
    livreP.forEach(function(z){ var mes = String(z.p.data || "").slice(0, 7), motivo = x.cancelado ? REV.cancelado : outraEmp[z.pos] ? REV.outra : REV.orfa;
      if(z.p.mantida) return;   /* restaurada por uma pessoa na Revisão: não sai de novo sozinha */ if(z.legado || fechado(mes) || (o.mudou && !o.mudou(x))) marcar(z, motivo); else retirar.push(Object.assign(ref(z.p), {motivo:motivo})); });
  });
  if(o.soCriar) return {criar:criar, reconc:null};   // chegada de dados do servidor: tela atrasada não mexe no que já existe
  var n = mover.length+mudar.length+retirar.length+revisar.length+limpar.length;
  return {criar:criar, reconc:n ? {mover:mover, mudar:mudar, retirar:retirar, revisar:revisar, limpar:limpar} : null};
}
function lfDe(x, a){ return x.origem==="rep" && a.l.pid ? {repId:x.id, pid:a.l.pid} : x.internoId ? {internoId:x.internoId, li:a.li, k:0} : null; }

// ---------- aplica o plano no pf (muda o pf; chamado só pelo pfReduz, op "mq_passada_reconc") ----------
// h = {hoje, soma(pf, mes), sincBruto(pf, mes, somaAntes)}. Cada alvo é achado por número + origem + valor + data: se mudou em outra tela, é pulado.
function aplicarReconcPassadas(pf, a, h){
  var n = {mover:0, mudar:0, retirar:0, revisar:0, limpar:0};
  var alvo = function(r){ var l = (pf.mqPassadas || []).filter(function(p){ return p.id===r.id && p.origemPix===r.origemPix && cent(p.valor)===cent(r.valor) && p.data===r.data; }); return l.length===1 ? l[0] : null; };
  var hist = function(p, t){ p.hist = (p.hist || []).concat([{em:h.hoje, por:a.por || "Automático · maquininha única", antes:t}]); };
  var comBruto = function(p, fn){ var mes = String(p.data || "").slice(0, 7), antes = h.soma(pf, mes); fn(); h.sincBruto(pf, mes, antes); };
  // os alvos são achados ANTES de qualquer troca: duas passadas podem trocar de posição entre si
  var mv = (a.mover || []).map(function(r){ return {r:r, p:alvo(r)}; }), md = (a.mudar || []).map(function(r){ return {r:r, p:alvo(r)}; }),
    rt = (a.retirar || []).map(function(r){ return {r:r, p:alvo(r)}; }), rv = (a.revisar || []).map(function(r){ return {r:r, p:alvo(r)}; }), lp = (a.limpar || []).map(function(r){ return {r:r, p:alvo(r)}; });
  mv.forEach(function(z){ var p = z.p; if(!p || !z.r.para || p.origemPix===z.r.para) return; hist(p, "A linha mudou de posição no acerto: origem "+p.origemPix+" → "+z.r.para); p.origemPix = z.r.para; if(z.r.lf) p.lf = z.r.lf; n.mover++; });
  md.forEach(function(z){ var p = z.p, v = Math.round(Number(z.r.novo)*100)/100; if(!p || !(v>0) || p.origemPix===undefined || !RE_LF.test(p.origemPix) || cent(p.valor)===cent(v)) return;
    comBruto(p, function(){ hist(p, "O valor da linha mudou no acerto: "+brl(p.valor)+" → "+brl(v)); p.valor = v; }); n.mudar++; });
  rt.forEach(function(z){ var p = z.p; if(!p || !p.idt || !RE_LF.test(String(p.origemPix || ""))) return;   // só passada automática nova; manual e antiga nunca saem por aqui
    comBruto(p, function(){ pf.mqPassadas = pf.mqPassadas.filter(function(q){ return q!==p; }); });
    pf.mqRetiradas = (pf.mqRetiradas || []).concat([Object.assign({}, p, {retiradaEm:h.hoje, retiradaPor:a.por || "Automático · maquininha única", retiradaMotivo:z.r.motivo || ""})]); n.retirar++; });
  rv.forEach(function(z){ var p = z.p; if(!p || !z.r.motivo || p.revisar===z.r.motivo) return; p.revisar = z.r.motivo; hist(p, "Marcada para revisão: "+z.r.motivo); n.revisar++; });
  lp.forEach(function(z){ var p = z.p; if(!p || !p.revisar || MOTIVOS_AUTO.indexOf(p.revisar)<0) return; delete p.revisar; hist(p, "Revisão resolvida: a linha de origem voltou a casar"); n.limpar++; });
  var total = n.mover+n.mudar+n.retirar+n.revisar+n.limpar;
  return {n:total, partes:n, msg:[n.mover ? n.mover+" passada(s) acompanharam a linha" : "", n.mudar ? n.mudar+" valor(es) atualizado(s)" : "", n.retirar ? n.retirar+" passada(s) sem linha retirada(s)" : "", n.revisar ? n.revisar+" marcada(s) para revisão" : ""].filter(Boolean).join(" · ")};
}

export { AUTO_MAQ_UNICA, REV, adquirentesPontual, destinoPontual, marcaDoItem, fortesDe, passadaRepetida, extrasPassada, conferirNovaPassada, planoMaqUnica, aplicarReconcPassadas };

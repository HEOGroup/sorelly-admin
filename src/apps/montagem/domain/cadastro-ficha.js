// Sorelly Admin · montagem — domain/cadastro-ficha.js
// CENTRAL DE CADASTROS 2.0 (15/12/2026, Marcus): o que a listagem e a ficha de Pessoas e empresas MOSTRAM. Peça pura, SÓ DE LEITURA.
// Recebe a ficha pronta (domain/cadastro-central.js) e o estado; separa identidade, vínculo, conta e negociação. Não junta pessoas, não grava e não cria saldo:
// os valores vêm das mesmas funções das telas donas (contaForn em Negociações, baixaDividas no Financeiro familiar, chavesDoDestino no Direcionar).
import { numerarioDoContexto } from "@/apps/montagem/domain/elegibilidade-pix";
import { chaveComparavel, docValido, normNome } from "@/apps/montagem/domain/cadastro-central";
import { baixaDividas } from "@/apps/montagem/domain/financeiro-familiar";
import { contaForn, pedidosDoForn } from "@/apps/montagem/domain/pf";
import { chavesDoDestino } from "@/apps/montagem/lib/chave-do-destino";

var unicos = function(l){ return l.filter(function(x, i){ return x && l.indexOf(x)===i; }); };
var porId = function(l){ var m = {}; (l || []).forEach(function(x){ m[x.id] = x; }); return m; };
var eLista = function(l){ return l.length<2 ? l.join("") : l.slice(0, -1).join(", ")+" e "+l[l.length-1]; };
var UM = {"Funcionários":"Funcionário", "Prestadores de serviço":"Prestador de serviço", "Prestadores familiares":"Prestador familiar", "Produção Casa":"Produção Casa", "Representantes":"Representante", "Fornecedores":"Fornecedor", "Sócios e familiares":"Sócio ou familiar", "Empresas do grupo":"Empresa do grupo"};
var GENERICO = {"Destino de pagamento":1, "Ficha de chave Pix":1, "Prestador de serviço":1, "Prestador da Família":1, "Prestador da família":1, "Prestador":1, "Pessoal":1, "Outros":1, "Destino do Direcionar":1};
var TECNICA = {"Chaves Pix":1, "Destinos de pagamento":1, "Chaves das contas (Pix)":1, "Contas da família":1};

/** índice do estado, montado uma vez para todas as fichas */
function indiceDoEstado(s){
  var ff = s.ff || {}, cp = s.cp || {}, ix = {s:s, prest:porId(ff.prest), persona:porId(ff.personas), conta:porId(ff.contasBanc), destino:porId(cp.destinos), forn:porId((s.pf || {}).fornecedores), casa:porId((s.pr || {}).pessoasCasa), chaves:cp.chaves || {}, func:cp.func || {}, bloco:porId((s.saldosContas || {}).blocos), memo:{}};
  ix.chavesDo = function(d){ if(!ix.memo[d.id]){ try{ ix.memo[d.id] = chavesDoDestino(s, d).map(function(k){ return chaveComparavel(k.chave); }); }catch(x){ ix.memo[d.id] = []; } } return ix.memo[d.id]; };   // a MESMA regra do Direcionar diz qual chave cada destino usa
  return ix;
}
var partes = function(rid){ var i = rid.indexOf(":"); return [rid.slice(0, i), rid.slice(i+1)]; };
var nomePersona = function(ix, id){ return (ix.persona[id] || {}).nome || ""; };
// "Contas da família": conta de pessoa = pessoal; conta de prestador = o sócio responsável por ele
function contextoDoRid(ix, f, rid){
  var p = partes(rid), t = p[0], id = p[1], d;
  if(t==="ff.personas") return "Pessoal";
  if(t==="ff.prest") return nomePersona(ix, (ix.prest[id] || {}).responsavelId) || "Família";
  if(t==="ff.contasBanc"){ d = ix.conta[id] || {}; return d.prestadorId ? nomePersona(ix, (ix.prest[d.prestadorId] || {}).responsavelId) || "Família" : "Pessoal"; }
  if(t==="cp.destinos"){ d = ix.destino[id] || {}; return d.prestFamId ? nomePersona(ix, d.personaId) || "Família" : d.tipo==="FAMILIA" ? "Pessoal" : d.cnpjId==="HO" ? "H&O Apps" : "Sorelly"; }
  if(t==="cp.chaves"){ if(id.indexOf("pes|")===0) return "Pessoal"; if(id.indexOf("ffp|")!==0) return "Sorelly";
    var resp = unicos(f.fontes.filter(function(x){ return x.rid.indexOf("ff.prest:")===0; }).map(function(x){ return contextoDoRid(ix, f, x.rid); })); return resp.length===1 ? resp[0] : "Família"; }
  if(t==="px.contas") return f.categorias[0]==="Sócios e familiares" ? "Pessoal" : "Sorelly";
  if(t==="sc.blocos") return id==="HO" || id==="ho" ? "H&O Apps" : "Sorelly";
  return "Sorelly";
}

// ── VÍNCULOS: uma linha por papel e por responsável. Destino de pagamento e ficha de chave são registros técnicos: só aparecem aqui quando o papel não tem outro registro.
function vinculosDaFicha(f, ix){
  var grupos = {}, ordem = [];
  f.vinculos.forEach(function(v){
    if(v.categoria==="Sem categoria") return;
    var ctx = contextoDoRid(ix, f, v.rid), k = v.categoria==="Sócios e familiares" ? v.categoria : v.categoria+"|"+ctx;
    if(!grupos[k]){ grupos[k] = {categoria:v.categoria, ctx:ctx, itens:[]}; ordem.push(k); }
    grupos[k].itens.push(v);
  });
  var out = [];
  ordem.forEach(function(k){
    var g = grupos[k], base = g.itens.filter(function(v){ return !TECNICA[v.fonte]; }), tec = g.itens.filter(function(v){ return TECNICA[v.fonte]; });
    var sits = function(l){ return l.map(function(v){ return v.situacao; }).filter(Boolean); }, junta = function(l){ var x = sits(l); return x.indexOf("Ativo")>=0 ? "Ativo" : x.length ? "Inativo" : "Não informado"; };
    var socio = g.categoria==="Sócios e familiares";
    if(socio || !base.length){
      var l = base.length ? base : tec, setor = l.map(function(v){ return v.vinculo; }).filter(function(x){ return !GENERICO[x]; })[0] || "";
      out.push({categoria:g.categoria, tipo:UM[g.categoria] || g.categoria, setor:setor, contexto:socio ? (base.some(function(v){ return v.contexto==="Empresa"; }) ? "Sorelly e família" : "Família") : g.ctx, situacao:junta(sits(l).length ? l : tec), tecnico:!socio}); return;
    }
    base.forEach(function(v){
      var p = partes(v.rid), sit = v.situacao, d, definitivo = p[0]==="ff.prest" && !!(ix.prest[p[1]] || {}).encerrado;
      if(!sit && p[0]==="pr.casa"){ d = ix.destino[(ix.casa[p[1]] || {}).destinoId]; sit = d ? (d.ativo===false ? "Inativo" : "Ativo") : ""; }   // sem situação própria: vale o destino de pagamento ligado por código
      if(!sit && p[0]==="pf.fornecedores"){ var ds = f.fontes.filter(function(x){ return x.rid.indexOf("cp.destinos:")===0; }).map(function(x){ return ix.destino[x.id] || {}; }).filter(function(x){ return String(x.fornId)===p[1]; }); sit = ds.length ? (ds.some(function(x){ return x.ativo!==false; }) ? "Ativo" : "Inativo") : ""; }
      if(!sit) sit = junta(tec.filter(function(x){ return x.fonte==="Destinos de pagamento"; }));
      var cnpj = /^CNPJ/.test(v.responsavel) ? " ("+v.responsavel+")" : "", linha = {categoria:g.categoria, tipo:UM[g.categoria] || g.categoria, setor:GENERICO[v.vinculo] ? "" : v.vinculo, detalhe:v.detalhe || "", contexto:g.ctx+cnpj, situacao:sit, definitivo:definitivo};
      if(!out.some(function(o){ return o.tipo===linha.tipo && o.setor===linha.setor && o.contexto===linha.contexto && o.situacao===linha.situacao; })) out.push(linha);
    });
  });
  return out;
}
var abertos = function(vs){ return vs.filter(function(v){ return v.situacao!=="Inativo"; }); };
var curto = function(t){ var x = String(t || "").replace(/^(Fornecedor de|Prestador de|Prestador) /, ""); return x.charAt(0).toUpperCase()+x.slice(1); };
// resumo da coluna: "Inadimplência · Produção Casa", "Facilities · Prestador (Empresa e Marcus)", "Fornecedor · Bruto". Vínculo encerrado fica de fora (só aparece quando a pessoa inteira está inativa).
function resumoVinculos(vs){
  var l = abertos(vs); if(!l.length) l = vs;
  var tem = function(c){ return l.filter(function(v){ return v.categoria===c; }); }, out = [], casa = tem("Produção Casa").length>0;
  if(tem("Empresas do grupo").length) out.push(["Empresa do grupo"]);
  if(tem("Sócios e familiares").length) out.push([tem("Sócios e familiares")[0].setor || "Sócio"]);
  unicos(tem("Funcionários").map(function(v){ return v.setor || "Funcionário"; })).forEach(function(x){ out.push([x]); });
  if(tem("Representantes").length) out.push(["Representante"]);
  if(casa) out.push(["Produção Casa"]);
  var forn = tem("Fornecedores"); if(forn.length) out.push(["Fornecedor", eLista(unicos(forn.map(function(v){ return curto(v.setor); })).slice(0, 2))]);
  var emp = tem("Prestadores de serviço").filter(function(v){ return !(casa && (v.tecnico || /^Produção/.test(v.setor))); }), fam = tem("Prestadores familiares");   // Produção Casa é paga por um cadastro de prestador: é o mesmo papel
  if(emp.length || fam.length) out.push(["Prestador", fam.length ? eLista((emp.length ? ["Empresa"] : []).concat(unicos(fam.map(function(v){ return v.contexto; })))) : emp.map(function(v){ return curto(v.setor); }).filter(Boolean)[0] || ""]);
  var ditos = out.map(function(x){ return x[0]; }), resp = unicos(fam.map(function(v){ return v.contexto; })), qt = resp.length+(emp.length ? 1 : 0);
  out.forEach(function(x){ if(x[0]!=="Prestador") return; if(qt>2) x[1] = qt+" responsáveis"; else if(ditos.indexOf(x[1])>=0) x[1] = ""; });
  out = out.filter(function(x, i){ return ditos.indexOf(x[0])===i; });
  var txt = function(x, so){ return !x[1] ? x[0] : so ? x[0]+" · "+x[1] : x[0]+" ("+x[1]+")"; };
  return out.length===1 ? txt(out[0], true) : out.slice(0, 2).map(function(x){ return txt(x, false); }).join(" · ")+(out.length>2 ? " · mais "+(out.length-2) : "") || "—";
}

// ── CONTAS E PIX: uma linha por conta ou chave. O banco é a instituição; o nome da conta continua inteiro ao lado.
var INSTITUICOES = [["santander", "Santander"], ["sicredi", "Sicredi"], ["itau", "Itaú"], ["nubank", "Nubank"], ["caixa", "Caixa Econômica"], ["bradesco", "Bradesco"], ["banco do brasil", "Banco do Brasil"], ["mercado pago", "Mercado Pago"], ["pagseguro", "PagSeguro"], ["picpay", "PicPay"], ["recargapay", "RecargaPay"], ["infinitepay", "InfinitePay"], ["safra", "Safra"], ["stone", "Stone"], ["unicred", "Unicred"], ["c6", "C6 Bank"], ["inter", "Inter"]];
function instituicao(banco, nome){
  var acha = function(t){ var n = " "+normNome(t)+" "; return (INSTITUICOES.filter(function(x){ return n.indexOf(" "+x[0]+" ")>=0; })[0] || [])[1]; };
  var b = String(banco || "").trim(); if(/^a definir$/i.test(b)) b = "";
  return acha(b) || acha(nome) || b;
}
var TIPO = {CNPJ:"CNPJ", CPF:"CPF", EMAIL:"E-mail", TELEFONE:"Telefone", ALEATORIA:"Aleatória"};
function tipoDaChave(k){
  if(TIPO[k.tipo]) return TIPO[k.tipo]; var t = String(k.valor || "").trim(), d = t.replace(/\D/g, "");
  if(t.indexOf("@")>=0) return "E-mail"; if(/^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(t)) return "Aleatória";
  return d.length===14 ? "CNPJ" : d.length===11 ? (docValido(d) ? (d[2]==="9" ? "CPF ou telefone" : "CPF") : "Telefone") : d.length>=10 && d.length<=13 ? "Telefone" : "Não informado";
}
var daPessoa = function(f, titular){ var a = normNome(titular).split(" ")[0]; return [f.nome, f.nomeCompleto].concat(f.outrosNomes).some(function(n){ return (" "+normNome(n)+" ").indexOf(" "+a+" ")>=0; }); };
function contasDaFicha(f, ix, vs){
  var fechado = {}; vs.forEach(function(v){ var c = v.contexto.replace(/ \(.*$/, ""); fechado[c] = fechado[c]===undefined ? v.situacao==="Inativo" : fechado[c] && v.situacao==="Inativo"; });
  var destinos = f.fontes.filter(function(x){ return x.rid.indexOf("cp.destinos:")===0; }).map(function(x){ return ix.destino[x.id]; }).filter(function(d){ return d && d.ativo!==false; });
  var contaDe = {}; f.contas.forEach(function(c){ contaDe[c.id] = c; });
  var linha = function(k, c){
    var b = c && ix.conta[c.id], n = k ? chaveComparavel(k.valor) : "", ds = k ? destinos.filter(function(d){ return ix.chavesDo(d).indexOf(n)>=0; }) : c ? destinos.filter(function(d){ return d.contaId===c.id; }) : [];
    var ctx = unicos((k ? k.rids || [] : []).concat(c ? [c.rid] : [], ds.map(function(d){ return "cp.destinos:"+d.id; })).map(function(r){ return contextoDoRid(ix, f, r); })); if(ctx.length>1) ctx = ctx.filter(function(x){ return x!=="Família"; });
    var conhecido = f.numerarios.filter(function(x){ return c && x.ligadoA==="Conta "+(b ? b.nome : c.nome); }).map(function(x){ return x.cod; });
    var titular = (k && k.titular) || (c && c.titular) || "", terceiro = !!titular && !f.empresa && !daPessoa(f, titular), tc = c && c.tipo, emp = f.empresa || tc==="PJ" || tc==="Conta da empresa" || (c && c.pessoal===false) || (k && tipoDaChave(k)==="CNPJ") || docValido(f.doc).length===14;
    var encerrada = ctx.length>0 && ctx.every(function(x){ return fechado[x]===true; }), banco = instituicao((k && k.banco) || (c && c.banco), c && c.nome);
    return {id:k ? "k|"+n : "c|"+c.id, k:k || null, c:c || null, banco:banco || "Não informado", titular:titular || "Não informado", terceiro:terceiro, tipoConta:terceiro ? "De terceiro" : emp ? "Empresarial" : tc==="PF" || (k && tipoDaChave(k)==="CPF") || f.tipo==="PF" ? "Pessoal" : "Não informado", conta:c ? c.nome : "Não informada",
      tipo:k ? tipoDaChave(k) : "—", chave:k ? k.valor : "", regra:(k && k.regra) || "", numerarios:unicos(conhecido.concat(ds.map(function(d){ return numerarioDoContexto(ix.s, d).cod; }))), contextos:ctx.map(function(x){ return x+(fechado[x]===true ? " (encerrado)" : ""); }),
      situacao:c && c.inativa ? "Inativa" : k ? "Ativa" : c.semPix ? "Não recebe Pix" : c.pessoal===false ? "Fora das contas pessoais" : encerrada || f.chaves.length ? "Sem chave" : "Chave pendente",
      editar:k ? k.editar || null : c.editar || null};
  };
  return f.chaves.map(function(k){ return linha(k, contaDe[k.contaId]); }).concat(f.contas.filter(function(c){ return !c.temChave && !f.chaves.some(function(k){ return k.contaId===c.id; }); }).map(function(c){ return linha(null, c); }));
}
var contaDisponivel = function(c){ return c.situacao!=="Inativa" && c.situacao!=="Fora das contas pessoais"; };

// numerários por contexto, só os ligados por código (destino ou conta)
function numerariosDaFicha(f, ix){
  return f.numerarios.map(function(n){
    var d = f.fontes.filter(function(x){ return x.rid.indexOf("cp.destinos:")===0; }).map(function(x){ return ix.destino[x.id] || {}; }).filter(function(x){ return numerarioDoContexto(ix.s, x).cod===n.cod && "Destino "+x.nome===n.ligadoA; }).sort(function(a, b){ return (a.ativo===false)-(b.ativo===false); })[0];   // dois destinos de mesmo nome: vale o ativo
    var b = !d && f.contas.filter(function(c){ return "Conta "+((ix.conta[c.id] || c).nome)===n.ligadoA; })[0];
    return {cod:n.cod, nome:n.nome || "", onde:n.ligadoA.replace(/^Conta Conta /, "Conta "), contexto:d ? contextoDoRid(ix, f, "cp.destinos:"+d.id) : b ? contextoDoRid(ix, f, b.rid) : n.ligadoA.indexOf("Prestador ")===0 ? "Família" : "Não informado", ativo:d ? d.ativo!==false : b ? !b.inativa : true};
  });
}

// ── PENDÊNCIAS REAIS: a falta de um dado só conta quando o papel da pessoa precisa dele. A lista completa, como o sistema apura, continua no Histórico.
// 17/12/2026 (Marcus): conta sem Pix, várias chaves no mesmo banco, chave sem banco escrito e documento que o papel não exige são informação OPCIONAL: ficam só no Histórico.
// Chave que falta só é pendência para quem recebe: funcionário, produção, representante e sócio sempre; só fornecedor ou prestador, quando existe valor em aberto e a chave não vem a cada pedido.
var OPCIONAL = {"Conta sem chave Pix":1, "Chave sem banco identificado":1, "Chaves diferentes no mesmo banco entre fontes":1};
function chaveFazFalta(f, vs, ix){
  if(vs.some(function(v){ return v.situacao!=="Inativo" && !/^(Prestadores|Fornecedores)/.test(v.categoria); })) return true;
  if(f.fontes.some(function(x){ return x.rid.indexOf("cp.chaves:")===0 && (ix.chaves[x.id] || {}).regra==="pedido"; })) return false;
  return negociacoesDaFicha(f, ix).some(function(g){ return g.saldo>0.005; });
}
function pendenciasDaFicha(f, vs, contas, ix){
  var ativo = function(c){ return vs.some(function(v){ return v.categoria===c && v.situacao==="Ativo"; }); }, out = [];
  var recebe = f.situacao==="Ativo" && vs.some(function(v){ return v.situacao==="Ativo" && v.categoria!=="Empresas do grupo"; }), comChave = contas.some(function(c){ return c.k && contaDisponivel(c); }), soSemPix = contas.length>0 && contas.every(function(c){ return c.situacao==="Não recebe Pix"; });
  f.pendencias.forEach(function(p){
    if(p.texto==="Sem CPF/CNPJ"){ if(ativo("Funcionários")) out.push({grupo:"dados", texto:"CPF ou CNPJ não informado", evidencia:""}); return; }
    if(p.texto==="Chave Pix pendente"){ if(recebe && !comChave && !soSemPix && chaveFazFalta(f, vs, ix)) out.push({grupo:"chave", texto:"Chave Pix pendente", evidencia:""}); return; }
    if(OPCIONAL[p.texto]) return;
    if(p.texto==="Chave sem conta nem pessoa identificada" && f.fontes.some(function(x){ return x.rid.indexOf("px.contas:")!==0; })) return;   // já ligada à pessoa
    out.push(p);
  });
  return out;
}
var PRECISA_CONFERIR = {duplicidade:1, vinculo:1, divergencia:1};

/** tudo o que a listagem usa; a ficha aberta usa o mesmo objeto */
function projetarFicha(f, ix){
  var vs = vinculosDaFicha(f, ix), contas = contasDaFicha(f, ix, vs), usaveis = contas.filter(contaDisponivel), chaves = usaveis.filter(function(c){ return c.k; }), pend = pendenciasDaFicha(f, vs, contas, ix), nums = numerariosDaFicha(f, ix);
  var bancos = unicos(usaveis.map(function(c){ return c.banco==="Não informado" ? "" : c.banco; })), cods = unicos(nums.filter(function(n){ return n.ativo; }).map(function(n){ return n.cod; })), tipos = unicos(chaves.map(function(c){ return c.tipo; }));
  return {f:f, vinculos:vs, contas:contas, numerarios:nums, pendencias:pend, conferir:pend.some(function(p){ return PRECISA_CONFERIR[p.grupo]; }), situacao:f.situacao==="Não informada" ? "Não informado" : f.situacao,
    txVinculos:resumoVinculos(vs), txBanco:bancos.length>1 ? bancos.length+" bancos" : bancos[0] || "—", txContas:usaveis.length ? usaveis.length+(usaveis.length===1 ? " conta" : " contas") : "—",
    txChaves:chaves.length>1 ? chaves.length+" chaves" : tipos[0] || (pend.some(function(p){ return p.texto==="Chave Pix pendente"; }) ? "Pendente" : usaveis.length && usaveis.every(function(c){ return c.situacao==="Não recebe Pix"; }) ? "Não se aplica" : "—"),
    txNumerario:cods.length>2 ? cods.length+" numerários" : cods.map(function(c){ var n = nums.filter(function(x){ return x.cod===c && x.nome; })[0]; return n ? n.nome : c; }).join(" e ") || "—", txPendencias:pend.length ? pend[0].texto+(pend.length>1 ? " · mais "+(pend.length-1) : "") : "—"};
}

// ── NEGOCIAÇÕES: só o que está ligado por código à identidade. Cada responsável fica no seu bloco; nada é somado entre blocos.
function negociacoesDaFicha(f, ix){
  var s = ix.s, out = [];
  f.fontes.forEach(function(x){
    var p = partes(x.rid), reg;
    if(p[0]==="pf.fornecedores" && (reg = ix.forn[p[1]])){
      var aberto = contaForn(s.pf, reg.id), ls = pedidosDoForn(s.pf, reg.id).slice().reverse().map(function(d){ var n = (d.parcelas || []).length, pg = (d.parcelas || []).filter(function(y){ return y.status==="Pago"; }).length;
        return {id:d.id, ref:/[0-9a-z]/i.test(d.numero || "") ? d.numero : "Sem número", data:d.data || "", descricao:d.descricao || d.ref || "", valor:d.total, situacao:!n ? "Sem parcelas" : pg===n ? "Quitado" : pg+" de "+n+" parcelas pagas", quitado:n>0 && pg===n}; });
      out.push({id:x.rid, contexto:"Sorelly", nome:reg.nome, servico:reg.cat || "", modulo:"Negociações", aba:"pfneg", situacao:reg.ativo===false ? "Inativo" : "", rotSaldo:"Em aberto sem NF", saldo:aberto.aberto, rotRef:"Pedido", linhas:ls});
    }
    if(p[0]==="ff.prest" && (reg = ix.prest[p[1]])){
      var bx = baixaDividas(s.ff, reg.id);
      out.push({id:x.rid, contexto:nomePersona(ix, reg.responsavelId) || "Responsável não informado", nome:reg.nome, servico:reg.servico || "", modulo:"Financeiro familiar", aba:"ffprest", situacao:reg.encerrado ? "Encerrado em definitivo" : reg.ativo===false ? "Encerrado" : "Em aberto", rotSaldo:"A pagar", saldo:bx.falta, sobra:bx.sobra, rotRef:"Dívida",
        linhas:bx.lista.slice().reverse().map(function(d){ var b = bx.porId[d.id] || {falta:d.valor}, falta = Math.max(0, b.falta); return {id:d.id, ref:d.titulo || d.descricao || "Dívida", data:d.data || "", descricao:d.obs || "", valor:d.valor, falta:falta, situacao:falta>0.005 ? "Em aberto" : "Quitado", quitado:falta<=0.005}; })});
    }
  });
  return out.sort(function(a, b){ return (a.contexto==="Sorelly" ? 0 : 1)-(b.contexto==="Sorelly" ? 0 : 1) || a.contexto.localeCompare(b.contexto, "pt-BR"); });
}

// ── HISTÓRICO: de onde veio cada dado, o que foi preservado e as alterações que o sistema já registra (só as guardadas no próprio registro, por código)
function historicoDaFicha(f, ix){
  var como = function(rid){ return unicos(f.ligacoes.filter(function(x){ return x.de===rid || x.para===rid; }).map(function(x){ return x.como; })).join(" · ") || "Registro principal"; }, alt = [], rep = [];
  var anota = function(em, por, texto, onde){ if(em) alt.push({em:em, por:por || "Não informado", texto:texto, onde:onde}); };
  f.fontes.forEach(function(x){
    var p = partes(x.rid), r;
    if(p[0]==="cp.chaves" && (r = ix.chaves[p[1]])){ anota(r.chaveEm, r.chavePor, "Chave Pix alterada", "Chaves Pix"); anota(r.regraEm, r.regraPor, "Regra da chave alterada", "Chaves Pix"); }
    if(p[0]==="cp.func" && (r = ix.func[p[1]])) anota(r.chaveEm, r.chavePor, "Chave Pix alterada", "Chaves Pix › Funcionários");
    if(p[0]==="ff.prest" && (r = ix.prest[p[1]])) anota(r.chavePixEm, r.chavePixPor, "Chave Pix alterada", "Prestadores da família");
    if(p[0]==="cp.destinos" && (r = ix.destino[p[1]]) && r.duplicadoDe) rep.push({nome:r.nome, tipo:"Destino repetido", id:r.id, vale:(ix.destino[r.duplicadoDe] || {}).nome || r.duplicadoDe, situacao:r.ativo===false ? "Inativo" : "Ativo"});
    if(p[0]==="ff.contasBanc" && (r = ix.conta[p[1]]) && (r.aliasDe || r.contaEmpresaId)) rep.push({nome:r.nome, tipo:r.aliasDe ? "Conta repetida" : "Conta da empresa na família", id:r.id, vale:r.aliasDe ? (ix.conta[r.aliasDe] || {}).nome || r.aliasDe : "Conta oficial da empresa", situacao:r.ativo===false ? "Inativo" : "Ativo"});
  });
  return {origens:f.fontes.map(function(x){ return {id:x.rid, modulo:x.fonte, registro:x.entidade, codigo:x.id, nome:x.nome, como:como(x.rid)}; }),
    vinculos:f.vinculos.map(function(v, i){ return {id:i, categoria:UM[v.categoria] || v.categoria, vinculo:v.vinculo+(v.detalhe ? " · "+v.detalhe : ""), contexto:contextoDoRid(ix, f, v.rid), modulo:v.fonte, codigo:v.idOriginal, situacao:v.situacao || "Não informado"}; }),
    repetidos:rep, alteracoes:alt.sort(function(a, b){ return String(b.em).localeCompare(String(a.em), "pt-BR", {numeric:true}); }), pendencias:f.pendencias};
}

// contato e observação, só de onde já existem guardados
function contatosDaFicha(f, ix, colabs){
  var rhs = f.fontes.filter(function(x){ return x.rid.indexOf("rh.colab:")===0; }).map(function(x){ return (colabs || []).filter(function(c){ return c.id===x.id; })[0] || {}; });
  var obs = f.fontes.map(function(x){ var p = partes(x.rid), r = p[0]==="cp.destinos" ? ix.destino[p[1]] : p[0]==="ff.prest" ? ix.prest[p[1]] : null; return r && r.obs ? String(r.obs) : ""; });
  return {telefone:unicos(rhs.map(function(c){ return c.telefone || ""; })).join(" · "), email:unicos(rhs.map(function(c){ return c.email || ""; }).concat(f.fontes.map(function(x){ var p = partes(x.rid); return p[0]==="ff.prest" && ix.prest[p[1]] ? String(ix.prest[p[1]].email || "") : ""; }))).join(" · "), obs:unicos(obs).join(" · ")};
}

export { indiceDoEstado, projetarFicha, negociacoesDaFicha, historicoDaFicha, contatosDaFicha, contaDisponivel, abertos, tipoDaChave, UM };

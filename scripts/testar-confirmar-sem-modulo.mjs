// Teste (dados INVENTADOS): confirmar ou reabrir um Pix no Direcionar com Negociações (pf), Família (ff) ou Contas (cp) ainda sem carregar (20/12/2026).
// Defeito: o Pix ficava "direcionado" e nenhum lançamento nascia, sem aviso. Regra nova: a confirmação inteira é recusada antes de mudar qualquer coisa (domain/direcionar-modulos.js).
// Roda o reducer de verdade. Uso: node --import ./scripts/lib/alias-src.mjs scripts/testar-confirmar-sem-modulo.mjs
import { createJiti } from "jiti";
import path from "node:path";
const raiz = process.cwd();
const mem = {};
globalThis.localStorage = { getItem(k){ return Object.prototype.hasOwnProperty.call(mem, k) ? mem[k] : null; }, setItem(k, v){ mem[k] = String(v); }, removeItem(k){ delete mem[k]; } };
globalThis.window = globalThis.window || { localStorage: globalThis.localStorage, addEventListener(){}, location:{ search:"" } };
const jiti = createJiti(path.join(raiz, "x.js"), { alias: { "@": path.join(raiz, "src") }, interopDefault: true });
const { reducer } = await jiti.import("@/apps/montagem/state/reducer");
const { pfReduz } = await jiti.import("@/apps/montagem/domain/pf");
let dm = null; try { dm = await jiti.import("@/apps/montagem/domain/direcionar-modulos"); } catch(x){ dm = null; }

let ok = 0, falha = 0;
const t = (n, c, x) => { if(c){ ok++; console.log("  OK   "+n); } else { falha++; console.log("  FALHA "+n+(x ? " -> "+x : "")); } };
const J = (o) => JSON.parse(JSON.stringify(o));
const r2 = (n) => Math.round(n*100)/100;
const dia = (d) => d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2, "0")+"-"+String(d.getDate()).padStart(2, "0");
const ONTEM = dia(new Date(Date.now()-86400000));

// ---------- estado dos módulos (o teste manda): EST[modulo] = "carregando" | "sem_acesso"; sem nada = "ok" ----------
let EST = {};
const ligar = () => { if(dm && dm.trocarLeitorDeModulos) dm.trocarLeitorDeModulos((c) => EST[c] || "ok"); };
const carregando = (...cs) => { EST = {}; cs.forEach((c) => { EST[c] = "carregando"; }); };
const tudoCarregado = () => { EST = {}; };
ligar();

// ---------- Negociações de mentira: um fornecedor, uma representante e um prestador da empresa, cada um com uma dívida em aberto ----------
let pf = null;
const roda = (a) => { const r = pfReduz({ pf }, a); if(r.patch && r.patch.pf){ pf = r.patch.pf; return true; } return false; };
const cadastro = (nome, o) => { roda(Object.assign({ op:"forn_add", nome }, o)); return pf.fornecedores[pf.fornecedores.length-1].id; };
const divida = (fornId, total) => roda({ op:"pedido_add", fornId, numero:"Pedido teste "+fornId, data:"2026-12-01", total, nfTipo:"sem", forcar:true, descricao:"Dívida de teste",
  linhas:[{ forma:"pix_revendedora", venc:"2026-12-28", valor:String(total), qtd:"1", conta:"Pix revendedora", status:"Pendente" }] });
cadastro("Base Teste");   // o primeiro cadastro é o da maquininha (mqFornId 1)
const F_FORN = cadastro("Fornecedor Teste"), F_REP = cadastro("Representante Teste", { tipo:"prestador", cat:"Representante" }), F_PREST = cadastro("Prestador Empresa Teste", { tipo:"prestador", cat:"Outros" });
[F_FORN, F_REP, F_PREST].forEach((f) => divida(f, 5000));
const PF_VAZIO = (() => { let v = null; const r = pfReduz({ pf:null }, { op:"forn_add", nome:"Base Teste" }); v = r.patch.pf; v.fornecedores = []; return v; })();   // módulo antes da primeira leitura: sem cadastro nenhum

const ff0 = () => ({ personas:[{ id:"socia", nome:"Sócia Teste", tipo:"SOCIO", ativo:true }], categorias:[], contasBanc:[], contas:[], parcelas:{}, pix:[], repasses:[],
  prest:[{ id:"pr1", nome:"Prestador Família Teste", ativo:true, responsavelId:"socia", chavePix:"" }], dividas:[{ id:"d1", prestId:"pr1", valor:1000, data:"2026-12-01", prazo:"", descricao:"Serviço de teste" }], hist:[], liberados:[], pixMeta:{} });
const DEST = [
  { id:"dF", nome:"Fornecedor Teste", tipo:"FORNECEDOR", ativo:true, fornId:F_FORN },
  { id:"dR", nome:"Representante Teste", tipo:"REPRESENTANTE", ativo:true, fornId:F_REP },
  { id:"dP", nome:"Prestador Empresa Teste", tipo:"PRESTADOR", ativo:true, fornId:F_PREST },
  { id:"dPF", nome:"Prestador Família Teste", tipo:"PRESTADOR", ativo:true, prestFamId:"pr1", personaId:"socia" },
  { id:"dS", nome:"Sócia Teste", tipo:"FAMILIA", ativo:true, personaId:"socia", numerario:"PXT" },
  { id:"dE", nome:"Empresa Teste", tipo:"CNPJ", ativo:true, cnpjId:"c1" }];
const estado = (divs, o, extra) => Object.assign({ usuario:"Teste", lancFin:[], pf:J(pf), ff:ff0(), cp:{ destinos:J(DEST), orientacoes:[], lanc:[] },
  dp:{ pix:[Object.assign({ id:"PX1", status:"fila", origem:"rep", quem:"Rep Teste", revendedora:"Revendedora Teste", repOrigem:"Rep Teste", forma:"pix", recebidoEm:Date.now(), pagos:[],
    valor:r2(divs.reduce((a, d) => a+d.valor, 0)), divisoes:divs.map((d) => Object.assign({ via:"pix" }, d)) }, o)], regras:[], contasRep:{}, contasRepExtra:{} } }, extra);
const px = (s) => s.dp.pix.find((x) => x.id==="PX1");
const lancPf = (s) => ((s.pf && s.pf.lancamentos) || []).filter((l) => String(l.origemPix||"").indexOf("PX1#")===0 && !l.retirado);
const pixFf = (s) => ((s.ff && s.ff.pix) || []).filter((x) => String(x.origemDirecionar||"").indexOf("PX1#")===0);
const repFf = (s) => ((s.ff && s.ff.repasses) || []).filter((x) => String(x.origemDirecionar||"").indexOf("PX1#")===0);
const intacto = (a, b) => a.dp===b.dp && a.pf===b.pf && a.ff===b.ff && a.cp===b.cp && a.lancFin===b.lancFin;
const avisou = (s, re) => !!(s.aviso && s.aviso.tom==="atencao" && re.test(s.aviso.txt));
const txt = (s) => (s.aviso ? s.aviso.tom+": "+s.aviso.txt : "sem aviso")+" | status "+px(s).status+" | pf "+lancPf(s).length+" | ff pix "+pixFf(s).length+" | ff repasse "+repFf(s).length;
const confirma = (s) => reducer(s, { type:"DP", op:"confirma", id:"PX1", por:"Teste" });
const reabre = (s) => reducer(s, { type:"DP", op:"reabre", id:"PX1", por:"Teste" });
// recusa inteira: o pedido não mudou de etapa, nenhuma parte do estado mudou e a pessoa foi avisada
const recusou = (antes, depois, re) => px(depois).status===px(antes).status && intacto(antes, depois) && avisou(depois, re);

// ============ (a) FORNECEDOR sem Negociações carregado ============
console.log("(a) destino FORNECEDOR, Negociações ainda carregando");
carregando("pf");
let s0 = estado([{ destinoId:"dF", valor:100 }]), s1 = confirma(s0);
t("a confirmação é recusada: o Pix continua na fila, nada muda e a pessoa é avisada", recusou(s0, s1, /Negociações ainda não carregou/), txt(s1));
t("nunca fica direcionado sem lançamento", !(px(s1).status==="direcionado" && lancPf(s1).length===0), txt(s1));
tudoCarregado(); s1 = confirma(s1);
t("depois de carregar, confirmar de novo direciona e o lançamento nasce uma vez", px(s1).status==="direcionado" && lancPf(s1).length===1 && lancPf(s1)[0].fornId===F_FORN && lancPf(s1)[0].valor===100, txt(s1));

console.log("(a2) o estado nem tem o módulo de Negociações e o servidor ainda não respondeu");
carregando("pf");
s0 = estado([{ destinoId:"dF", valor:100 }]); delete s0.pf; s1 = confirma(s0);
t("recusada (antes: direcionava e nenhum lançamento nascia, sem aviso)", recusou(s0, s1, /Negociações ainda não carregou/), txt(s1));

console.log("(a3) reprodução do caso real: confirma antes da leitura e a leitura do servidor chega depois");
carregando("pf");
s0 = estado([{ destinoId:"dF", valor:100 }]); s1 = confirma(s0);
s1 = reducer(s1, { type:"SYNC_MODULO", chave:"pf", conteudo:J(pf) }); tudoCarregado();   // o que o banco tem troca as chaves da tela
t("depois da leitura, o Pix não está direcionado sem lançamento em Negociações", !(px(s1).status==="direcionado" && lancPf(s1).length===0), txt(s1));
s1 = confirma(s1);
t("com Negociações carregado, a confirmação vale e o lançamento existe", px(s1).status==="direcionado" && lancPf(s1).length===1, txt(s1));

// ============ (b) REPRESENTANTE e PRESTADOR da empresa ============
console.log("(b) destino REPRESENTANTE e PRESTADOR da empresa, Negociações ainda carregando");
[["dR", "representante", F_REP], ["dP", "prestador da empresa", F_PREST]].forEach(([id, nome, forn]) => {
  carregando("pf"); const a = estado([{ destinoId:id, valor:150 }]); let b = confirma(a);
  t(nome+": recusada, nada muda", recusou(a, b, /Negociações ainda não carregou/), txt(b));
  tudoCarregado(); b = confirma(b);
  t(nome+": carregado, o lançamento nasce uma vez no cadastro certo", px(b).status==="direcionado" && lancPf(b).length===1 && lancPf(b)[0].fornId===forn, txt(b)); });

// ============ (c) Família ============
console.log("(c) destino com prestador da FAMÍLIA e destino FAMÍLIA (sócio), Família ainda carregando");
carregando("ff");
s0 = estado([{ destinoId:"dPF", valor:200 }]); s1 = confirma(s0);
t("prestador da família: recusada, nada muda", recusou(s0, s1, /A Família ainda não carregou/), txt(s1));
tudoCarregado(); s1 = confirma(s1);
t("prestador da família: carregado, o repasse nasce uma vez", px(s1).status==="direcionado" && repFf(s1).length===1 && repFf(s1)[0].prestId==="pr1" && repFf(s1)[0].valor===200, txt(s1));
carregando("ff");
s0 = estado([{ destinoId:"dS", valor:300, casa:"" }]); s1 = confirma(s0);
t("sócio: recusada, nada muda", recusou(s0, s1, /A Família ainda não carregou/), txt(s1));
tudoCarregado(); s1 = confirma(s1);
t("sócio: carregado, o Pix da Família nasce uma vez", px(s1).status==="direcionado" && pixFf(s1).length===1 && pixFf(s1)[0].personaId==="socia" && pixFf(s1)[0].valor===300, txt(s1));
carregando("ff");
s0 = estado([{ destinoId:"dF", valor:100 }, { destinoId:"dS", valor:300 }]); s1 = confirma(s0);
t("Pix dividido (fornecedor + sócio) com a Família carregando: recusa inteira, nem o lançamento do fornecedor nasce", recusou(s0, s1, /A Família ainda não carregou/) && lancPf(s1).length===0, txt(s1));

// ============ (d) módulo presente porém vazio / não lido; Contas não lidas ============
console.log("(d) módulo presente no estado, mas vazio (ainda não lido do servidor)");
carregando("pf");
s0 = estado([{ destinoId:"dF", valor:100 }], null, { pf:J(PF_VAZIO) }); s1 = confirma(s0);
t("Negociações vazio e não lido: recusada (antes: direcionava e o fornecedor não era achado, em silêncio)", recusou(s0, s1, /Negociações ainda não carregou/), txt(s1));
carregando("cp");
s0 = estado([{ destinoId:"dF", valor:100 }], null, { cp:{ destinos:[], orientacoes:[], lanc:[] } }); s1 = confirma(s0);
t("Contas não lidas (o tipo do destino é desconhecido): recusada", recusou(s0, s1, /As contas ainda não carregaram/), txt(s1));
carregando("cp", "pf", "ff");
s0 = estado([{ destinoId:"dF", valor:100 }]); s1 = confirma(s0);
t("nada carregado: o aviso é o das Contas (vem primeiro)", recusou(s0, s1, /As contas ainda não carregaram/), txt(s1));

// ============ (e) operações que confirmam por dentro (o pedido fecha pelo saldo) ============
console.log("(e) Pagamento já realizado, Concluir pelo saldo: fecham o pedido e confirmam por dentro");
carregando("pf");
s0 = estado([], { valor:100, divisoes:[] });
const realizado = (s, v) => reducer(s, { type:"DP", op:"realizado", id:"PX1", valor:v, data:ONTEM, destinoId:"dF", conta:"", via:"pix", por:"Teste" });
s1 = realizado(s0, 100);
t("pagamento que fecha o pedido: recusado inteiro (nem o recebimento é gravado)", recusou(s0, s1, /Negociações ainda não carregou/) && !(px(s1).recebimentos||[]).length, txt(s1));
s1 = realizado(s0, 40);
t("pagamento parcial (o pedido continua na fila, nada é lançado): aceito", px(s1).status==="fila" && (px(s1).recebimentos||[]).length===1 && lancPf(s1).length===0, txt(s1));
let s2 = realizado(s1, 60);
t("o pagamento que completa o saldo: recusado, o primeiro recebimento continua lá", recusou(s1, s2, /Negociações ainda não carregou/) && (px(s2).recebimentos||[]).length===1, txt(s2));
tudoCarregado(); s2 = realizado(s1, 60);
t("carregado: fecha pelo saldo, direciona e lança uma vez cada recebimento", px(s2).status==="direcionado" && px(s2).fechadoPorSaldo===true && lancPf(s2).length===px(s2).divisoes.length && r2(lancPf(s2).reduce((a, l) => a+l.valor, 0))===100, txt(s2)+" | divisões "+JSON.stringify(px(s2).divisoes));
let s3 = reabre(s2);
t("reabrir (carregado): volta para a fila e o lançamento sem comprovante sai", px(s3).status==="fila" && lancPf(s3).length===0, txt(s3));
carregando("pf");
let s4 = reducer(s3, { type:"DP", op:"concluir_saldo", id:"PX1", por:"Teste" });
t("Concluir pelo saldo com Negociações carregando: recusado, nada muda", recusou(s3, s4, /Negociações ainda não carregou/), txt(s4));
tudoCarregado(); s4 = reducer(s3, { type:"DP", op:"concluir_saldo", id:"PX1", por:"Teste" });
t("Concluir pelo saldo carregado: direciona e o lançamento volta uma vez", px(s4).status==="direcionado" && lancPf(s4).length===px(s4).divisoes.length && lancPf(s4).length>0, txt(s4));

// ============ (f) controles: carregado, tudo nasce uma vez; o que não precisa de módulo confirma ============
console.log("(f) controles positivos");
tudoCarregado();
s0 = estado([{ destinoId:"dF", valor:100 }, { destinoId:"dR", valor:150 }, { destinoId:"dP", valor:120 }, { destinoId:"dPF", valor:200 }, { destinoId:"dS", valor:300 }, { destinoId:"dE", valor:80 }]);
s1 = confirma(s0);
t("tudo carregado: 3 lançamentos em Negociações, 1 repasse e 1 Pix na Família, uma vez cada", px(s1).status==="direcionado" && lancPf(s1).length===3 && repFf(s1).length===1 && pixFf(s1).length===1, txt(s1));
t("cada lançamento no cadastro e valor certos", [[F_FORN, 100], [F_REP, 150], [F_PREST, 120]].every(([f, v]) => lancPf(s1).filter((l) => l.fornId===f && l.valor===v).length===1), JSON.stringify(lancPf(s1).map((l) => [l.fornId, l.valor, l.origemPix])));
s2 = confirma(s1);
t("confirmar duas vezes não duplica", lancPf(s2).length===3 && repFf(s2).length===1 && pixFf(s2).length===1, txt(s2));
s2 = confirma(reabre(s2));
t("reabrir e confirmar de novo não duplica", px(s2).status==="direcionado" && lancPf(s2).length===3 && repFf(s2).length===1 && pixFf(s2).length===1, txt(s2));
carregando("pf", "ff");
s0 = estado([{ destinoId:"dE", valor:80 }]); s1 = confirma(s0);
t("conta da empresa não usa Negociações nem Família: confirma mesmo com os dois carregando", px(s1).status==="direcionado" && !avisou(s1, /carreg/), txt(s1));
s0 = estado([{ destinoId:"dS", valor:300, via:"maquininha" }]); s1 = confirma(s0);
t("maquininha para o sócio não lança na Família: confirma com a Família carregando", px(s1).status==="direcionado" && pixFf(s1).length===0, txt(s1));
carregando("ff");
s0 = estado([{ destinoId:"dF", valor:100 }]); s1 = confirma(s0);
t("fornecedor não usa a Família: confirma com a Família carregando e o lançamento nasce", px(s1).status==="direcionado" && lancPf(s1).length===1, txt(s1));
carregando("pf");
s0 = estado([{ destinoId:"dS", valor:300 }]); s1 = confirma(s0);
t("sócio não usa Negociações: confirma com Negociações carregando e o Pix da Família nasce", px(s1).status==="direcionado" && pixFf(s1).length===1, txt(s1));

// ============ (g) reabrir sem o módulo carregado ============
console.log("(g) Reabrir com o módulo ainda carregando (antes: o Pix voltava para a fila e o lançamento ficava órfão)");
tudoCarregado();
s1 = confirma(estado([{ destinoId:"dF", valor:100 }]));
carregando("pf"); s2 = reabre(s1);
t("fornecedor: reabrir é recusado, o Pix continua direcionado com o lançamento", recusou(s1, s2, /Negociações ainda não carregou/) && lancPf(s2).length===1, txt(s2));
t("nunca fica na fila com lançamento órfão em Negociações", !(px(s2).status==="fila" && lancPf(s2).length>0), txt(s2));
tudoCarregado(); s2 = reabre(s1);
t("carregado: reabre e o lançamento sai", px(s2).status==="fila" && lancPf(s2).length===0, txt(s2));
s1 = confirma(estado([{ destinoId:"dPF", valor:200 }, { destinoId:"dS", valor:300 }]));
carregando("ff"); s2 = reabre(s1);
t("família: reabrir é recusado, repasse e Pix continuam ligados ao pedido direcionado", recusou(s1, s2, /A Família ainda não carregou/) && repFf(s2).length===1 && pixFf(s2).length===1, txt(s2));
tudoCarregado(); s2 = reabre(s1);
t("carregado: reabre e o repasse e o Pix da Família saem", px(s2).status==="fila" && repFf(s2).length===0 && pixFf(s2).length===0, txt(s2));
carregando("pf", "ff");
s1 = (() => { tudoCarregado(); const c = confirma(estado([{ destinoId:"dE", valor:80 }])); carregando("pf", "ff"); return c; })(); s2 = reabre(s1);
t("conta da empresa: reabre mesmo com os módulos carregando", px(s2).status==="fila", txt(s2));

// ============ (h) regra pura (domain/direcionar-modulos.js) ============
console.log("(h) regra pura: quais módulos o pedido usa");
if(dm && dm.modulosDoPix && dm.faltaParaDirecionar){
  const m = (divs, o) => dm.modulosDoPix(Object.assign({ divisoes:divs }, o), DEST), ig = (a, b) => JSON.stringify(a)===JSON.stringify(b);
  t("fornecedor, representante e prestador da empresa: Contas e Negociações", ["dF", "dR", "dP"].every((id) => ig(m([{ destinoId:id, valor:1 }]), { cp:true, pf:true, ff:false })));
  t("fornecedor por link ou maquininha também usa Negociações (Maquininha Banho)", ig(m([{ destinoId:"dF", valor:1, via:"link" }]), { cp:true, pf:true, ff:false }));
  t("prestador da família por Pix: Contas e Família (não Negociações)", ig(m([{ destinoId:"dPF", valor:1 }]), { cp:true, pf:false, ff:true }));
  t("prestador da família por link: só Contas", ig(m([{ destinoId:"dPF", valor:1, via:"link" }]), { cp:true, pf:false, ff:false }));
  t("sócio por Pix: Contas e Família; pedido de demonstração não lança", ig(m([{ destinoId:"dS", valor:1 }]), { cp:true, pf:false, ff:true }) && ig(m([{ destinoId:"dS", valor:1 }], { demo:true }), { cp:true, pf:false, ff:false }));
  t("conta da empresa: só Contas; pedido sem divisão: nada", ig(m([{ destinoId:"dE", valor:1 }]), { cp:true, pf:false, ff:false }) && ig(m([]), { cp:false, pf:false, ff:false }));
  t("destino que não existe nas Contas: só Contas (nada a lançar)", ig(m([{ destinoId:"naoexiste", valor:1 }]), { cp:true, pf:false, ff:false }));
  const f = (est, acao) => dm.faltaParaDirecionar({ divisoes:[{ destinoId:"dF", valor:1 }, { destinoId:"dS", valor:1 }] }, DEST, (c) => est[c] || "ok", acao);
  t("tudo carregado: nada falta", f({})===null);
  t("ordem do aviso: Contas, depois Negociações, depois Família", f({ cp:"carregando", pf:"carregando", ff:"carregando" }).modulo==="cp" && f({ pf:"carregando", ff:"carregando" }).modulo==="pf" && f({ ff:"carregando" }).modulo==="ff");
  t("o texto diz o que fazer (confirmar ou reabrir de novo)", /confirme de novo/.test(f({ pf:"carregando" }).msg) && /reabra de novo/.test(f({ pf:"carregando" }, "reabra").msg));
  t("conta sem acesso ao módulo tem aviso próprio", f({ ff:"sem_acesso" }).estado==="sem_acesso" && /não abre a Família/.test(f({ ff:"sem_acesso" }).msg));
} else t("domain/direcionar-modulos.js existe e exporta a regra", false);

// ============ (i) ligação de verdade com a sincronização (sem o leitor do teste) ============
console.log("(i) leitura real do estado dos módulos (lib/sync-modulos.js)");
if(dm && dm.trocarLeitorDeModulos) dm.trocarLeitorDeModulos(null);
EST = {};
s0 = estado([{ destinoId:"dF", valor:100 }]); s1 = confirma(s0);
t("sem servidor (demonstração e testes): o estado da tela é o dado, confirma e lança", px(s1).status==="direcionado" && lancPf(s1).length===1, txt(s1));
mem.sorelly_api_url = "http://servidor.teste"; mem.sorelly_token = "token-de-teste";   // com servidor e login, e nenhuma leitura respondida ainda
s1 = confirma(s0);
t("com servidor e login e nenhum módulo lido ainda: recusada, nada muda", recusou(s0, s1, /ainda não carreg/), txt(s1));
delete mem.sorelly_api_url; delete mem.sorelly_token;
s1 = confirma(s0);
t("sem servidor de novo: confirma", px(s1).status==="direcionado" && lancPf(s1).length===1, txt(s1));
ligar();

console.log("\nCONFIRMAR SEM MÓDULO: "+ok+" ok, "+falha+" com falha");
process.exit(falha ? 1 : 0);

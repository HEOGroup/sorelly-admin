// TESTE: o rótulo "destino · conta" que o Direcionar grava na parte do pagamento não repete o mesmo texto ("X · X") (20/12/2026, rodada DIRECIONAR, pedido P1).
// Roda contra o reducer DE VERDADE (state/reducer.js, case "DP"): pedido da representante, pedido do atendimento interno e "juntar depois da conta".
// Propriedade: SÓ o texto muda. Valor, comprovante, identidade da conta e instrução do Pix (chave, favorecido, banco) continuam iguais aos de antes.
// Dado FICTÍCIO. Não toca em banco nem em servidor.
// Uso: node --import ./scripts/lib/alias-src.mjs scripts/testar-rotulo-direcionar.mjs   (saída 1 = alguma conferência falhou)
import { createJiti } from "jiti";
import path from "node:path";
const raiz = process.cwd();
delete process.env.SIMULACAO_ACERTOS; delete process.env.DATABASE_URL;
globalThis.localStorage = { getItem(){ return null; }, setItem(){}, removeItem(){} };
globalThis.window = globalThis.window || { localStorage: globalThis.localStorage, addEventListener(){}, removeEventListener(){}, location:{ search:"" } };
const jiti = createJiti(path.join(raiz, "x.js"), { alias: { "@": path.join(raiz, "src") }, interopDefault: true });
const { reducer } = await jiti.import("@/apps/montagem/state/reducer");
const { rotuloDestinoConta } = await jiti.import("@/apps/montagem/domain/direcionar-pix");
const { partesDasDivisoes } = await jiti.import("@/apps/montagem/domain/pagamento-rep");
const { identidadeEInstrucao, dadosDaConta } = await jiti.import("@/apps/montagem/lib/chave-da-parte");

let ok = 0, falhou = 0;
const t = (n, c, x) => { if(c){ ok++; console.log("  ok      "+n); } else { falhou++; console.log("  FALHOU  "+n+(x!==undefined ? " -> "+(typeof x==="string" ? x : JSON.stringify(x)) : "")); } };
const titulo = (x) => console.log("\n"+x);
const copia = (v) => JSON.parse(JSON.stringify(v));

// ── cadastro fictício: conta da empresa com o MESMO nome do destino (o caso que repetia), destino CNPJ comum, destino cujo nome já termina na conta e sócio com conta de mesmo nome
const DEST = [
  {id:"DX", nome:"Banco Ficticio PJ", tipo:"CNPJ", cnpjId:"34", ativo:true},
  {id:"D34", nome:"CNPJ 34 · Loja Teste", tipo:"CNPJ", cnpjId:"34", ativo:true},
  {id:"D59", nome:"CNPJ 59 · Outra Loja · Banco Sul", tipo:"CNPJ", cnpjId:"59", ativo:true},
  {id:"DS", nome:"Socia Teste", tipo:"FAMILIA", personaId:"st", ativo:true, numerario:"PSO", numerarioNome:"Pix - Socia Teste - PF"}];
const base = () => ({usuario:"Financeiro", dp:{pix:[], kits:[], regras:[], contasRep:{}, contasRepExtra:{}}, lancFin:[], acertosConsignado:[],
  saldosContas:{blocos:[{id:"34", nome:"Loja Teste · 34"}, {id:"59", nome:"Outra Loja · 59"}], contas:[{id:"cF", nome:"Banco Ficticio PJ", tipo:"PJ", bloco:"34", numerario:"PF1"}, {id:"cT", nome:"Banco Teste", tipo:"PJ", bloco:"34", numerario:"PT1"}, {id:"cS", nome:"Banco Sul", tipo:"PJ", bloco:"59", numerario:"PS1"}]},
  px:{contas:[{id:"PIX cF", label:"PIX - FICTICIO - 34", caixaId:"cF", chave:"ficticio@exemplo.com", chaveTipo:"EMAIL", ativa:true}, {id:"PIX cT", label:"PIX - TESTE - 34", caixaId:"cT", chave:"teste34@exemplo.com", chaveTipo:"EMAIL", ativa:true}, {id:"PIX cS", label:"PIX - SUL - 59", caixaId:"cS", chave:"sul59@exemplo.com", chaveTipo:"EMAIL", ativa:true}]},
  ff:{personas:[{id:"st", nome:"Socia Teste"}], prest:[], pix:[], repasses:[], dividas:[], hist:[], contasBanc:[{id:"cbS", personaId:"st", nome:"Socia Teste", banco:"Banco Norte", chavePix:"socia@exemplo.com", chavePixTipo:"EMAIL", ativo:true, numerario:"PSO", numerarioNome:"Pix - Socia Teste - PF"}]},
  cp:{destinos:copia(DEST), orientacoes:[], lanc:[]}, aviso:null});
const DP = (s, a) => reducer(s, Object.assign({type:"DP", por:"Financeiro"}, a));
const pedir = (s, o) => reducer(s, Object.assign({type:"REP_PAG", op:"pedir", kitId:"K1", rev:"Cliente Ficticia", rep:"Rep Teste", pid:"p1", forma:"pix", valor:500, parcelas:1, ctx:{vendas:1500, aPagar:500, pagos:[]}}, o));
const direciona = (s, id, divs) => DP(DP(s, {op:"divisao", id, divisoes:divs}), {op:"confirma", id});
const lfRep = (s) => (s.lancFin||[]).find((x) => x.id==="LFR_PK1");
const pix = (s, id) => ((s.dp && s.dp.pix)||[]).find((x) => x.id===id);
const nomeD = (id) => (DEST.find((d) => d.id===id) || {}).nome || "";
const semHora = (p) => { const q = copia(p); if(q.pix) delete q.pix.em; return q; };
// a parte como era gravada ANTES (texto somado direto), para provar que só o texto muda
const antigas = (s, divs, valor) => partesDasDivisoes(divs, valor, null, nomeD, (desc, d) => identidadeEInstrucao(s, desc, d)).map(semHora);

titulo("1) Representante: conta com o mesmo nome do destino");
{
  const s = direciona(pedir(base()), "rp1", [{destinoId:"DX", valor:500, via:"pix", conta:"Banco Ficticio PJ"}]);
  const p = lfRep(s).linhas[0].partes;
  t("o pedido foi direcionado e a linha recebeu uma parte", pix(s, "rp1").status==="direcionado" && p.length===1, pix(s, "rp1").status);
  t("o texto da parte sai uma vez só (\"Banco Ficticio PJ\"), nunca \"X · X\"", p[0].descricao==="Banco Ficticio PJ", p[0].descricao);
  const ant = antigas(s, pix(s, "rp1").divisoes, 500)[0];
  t("só o texto mudou: valor, comprovante, identidade e instrução do Pix iguais aos de antes", JSON.stringify(Object.assign(semHora(p[0]), {descricao:""}))===JSON.stringify(Object.assign({}, ant, {descricao:""})), [semHora(p[0]), ant]);
  t("a instrução guardada é a chave da conta escolhida", !!p[0].pix && p[0].pix.chave==="ficticio@exemplo.com", p[0].pix);
  const lida = dadosDaConta(s, p[0].descricao, p[0]);
  t("ler a chave pela parte gravada (texto novo) devolve a mesma chave", !!lida && lida.chave==="ficticio@exemplo.com", lida);
}

titulo("2) Representante: textos diferentes continuam \"destino · conta\"");
{
  const s = direciona(pedir(base()), "rp1", [{destinoId:"D34", valor:500, via:"pix", conta:"Banco Teste"}]);
  t("destino e conta diferentes: nada muda (\"CNPJ 34 · Loja Teste · Banco Teste\")", lfRep(s).linhas[0].partes[0].descricao==="CNPJ 34 · Loja Teste · Banco Teste", lfRep(s).linhas[0].partes[0].descricao);
  const s2 = direciona(pedir(base()), "rp1", [{destinoId:"D59", valor:500, via:"pix", conta:"banco sul"}]);
  t("nome do destino que já termina na conta: a conta não é escrita de novo", lfRep(s2).linhas[0].partes[0].descricao==="CNPJ 59 · Outra Loja · Banco Sul", lfRep(s2).linhas[0].partes[0].descricao);
  const s3 = direciona(pedir(base()), "rp1", [{destinoId:"D34", valor:500, via:"pix"}]);
  t("sem conta: só o nome do destino", lfRep(s3).linhas[0].partes[0].descricao==="CNPJ 34 · Loja Teste", lfRep(s3).linhas[0].partes[0].descricao);
  const s4 = direciona(pedir(base()), "rp1", [{destinoId:"DX", valor:300, via:"pix", conta:"Banco Ficticio PJ"}, {destinoId:"D34", valor:200, via:"pix", conta:"Banco Teste"}]);
  const p4 = lfRep(s4).linhas[0].partes;
  t("Pix dividido em duas contas: uma parte por conta, cada uma com o seu valor e o seu texto", p4.length===2 && p4[0].descricao==="Banco Ficticio PJ" && p4[0].valor===300 && p4[1].descricao==="CNPJ 34 · Loja Teste · Banco Teste" && p4[1].valor===200, p4.map((q) => [q.descricao, q.valor]));
  t("Pix dividido: a instrução de cada parte é a da sua conta", !!p4[0].pix && p4[0].pix.chave==="ficticio@exemplo.com" && !!p4[1].pix && p4[1].pix.chave==="teste34@exemplo.com", p4.map((q) => q.pix && q.pix.chave));
}

titulo("3) Sócio com conta de mesmo nome: o texto não repete e a instrução continua a da conta escolhida");
{
  const s = direciona(pedir(base()), "rp1", [{destinoId:"DS", valor:500, via:"pix", conta:"Socia Teste", casa:"Casa"}]);
  const p = lfRep(s).linhas[0].partes, ant = antigas(s, pix(s, "rp1").divisoes, 500)[0];
  t("o texto sai uma vez só (\"Socia Teste\")", pix(s, "rp1").status==="direcionado" && p.length===1 && p[0].descricao==="Socia Teste", [pix(s, "rp1").status, p[0] && p[0].descricao, s.aviso]);
  t("a instrução do Pix é a mesma de antes (lida com o texto completo)", JSON.stringify(Object.assign(semHora(p[0]), {descricao:""}))===JSON.stringify(Object.assign({}, ant, {descricao:""})), [semHora(p[0]), ant]);
}

titulo("4) Atendimento interno: conta com o mesmo nome do destino");
{
  const ini = Object.assign(base(), {internos:[{id:"I1", nome:"Cliente Interna"}], lancFin:[{id:"LFI1", internoId:"I1", nome:"Cliente Interna", finalizado:false, conferido:false, linhas:[{tipo:"pagamento", forma:"pix", valor:1000, isento:false, partes:[{descricao:"", valor:1000, comprovante:null, ok:false}]}]}]});
  let s = DP(ini, {op:"int_pedir", internoId:"I1", nome:"Cliente Interna", atendente:"Atendente Teste", vendas:3000, aPagar:1000, abertas:[{forma:"pix", valor:1000, linha:0}], pagos:[]});
  s = direciona(s, "PII1", [{destinoId:"DX", valor:1000, via:"pix", conta:"Banco Ficticio PJ", parte:"pix#0"}]);
  const p = s.lancFin[0].linhas[0].partes;
  t("o pedido interno foi direcionado e a linha recebeu a parte", pix(s, "PII1").status==="direcionado" && p.length===1, [pix(s, "PII1").status, s.aviso]);
  t("o texto da parte sai uma vez só", p[0].descricao==="Banco Ficticio PJ", p[0].descricao);
  t("a instrução guardada é a chave da conta escolhida", !!p[0].pix && p[0].pix.chave==="ficticio@exemplo.com", p[0].pix);
  let s2 = DP(ini, {op:"int_pedir", internoId:"I1", nome:"Cliente Interna", atendente:"Atendente Teste", vendas:3000, aPagar:1000, abertas:[{forma:"pix", valor:1000, linha:0}], pagos:[]});
  s2 = direciona(s2, "PII1", [{destinoId:"D34", valor:1000, via:"pix", conta:"Banco Teste", parte:"pix#0"}]);
  t("interno, textos diferentes: \"destino · conta\" como antes", s2.lancFin[0].linhas[0].partes[0].descricao==="CNPJ 34 · Loja Teste · Banco Teste", s2.lancFin[0].linhas[0].partes[0].descricao);
}

titulo("5) Juntar dois Pix depois da conta enviada");
{
  const lin = (pid, valor, tipo) => ({tipo:tipo||"pagamento", forma:"pix", pid, valor, isento:false, enviada:false, partes:[]});
  const pd = (id, pid, valor) => ({id, pid, kitId:"K4", status:"fila", valor, origem:"rep", quem:"Rep T", revendedora:"Rev T", repOrigem:"Rep T", recebidoEm:Date.now(), divisoes:[], pagos:[], forma:"pix"});
  const ini = Object.assign(base(), {usuario:"Marcus", dp:{pix:[pd("rA", "PA", 1105.60), pd("rB", "PB", 164)], regras:[], contasRep:{}, contasRepExtra:{}},
    lancFin:[{id:"LFR_PK4", origem:"rep", pedidoRep:true, repId:"K4", linhas:[lin("PA", 1105.60), lin("PB", 164, "brinde")]}],
    acertosConsignado:[{id:"AC4", kitId:"K4", tipo:"acerto", pagamentos:[{forma:"pix", valor:1105.60, pid:"PA"}, {forma:"pix", valor:164, pid:"PB"}]}]});
  let s = direciona(ini, "rA", [{destinoId:"DX", valor:1105.6, via:"pix", conta:"Banco Ficticio PJ", parte:"pix#0"}]);
  s = DP(s, {op:"juntar_pedidos", id:"rA", ids:["rB"]});
  const a = pix(s, "rA"), l = s.lancFin.find((x) => x.id==="LFR_PK4").linhas.find((x) => x.pid==="PA");
  t("juntar depois da conta: continua direcionado, com o valor somado", !!a && a.status==="direcionado" && a.valor===1269.6 && l.partes.length===1 && l.partes[0].valor===1269.6, [a && a.status, a && a.valor, l.partes]);
  t("juntar depois da conta: o texto da parte sai uma vez só", !!l.partes[0] && l.partes[0].descricao==="Banco Ficticio PJ", l.partes[0] && l.partes[0].descricao);
}

titulo("6) Propriedade: em combinações sorteadas, só o texto muda");
{
  let sem = 20261220; const rnd = () => { sem = (sem*1103515245+12345) & 0x7fffffff; return sem/0x7fffffff; }, um = (a) => a[Math.floor(rnd()*a.length)];
  const CONTAS = {DX:["Banco Ficticio PJ", "banco ficticio pj", "Banco Teste", ""], D34:["Banco Teste", "Loja Teste", "", "CNPJ 34 · Loja Teste"], D59:["Banco Sul", "banco sul", "Banco Teste", ""], DS:["Socia Teste", "Banco Norte", ""]};
  let casos = 0, textoErrado = 0, restoMudou = 0, repetidos = 0, recusados = 0, ex = null;
  for(let i = 0; i<300; i++){
    const n = 1+Math.floor(rnd()*3), cent = 50000, cortes = []; for(let k = 1; k<n; k++) cortes.push(1+Math.floor(rnd()*(cent-2)));
    cortes.sort((a, b) => a-b); const vals = cortes.concat([cent]).map((c, k) => (c-(k ? cortes[k-1] : 0))/100).filter((v) => v>0);
    const divs = vals.map((v) => { const dId = um(["DX", "D34", "D59", "DS"]), d = {destinoId:dId, valor:v, via:"pix", conta:um(CONTAS[dId])}; if(dId==="DS") d.casa = "Casa"; return d; });
    const s = direciona(pedir(base()), "rp1", divs), x = pix(s, "rp1"); if(!x || x.status!=="direcionado"){ recusados++; continue; }
    casos++; const novas = lfRep(s).linhas[0].partes.map(semHora), velhas = antigas(s, x.divisoes, 500);
    // texto esperado: o de antes, com cada "destino · conta" trocado pelo rótulo sem repetição
    const troca = {}; x.divisoes.forEach((d) => { troca[nomeD(d.destinoId)+(d.conta ? " · "+d.conta : "")] = rotuloDestinoConta(nomeD(d.destinoId), d.conta); });
    const esperado = (desc) => Object.prototype.hasOwnProperty.call(troca, desc) ? troca[desc] : desc.split(" + ").map((z) => Object.prototype.hasOwnProperty.call(troca, z) ? troca[z] : z).filter((z, k, a) => a.indexOf(z)===k).join(" + ");
    if(novas.length!==velhas.length){ restoMudou++; ex = ex || {divs, novas, velhas}; continue; }
    novas.forEach((p, k) => { if(p.descricao!==esperado(velhas[k].descricao)){ textoErrado++; ex = ex || {divs, novo:p.descricao, antigo:velhas[k].descricao}; }
      if(JSON.stringify(Object.assign({}, p, {descricao:""}))!==JSON.stringify(Object.assign({}, velhas[k], {descricao:""}))){ restoMudou++; ex = ex || {divs, novo:p, antigo:velhas[k]}; }
      if(/(^| · )([^·+]+) · \2( \+ |$)/.test(p.descricao)) { repetidos++; ex = ex || {divs, repetido:p.descricao}; } });
  }
  t("houve casos de verdade (direcionamentos aceitos): "+casos+" de 300 ("+recusados+" recusados pelas regras do Direcionar)", casos>=100, casos);
  t("o texto novo é o de antes com o rótulo sem repetição, em todos os casos", textoErrado===0, ex);
  t("valor, comprovante, identidade e instrução de cada parte iguais aos de antes, em todos os casos", restoMudou===0, ex);
  t("nenhuma parte termina com o mesmo texto dos dois lados do ponto", repetidos===0, ex);
}

titulo("7) Parte ANTIGA já gravada como \"X · X\": a tela mostra uma vez só, sem regravar o dado");
{
  const { rotuloContaPadrao, nomePropio, nomeMaquininha } = await jiti.import("@/apps/montagem/lib/nome-conta");
  let pc = {}; try { pc = await jiti.import("@/apps/montagem/domain/direcionar-confirmar"); } catch(e){ pc = {}; }
  const fs = await import("node:fs");
  const velha = "Banco Ficticio PJ · Banco Ficticio PJ";
  t("linhas do acerto (caminho normal da tela, rotuloContaPadrao): \"X · X\" aparece como \"X\"", rotuloContaPadrao(velha, "")==="Banco Ficticio PJ", rotuloContaPadrao(velha, ""));
  // os dois pontos da tela que mostravam o texto gravado sem passar pelo rótulo: a conta do item automático e o título do visualizador de comprovantes
  const cru = (d) => nomeMaquininha(d) || nomePropio(String(d).replace(/\s*-\s*/g, " · "));
  t("ANTES: o texto cru (item automático e título do comprovante) mostrava a repetição", / · /.test(cru(velha)) && cru(velha).split(" · ")[0]===cru(velha).split(" · ")[1], cru(velha));
  const limpo = pc.contaSemRepetir || (() => null);
  t("AGORA: o mesmo texto, sem segmento repetido", limpo(velha)==="Banco Ficticio PJ", limpo(velha));
  t("maiúscula, minúscula e acento diferentes contam como o mesmo texto", limpo("Banco Ficticio PJ · banco fictício pj")==="Banco Ficticio PJ", limpo("Banco Ficticio PJ · banco fictício pj"));
  t("texto sem repetição não muda", limpo("CNPJ 34 · Loja Teste · Banco Teste")==="CNPJ 34 · Loja Teste · Banco Teste" && limpo("Banco Teste")==="Banco Teste" && limpo("")==="");
  t("contas juntas (\"A + B\") não mudam", limpo("CNPJ 34 · Loja Teste · Banco Teste + CNPJ 59 · Outra Loja · Banco Sul")==="CNPJ 34 · Loja Teste · Banco Teste + CNPJ 59 · Outra Loja · Banco Sul");
  t("contas juntas do MESMO CNPJ: cada conta é limpa sozinha (o CNPJ da segunda não some)", limpo("CNPJ 34 · Loja Teste · Banco Teste + CNPJ 34 · Loja Teste · Banco Um")==="CNPJ 34 · Loja Teste · Banco Teste + CNPJ 34 · Loja Teste · Banco Um", limpo("CNPJ 34 · Loja Teste · Banco Teste + CNPJ 34 · Loja Teste · Banco Um"));
  t("contas juntas com repetição dentro de uma delas: só a repetida muda", limpo("Banco Ficticio PJ · Banco Ficticio PJ + CNPJ 34 · Loja Teste · Banco Teste")==="Banco Ficticio PJ + CNPJ 34 · Loja Teste · Banco Teste", limpo("Banco Ficticio PJ · Banco Ficticio PJ + CNPJ 34 · Loja Teste · Banco Teste"));
  t("texto vazio ou ausente devolve vazio", limpo(null)==="" && limpo(undefined)==="");
  const fonte = fs.readFileSync(path.join(raiz, "src/apps/montagem/pages/DirecionarPix.js"), "utf8");
  const lAuto = (fonte.split("\n").filter((x) => x.indexOf("var ord = [], cts = [];")>=0)[0] || ""), lComp = (fonte.split("\n").filter((x) => x.indexOf("var compsDe = function(x)")>=0)[0] || "");
  t("a tela: a conta do item automático passa pelo texto sem repetição", /cts\.push\(nomeMaquininha\(p\.descricao\) \|\| nomePropio\(contaSemRepetir\(/.test(lAuto), lAuto.slice(0, 60));
  t("a tela: o título do visualizador de comprovantes passa pelo texto sem repetição", /conta:contaSemRepetir\(/.test(lComp), lComp.slice(0, 60));
  t("a tela só muda o que MOSTRA: nenhuma das duas linhas despacha ação nem grava", !/c\.d\(/.test(lAuto) && !/c\.d\(/.test(lComp));
}

console.log("\nRÓTULO DO DIRECIONAR: "+ok+" ok, "+falhou+" FALHOU");
process.exit(falhou ? 1 : 0);

// TESTE DE REGRESSÃO DAS PROTEÇÕES DOS PAGAMENTOS DE ACERTOS (Marcus, 06/12/2026 · Pagamentos 2.0). Dados INVENTADOS, tudo em memória.
// Confere que um acerto não vira dois, que um pagamento não entra duas vezes e que o mesmo Pix não abate a dívida do fornecedor em dobro,
// na TELA (reducer de verdade) e no SERVIDOR (gravação do módulo com um banco de mentira na memória: nada de banco real, nada de rede, nada de .env).
// Uso: node --import ./scripts/lib/alias-src.mjs scripts/testar-protecoes-pagamentos.mjs   (saída 1 = alguma proteção falhou)
// Linhas: "ok" = proteção conferida · "FALHOU" = proteção quebrada · "LACUNA" = proteção que ainda NÃO existe (o teste só registra) · "NOTA" = não testável sem extrair código da tela.
import { createJiti } from "jiti";
import path from "node:path";
const raiz = process.cwd();
// garantia: este teste nunca toca no banco nem no registro de decisões da 3110
delete process.env.SIMULACAO_ACERTOS;
delete process.env.DATABASE_URL;
globalThis.localStorage = { getItem(){ return null; }, setItem(){}, removeItem(){} };
globalThis.window = globalThis.window || { localStorage: globalThis.localStorage, addEventListener(){}, removeEventListener(){}, location:{ search:"" } };
const jiti = createJiti(path.join(raiz, "x.js"), { alias: { "@": path.join(raiz, "src") }, interopDefault: true });
const { reducer } = await jiti.import("@/apps/montagem/state/reducer");
const { novo: estadoInicial } = await jiti.import("@/apps/montagem/state/store");
const dpm = await jiti.import("@/apps/montagem/domain/direcionar-pix");
const pfm = await jiti.import("@/apps/montagem/domain/pf");
const cdm = await jiti.import("@/apps/montagem/domain/conciliar-devmaster");
const { lancamentoConferido, contasDefinidas } = await jiti.import("@/apps/montagem/domain/atendimento-interno");
const { idPedidoRep } = await jiti.import("@/apps/montagem/domain/pagamento-rep");
const { gravarComCliente } = await jiti.import("@/server/estado-modulo");
const { protegerIdentidadeAcerto, tirarPartesRepetidas, protegerAbatimentoUnico, protegerConfirmados, tirarSemVinculo } = await jiti.import("@/server/identidade-acerto");
const cms = await jiti.import("@/apps/montagem/domain/comissoes");
const { aplicarLotePf } = await jiti.import("@/server/lote-pf");
const { tirarRepetidos, acertoDoMesmoKit } = await jiti.import("@/server/trava-acertos");
const { extrairArquivos } = await jiti.import("@/server/arquivos-modulo");
let fatiaDoModulo = null;
try { fatiaDoModulo = (await jiti.import("@/apps/montagem/lib/sync-modulos")).fatiaDoModulo; } catch { fatiaDoModulo = null; }

let ok = 0, falhou = 0, lacunas = 0, notas = 0;
const t = (n, c, x) => { if(c){ ok++; console.log("  ok      "+n); } else { falhou++; console.log("  FALHOU  "+n+(x!==undefined ? " -> "+(typeof x==="string" ? x : JSON.stringify(x)) : "")); } };
// lacuna conhecida: `aberta` = o servidor ainda aceita. No dia em que for fechada, a linha vira "ok" (e a lista de lacunas diminui).
const lacuna = (n, aberta) => { if(aberta){ lacunas++; console.log("  LACUNA  "+n); } else { ok++; console.log("  ok      (lacuna fechada) "+n); } };
const nota = (n) => { notas++; console.log("  NOTA    "+n); };
const titulo = (x) => console.log("\n"+x);
const copia = (v) => JSON.parse(JSON.stringify(v));
const calado = async (fn) => { const w = console.warn; console.warn = () => {}; try { return await fn(); } finally { console.warn = w; } };
const ontem = (() => { const n = new Date(Date.now()-864e5); return n.getFullYear()+"-"+String(n.getMonth()+1).padStart(2, "0")+"-"+String(n.getDate()).padStart(2, "0"); })();

// ── estado de mentira da tela ──
const DEST = [{id:"D34", nome:"CNPJ 34 · Sorelly Atacadista", tipo:"CNPJ", cnpjId:"34", ativo:true}, {id:"D59", nome:"CNPJ 59 · Serenity", tipo:"CNPJ", cnpjId:"59", ativo:true}];
const base = () => ({usuario:"Marcus", dp:{pix:[], kits:[], regras:[], contasRep:{}, contasRepExtra:{}}, lancFin:[], acertosConsignado:[], px:{}, cp:{destinos:copia(DEST), orientacoes:[], lanc:[]}, aviso:null});
const pedir = (s, o) => reducer(s, Object.assign({type:"REP_PAG", op:"pedir", kitId:"K1", rev:"Cliente Ficticia", rep:"Rep Teste", pid:"p1", forma:"pix", valor:500, parcelas:1, ctx:{vendas:1500, aPagar:500, pagos:[]}}, o));
const DP = (s, a) => reducer(s, Object.assign({type:"DP", por:"Lucas"}, a));
const lfDe = (s, id) => (s.lancFin||[]).find((x) => x.id===id);
const pixDe = (s, id) => ((s.dp && s.dp.pix)||[]).find((x) => x.id===id);
const doKit = (s, kit) => ((s.dp && s.dp.pix)||[]).filter((x) => x.origem==="rep" && x.kitId===kit);
const confirmaPartes = (s, id, i) => reducer(s, {type:"FIN_LINHA", id, i, patch:{partes:lfDe(s, id).linhas[i].partes.map((p) => Object.assign({}, p, {ok:true, confPor:"Marcus", confEm:1}))}, por:"Marcus"});

// ── banco de mentira: só as consultas que a gravação do módulo faz (src/server/estado-modulo.js e identidade-acerto.js) ──
function bancoDeMentira(ini){
  const b = {mod:copia((ini && ini.mod) || {}), versao:Object.assign({}, (ini && ini.versao) || {}), rpf:(ini && ini.rpf) || {}, log:[], falhaEm:null};
  Object.keys(b.mod).forEach((m) => { if(!(m in b.versao)) b.versao[m] = 1; });
  // cada gravação usa a sua conexão; o "select ... for update" trava a linha do módulo até o commit ou o rollback (uma transação por vez, como no Postgres)
  let fila = Promise.resolve();
  b.novoCliente = () => { let solta = null, antes = null; const fim = () => { antes = null; if(solta){ const f = solta; solta = null; f(); } }; return { async query(sql, p){
    const q = String(sql).replace(/\s+/g, " ").trim().toLowerCase();
    if(b.falhaEm && b.falhaEm.test(q)){ b.falhaEm = null; throw new Error("conexão caiu (simulado)"); }
    if(q==="begin") return {rows:[]};
    if(/ for update$/.test(q) && !solta){ const anterior = fila; let libera; fila = new Promise((ok2) => { libera = ok2; }); await anterior; solta = libera; antes = copia({mod:b.mod, versao:b.versao, log:b.log}); }
    if(q==="commit"){ fim(); return {rows:[]}; }
    if(q==="rollback"){ if(antes){ b.mod = antes.mod; b.versao = antes.versao; b.log = antes.log; } fim(); return {rows:[]}; }
    if(q.startsWith("insert into sorelly.estado_modulo (")){ if(!(p[0] in b.mod)){ b.mod[p[0]] = {}; b.versao[p[0]] = 0; } return {rows:[]}; }
    if(q.startsWith("select versao from sorelly.estado_modulo")) return {rows:[{versao:b.versao[p[0]]}]};
    if(q.startsWith("select conteudo as parte")) return {rows:[{parte:copia(b.mod[p[0]]), versao:b.versao[p[0]]}]};
    if(q.startsWith("select (select coalesce(jsonb_object_agg")){ const parte = {}; p[1].forEach((k) => { if(k in b.mod[p[0]]) parte[k] = copia(b.mod[p[0]][k]); }); return {rows:[{parte, versao:b.versao[p[0]]}]}; }
    // 20/12/2026: o cadastro que as travas do Pix leem na mesma transação (trava-elegibilidade-pix.js e trava-saldo-fornecedor.js). Banco sem cadastro devolve vazio e a trava fecha, como no servidor sem cadastro.
    if(q.startsWith("savepoint") || q.startsWith("release savepoint") || q.startsWith("rollback to savepoint")) return {rows:[]};   // ponto de retorno da trava de saldo (uma leitura que falha não derruba a gravação)
    if(q.startsWith("select modulo, conteudo from sorelly.estado_modulo where modulo = any")) return {rows:p[0].filter((m) => m in b.mod).map((m) => ({modulo:m, conteudo:copia(b.mod[m])}))};
    if(q.startsWith("select e.key as k, e.value as v from sorelly.estado_modulo m, jsonb_each(m.conteudo) e where m.modulo = 'pag'")) return {rows:Object.keys(b.mod.pag || {}).filter((k) => /^(dp|lf)_/.test(k)).map((k) => ({k, v:copia(b.mod.pag[k])}))};
    if(q.includes("from sorelly.estado_item where modulo = 'rpf' and chave like")) return {rows:Object.keys(b.rpf).filter((k) => k.indexOf("a_")===0 && p[0].includes(b.rpf[k].kitId) && !b.rpf[k]._apagado && !b.rpf[k].demo && !b.rpf[k].cancelado).map((k) => ({chave:k, kit:b.rpf[k].kitId}))};   // os acertos vivos de um kit (um lançamento por kit)
    if(q.includes("from sorelly.estado_item where modulo = 'rpf'")) return {rows:p[0].filter((k) => b.rpf[k]).map((k) => ({chave:k, kit:b.rpf[k].kitId || null, apagado:b.rpf[k]._apagado ? "true" : null, demo:b.rpf[k].demo ? "true" : null, cancelado:b.rpf[k].cancelado ? JSON.stringify(b.rpf[k].cancelado) : null}))};
    if(q.includes("where m.modulo = 'pag' and e.key = any")) return {rows:p[0].filter((k) => b.mod.pag && b.mod.pag[k] && b.mod.pag[k]._apagado!==true && b.mod.pag[k].cancelado!==true).map((k) => ({chave:k}))};
    if(q.startsWith("update sorelly.estado_modulo set conteudo")){ Object.assign(b.mod[p[0]], JSON.parse(p[1])); b.versao[p[0]]++; return {rows:[{versao:b.versao[p[0]]}]}; }
    if(q.startsWith("insert into sorelly.estado_modulo_log")){ b.log.push({modulo:p[0], versao:p[1], tipo:p[2]}); return {rows:[]}; }
    if(q.includes("from sorelly.estado_modulo where modulo = 'int'")) return {rows:[{tem:p[0].filter((k) => !b.semAtendimento || !b.semAtendimento[k])}]};   // 07/12/2026: atendimento interno gravado (trava do pedido interno); b.semAtendimento = {i_<id>:true} simula o que não está gravado
    throw new Error("consulta não prevista no teste: "+q.slice(0, 90));
  } }; };
  b.cliente = b.novoCliente();
  // número do acerto de mentira (o de verdade abre o banco): o mesmo atendimento recebe sempre o mesmo número; b.falhaNumero = true simula a falha do contador
  b.numeros = {}; const numeros = async (itens) => { if(b.falhaNumero) throw new Error("contador do número do acerto caiu (simulado)"); const o = {}; itens.forEach((x) => { o[x.chave] = b.numeros[x.chave] = b.numeros[x.chave] || Object.keys(b.numeros).length+1; }); return o; };
  b.gravar = (modulo, chegou, modo, saida, por) => calado(() => gravarComCliente(b.novoCliente(), modulo, copia(chegou), modo || "chaves", por || "teste", undefined, (function(){ var sd = saida || {}; if(!sd.numeros) sd.numeros = numeros; return sd; })()));
  return b;
}
const comp = (n) => ({nome:"c"+n+".jpg", url:"/api/arquivo/ar_teste"+n+".jpg"});
const lfRep = (kit, extra) => Object.assign({id:"LFR_P"+kit, origem:"rep", pedidoRep:kit, repAcertoId:null, nome:"Cliente Ficticia", por:"Rep Teste", enviadoTs:1, etapaComprovantes:true, finalizado:true, conferido:false,
  linhas:[{tipo:"pagamento", forma:"pix", valor:500, isento:false, pid:"p1", parcelas:1, data:"2026-12-05", enviada:true, partes:[{descricao:"CNPJ 34 · Sorelly Atacadista · Safra 34", valor:500, comprovante:comp(1), ok:false}]}]}, extra||{});

try {
  // ───────────────────────── 1 ─────────────────────────
  titulo("1) Acerto com Pix inteiro: um acerto, um pagamento");
  let s = pedir(base());
  t("um lançamento só, com a identidade do kit (LFR_P<kit>)", s.lancFin.length===1 && s.lancFin[0].id===idPedidoRep("K1"), s.lancFin.map((x) => x.id));
  t("uma linha, uma parte, valor inteiro", s.lancFin[0].linhas.length===1 && s.lancFin[0].linhas[0].partes.length===1 && s.lancFin[0].linhas[0].valor===500);
  t("um pedido só na fila do Direcionar", doKit(s, "K1").length===1 && s.dp.pix[0].id==="rp1" && s.dp.pix[0].status==="fila", s.dp.pix.map((x) => x.id+":"+x.status));
  s = DP(s, {op:"divisao", id:"rp1", divisoes:[{destinoId:"D34", valor:500, via:"pix", conta:"Safra 34"}]});
  s = DP(s, {op:"confirma", id:"rp1"});
  t("direcionar não cria outro lançamento nem outra linha", s.lancFin.length===1 && s.lancFin[0].linhas.length===1 && doKit(s, "K1").length===1 && pixDe(s, "rp1").status==="direcionado", pixDe(s, "rp1") && pixDe(s, "rp1").status);
  t("a conta entra na MESMA parte (uma parte de R$ 500,00)", s.lancFin[0].linhas[0].partes.length===1 && s.lancFin[0].linhas[0].partes[0].valor===500 && /CNPJ 34/.test(s.lancFin[0].linhas[0].partes[0].descricao), s.lancFin[0].linhas[0].partes);
  if(fatiaDoModulo){ const f1 = fatiaDoModulo(s, "pag"); t("no servidor: uma chave do acerto e uma do pedido", Object.keys(f1).sort().join(",")==="dp_rp1,lf_LFR_PK1", Object.keys(f1)); }
  const s1 = s;

  // ───────────────────────── 2 ─────────────────────────
  titulo("2) Pix dividido: um acerto, várias partes (não conta também como inteiro)");
  let d = Object.assign(base(), {lancFin:[{id:"LFI1", internoId:"I1", nome:"Cliente Interna", finalizado:false, conferido:false, linhas:[{tipo:"pagamento", forma:"pix", valor:1000, isento:false, partes:[{descricao:"", valor:1000, comprovante:null, ok:false}]}]}]});
  d = DP(d, {op:"int_pedir", internoId:"I1", nome:"Cliente Interna", atendente:"Amanda", vendas:3000, aPagar:1000, abertas:[{forma:"pix", valor:1000, linha:0}], pagos:[]});
  t("um pedido para o atendimento", d.dp.pix.length===1 && d.dp.pix[0].id==="PII1" && d.dp.pix[0].valor===1000, d.dp.pix.map((x) => x.id));
  d = DP(d, {op:"divisao", id:"PII1", divisoes:[{destinoId:"D34", valor:600, via:"pix", parte:"pix#0"}, {destinoId:"D59", valor:400, via:"pix", parte:"pix#0"}]});
  d = DP(d, {op:"confirma", id:"PII1"});
  const l2 = lfDe(d, "LFI1").linhas[0];
  t("continua um lançamento, uma linha, um pedido", d.lancFin.length===1 && lfDe(d, "LFI1").linhas.length===1 && d.dp.pix.length===1 && d.dp.pix[0].status==="direcionado", d.dp.pix[0].status);
  t("a linha tem duas partes (R$ 600,00 + R$ 400,00)", l2.partes.length===2 && l2.partes[0].valor===600 && l2.partes[1].valor===400, l2.partes);
  t("as partes somam o valor da linha: nada conta em dobro", Math.abs(l2.partes.reduce((a, p) => a+p.valor, 0)-l2.valor)<0.005 && l2.valor===1000 && contasDefinidas(l2));
  t("o pedido deve R$ 1.000,00, não R$ 2.000,00", dpm.saldoPedido(d.dp.pix[0]).devido===1000);
  const dup2 = Object.assign({}, l2, {partes:l2.partes.concat([l2.partes[0]])});
  t("parte repetida (soma acima da linha) NUNCA deixa o acerto conferido", !contasDefinidas(dup2) && !lancamentoConferido([Object.assign({}, dup2, {partes:dup2.partes.map((p) => Object.assign({}, p, {ok:true}))})]));
  d = DP(d, {op:"int_pedir", internoId:"I1", nome:"Cliente Interna", atendente:"Amanda", vendas:3000, aPagar:1000, abertas:[{forma:"pix", valor:1000, linha:0}], pagos:[]});
  t("reenviar o atendimento depois de direcionado não volta para a fila nem cria outro pedido", d.dp.pix.length===1 && d.dp.pix[0].status==="direcionado", d.dp.pix.map((x) => x.id+":"+x.status));

  // ───────────────────────── 3 ─────────────────────────
  titulo("3) Cartão + Pix complementar: um único acerto");
  let c = pedir(base(), {pid:"pc1", forma:"credito", valor:300, parcelas:2, ctx:{vendas:1500, aPagar:500, pagos:[]}});
  c = pedir(c, {pid:"pp2", forma:"pix", valor:200, ctx:{vendas:1500, aPagar:500, pagos:[]}});
  t("um lançamento com duas linhas (cartão e Pix)", c.lancFin.length===1 && c.lancFin[0].id==="LFR_PK1" && c.lancFin[0].linhas.length===2 && c.lancFin[0].linhas.map((l) => l.forma).sort().join(",")==="credito,pix", c.lancFin.map((x) => x.id+":"+x.linhas.length));
  t("dois pedidos do MESMO acerto (mesmo kit)", doKit(c, "K1").length===2 && c.dp.pix.every((x) => x.kitId==="K1"));
  const c3 = pedir(c, {pid:"pp3", forma:"pix", valor:200, ctx:{vendas:1500, aPagar:500, pagos:[]}});
  t("um terceiro pagamento que passa do total a pagar é recusado", doKit(c3, "K1").length===2 && c3.lancFin[0].linhas.length===2, doKit(c3, "K1").length);
  const acerto = {id:"AC9", tipo:"acerto", kitId:"K1", rev:"Cliente Ficticia", rep:"Rep Teste", data:"2026-12-05", hora:"10:00", vendaBruta:1500, pagamentos:[{forma:"credito", valor:300, pid:"pc1"}, {forma:"pix", valor:200, pid:"pp2"}]};
  c = reducer(Object.assign({}, c, {acertosConsignado:[acerto]}), {type:"FIN_REP_SYNC"});
  t("finalizar o acerto NÃO cria LFR_<acerto>: só liga ao lançamento do kit", c.lancFin.length===1 && c.lancFin[0].id==="LFR_PK1" && c.lancFin[0].repAcertoId==="AC9", c.lancFin.map((x) => x.id+":"+x.repAcertoId));
  c = reducer(c, {type:"FIN_REP_SYNC"});
  t("sincronizar de novo não muda nada", c.lancFin.length===1 && c.lancFin[0].linhas.length===2);

  // ───────────────────────── 4 ─────────────────────────
  titulo("4) Diferença de brinde: não cria outro acerto");
  let b = Object.assign(base(), {lancFin:[{id:"LFI2", internoId:"I2", nome:"Cliente Brinde", finalizado:false, conferido:false, linhas:[{tipo:"pagamento", forma:"pix", valor:500, isento:false, partes:[{descricao:"", valor:500, comprovante:null, ok:false}]}, {tipo:"brinde", forma:"pix", valor:8, isento:false, partes:[]}]}]});
  const abertasB = [{forma:"pix", valor:500, linha:0}, {forma:"pix", valor:8, linha:1, brinde:true}];
  b = DP(b, {op:"int_pedir", internoId:"I2", nome:"Cliente Brinde", atendente:"Amanda", vendas:1500, aPagar:508, abertas:abertasB, pagos:[]});
  t("pagamento e diferença do brinde no MESMO pedido (duas partes)", b.dp.pix.length===1 && b.dp.pix[0].partes.length===2 && b.dp.pix[0].partes[1].brinde===true && b.dp.pix[0].valor===508, b.dp.pix.map((x) => x.id+":"+(x.partes||[]).length));
  b = DP(b, {op:"divisao", id:"PII2", divisoes:[{destinoId:"D34", valor:500, via:"pix", parte:"pix#0"}]});
  b = DP(b, {op:"confirma", id:"PII2"});
  t("ao confirmar continua um lançamento e um pedido", b.lancFin.length===1 && b.dp.pix.length===1 && b.dp.pix[0].status==="direcionado", b.dp.pix[0].status+" "+(b.aviso && b.aviso.txt || ""));
  t("a diferença de até R$ 10,00 vira isenção na linha do brinde (não vira dinheiro recebido)", lfDe(b, "LFI2").linhas[1].isento===true && lfDe(b, "LFI2").linhas.length===2 && dpm.saldoPedido(b.dp.pix[0]).recebido===0, lfDe(b, "LFI2").linhas[1]);
  b = DP(b, {op:"int_pedir", internoId:"I2", nome:"Cliente Brinde", atendente:"Amanda", vendas:1500, aPagar:508, abertas:abertasB, pagos:[]});
  t("reenviar com a mesma diferença não abre pedido novo", b.dp.pix.length===1, b.dp.pix.map((x) => x.id));

  // ───────────────────────── 5 ─────────────────────────
  titulo("5) Reenvio do mesmo comprovante: não duplica recebimento");
  let r = pedir(base());
  const anexo = {nome:"pix.jpg", dados:"data:image/jpeg;base64,AAAA"};
  r = reducer(r, {type:"REP_PAG", op:"comprovante", kitId:"K1", pid:"p1", anexo});
  const r1 = JSON.stringify(r.lancFin);
  r = reducer(r, {type:"REP_PAG", op:"comprovante", kitId:"K1", pid:"p1", anexo});
  t("tela: o mesmo comprovante de novo deixa o lançamento idêntico (uma linha, uma parte)", JSON.stringify(r.lancFin)===r1 && r.lancFin[0].linhas[0].partes.length===1 && doKit(r, "K1").length===1);
  let z = DP(pedir(base()), {op:"realizado", id:"rp1", valor:200, data:ontem, destinoId:"D34", conta:"Safra 34", via:"pix", comprovante:{nome:"pix.jpg"}});
  t("Pagamento já realizado: um recebimento de R$ 200,00", dpm.vivos(pixDe(z, "rp1").recebimentos).length===1 && dpm.saldoPedido(pixDe(z, "rp1")).recebido===200, pixDe(z, "rp1").recebimentos);
  z = DP(z, {op:"realizado", id:"rp1", valor:200, data:ontem, destinoId:"D34", conta:"Safra 34", via:"pix", comprovante:{nome:"pix.jpg"}});
  t("o mesmo recebimento de novo (valor, data e conta) é recusado", dpm.vivos(pixDe(z, "rp1").recebimentos).length===1 && dpm.saldoPedido(pixDe(z, "rp1")).recebido===200 && dpm.saldoPedido(pixDe(z, "rp1")).saldo===300, dpm.saldoPedido(pixDe(z, "rp1")));
  const grande = "data:image/jpeg;base64,"+"A".repeat(6000), achados = new Map();
  const e1 = extrairArquivos({comprovante:{nome:"a.jpg", url:grande}}, achados), e2 = extrairArquivos({comprovante:{nome:"b.jpg", url:grande}}, achados);
  t("servidor: o mesmo arquivo enviado duas vezes vira UM arquivo (mesmo link)", achados.size===1 && e1.comprovante.url===e2.comprovante.url && /^\/api\/arquivo\/ar_/.test(e1.comprovante.url), e1.comprovante.url);
  const bc = bancoDeMentira({mod:{pag:{}}});
  await bc.gravar("pag", {lf_LFR_PK1:lfRep("K1")});
  const v5 = bc.versao.pag;
  await bc.gravar("pag", {lf_LFR_PK1:lfRep("K1")});
  t("servidor: gravar o mesmo lançamento com o mesmo comprovante não muda nada", bc.versao.pag===v5 && bc.log.length===1 && bc.mod.pag.lf_LFR_PK1.linhas[0].partes.length===1, {versao:bc.versao.pag, log:bc.log.length});

  // ───────────────────────── 6 ─────────────────────────
  titulo("6) Duplo envio e dupla finalização: mesma chave = mesma identidade");
  let q = pedir(pedir(pedir(base())));
  t("tela: o mesmo pedido enviado 3 vezes (toque repetido) fica um só", doKit(q, "K1").length===1 && q.lancFin.length===1 && q.lancFin[0].linhas.length===1, doKit(q, "K1").length);
  q = DP(q, {op:"divisao", id:"rp1", divisoes:[{destinoId:"D34", valor:500, via:"pix"}]});
  q = DP(DP(q, {op:"confirma", id:"rp1"}), {op:"confirma", id:"rp1"});
  t("tela: confirmar duas vezes mantém um pedido, uma linha, uma parte", doKit(q, "K1").length===1 && q.lancFin[0].linhas.length===1 && q.lancFin[0].linhas[0].partes.length===1);
  q = confirmaPartes(q, "LFR_PK1", 0); const q1 = JSON.stringify(q.lancFin.map((x) => [x.conferido, x.linhas]));
  q = confirmaPartes(q, "LFR_PK1", 0);
  t("tela: confirmar o pagamento duas vezes dá o mesmo resultado", q.lancFin[0].conferido===true && JSON.stringify(q.lancFin.map((x) => [x.conferido, x.linhas]))===q1);
  const b6 = bancoDeMentira({mod:{pag:{}}});
  const envio = {lf_LFR_PK1:lfRep("K1"), dp_rp1:{id:"rp1", origem:"rep", kitId:"K1", pid:"p1", valor:500, status:"direcionado", divisoes:[{destinoId:"D34", valor:500}]}};
  const va = await b6.gravar("pag", envio), vb = await b6.gravar("pag", envio), vc = await b6.gravar("pag", envio);
  t("servidor: a mesma gravação 3 vezes = 1 versão, 1 registro no histórico, 2 chaves", va===vb && vb===vc && b6.log.length===1 && Object.keys(b6.mod.pag).sort().join(",")==="dp_rp1,lf_LFR_PK1", {va, vb, vc, log:b6.log.length});
  const [w1, w2] = await Promise.all([b6.gravar("pag", {lf_LFR_PK1:lfRep("K1", {conferido:true})}), b6.gravar("pag", {lf_LFR_PK1:lfRep("K1", {conferido:true})})]);
  t("servidor: duas finalizações iguais ao mesmo tempo viram uma mudança só", Math.max(w1, w2)===va+1 && b6.log.length===2 && b6.mod.pag.lf_LFR_PK1.conferido===true, {w1, w2, log:b6.log.length});
  const chg = {a_AC1:{tipo:"acerto", internoId:"I1"}, a_AC2:{tipo:"acerto", internoId:"I1"}};
  const tir = tirarRepetidos(chg, "chaves", []);
  t("servidor (aci): dois acertos do mesmo atendimento na mesma gravação: só o primeiro entra", tir.length===1 && tir[0].chave==="a_AC2" && !("a_AC2" in chg) && ("a_AC1" in chg), tir);
  const chg2 = {a_AC7:{tipo:"acerto", internoId:"I1"}}, chg3 = {a_AC1:{tipo:"acerto", internoId:"I1", obs:"edição"}};
  t("servidor (aci): atendimento que já tem acerto recusa o segundo; atualizar o MESMO registro passa", tirarRepetidos(chg2, "chaves", [{chave:"a_AC1", internoId:"I1"}]).length===1 && tirarRepetidos(chg3, "chaves", [{chave:"a_AC1", internoId:"I1"}]).length===0);
  const guard6 = {a_X:{tipo:"acerto", kitId:"K1"}}, novoAc = {tipo:"acerto", kitId:"K1"};
  t("servidor (rpf): o mesmo kit não ganha um segundo acerto; acerto reaberto (cancelado) libera", acertoDoMesmoKit(guard6, {}, "a_Y", novoAc)==="a_X" && acertoDoMesmoKit(guard6, {}, "a_X", novoAc)===null && acertoDoMesmoKit({a_X:{tipo:"acerto", kitId:"K1", cancelado:true}}, {}, "a_Y", novoAc)===null);

  // ───────────────────────── 7 ─────────────────────────
  titulo("7) Falha e nova tentativa: não duplica registros");
  const b7 = bancoDeMentira({mod:{pag:{}}});
  b7.falhaEm = /^insert into sorelly\.estado_modulo_log/;
  let caiu = false; try { await b7.gravar("pag", envio); } catch { caiu = true; }
  t("servidor: a gravação que falha no meio desfaz tudo (nada pela metade)", caiu && Object.keys(b7.mod.pag).length===0 && b7.versao.pag===1 && b7.log.length===0, {chaves:Object.keys(b7.mod.pag), versao:b7.versao.pag, log:b7.log.length});
  const v71 = await b7.gravar("pag", envio);
  t("servidor: a nova tentativa grava uma vez", v71===2 && b7.log.length===1 && Object.keys(b7.mod.pag).length===2, {v71, log:b7.log.length});
  const v72 = await b7.gravar("pag", envio);
  t("servidor: tentar de novo depois de já ter gravado (resposta perdida) não repete", v72===v71 && b7.log.length===1 && Object.keys(b7.mod.pag).length===2, {v72, log:b7.log.length});
  let f = DP(pedir(base()), {op:"divisao", id:"rp1", divisoes:[{destinoId:"D34", valor:500, via:"pix"}]});
  f = DP(DP(DP(f, {op:"confirma", id:"rp1"}), {op:"reabre", id:"rp1"}), {op:"confirma", id:"rp1"});
  t("tela: confirmar, reabrir e confirmar de novo mantém um acerto e um pagamento", f.lancFin.length===1 && f.lancFin[0].linhas.length===1 && f.lancFin[0].linhas[0].partes.length===1 && doKit(f, "K1").length===1 && pixDe(f, "rp1").status==="direcionado");

  // ───────────────────────── 8 ─────────────────────────
  titulo("8) Alteração de conta: atualiza o pagamento existente");
  let a8 = DP(DP(s1, {op:"reabre", id:"rp1"}), {op:"divisao", id:"rp1", divisoes:[{destinoId:"D59", valor:500, via:"pix", conta:"Sicredi"}]});
  a8 = DP(a8, {op:"confirma", id:"rp1"});
  const p8 = a8.lancFin[0].linhas[0].partes;
  t("Direcionar: reabrir e trocar a conta troca a conta na MESMA parte", a8.lancFin.length===1 && a8.lancFin[0].linhas.length===1 && p8.length===1 && /CNPJ 59/.test(p8[0].descricao) && !/CNPJ 34/.test(p8[0].descricao) && p8[0].valor===500, p8);
  let a9 = reducer(s1, {type:"FIN_LINHA", id:"LFR_PK1", i:0, patch:{partes:s1.lancFin[0].linhas[0].partes.map((p) => Object.assign({}, p, {descricao:"CNPJ 46 · Shopping · Sicredi"}))}, por:"Marcus"});
  t("Conferência: trocar a conta à mão não cria parte nem linha", a9.lancFin.length===1 && a9.lancFin[0].linhas.length===1 && a9.lancFin[0].linhas[0].partes.length===1 && /Shopping/.test(a9.lancFin[0].linhas[0].partes[0].descricao));
  const b8 = bancoDeMentira({mod:{pag:{}}});
  await b8.gravar("pag", {lf_LFR_PK1:lfRep("K1")});
  const outra = lfRep("K1"); outra.linhas[0].partes[0].descricao = "CNPJ 59 · Serenity · Sicredi";
  await b8.gravar("pag", {lf_LFR_PK1:outra});
  t("servidor: a conta nova substitui a antiga na mesma chave (uma chave, uma parte)", Object.keys(b8.mod.pag).length===1 && b8.mod.pag.lf_LFR_PK1.linhas.length===1 && b8.mod.pag.lf_LFR_PK1.linhas[0].partes.length===1 && /CNPJ 59/.test(b8.mod.pag.lf_LFR_PK1.linhas[0].partes[0].descricao) && b8.versao.pag===3, {versao:b8.versao.pag});

  // ───────────────────────── 9 ─────────────────────────
  titulo("9) Todos os pagamentos confirmados: o acerto sai das etapas pendentes");
  let e9 = Object.assign(base(), {lancFin:[lfRep("K9", {linhas:[{tipo:"pagamento", forma:"pix", valor:100, pid:"p9", enviada:true, partes:[{descricao:"CNPJ 34 · Sorelly Atacadista · Safra 34", valor:60, ok:false, comprovante:comp(1)}, {descricao:"CNPJ 59 · Serenity · Sicredi", valor:40, ok:false, comprovante:comp(2)}]}]})]});
  const umaParte = (st, k) => reducer(st, {type:"FIN_LINHA", id:"LFR_PK9", i:0, patch:{partes:lfDe(st, "LFR_PK9").linhas[0].partes.map((p, j) => j===k ? Object.assign({}, p, {ok:true}) : p)}, por:"Marcus"});
  e9 = umaParte(e9, 0);
  t("só uma parte confirmada: o acerto continua pendente", lfDe(e9, "LFR_PK9").conferido===false && !lancamentoConferido(lfDe(e9, "LFR_PK9").linhas));
  e9 = umaParte(e9, 1);
  t("todas as partes confirmadas: acerto conferido (etapa Confirmados)", lfDe(e9, "LFR_PK9").conferido===true && lancamentoConferido(lfDe(e9, "LFR_PK9").linhas));
  t("comprovante sozinho nunca confirma", !lancamentoConferido(lfRep("K1").linhas));
  nota("a regra de etapa (etapaDe, pages/DirecionarPix.js ~463) só existe dentro da tela: não testável sem extrair. Aqui se confere o que ela lê (lf.conferido e lancamentoConferido).");

  // ───────────────────────── 10 ─────────────────────────
  titulo("10) Baixa já existente na DevMaster (parte com conc): não gera novo recebimento");
  const lfC = (id) => ({id, nome:"Cliente DM", origem:"rep", finalizado:true, etapaComprovantes:true, conferido:false, linhas:[{tipo:"pagamento", forma:"pix", valor:100, enviada:true, partes:[{descricao:"CNPJ 34 · Sorelly Atacadista · Safra 34", valor:100, comprovante:null, ok:false}]}]});
  const baixas = [{abf_codigo:"M1", abf_tipo:"E", abf_tipodoc:"REC", abf_estornado:"N", abf_clifor:"010529", abf_numerario:"PBS", abf_prefixo:"A", abf_numero:"1", abf_valor:100, abf_datapgto:"2026-12-05"}];
  const cod = () => "010529";
  let m = Object.assign(base(), {lancFin:[lfC("LFC1")]});
  const c1 = cdm.conciliar(m.lancFin, baixas, cod);
  t("a baixa da DevMaster casa com o pagamento pendente (vínculo seguro)", c1.seguros.length===1 && c1.seguros[0].mov.join()==="M1", c1);
  cdm.acoesDaConciliacao(c1.seguros[0], m.lancFin[0], 1).forEach((ac) => { m = reducer(m, ac); });
  const pc = m.lancFin[0].linhas[0].partes;
  t("a parte fica confirmada com a marca da baixa (conc), sem parte nova", pc.length===1 && pc[0].ok===true && pc[0].conc && pc[0].conc.mov.join()==="M1" && pc[0].valor===100, pc);
  const c2 = cdm.conciliar(m.lancFin, baixas, cod);
  t("conciliar de novo com a mesma baixa não acha nada a fazer", c2.seguros.length===0 && cdm.acoesDaConciliacao(c1.seguros[0], m.lancFin[0], 2).length===0, c2);
  const c3b = cdm.conciliar(m.lancFin.concat([lfC("LFC2")]), baixas, cod);
  t("a baixa já usada não confirma OUTRO pagamento do mesmo cliente e valor", c3b.seguros.length===0 && c3b.pendentes.some((x) => x.lf==="LFC2"), c3b);

  // ───────────────────────── 11 ─────────────────────────
  titulo("11) Pagamento destinado a fornecedor: um único abatimento em Negociações");
  let n = estadoInicial();
  const destF = n.cp.destinos.find((x) => x.tipo==="FORNECEDOR" && pfm.fornDoDestino(n.pf, x.nome)), destC = n.cp.destinos.find((x) => x.tipo==="CNPJ" && x.ativo!==false);
  t("estado de exemplo tem destino de fornecedor ligado a Negociações e um CNPJ", !!destF && !!destC, {destF:destF && destF.nome, destC:destC && destC.nome});
  if(destF && destC){
    const autos = (st) => st.pf.lancamentos.filter((x) => x.origemPix && String(x.origemPix).indexOf("PT1#")===0);
    const antes = n.pf.lancamentos.length;
    n = Object.assign({}, n, {dp:Object.assign({}, n.dp || {}, {pix:[{id:"PT1", origem:"interno", quem:"TESTE", valor:1000, pagos:[], divisoes:[{destinoId:destF.id, valor:300, via:"pix"}, {destinoId:destC.id, valor:700, via:"pix"}], status:"fila", forma:"pix"}], regras:[]})});
    n = DP(n, {op:"confirma", id:"PT1"});
    t("Pix dividido: só a parte do fornecedor abate (R$ 300,00, não R$ 1.000,00)", autos(n).length===1 && n.pf.lancamentos.length===antes+1 && autos(n)[0].valor===300, autos(n).map((x) => x.valor));
    n = DP(n, {op:"confirma", id:"PT1"});
    t("confirmar duas vezes não duplica o abatimento", autos(n).length===1);
    n = DP(DP(n, {op:"reabre", id:"PT1"}), {op:"confirma", id:"PT1"});
    t("reabrir e confirmar de novo não duplica o abatimento", autos(n).length===1 && n.pf.lancamentos.length===antes+1, autos(n).length);
    const rr = pfm.pfReduz(n, {op:"pix_dir", itens:[{origemPix:"PT1#0", fornId:autos(n)[0].fornId, valor:300, data:autos(n)[0].data, revendedora:"TESTE", por:"x"}]});
    t("lançar de novo a mesma origem direto em Negociações é recusado", !(rr.patch && rr.patch.pf) || rr.patch.pf.lancamentos.filter((x) => x.origemPix==="PT1#0").length===1);
  }
  // servidor: lote de Negociações (aplicarLotePf) é idempotente
  const pf0 = {seq:{L:10, mqP:1}, lancamentos:[{id:1, fornId:1, valor:100, data:"2026-12-01", chave:"1|2026-12-10"}], mqPassadas:[]};
  const lote = {id:"lote-teste", lanc:{patch:[{id:1, confere:{valor:100}, set:{valor:90, rev:{motivo:"correção"}}}], novos:[{origemLote:"LT#1", fornId:1, valor:50, data:"2026-12-02", chave:"1|2026-12-10", rev:{motivo:"abatimento novo"}}]}};
  const a1 = aplicarLotePf(pf0, lote).pf, a2 = aplicarLotePf(a1, lote), a3 = aplicarLotePf(a2.pf, lote).pf;
  t("servidor: lote aplicado cria UM abatimento novo", a1.lancamentos.length===2 && a1.lancamentos.filter((x) => x.origemLote==="LT#1").length===1);
  t("servidor: o mesmo lote de novo (2ª e 3ª vez) não cria outro nem muda valores", a2.pf.lancamentos.length===2 && a3.lancamentos.length===2 && JSON.stringify(a3.lancamentos)===JSON.stringify(a1.lancamentos) && a2.pf.seq.L===a1.seq.L, {l2:a2.pf.lancamentos.length, rel:a2.rel});
  // servidor: abatimento único por origem (protegerAbatimentoUnico)
  const g11 = {lancamentos:[{id:901, origemPix:"X#0", fornId:1, valor:300, aguardaComp:true}, {id:800, fornId:1, valor:50}]};
  let n11 = {lancamentos:g11.lancamentos.concat([{id:905, origemPix:"X#0", fornId:1, valor:300, aguardaComp:true}])};
  let rec = protegerAbatimentoUnico(g11, n11);
  t("servidor: tela atrasada lança a MESMA origem com outro número: recusado", rec.length===1 && rec[0].id===905 && rec[0].ja===901 && n11.lancamentos.length===2 && !n11.lancamentos.some((x) => x.id===905), rec);
  n11 = {lancamentos:[g11.lancamentos[1], {id:906, origemPix:"X#0", fornId:2, valor:300, aguardaComp:true}]};
  t("servidor: reabrir e confirmar de novo (sai o antigo, entra o novo) continua valendo", protegerAbatimentoUnico(g11, n11).length===0 && n11.lancamentos.length===2);
  const g11r = {lancamentos:[{id:901, origemPix:"X#0", fornId:1, valor:300, retirado:true}]};
  n11 = {lancamentos:g11r.lancamentos.concat([{id:907, origemPix:"X#0", fornId:1, valor:300}])};
  t("servidor: lançamento antigo RETIRADO não segura a origem (o novo abate uma vez)", protegerAbatimentoUnico(g11r, n11).length===0 && n11.lancamentos.length===2);
  n11 = {lancamentos:[{id:1, origemPix:"Y#0", valor:10}, {id:2, origemPix:"Y#0", valor:10}, {id:3, valor:10}, {id:4, valor:10}, {id:5, origemPix:"Y#1", valor:10}]};
  rec = protegerAbatimentoUnico({lancamentos:[]}, n11);
  t("servidor: duas origens iguais novas na mesma gravação: só a primeira; manuais e outras origens passam", rec.length===1 && rec[0].id===2 && n11.lancamentos.map((x) => x.id).join(",")==="1,3,4,5", n11.lancamentos.map((x) => x.id));
  const g11d = {lancamentos:[{id:1, origemPix:"Z#0", valor:10}, {id:2, origemPix:"Z#0", valor:10}]};
  n11 = {lancamentos:g11d.lancamentos.slice()};
  t("servidor: o que já estava gravado nunca sai (só olha lançamento novo)", protegerAbatimentoUnico(g11d, n11).length===0 && n11.lancamentos.length===2);
  const b11 = bancoDeMentira({mod:{pf:{seq:{L:906}, lancamentos:copia(g11.lancamentos)}}});
  const saida11 = {};
  const v11 = await b11.gravar("pf", {lancamentos:{$a:{u:[{id:905, origemPix:"X#0", fornId:1, valor:300, aguardaComp:true}]}}}, "patch", saida11);
  t("servidor (gravação inteira): o abatimento repetido não entra e a tela recebe a lista certa de volta", b11.mod.pf.lancamentos.length===2 && b11.mod.pf.lancamentos.filter((x) => x.origemPix==="X#0").length===1 && v11===1 && b11.log.length===0 && saida11.devolver && saida11.devolver.lancamentos.length===2, {n:b11.mod.pf.lancamentos.length, v11, devolver:!!saida11.devolver});
  const v11b = await b11.gravar("pf", {lancamentos:{$a:{u:[{id:910, origemPix:"W#0", fornId:1, valor:80, aguardaComp:true}]}}}, "patch", {});
  t("servidor (gravação inteira): abatimento de OUTRO Pix entra normalmente", b11.mod.pf.lancamentos.length===3 && v11b===2 && b11.log.length===1, {n:b11.mod.pf.lancamentos.length, v11b});
  const b11c = bancoDeMentira({mod:{pf:{seq:{L:1}, lancamentos:[]}}});
  await Promise.all([b11c.gravar("pf", {lancamentos:{$a:{u:[{id:11, origemPix:"V#0", fornId:1, valor:70, aguardaComp:true}]}}}, "patch", {}), b11c.gravar("pf", {lancamentos:{$a:{u:[{id:12, origemPix:"V#0", fornId:1, valor:70, aguardaComp:true}]}}}, "patch", {})]);
  t("servidor (gravação inteira): duas telas confirmam o MESMO Pix no mesmo instante: um abatimento só", b11c.mod.pf.lancamentos.length===1 && b11c.versao.pf===2 && b11c.log.length===1, {n:b11c.mod.pf.lancamentos.length, versao:b11c.versao.pf});
  // L5 · Maquininha Banho (pf.mqPassadas): a mesma origem não vira duas passadas
  const gMq = {mqPassadas:[{id:1, origemPix:"X#0", valor:10, data:"2026-12-05"}, {id:7, valor:55, data:"2026-12-05"}]};
  let nMq = {mqPassadas:gMq.mqPassadas.concat([{id:2, origemPix:"X#0", valor:10, data:"2026-12-05"}])};
  let recMq = protegerAbatimentoUnico(gMq, nMq);
  t("L5 · servidor: cartão para a Maquininha Banho com a MESMA origem e outro número: recusado", recMq.length===1 && recMq[0].chave==="mqPassadas" && recMq[0].id===2 && recMq[0].ja===1 && nMq.mqPassadas.map((x) => x.id).join(",")==="1,7", recMq);
  nMq = {mqPassadas:[gMq.mqPassadas[1], {id:3, origemPix:"X#0", valor:10, data:"2026-12-06"}]};
  t("L5 · reabrir e confirmar de novo (sai a passada antiga, entra a nova) continua valendo", protegerAbatimentoUnico(gMq, nMq).length===0 && nMq.mqPassadas.length===2);
  nMq = {mqPassadas:gMq.mqPassadas.concat([{id:4, origemPix:"Q#0", valor:20, data:"2026-12-05"}, {id:5, valor:30, data:"2026-12-05"}, {id:6, valor:30, data:"2026-12-05"}])};
  t("L5 · passada de OUTRA origem e passadas lançadas à mão (sem origem, mesmo valor) entram", protegerAbatimentoUnico(gMq, nMq).length===0 && nMq.mqPassadas.length===5);
  const gMqD = {mqPassadas:[{id:1, origemPix:"Z#0", valor:10}, {id:2, origemPix:"Z#0", valor:10}]};
  nMq = {mqPassadas:gMqD.mqPassadas.slice()};
  t("L5 · passada que já estava gravada nunca sai (só olha a nova)", protegerAbatimentoUnico(gMqD, nMq).length===0 && nMq.mqPassadas.length===2);
  nMq = {lancamentos:[{id:1, origemPix:"M#0", valor:10}], mqPassadas:[{id:1, origemPix:"M#0", valor:10}]};
  t("L5 · Negociações e Maquininha são conferidas cada uma na sua lista (a mesma origem numa e na outra não se recusam)", protegerAbatimentoUnico({lancamentos:[], mqPassadas:[]}, nMq).length===0 && nMq.lancamentos.length===1 && nMq.mqPassadas.length===1);
  const bMq = bancoDeMentira({mod:{pf:{seq:{mqP:9}, lancamentos:[], mqPassadas:copia(gMq.mqPassadas)}}}), sMq = {};
  const vMq1 = await bMq.gravar("pf", {mqPassadas:{$a:{u:[{id:8, origemPix:"X#0", valor:10, data:"2026-12-05"}]}}}, "patch", sMq);
  t("L5 · gravação inteira: a passada repetida não entra e a tela recebe a lista certa", bMq.mod.pf.mqPassadas.length===2 && vMq1===1 && bMq.log.length===0 && sMq.devolver && sMq.devolver.mqPassadas.length===2, {n:bMq.mod.pf.mqPassadas.length, vMq1, devolver:!!sMq.devolver});
  const vMq2 = await bMq.gravar("pf", {mqPassadas:{$a:{u:[{id:8, origemPix:"X#0", valor:10, data:"2026-12-05"}]}}}, "patch", {});
  const vMq3 = await bMq.gravar("pf", {mqPassadas:{$a:{u:[{id:9, origemPix:"N#1", valor:40, data:"2026-12-05"}]}}}, "patch", {});
  t("L5 · gravação inteira: repetir a recusada não muda nada; passada de outro pedido entra uma vez", vMq2===1 && vMq3===2 && bMq.mod.pf.mqPassadas.length===3 && bMq.log.length===1, {vMq2, vMq3, n:bMq.mod.pf.mqPassadas.length});
  lacuna("servidor: Pix e repasse da Família (ff.pix, ff.repasses: origemDirecionar) não têm conferência de origem única; só a tela impede (ffReduz)", true);

  // ───────────────────────── 12 ─────────────────────────
  titulo("12) Pagamento ou acerto sem vínculo");
  if(fatiaDoModulo){
    const sv = Object.assign(base(), {dp:{pix:[{id:"SEMV", origem:"rep", quem:"Representante X", valor:100, status:"fila", divisoes:[]}, {id:"DEMO1", origem:"interno", internoId:"I9", demo:true, valor:50, status:"fila"}, {id:"rp1", origem:"rep", kitId:"K1", pid:"p1", valor:500, status:"fila"}], kits:[]}, lancFin:[{id:"LFDEMO", demo:true, linhas:[]}]});
    const fs = Object.keys(fatiaDoModulo(sv, "pag"));
    t("tela: pedido sem vínculo (sem atendimento e sem pagamento do acerto) e pedido de demonstração NÃO sobem ao servidor", fs.join(",")==="dp_rp1", fs);
  } else nota("fatia do módulo pag (lib/sync-modulos.js) não carregou fora do navegador: pedido sem vínculo não conferido aqui.");
  const semKit = pedir(base(), {kitId:"", pid:"px"});
  t("tela: pedido de conta sem kit (sem acerto) não entra", semKit.lancFin.length===0 && semKit.dp.pix.length===0);
  nota("o aviso \"verificar vínculo\" (pedido de representante sem kit) só existe na tela (pages/DirecionarPix.js ~447): não testável sem extrair.");
  // L3 · pagamento NOVO de representante sem vínculo não entra no servidor (tirarSemVinculo, dentro da gravação do módulo pag)
  const linha12 = [{tipo:"pagamento", forma:"pix", valor:100, partes:[{descricao:"CNPJ 34", valor:100, ok:false}]}];
  const b12 = bancoDeMentira({mod:{pag:{dp_VELHO:{id:"VELHO", origem:"rep", valor:80, status:"fila", divisoes:[]}, lf_LFR_SOLTOANTIGO:{id:"LFR_SOLTOANTIGO", origem:"rep", nome:"Antigo", linhas:copia(linha12)}}}});
  const solto12 = {dp_SOLTO:{id:"SOLTO", origem:"rep", valor:100, status:"direcionado", divisoes:[]}};
  await b12.gravar("pag", solto12);
  t("L3 · servidor: pedido NOVO de representante sem kit e sem atendimento (dp_ solto) não entra", !("dp_SOLTO" in b12.mod.pag) && b12.versao.pag===1 && b12.log.length===0, Object.keys(b12.mod.pag));
  await b12.gravar("pag", {lf_LFR_NADA:{id:"LFR_NADA", origem:"rep", nome:"Sem Nada", finalizado:true, linhas:copia(linha12)}});
  t("L3 · servidor: lançamento NOVO de representante sem acerto e sem kit (nenhum vínculo) não entra", !("lf_LFR_NADA" in b12.mod.pag) && b12.versao.pag===1, Object.keys(b12.mod.pag));
  await b12.gravar("pag", solto12); await b12.gravar("pag", solto12);
  t("L3 · repetir a gravação recusada não muda nada (mesma versão, nada no histórico)", !("dp_SOLTO" in b12.mod.pag) && b12.versao.pag===1 && b12.log.length===0, {versao:b12.versao.pag, log:b12.log.length});
  await b12.gravar("pag", {dp_rp9:{id:"rp9", origem:"rep", kitId:"K9", pid:"p9", valor:100, status:"fila", divisoes:[]}, lf_LFR_PK9:lfRep("K9"), dp_PII7:{id:"PII7", origem:"interno", internoId:"I7", vendas:500, aPagar:50, valor:50, status:"fila", divisoes:[]}, lf_LFI7:{id:"LFI7", internoId:"I7", nome:"Cliente Interna", linhas:copia(linha12)}});
  t("L3 · continuam entrando: pedido com kit, pedido de contas do kit (LFR_P<kit>) e itens do atendimento interno", ["dp_rp9", "lf_LFR_PK9", "dp_PII7", "lf_LFI7"].every((k) => k in b12.mod.pag), Object.keys(b12.mod.pag));
  await b12.gravar("pag", {dp_VELHO:{id:"VELHO", origem:"rep", valor:80, status:"fila", divisoes:[], obs:"edição"}, lf_LFR_SOLTOANTIGO:{id:"LFR_SOLTOANTIGO", origem:"rep", nome:"Antigo", obs:"edição", linhas:copia(linha12)}});
  t("L3 · registro que JÁ existe sem vínculo nunca é recusado: a edição dele passa", b12.mod.pag.dp_VELHO.obs==="edição" && b12.mod.pag.lf_LFR_SOLTOANTIGO.obs==="edição");
  await b12.gravar("pag", {dp_LOTE:{id:"LOTE", origem:"rep", valor:10, status:"cancelado", divisoes:[]}}, "chaves", {correcaoServidor:true});
  t("L3 · lote de correção do servidor (correcaoServidor) continua passando", "dp_LOTE" in b12.mod.pag);
  const n12 = {dp_A:{id:"A", origem:"interno", valor:5, status:"fila"}, dp_B:{id:"B", origem:"rep", internoId:"I1", valor:5, status:"fila"}, lf_LFR_PK3:{id:"LFR_PK3", origem:"rep", linhas:[]}, lf_LFX1:{id:"LFX1", origem:"func", linhas:[]}, dp_C:{id:"C", origem:"rep", valor:5, status:"fila", _apagado:true}};
  t("L3 · função pura: outra origem, item com atendimento, chave do pedido do kit e registro apagado não são olhados", tirarSemVinculo({}, n12, Object.keys(n12)).length===0 && Object.keys(n12).length===5);
  await b12.gravar("pag", {lf_LFR_FANTASMA:{id:"LFR_FANTASMA", origem:"rep", repAcertoId:"FANTASMA", nome:"Sem Acerto", finalizado:true, linhas:copia(linha12)}});
  lacuna("L3 (continua aberta) · servidor: lançamento que TRAZ o código de um acerto que não existe ainda é aceito. O servidor não consegue provar que o acerto não existe: o acerto feito no Admin sobe em outra chamada (módulo aci) e pode chegar depois; recusar apagaria pagamento de acerto de verdade", "lf_LFR_FANTASMA" in b12.mod.pag);
  // L7 · comissão: registro sem venda vinculada não gera comissão e fica numa lista à parte (domain/comissoes.js: semVendaVinculada, registrosSemVenda)
  const tsC = "2026-11-12T15:00:00.000Z";
  const acC = (id, extra) => Object.assign({id, tipo:"acerto", tipoKit:"acerto_kit", kitId:"K"+id, rev:"Cliente "+id, rep:"Vanessa", data:"2026-11-12", hora:"10:00", vendaBruta:2500, valorAcerto:1000, valorDevido:1000,
    pagamentos:[{forma:"pix", valor:1000, descricao:"PIX - SAFRA - 34"}], recebimento:{ok:true, em:tsC, prom:{ok:true, em:tsC}}, fin:{0:{por:"Nayale", ts:tsC, conta:"PIX - SAFRA - 34"}}}, extra||{});
  const contaC = (lista) => { const sC = {acertosConsignado:lista, comis:{}}, it = cms.itensComissao(cms.comisEfetiva(sC), sC, Date.parse("2026-11-25T12:00:00Z")); return {itens:it, total:Math.round(it.reduce((a, i) => a+i.comissao, 0)*100)/100, sem:cms.registrosSemVenda(sC)}; };
  const km1 = contaC([acC("A1")]);
  t("L7 · acerto com venda: a comissão é a de sempre (8% de R$ 1.000,00 = R$ 80,00) e a lista à parte fica vazia", km1.total===80 && km1.itens.length===1 && km1.sem.length===0, {total:km1.total, sem:km1.sem.length});
  const listaC = [acC("A1"), acC("A2", {cancelado:{em:tsC, motivo:"Reaberto pela representante", reaberto:true}}), acC("A3", {_apagado:true}),
    acC("A4", {vendaBruta:0, valorAcerto:0, valorDevido:0, pagamentos:[{forma:"pix_representante", valor:50, descricao:""}], fin:{0:{por:"Nayale", ts:tsC, rep:"Vanessa"}}}),
    {id:"R1", tipo:"reposicao", rev:"Cliente R1", rep:"Vanessa", data:"2026-11-12", hora:"11:00", recebimento:{ok:true, em:tsC}, fin:{k:{por:"Nayale", ts:tsC, conta:"x"}}},
    {id:"R2", tipo:"reposicao", rev:"Cliente R2", rep:"Vanessa", data:"2026-11-12", hora:"11:30", cancelado:true, recebimento:{ok:true, em:tsC}, fin:{k:{por:"Nayale", ts:tsC, conta:"x"}}}];
  const antesC = JSON.stringify(listaC), km2 = contaC(listaC), ids2 = km2.itens.map((i) => i.r.id);
  const repos = km2.itens.filter((i) => i.r.id==="R1").reduce((a, i) => a+i.comissao, 0);
  t("L7 · acerto reaberto (cancelado) e registro apagado não geram comissão nem item: o total não dobra", ids2.indexOf("A2")<0 && ids2.indexOf("A3")<0 && ids2.indexOf("R2")<0 && Math.abs(km2.total-80-repos)<0.005, {ids:ids2, total:km2.total});
  const a4 = km2.itens.filter((i) => i.r.id==="A4");
  t("L7 · acerto vivo sem venda: comissão zero; o Pix direto para a representante continua contando como pago", a4.length>0 && a4.every((i) => i.comissao===0) && a4.some((i) => i.pixRep && i.pagoDireto && i.valorPago===50), a4.map((i) => i.id+":"+i.comissao));
  t("L7 · reposição (comissão fixa da entrega, não é venda) continua igual", repos>0 && ids2.indexOf("R1")>=0, repos);
  t("L7 · lista à parte para a tela, com o motivo de cada registro que não gera comissão", km2.sem.map((x) => x.id+":"+x.motivo+":"+x.ignorado).join(",")==="A2:cancelado:true,A3:apagado:true,A4:sem_venda:true,R2:cancelado:true", km2.sem.map((x) => x.id+":"+x.motivo));
  const km3 = contaC([acC("A5", {kitId:""}), acC("A6", {kitId:"", demo:true}), acC("A7", {vendaBruta:undefined})]);
  t("L7 · acerto COM venda e sem kit continua com comissão (há acertos reais assim) e só aparece como \"sem_kit\" para conferir; acerto antigo sem venda bruta mas com valor de acerto também continua", km3.total===240 && km3.sem.map((x) => x.id+":"+x.motivo+":"+x.ignorado).join(",")==="A5:sem_kit:false", {total:km3.total, sem:km3.sem.map((x) => x.id+":"+x.motivo)});
  const km2b = contaC(listaC);
  t("L7 · função pura: repetir a conta dá o mesmo resultado e não muda os registros", km2b.total===km2.total && km2b.itens.length===km2.itens.length && JSON.stringify(listaC)===antesC);

  // ───────────────────────── 13 ─────────────────────────
  titulo("13) Identidade do acerto (servidor): demonstração, apagado e duplicado por kit são recusados");
  const rpf = {a_AC1:{kitId:"K1"}, a_AC2:{kitId:"K2"}, a_AC3:{kitId:"K3", _apagado:true}, a_AC4:{kitId:"K4", demo:true}, a_AC5:{kitId:"K5"}};
  const lfA = (ac, extra) => Object.assign({id:"LFR_"+ac, origem:"rep", repAcertoId:ac, nome:"Cliente", linhas:[{tipo:"pagamento", forma:"pix", valor:10, partes:[{descricao:"x", valor:10, ok:false}]}]}, extra||{});
  const b13 = bancoDeMentira({mod:{pag:{lf_LFR_PK1:lfRep("K1"), lf_LFR_PK5:Object.assign(lfRep("K5"), {_apagado:true})}}, rpf});
  const novo13 = {lf_LFR_AC1:lfA("AC1"), lf_LFR_AC2:lfA("AC2"), lf_LFR_AC3:lfA("AC3"), lf_LFR_AC4:lfA("AC4"), lf_LFR_ACD123:lfA("ACD123"), lf_LFR_AC8:lfA("AC8", {demo:true}), lf_LFR_AC5:lfA("AC5")};
  const rec13 = await protegerIdentidadeAcerto(b13.cliente, {}, novo13, Object.keys(novo13));
  t("duplicado por kit: o kit que já tem LFR_P<kit> não ganha LFR_<acerto>", !("lf_LFR_AC1" in novo13) && rec13.some((x) => /lf_LFR_AC1 .*kit K1/.test(x)), rec13);
  t("acerto apagado é recusado", !("lf_LFR_AC3" in novo13));
  t("demonstração é recusada (acerto demo, chave ACD e lançamento marcado demo)", !("lf_LFR_AC4" in novo13) && !("lf_LFR_ACD123" in novo13) && !("lf_LFR_AC8" in novo13));
  t("acerto de outro kit, sem lançamento, entra", "lf_LFR_AC2" in novo13);
  t("lançamento do kit APAGADO não segura o kit", "lf_LFR_AC5" in novo13);
  const g13 = {lf_LFR_AC1:lfA("AC1")}, n13 = {lf_LFR_AC1:lfA("AC1", {conferido:true}), lf_LFR_PK1:lfRep("K1")};
  const rec13b = await protegerIdentidadeAcerto(b13.cliente, g13, n13, Object.keys(n13));
  t("só olha chave NOVA: o que já está gravado e o pedido do kit (LFR_P) passam", rec13b.length===0 && "lf_LFR_AC1" in n13 && "lf_LFR_PK1" in n13, rec13b);
  await b13.gravar("pag", {lf_LFR_AC1:lfA("AC1"), lf_LFR_AC2:lfA("AC2")});
  t("gravação inteira: o repetido não entra no banco, o válido entra", !("lf_LFR_AC1" in b13.mod.pag) && "lf_LFR_AC2" in b13.mod.pag && "lf_LFR_PK1" in b13.mod.pag, Object.keys(b13.mod.pag));
  // L4 · um lançamento vivo por kit (formas: LFR_P<kit>, LFR_<kit> e LFR_<acerto> de um acerto do kit)
  const rpf4 = {a_ACA:{kitId:"K7"}, a_ACB:{kitId:"K7"}, a_ACX:{kitId:"K8", cancelado:{em:"2026-12-05T10:00:00.000Z", motivo:"Reaberto pela representante", reaberto:true}}, a_ACY:{kitId:"K8"}, a_ACE:{kitId:"K9"}, a_ACF:{kitId:"K9"}};
  const b4 = bancoDeMentira({mod:{pag:{}}, rpf:rpf4});
  await b4.gravar("pag", {lf_LFR_ACA:lfA("ACA"), lf_LFR_ACB:lfA("ACB")});
  t("L4 · dois acertos do mesmo kit na MESMA gravação: só o primeiro vira lançamento", "lf_LFR_ACA" in b4.mod.pag && !("lf_LFR_ACB" in b4.mod.pag), Object.keys(b4.mod.pag));
  const v4 = b4.versao.pag;
  await b4.gravar("pag", {lf_LFR_ACB:lfA("ACB")}); await b4.gravar("pag", {lf_LFR_ACB:lfA("ACB")});
  t("L4 · o segundo acerto do kit em OUTRA gravação também não entra, e repetir não muda nada", !("lf_LFR_ACB" in b4.mod.pag) && b4.versao.pag===v4 && b4.log.length===1, {versao:b4.versao.pag, log:b4.log.length});
  await b4.gravar("pag", {lf_LFR_ACA:lfA("ACA", {obs:"edição"})});
  t("L4 · atualizar o lançamento que já existe passa (só olha chave nova)", b4.mod.pag.lf_LFR_ACA.obs==="edição" && b4.versao.pag===v4+1);
  await b4.gravar("pag", {lf_LFR_ACX:lfA("ACX"), lf_LFR_ACY:lfA("ACY")});
  t("L4 · acerto reaberto (cancelado) não segura o kit: o acerto refeito ganha o lançamento", "lf_LFR_ACY" in b4.mod.pag, Object.keys(b4.mod.pag));
  const b4b = bancoDeMentira({mod:{pag:{lf_LFR_K9:{id:"LFR_K9", origem:"rep", repAcertoId:"K9", nome:"Cliente", linhas:[]}}}, rpf:rpf4});
  await b4b.gravar("pag", {lf_LFR_ACE:lfA("ACE")});
  t("L4 · kit que já tem lançamento na forma LFR_<kit> não ganha LFR_<acerto>", !("lf_LFR_ACE" in b4b.mod.pag), Object.keys(b4b.mod.pag));
  const b4c = bancoDeMentira({mod:{pag:{lf_LFR_PK9:lfRep("K9")}}, rpf:{}});
  await b4c.gravar("pag", {lf_LFR_K9:lfA("K9")});
  t("L4 · lançamento com o código do próprio kit (repAcertoId = kit) não entra quando o kit já tem o pedido de contas", !("lf_LFR_K9" in b4c.mod.pag), Object.keys(b4c.mod.pag));
  const b4d = bancoDeMentira({mod:{pag:{lf_LFR_ACA:lfA("ACA", {cancelado:true})}}, rpf:rpf4});
  await b4d.gravar("pag", {lf_LFR_ACB:lfA("ACB")});
  t("L4 · lançamento CANCELADO não segura o kit (só conta lançamento vivo)", "lf_LFR_ACB" in b4d.mod.pag);
  const b4e = bancoDeMentira({mod:{pag:{lf_LFR_ACA:lfA("ACA")}}, rpf:rpf4});
  await b4e.gravar("pag", {lf_LFR_ACB:lfA("ACB")}, "chaves", {correcaoServidor:true});
  t("L4 · lote de correção do servidor (correcaoServidor) continua passando", "lf_LFR_ACB" in b4e.mod.pag);
  const b4f = bancoDeMentira({mod:{pag:{}}, rpf:rpf4});
  await Promise.all([b4f.gravar("pag", {lf_LFR_ACE:lfA("ACE")}), b4f.gravar("pag", {lf_LFR_ACF:lfA("ACF")})]);
  t("L4 · duas telas criam o lançamento do mesmo kit no mesmo instante: fica um só", ["lf_LFR_ACE", "lf_LFR_ACF"].filter((k) => k in b4f.mod.pag).length===1, Object.keys(b4f.mod.pag));
  lacuna("L4 (resto) · servidor: acerto criado no Admin (módulo aci) não está em rpf; o servidor não sabe o kit dele e dois lançamentos do mesmo kit ainda entram", await (async () => { const bb = bancoDeMentira({mod:{pag:{}}, rpf:{}}); await bb.gravar("pag", {lf_LFR_ACM:lfA("ACM"), lf_LFR_ACN:lfA("ACN")}); return "lf_LFR_ACM" in bb.mod.pag && "lf_LFR_ACN" in bb.mod.pag; })());

  // ───────────────────────── 14 ─────────────────────────
  titulo("14) Partes do pagamento (servidor): a mesma parte não entra duas vezes");
  const p14 = {descricao:"CNPJ 34 · Sorelly Atacadista · Safra 34", valor:500, comprovante:comp(1), ok:false};
  let nv = {lf_A:lfRep("K1", {linhas:[Object.assign({}, lfRep("K1").linhas[0], {partes:[p14, Object.assign({}, p14)]})]})};
  let tr = tirarPartesRepetidas({}, nv, ["lf_A"]);
  t("parte idêntica repetida (mesma conta, valor e comprovante, soma acima da linha): a repetida sai", tr.length===1 && nv.lf_A.linhas[0].partes.length===1 && nv.lf_A.linhas[0].partes[0].valor===500, tr);
  const duas = {descricao:"CNPJ 34 · Sorelly Atacadista · Safra 34", valor:250, comprovante:comp(1), ok:false};
  nv = {lf_A:lfRep("K1", {linhas:[Object.assign({}, lfRep("K1").linhas[0], {partes:[duas, Object.assign({}, duas)]})]})};
  t("duas partes iguais que FECHAM com a linha (2 × R$ 250,00) continuam", tirarPartesRepetidas({}, nv, ["lf_A"]).length===0 && nv.lf_A.linhas[0].partes.length===2);
  nv = {lf_A:lfRep("K1", {linhas:[Object.assign({}, lfRep("K1").linhas[0], {partes:[p14, Object.assign({}, p14, {comprovante:comp(2)})]})]})};
  t("mesmo valor e conta com OUTRO comprovante não é tratado como repetido", tirarPartesRepetidas({}, nv, ["lf_A"]).length===0 && nv.lf_A.linhas[0].partes.length===2);
  nv = {lf_A:lfRep("K1", {linhas:[Object.assign({}, lfRep("K1").linhas[0], {partes:[Object.assign({}, p14, {comprovante:null}), Object.assign({}, p14, {comprovante:null})]})]})};
  t("sem comprovante não há como provar repetição: nada sai", tirarPartesRepetidas({}, nv, ["lf_A"]).length===0 && nv.lf_A.linhas[0].partes.length===2);
  const g14 = {lf_A:lfRep("K1", {linhas:[Object.assign({}, lfRep("K1").linhas[0], {partes:[p14, Object.assign({}, p14)]})]})};
  nv = {lf_A:copia(g14.lf_A)};
  t("o que já estava gravado assim não é mexido (só olha o que é novo)", tirarPartesRepetidas(g14, nv, ["lf_A"]).length===0 && nv.lf_A.linhas[0].partes.length===2);
  const b14 = bancoDeMentira({mod:{pag:{lf_LFR_PK1:lfRep("K1")}}}), saida14 = {};
  await b14.gravar("pag", {lf_LFR_PK1:lfRep("K1", {linhas:[Object.assign({}, lfRep("K1").linhas[0], {partes:[p14, Object.assign({}, p14)]})]})}, "chaves", saida14);
  t("gravação inteira: o banco fica com UMA parte e a tela recebe de volta o que valeu", b14.mod.pag.lf_LFR_PK1.linhas[0].partes.length===1 && b14.versao.pag===1 && saida14.devolver && saida14.devolver.lf_LFR_PK1.linhas[0].partes.length===1, {partes:b14.mod.pag.lf_LFR_PK1.linhas[0].partes.length, versao:b14.versao.pag});

  // ───────────────────────── 15 ─────────────────────────
  titulo("15) Confirmado não volta sozinho (servidor): tela atrasada, reabertura de verdade e confirmação da direção");
  // L1 · parte confirmada (protegerConfirmados, dentro da gravação do módulo pag)
  const mesmo = (a, b) => { const o = (v) => Array.isArray(v) ? v.map(o) : v && typeof v==="object" ? Object.keys(v).sort().reduce((r, k) => { r[k] = o(v[k]); return r; }, {}) : v; return JSON.stringify(o(a))===JSON.stringify(o(b)); };
  const pOk = Object.assign({}, p14, {ok:true, confPor:"Marcus", confEm:1000});
  const lfConf = (extra) => lfRep("K1", Object.assign({conferido:true, linhas:[Object.assign({}, lfRep("K1").linhas[0], {partes:[copia(pOk)]})]}, extra||{}));
  const b15 = bancoDeMentira({mod:{pag:{lf_LFR_PK1:lfConf()}}}), s15 = {};
  const g15 = () => b15.mod.pag.lf_LFR_PK1, q15 = () => g15().linhas[0].partes[0];
  await b15.gravar("pag", {lf_LFR_PK1:lfRep("K1")}, "chaves", s15);
  t("L1 · tela atrasada regrava o lançamento sem a confirmação: conferido e parte ok continuam, nada é gravado e a tela recebe o registro certo", g15().conferido===true && q15().ok===true && q15().confPor==="Marcus" && b15.versao.pag===1 && b15.log.length===0 && !!s15.devolver && s15.devolver.lf_LFR_PK1.conferido===true && s15.devolver.lf_LFR_PK1.linhas[0].partes[0].ok===true, {conferido:g15().conferido, ok:q15().ok, versao:b15.versao.pag, devolver:!!s15.devolver});
  await b15.gravar("pag", {lf_LFR_PK1:lfRep("K1")});
  t("L1 · repetir a mesma gravação atrasada não muda nada (mesma versão, nada no histórico)", q15().ok===true && b15.versao.pag===1 && b15.log.length===0, {versao:b15.versao.pag, log:b15.log.length});
  const velhaConta = lfRep("K1", {obs:"anotação"}); velhaConta.linhas[0].partes[0].descricao = "CNPJ 59 · Serenity · Sicredi";
  await b15.gravar("pag", {lf_LFR_PK1:velhaConta});
  t("L1 · tela atrasada que ainda trocou a conta: a linha confirmada fica como estava; o resto do registro (observação) entra", q15().ok===true && /CNPJ 34/.test(q15().descricao) && g15().conferido===true && g15().obs==="anotação", {desc:q15().descricao, obs:g15().obs});
  const desfaz = lfConf({conferido:false, obs:"anotação"}); desfaz.linhas[0].partes[0].ok = false;
  await b15.gravar("pag", {lf_LFR_PK1:desfaz});
  t("L1 · Desfazer de verdade (a tela viu a confirmação: o carimbo vem junto, só o ok muda) passa", q15().ok===false && g15().conferido===false, {ok:q15().ok, conferido:g15().conferido});
  const reconf = copia(desfaz); reconf.linhas[0].partes[0].ok = true; reconf.conferido = true;
  const s15b = {};
  await b15.gravar("pag", {lf_LFR_PK1:reconf}, "chaves", s15b, "ana");
  t("L1 · confirmar de novo depois do Desfazer passa e leva o carimbo de quem confirmou agora (não o da confirmação desfeita)", q15().ok===true && q15().confPor==="ana" && q15().confEm>1000 && g15().conferido===true && !!s15b.devolver, q15());
  const viuAPrimeira = lfConf({conferido:false, obs:"anotação"}); viuAPrimeira.linhas[0].partes[0].ok = false;
  await b15.gravar("pag", {lf_LFR_PK1:viuAPrimeira});
  t("L1 · tela que só conhecia a confirmação antiga (já desfeita) não desfaz a confirmação nova", q15().ok===true && q15().confPor==="ana" && g15().conferido===true, q15());
  // L1 · pedido do Direcionar
  const dpDir = {id:"rp1", origem:"rep", kitId:"K1", pid:"p1", valor:500, status:"direcionado", confirmadoPor:"Lucas", confirmadoEm:2000, divisoes:[{destinoId:"D34", valor:500, via:"pix", conta:"Safra 34"}]};
  const dpFila = {id:"rp1", origem:"rep", kitId:"K1", pid:"p1", valor:500, status:"fila", divisoes:[]};
  const bD = bancoDeMentira({mod:{pag:{dp_rp1:copia(dpDir), lf_LFR_PK1:lfConf()}}}), sD = {};
  const dD = () => bD.mod.pag.dp_rp1, qD = () => bD.mod.pag.lf_LFR_PK1.linhas[0].partes[0];
  await bD.gravar("pag", {dp_rp1:dpFila}, "chaves", sD);
  t("L1 · pedido já direcionado que chega \"na fila\" de uma tela atrasada continua direcionado, e a tela recebe o pedido certo", dD().status==="direcionado" && dD().divisoes.length===1 && bD.versao.pag===1 && !!sD.devolver && sD.devolver.dp_rp1.status==="direcionado", {status:dD().status, versao:bD.versao.pag});
  await bD.gravar("pag", {dp_rp1:dpFila, lf_LFR_PK1:lfRep("K1")});
  t("L1 · reenvio de tela atrasada com o pedido E o lançamento velhos: os dois continuam como estavam", dD().status==="direcionado" && qD().ok===true && bD.mod.pag.lf_LFR_PK1.conferido===true && bD.versao.pag===1, {status:dD().status, ok:qD().ok, versao:bD.versao.pag});
  await bD.gravar("pag", {dp_rp1:Object.assign({}, dpFila, {filaDesde:3000})});
  t("L1 · Reabrir de verdade (a ação grava filaDesde novo) passa: o pedido volta para a fila", dD().status==="fila" && dD().filaDesde===3000 && bD.versao.pag===2, {status:dD().status});
  const refeito = lfRep("K1"); refeito.linhas[0].partes[0].descricao = "CNPJ 59 · Serenity · Sicredi";
  await bD.gravar("pag", {dp_rp1:Object.assign({}, dpDir, {filaDesde:3000, confirmadoEm:4000, divisoes:[{destinoId:"D59", valor:500, via:"pix", conta:"Sicredi"}]}), lf_LFR_PK1:refeito});
  t("L1 · depois de reabrir, direcionar de novo refaz a parte (conta nova, sem ok): passa", dD().status==="direcionado" && dD().confirmadoEm===4000 && /CNPJ 59/.test(qD().descricao) && qD().ok===false && bD.mod.pag.lf_LFR_PK1.conferido===false, {status:dD().status, parte:qD()});
  // atendimento interno: confirmação manual da direção, sem comprovante
  const direcao = {confPor:"Marcus (direção)", confEm:10, confOrigem:"direcao", confObs:"conferido no extrato"};
  const lfInt = {id:"LFI5", internoId:"I5", nome:"Cliente Interna", finalizado:true, etapaComprovantes:true, conferido:true, linhas:[{tipo:"pagamento", forma:"pix", valor:300, enviada:true, partes:[Object.assign({descricao:"CNPJ 34 · Sorelly Atacadista · Safra 34", valor:300, comprovante:null, ok:true}, direcao)]}]};
  const dpInt = {id:"PII5", origem:"interno", internoId:"I5", valor:300, linhas:[0], partes:[{forma:"pix", valor:300}], status:"direcionado", confirmadoEm:20, confirmadoPor:"Lucas", divisoes:[{destinoId:"D34", valor:300, via:"pix", parte:"pix#0"}]};
  const lfIntVelho = Object.assign({}, lfInt, {finalizado:false, conferido:false, linhas:[Object.assign({}, lfInt.linhas[0], {enviada:false, partes:[{descricao:"", valor:300, comprovante:null, ok:false}]})]});
  const bI = bancoDeMentira({mod:{pag:{lf_LFI5:copia(lfInt), dp_PII5:copia(dpInt)}}});
  await bI.gravar("pag", {lf_LFI5:lfIntVelho, dp_PII5:Object.assign({}, dpInt, {status:"fila", divisoes:[]})});
  t("L1 · atendimento reenviado de tela atrasada: o pedido continua direcionado e a confirmação manual da direção continua inteira", bI.mod.pag.dp_PII5.status==="direcionado" && mesmo(Object.assign({}, bI.mod.pag.lf_LFI5, {numeroAcerto:undefined}), lfInt), {status:bI.mod.pag.dp_PII5.status, lf:bI.mod.pag.lf_LFI5.conferido});
  await bI.gravar("pag", {lf_LFI5:lfIntVelho, dp_PII5:Object.assign({}, dpInt, {status:"fila", filaDesde:30, divisoes:[]})});
  t("L1 · Reabrir o pedido do atendimento (a tela zera a conta da linha sem comprovante) passa inteiro", bI.mod.pag.dp_PII5.status==="fila" && bI.mod.pag.lf_LFI5.linhas[0].partes[0].ok===false && bI.mod.pag.lf_LFI5.finalizado===false && bI.mod.pag.lf_LFI5.conferido===false, {status:bI.mod.pag.dp_PII5.status, lf:bI.mod.pag.lf_LFI5.linhas[0].partes[0]});
  const bV = bancoDeMentira({mod:{pag:{lf_LFI5:copia(lfInt)}}});
  await bV.gravar("pag", {lf_LFI5:Object.assign({}, lfIntVelho, {enviadoTs:99, linhas:[{tipo:"pagamento", forma:"pix", valor:250, partes:[{descricao:"", valor:250, comprovante:null, ok:false}]}, {tipo:"pagamento", forma:"dinheiro", valor:50, partes:[{descricao:"", valor:50, comprovante:null, ok:false}]}]})});
  t("L1 · pagamento trocado de propósito (o valor da linha mudou) passa", bV.mod.pag.lf_LFI5.linhas.length===2 && bV.mod.pag.lf_LFI5.linhas[0].valor===250 && bV.mod.pag.lf_LFI5.conferido===false, bV.mod.pag.lf_LFI5.linhas.map((l) => l.valor));
  const bR = bancoDeMentira({mod:{pag:{lf_LFR_PK1:lfConf()}}});
  const comNova = lfConf({conferido:false}); comNova.linhas.push({tipo:"pagamento", forma:"pix", valor:80, isento:false, pid:"p2", parcelas:1, data:"2026-12-06", enviada:false, partes:[{descricao:"", valor:80, comprovante:null, ok:false}]});
  await bR.gravar("pag", {lf_LFR_PK1:comNova}, "chaves", {}, "rep:BI");
  t("L1 · a representante pede mais um pagamento no mesmo acerto: a linha confirmada fica igual e o acerto volta a ter pendência", bR.mod.pag.lf_LFR_PK1.linhas.length===2 && mesmo(bR.mod.pag.lf_LFR_PK1.linhas[0].partes[0], pOk) && bR.mod.pag.lf_LFR_PK1.conferido===false, bR.mod.pag.lf_LFR_PK1.linhas.map((l) => l.partes[0].ok));
  const bL = bancoDeMentira({mod:{pag:{lf_LFR_PK1:lfConf(), dp_rp1:copia(dpDir)}}});
  await bL.gravar("pag", {lf_LFR_PK1:lfRep("K1"), dp_rp1:dpFila}, "chaves", {correcaoServidor:true});
  t("L1 · lote de correção do servidor (correcaoServidor) muda o que precisar", bL.mod.pag.lf_LFR_PK1.conferido===false && bL.mod.pag.lf_LFR_PK1.linhas[0].partes[0].ok===false && bL.mod.pag.dp_rp1.status==="fila");
  const bC = bancoDeMentira({mod:{pag:{lf_LFR_PK1:lfRep("K1")}}});
  await Promise.all([bC.gravar("pag", {lf_LFR_PK1:lfConf()}), bC.gravar("pag", {lf_LFR_PK1:lfRep("K1", {obs:"tela B"})})]);
  t("L1 · uma tela confirma e outra, atrasada, grava no mesmo instante: a confirmação fica e a anotação da outra entra", bC.mod.pag.lf_LFR_PK1.linhas[0].partes[0].ok===true && bC.mod.pag.lf_LFR_PK1.conferido===true && bC.mod.pag.lf_LFR_PK1.obs==="tela B", bC.mod.pag.lf_LFR_PK1.linhas[0].partes[0]);
  const gP = {lf_X:lfConf(), dp_rp1:copia(dpDir)}, nP = {lf_X:lfConf(), dp_rp1:copia(dpDir)};
  t("L1 · função pura: registro confirmado que chega igual não é mexido", protegerConfirmados(gP, nP, ["lf_X", "dp_rp1"], {por:"teste"}).length===0 && mesmo(gP, nP));
  const bS = bancoDeMentira({mod:{pag:{lf_LFR_PK1:lfRep("K1", {conferido:true, linhas:[Object.assign({}, lfRep("K1").linhas[0], {partes:[Object.assign({}, p14, {ok:true})]})]})}}});
  await bS.gravar("pag", {lf_LFR_PK1:lfRep("K1")});
  lacuna("L1 (resto) · servidor: confirmação ANTIGA sem carimbo (sem confPor, confEm e conc) ainda pode ser desfeita por tela atrasada: o servidor não consegue separar da ação Desfazer. Toda confirmação nova já sai carimbada", bS.mod.pag.lf_LFR_PK1.linhas[0].partes[0].ok===false);
  // L2 · confirmação sem comprovante e sem conciliação leva responsável e origem (o servidor carimba; não bloqueia)
  const semC = (extra) => Object.assign({descricao:"CNPJ 34 · Sorelly Atacadista · Safra 34", valor:500, comprovante:null, ok:true}, extra||{});
  const aberto = (kit) => lfRep(kit, {linhas:[Object.assign({}, lfRep(kit).linhas[0], {partes:[semC({ok:false})]})]});
  const fechado = (kit, parte) => lfRep(kit, {conferido:true, linhas:[Object.assign({}, lfRep(kit).linhas[0], {partes:[parte]})]});
  const concDm = {conc:{origem:"Confirmado por conciliação DevMaster", titulo:"A1", mov:["M1"], numerario:"PBS", cliente:"010529", dataDm:"2026-12-05", em:7}};
  const b2 = bancoDeMentira({mod:{pag:{lf_LFR_PKA:aberto("KA"), lf_LFR_PKB:aberto("KB"), lf_LFR_PKC:aberto("KC"), lf_LFR_PKD:aberto("KD"), lf_LFR_PKE:lfRep("KE"), lf_LFR_PKF:aberto("KF")}}});
  const envio2 = {lf_LFR_PKA:fechado("KA", semC()), lf_LFR_PKB:fechado("KB", semC({confPor:"Lucas", confEm:123})), lf_LFR_PKC:fechado("KC", semC(direcao)), lf_LFR_PKD:fechado("KD", semC(concDm)), lf_LFR_PKE:fechado("KE", Object.assign({}, p14, {ok:true}))};
  const s2 = {}, pt = (kit) => b2.mod.pag["lf_LFR_P"+kit].linhas[0].partes[0];
  await b2.gravar("pag", envio2, "chaves", s2, "amanda");
  t("L2 · confirmação sem comprovante e sem responsável: entra com o carimbo do servidor (quem gravou, hora e origem \"tela\") e volta para a tela", pt("KA").ok===true && pt("KA").confPor==="amanda" && pt("KA").confOrigem==="tela" && pt("KA").confEm>0 && !!s2.devolver && s2.devolver.lf_LFR_PKA.linhas[0].partes[0].confOrigem==="tela", pt("KA"));
  t("L2 · confirmação da tela de hoje (manda quem e quando, não manda a origem): quem e quando ficam, e entra a origem \"tela\"", pt("KB").ok===true && pt("KB").confPor==="Lucas" && pt("KB").confEm===123 && pt("KB").confOrigem==="tela", pt("KB"));
  t("L2 · confirmação manual da direção (responsável, origem e observação) entra exatamente como veio", mesmo(pt("KC"), semC(direcao)) && !("lf_LFR_PKC" in s2.devolver), pt("KC"));
  t("L2 · confirmação por conciliação DevMaster (conc) entra exatamente como veio", mesmo(pt("KD"), semC(concDm)) && !("lf_LFR_PKD" in s2.devolver), pt("KD"));
  t("L2 · confirmação COM comprovante e sem carimbo: ganha quem e quando; a origem não é exigida", pt("KE").ok===true && pt("KE").confPor==="amanda" && pt("KE").confEm>0 && pt("KE").confOrigem===undefined, pt("KE"));
  t("L2 · todas ficam conferidas: nenhuma confirmação foi bloqueada", ["KA", "KB", "KC", "KD", "KE"].every((k) => b2.mod.pag["lf_LFR_P"+k].conferido===true && pt(k).ok===true));
  const v2 = b2.versao.pag, em2 = pt("KA").confEm;
  await b2.gravar("pag", envio2, "chaves", {}, "outra pessoa");
  t("L2 · repetir a mesma gravação (tela que não recebeu o carimbo de volta) não muda nada: carimbo, versão e histórico iguais", b2.versao.pag===v2 && b2.log.length===1 && pt("KA").confEm===em2 && pt("KA").confPor==="amanda" && pt("KB").confOrigem==="tela", {versao:b2.versao.pag, log:b2.log.length, parte:pt("KA")});
  await b2.gravar("pag", {lf_LFR_PKF:fechado("KF", semC())}, "chaves", {correcaoServidor:true}, "lote");
  t("L2 · lote de correção do servidor não é carimbado nem bloqueado", pt("KF").ok===true && pt("KF").confPor===undefined && pt("KF").confOrigem===undefined, pt("KF"));
  const b2b = bancoDeMentira({mod:{pag:{lf_LFR_PKA:aberto("KA")}}});
  await b2b.gravar("pag", {lf_LFR_PKA:Object.assign(aberto("KA"), {conferido:true})});
  lacuna("L2 (resto) · servidor: não recalcula lf.conferido (aceita conferido verdadeiro com parte sem ok) e não BLOQUEIA confirmação sem comprovante, só carimba: a tela de hoje não manda a origem da autorização", b2b.mod.pag.lf_LFR_PKA.conferido===true && b2b.mod.pag.lf_LFR_PKA.linhas[0].partes[0].ok===false);

  // ───────────────────────── 16 ─────────────────────────
  titulo("16) Tela de verdade (reducer) + servidor: as ações da tela passam pela trava; a tela atrasada não desfaz");
  if(fatiaDoModulo){
    // cada gravação manda a fatia do módulo pag e aplica na tela o que o servidor devolveu (como lib/sync-modulos.js faz)
    const ligar = (bx) => async (st, por) => { const sd = {}; await bx.gravar("pag", fatiaDoModulo(st, "pag"), "chaves", sd, por || "Marcus"); return sd.devolver ? reducer(st, {type:"SYNC_MODULO", chave:"pag", conteudo:sd.devolver}) : st; };
    const desfazTela = (st, id, i) => reducer(st, {type:"FIN_LINHA", id, i, patch:{partes:lfDe(st, id).linhas[i].partes.map((p) => Object.assign({}, p, {ok:false}))}, por:"Marcus"});
    // representante
    // 20/12/2026: o servidor de mentira tem o MESMO cadastro da tela do teste (destinos de base(); nenhuma conta bancária cadastrada), para a trava do Pix decidir de verdade em vez de fechar por falta de cadastro.
    // Sem isto o direcionamento era recusado ("cadastro ausente") e, desde 20/12/2026, a linha do lançamento volta junto com o pedido recusado: as conferências abaixo mediam a recusa, não a proteção.
    const cad16 = () => ({pag:{}, cp:{destinos:copia(DEST), orientacoes:[], lanc:[]}, sc:{saldosContas:{blocos:[], contas:[]}}});
    const bT = bancoDeMentira({mod:cad16()}), sobe = ligar(bT);
    const srvLf = () => bT.mod.pag.lf_LFR_PK1, srvPt = () => srvLf().linhas[0].partes[0], srvDp = () => bT.mod.pag.dp_rp1;
    let e = await sobe(pedir(base()));
    const telaVelha = e;
    e = DP(e, {op:"divisao", id:"rp1", divisoes:[{destinoId:"D34", valor:500, via:"pix", conta:"Safra 34"}]}); e = await sobe(DP(e, {op:"confirma", id:"rp1"}));
    t("representante: direcionar pela tela chega ao servidor", srvDp().status==="direcionado" && /CNPJ 34/.test(srvPt().descricao), srvDp() && srvDp().status);
    e = await sobe(confirmaPartes(e, "LFR_PK1", 0));
    t("representante: confirmar pela tela fica conferido, com responsável e origem, e a tela recebe o carimbo de volta", srvPt().ok===true && srvLf().conferido===true && srvPt().confPor==="Marcus" && srvPt().confOrigem==="tela" && lfDe(e, "LFR_PK1").linhas[0].partes[0].confOrigem==="tela", srvPt());
    await sobe(reducer(telaVelha, {type:"REP_PAG", op:"comprovante", kitId:"K1", pid:"p1", anexo:{nome:"pix.jpg", dados:"data:image/jpeg;base64,AAAA"}}), "Amanda");
    t("representante: tela que parou antes do direcionamento grava por cima: o pedido continua direcionado e o pagamento confirmado", srvDp().status==="direcionado" && srvPt().ok===true && srvLf().conferido===true && /CNPJ 34/.test(srvPt().descricao), {status:srvDp().status, parte:srvPt()});
    e = await sobe(desfazTela(e, "LFR_PK1", 0));
    t("representante: Desfazer pela tela em dia passa", srvPt().ok===false && srvLf().conferido===false, srvPt());
    e = await sobe(confirmaPartes(e, "LFR_PK1", 0));
    t("representante: confirmar de novo passa", srvPt().ok===true && srvLf().conferido===true, srvPt());
    e = await sobe(DP(e, {op:"reabre", id:"rp1"}));
    t("representante: Reabrir pela tela passa", srvDp().status==="fila", srvDp().status);
    e = DP(e, {op:"divisao", id:"rp1", divisoes:[{destinoId:"D59", valor:500, via:"pix", conta:"Sicredi"}]}); e = await sobe(DP(e, {op:"confirma", id:"rp1"}));
    t("representante: direcionar de novo para outra conta passa (a tela refaz a parte, sem ok)", srvDp().status==="direcionado" && /CNPJ 59/.test(srvPt().descricao) && srvPt().ok===false && srvLf().conferido===lfDe(e, "LFR_PK1").conferido, {status:srvDp().status, parte:srvPt(), conferidoServidor:srvLf().conferido, conferidoTela:lfDe(e, "LFR_PK1").conferido});
    // a tela de hoje não zera lf.conferido ao redirecionar pedido de representante (o servidor guarda o que a tela mandou): é a lacuna L2 (resto)
    if(srvLf().conferido===true && srvPt().ok===false) nota("redirecionar pedido de representante já conferido: a TELA mantém lf.conferido verdadeiro com a parte nova sem ok (domain/direcionar-pix.js, confirma). O servidor não recalcula: ver L2 (resto).");
    // atendimento interno, Pix dividido em duas contas
    const bN = bancoDeMentira({mod:cad16()}), sobeN = ligar(bN);
    const intLf = () => bN.mod.pag.lf_LFI1, intDp = () => bN.mod.pag.dp_PII1;
    const pedeInt = (st) => DP(st, {op:"int_pedir", internoId:"I1", nome:"Cliente Interna", atendente:"Amanda", vendas:3000, aPagar:1000, abertas:[{forma:"pix", valor:1000, linha:0}], pagos:[]});
    let n16 = Object.assign(base(), {internos:[{id:"I1", nome:"Cliente Interna"}], lancFin:[{id:"LFI1", internoId:"I1", nome:"Cliente Interna", finalizado:false, conferido:false, linhas:[{tipo:"pagamento", forma:"pix", valor:1000, isento:false, partes:[{descricao:"", valor:1000, comprovante:null, ok:false}]}]}]});
    n16 = await sobeN(pedeInt(n16));
    const velhaInt = n16;
    n16 = DP(n16, {op:"divisao", id:"PII1", divisoes:[{destinoId:"D34", valor:600, via:"pix", parte:"pix#0"}, {destinoId:"D59", valor:400, via:"pix", parte:"pix#0"}]}); n16 = await sobeN(DP(n16, {op:"confirma", id:"PII1"}));
    n16 = reducer(n16, {type:"FIN_ETAPA", id:"LFI1", patch:{etapaComprovantes:true, finalizado:true, finalizadoTs:5}}); n16 = await sobeN(confirmaPartes(n16, "LFI1", 0));
    t("atendimento: direcionar em duas contas e confirmar pela tela fica conferido no servidor", intDp().status==="direcionado" && intLf().conferido===true && intLf().linhas[0].partes.length===2 && intLf().linhas[0].partes.every((p) => p.ok===true && p.confOrigem==="tela"), intLf().linhas[0].partes);
    await sobeN(reducer(pedeInt(velhaInt), {type:"FIN_ETAPA", id:"LFI1", patch:{obs:"reenviado"}}), "Amanda");
    t("atendimento: reenvio de tela atrasada (ainda via o pedido na fila) não desfaz o direcionamento nem a confirmação; a observação entra", intDp().status==="direcionado" && intLf().conferido===true && intLf().finalizado===true && intLf().linhas[0].partes.length===2 && intLf().linhas[0].partes.every((p) => p.ok===true) && intLf().obs==="reenviado", {status:intDp().status, conferido:intLf().conferido, partes:intLf().linhas[0].partes.length});
    n16 = await sobeN(DP(n16, {op:"reabre", id:"PII1"}));
    t("atendimento: Reabrir pela tela em dia passa inteiro (pedido na fila, linha sem conta, acerto volta a pendente)", intDp().status==="fila" && intLf().finalizado===false && intLf().conferido===false && intLf().linhas[0].partes.length===1 && intLf().linhas[0].partes[0].ok===false, {status:intDp().status, partes:intLf().linhas[0].partes});
    // Lucas, 09/12/2026: Pix + dinheiro. O Financeiro direciona o Pix; a tela da atendente (aberta antes) anexa o comprovante do dinheiro e manda a linha do Pix ainda sem conta
    const bW = bancoDeMentira({mod:cad16()}), sobeW = ligar(bW);
    const wLf = () => bW.mod.pag.lf_LFI2, wDp = () => bW.mod.pag.dp_PII2, wP = () => wLf().linhas[0];
    const pedeW = (st) => DP(st, {op:"int_pedir", internoId:"I2", nome:"Cliente Dois", atendente:"Amanda", vendas:3000, aPagar:1500, abertas:[{forma:"pix", valor:1000, linha:0}], pagos:[]});
    let w = Object.assign(base(), {internos:[{id:"I2", nome:"Cliente Dois"}], lancFin:[{id:"LFI2", internoId:"I2", nome:"Cliente Dois", finalizado:false, conferido:false, linhas:[{tipo:"pagamento", forma:"pix", valor:1000, isento:false, partes:[{descricao:"", valor:1000, comprovante:null, ok:false}]}, {tipo:"pagamento", forma:"dinheiro", valor:500, isento:false, partes:[{descricao:"", valor:500, comprovante:null, ok:false}]}]}]});
    w = await sobeW(pedeW(w), "Amanda");
    const telaAtendente = w;
    w = DP(w, {op:"divisao", id:"PII2", divisoes:[{destinoId:"D34", valor:1000, via:"pix", parte:"pix#0"}]}); w = await sobeW(DP(w, {op:"confirma", id:"PII2"}), "Lucas");
    t("atendimento (Lucas 09/12): Direcionar define a conta do Pix no servidor", wDp().status==="direcionado" && wP().enviada===true && /^Direcionar/.test(wP().auto||"") && /CNPJ 34/.test(wP().partes[0].descricao), wP());
    const anexo = {nome:"dinheiro.jpg", dados:"data:image/jpeg;base64,AAAA"};
    const devolvida = await sobeW(reducer(telaAtendente, {type:"FIN_LINHA", id:"LFI2", i:1, patch:{partes:[{descricao:"Dinheiro", valor:500, comprovante:anexo, ok:false}]}, por:"Amanda"}), "Amanda");
    t("atendimento (Lucas 09/12): tela velha da atendente anexa comprovante em outra linha e NÃO apaga a conta do Pix; o anexo entra", wP().enviada===true && /CNPJ 34/.test(wP().partes[0].descricao) && /^Direcionar/.test(wP().auto||"") && wLf().linhas[1].partes[0].comprovante && wLf().linhas[1].partes[0].comprovante.nome==="dinheiro.jpg", {pix:wP(), dinheiro:wLf().linhas[1].partes[0]});
    t("atendimento (Lucas 09/12): a tela velha recebe a conta de volta na hora (aparece para a atendente)", lfDe(devolvida, "LFI2").linhas[0].enviada===true && /CNPJ 34/.test(lfDe(devolvida, "LFI2").linhas[0].partes[0].descricao) && contasDefinidas(lfDe(devolvida, "LFI2").linhas[0]), lfDe(devolvida, "LFI2").linhas[0]);
    w = await sobeW(DP(w, {op:"reabre", id:"PII2"}), "Lucas");
    t("atendimento (Lucas 09/12): Cancelar/Reabrir pelo Direcionar continua limpando a conta", wDp().status==="fila" && wP().enviada===false && !wP().auto && wP().partes[0].descricao==="", wP());
  } else nota("fatia do módulo pag não carregou fora do navegador: o teste da tela de verdade com o servidor não rodou.");
} catch(err) { falhou++; console.log("  FALHOU  o teste parou com erro -> "+String((err && err.stack) || err).split("\n").slice(0, 5).join("\n")); }

console.log("\nRESULTADO: "+ok+" ok, "+falhou+" FALHOU · "+lacunas+" lacuna(s) registrada(s) · "+notas+" nota(s)");
process.exit(falhou ? 1 : 0);

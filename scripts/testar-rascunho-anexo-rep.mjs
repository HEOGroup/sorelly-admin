// TESTE: ANEXO QUE SÓ EXISTE NO RASCUNHO chega ao lançamento (20/12/2026, rodada do Direcionar, pedido H 5.5).
// A representante anexa o comprovante, o envio do pagamento se perde e o acerto ainda não foi gravado: o arquivo está só no rascunho do atendimento (rota /api/representante/rascunho).
// Roda a ROTA de verdade (app/api/representante/rascunho/route.js) e a gravação de verdade (src/server/rep-pag.js + estado-modulo.js) num banco de mentira, em memória. Dados fictícios.
// Não toca em banco real. Uso: node --import ./scripts/lib/alias-src.mjs scripts/testar-rascunho-anexo-rep.mjs   (saída 1 = alguma conferência falhou)
import { createJiti } from "jiti"; import path from "node:path";
const raiz = process.cwd(), copia = (o) => JSON.parse(JSON.stringify(o));
delete process.env.DATABASE_URL; delete process.env.SIMULACAO_ACERTOS; delete process.env.COMPROVANTES_IA;   // nunca abre conexão, nunca simula por arquivo, nunca chama leitura paga
process.env.JWT_SECRET = "segredo-so-do-teste";
let ok = 0, falhou = 0; const conf = (nome, cond, extra) => { if (cond) { ok++; if (process.env.VER) console.log("  ok    " + nome); } else { falhou++; console.log("FALHOU: " + nome + (extra === undefined ? "" : "  → " + JSON.stringify(extra).slice(0, 600))); } };

// ---------- banco de mentira ----------
const M = { pag: {} }, V = { pag: 1 }, RPO = { k_K1: { repCod: "AA" }, k_K2: { repCod: "BB" }, k_K3: { repCod: "AA" }, k_K4: { repCod: "AA" }, k_K5: { repCod: "AA" } }, CONTAS = {}, RASC = {};
let RPF = [], falharPag = false, lidasOrigem = 0;
const so = (o, ks) => { const r = {}; ks.forEach((k) => { if (o && k in o) r[k] = copia(o[k]); }); return r; };
const query = async (t, p) => {
  const s = String(typeof t === "string" ? t : t.text).replace(/\s+/g, " ").trim(), mod = (s.match(/modulo = '(\w+)'/) || [])[1] || (p && p[0]);
  if (/estado_item where modulo = 'rpf'/.test(s) && /any\(\$1/.test(s)) lidasOrigem++;   // leitura da origem (acerto gravado) = a conferência do anexo rodou
  if (/from sorelly\.conta\b/.test(s)) { const c = CONTAS[p[0]]; return { rows: c ? [copia(c)] : [] }; }
  if (/^insert into sorelly\.rascunho_rep \(/i.test(s)) { const k = p[0] + "|" + p[1], em = Number(p[5]); if (RASC[k] && RASC[k].em > em) return { rows: [], rowCount: 0 }; RASC[k] = { em, dados: JSON.parse(p[3]) }; return { rows: [{ atualizado_em: new Date(em) }], rowCount: 1 }; }
  if (/rascunho_rep/.test(s) || /^create (table|index)/i.test(s) || /^alter table/i.test(s)) return { rows: [], rowCount: 0 };
  if (/estado_item/.test(s)) {
    if (/valor->>'kitId' = any/.test(s)) return { rows: RPF.filter((a) => p[0].includes(a.kitId) && !a.cancelado && !a._apagado).map((valor) => ({ valor: copia(valor) })) };
    if (/valor->>'kitId' = \$1/.test(s)) return { rows: RPF.filter((a) => a.kitId === p[0] && !a.cancelado && !a._apagado).map((valor) => ({ valor: copia(valor) })) };
    return { rows: /select chave, valor/i.test(s) && mod === "rpo" ? Object.entries(RPO).map(([chave, valor]) => ({ chave, valor })) : [] };
  }
  if (/sorelly\.estado_modulo/.test(s) && mod === "pag" && falharPag && /^select/i.test(s) && /e\.key = any\(\$1/.test(s) && !/as c from/.test(s)) throw new Error("banco fora do ar (simulado)");
  if (/->'representantes'/.test(s)) return { rows: [{ reps: [{ codigo: "AA", nome: "Teste Um" }] }] };
  if (/^update sorelly\.estado_modulo set conteudo/i.test(s)) { M[p[0]] = Object.assign({}, M[p[0]], JSON.parse(p[1])); V[p[0]] = (V[p[0]] || 0) + 1; return { rows: [{ versao: V[p[0]] }] }; }
  if (/like any/.test(s)) return { rows: [{ achados: {} }] };
  if (/left\(e\.key, 3\) = 'dp_'/.test(s)) { const c = {}; Object.entries(M.pag).forEach(([k, v]) => { if (k.startsWith("dp_") && v && p[0].includes(v.kitId)) c[k] = copia(v); }); return { rows: [{ c }] }; }
  if (/jsonb_build_object\('kitId', e\.value->'kitId', 'revendedora'/.test(s)) { const c = {}; (p[0] || []).forEach((k) => { const v = M.pag[k]; if (v && typeof v === "object") c[k] = { kitId: v.kitId, revendedora: v.revendedora, recebidoEm: v.recebidoEm }; }); return { rows: [{ c }] }; }
  if (/e\.key = any\(\$1/.test(s)) return { rows: [{ conteudo: so(M.pag, p[0]), versao: V.pag }] };
  if (/e\.key = any\(\$2/.test(s)) return { rows: [{ parte: so(M[p[0]], p[1]), versao: V[p[0]] || 0 }] };
  if (/^select conteudo from sorelly\.estado_modulo/i.test(s)) return { rows: M[mod] ? [{ conteudo: copia(M[mod]) }] : [] };
  return { rows: [], rowCount: 0 };
};
globalThis.__sorellyPool = { query, connect: async () => ({ query, release() {} }), on() {}, end() {} };
const jiti = createJiti(path.join(raiz, "x.js"), { alias: { "@": path.join(raiz, "src") }, interopDefault: true });
const avisos = [], avisoDoNode = console.warn; console.warn = (...a) => { avisos.push(a.join(" ")); if (process.env.VER) avisoDoNode(...a); };
const rota = await jiti.import(path.join(raiz, "app/api/representante/rascunho/route.js"));
const { assinar } = await jiti.import("@/server/http");
let nConta = 0;
const conta = async (o) => { const id = "00000000-0000-4000-8000-" + String(++nConta).padStart(12, "0"); CONTAS[id] = { id, nome: o.nome, email: "c" + nConta + "@teste.invalid", status: "ativo", perfil: o.perfil || "", setores: o.setores || [], pessoa_id: 900 + nConta, login: "", abas: null, ocultar: null, grupo: null, cid: null, rep_cod: o.repCod || "", rep_extra: "" }; return assinar({ id, conta: true }); };
const tkAA = await conta({ nome: "Teste Um", repCod: "AA" }), tkDir = await conta({ nome: "Direção Teste", perfil: "ADMIN" });
let relogio = 1800000000000;
const enviar = async (token, kitId, pagamentos, o) => {
  relogio += 60000;   // cada rascunho é 1 minuto mais novo (fora da guarda de repetição), a não ser que o teste diga a hora
  const em = (o && o.em) || relogio, corpo = { rep: (o && o.rep) || "Teste Um", kitId, rev: "Cliente " + kitId, em, dados: { rep: "Teste Um", selId: kitId, rev: "Cliente " + kitId, tela: "calcacerto", acertoForm: { vendaBruta: 500, pagamentos }, em } };
  const r = await rota.PUT(new Request("https://teste.invalid/api/representante/rascunho", { method: "PUT", headers: { "content-type": "application/json", authorization: "Bearer " + token }, body: JSON.stringify(corpo) }), {});
  return { status: r.status, j: await r.json().catch(() => ({})) };
};

const link = (c) => "/api/arquivo/ar_" + c.repeat(32) + ".jpg", A = { nome: "a.jpg", url: link("a") }, B = { nome: "b.jpg", url: link("b") };
const anexo = (c) => ({ nome: c.nome, tipo: "image/jpeg", dados: c.url, tamanho: 1 });
const parte = (x) => Object.assign({ descricao: "PIX - CONTA 34", valor: 100, ok: false, comprovante: null }, x);
const lf = (kit, pid, partes) => ({ id: "LFR_P" + kit, origem: "rep", pedidoRep: kit, nome: "Cliente " + kit, por: "Teste Um", enviadoTs: 1, etapaComprovantes: true, finalizado: true, linhas: [{ tipo: "pagamento", forma: "pix", valor: 100, pid, pedidoTs: 1, enviada: true, partes }] });
const dp = (kit, pid, o) => Object.assign({ id: "r" + pid, origem: "rep", kitId: kit, pid, revendedora: "Cliente " + kit, repOrigem: "Teste Um", forma: "pix", valor: 100, status: "direcionado", divisoes: [{ destinoId: "d34", valor: 100, conta: "CONTA 34", via: "pix" }], comprovante: null, recebidoEm: 1 }, o);
const montar = (kit, pid, partes, oDp) => { M.pag["lf_LFR_P" + kit] = lf(kit, pid, partes); M.pag["dp_r" + pid] = dp(kit, pid, oDp); };
const p0 = (kit) => M.pag["lf_LFR_P" + kit].linhas[0].partes[0];
const nPag = () => lidasOrigem;

// 1) o caso: pedido direcionado, sem arquivo no lançamento, acerto ainda não gravado, anexo só no rascunho
montar("K1", "p1", [parte()]);
let r = await enviar(tkAA, "K1", [{ pid: "p1", forma: "pix", valor: 100, anexo: anexo(A) }]);
conf("a rota responde como sempre ({ok, gravou, em})", r.status === 200 && r.j.ok === true && r.j.gravou === true && typeof r.j.em === "number" && Object.keys(r.j).sort().join() === "em,gravou,ok", r);
conf("o anexo que só existe no rascunho chega à parte do lançamento", !!p0("K1").comprovante && p0("K1").comprovante.url === A.url && (p0("K1").compOrigem || {}).de === "rascunho", p0("K1"));
conf("conta, valor e confirmação da parte não mudam", p0("K1").descricao === "PIX - CONTA 34" && p0("K1").valor === 100 && p0("K1").ok === false);
conf("o pedido do Direcionar ganha o nome do arquivo e continua direcionado, com a mesma divisão", (M.pag.dp_rp1.comprovante || {}).nome === "a.jpg" && M.pag.dp_rp1.status === "direcionado" && M.pag.dp_rp1.divisoes.length === 1, M.pag.dp_rp1);
conf("nenhum pedido nem lançamento novo foi criado", Object.keys(M.pag).sort().join() === "dp_rp1,lf_LFR_PK1", Object.keys(M.pag));
// 2) o rascunho nunca troca o arquivo que o lançamento já tem
montar("K3", "p3", [parte({ comprovante: copia(B) })], { comprovante: { nome: "b.jpg" } });
await enviar(tkAA, "K3", [{ pid: "p3", forma: "pix", valor: 100, anexo: anexo(A) }]);
conf("lançamento com outro arquivo: o rascunho não troca", p0("K3").comprovante.url === B.url && !p0("K3").compTrocas, p0("K3"));
// 3) parte confirmada e pedido cancelado não são tocados
montar("K4", "p4", [parte({ ok: true })]);
await enviar(tkAA, "K4", [{ pid: "p4", forma: "pix", valor: 100, anexo: anexo(A) }]);
conf("parte já confirmada: nada entra", p0("K4").comprovante === null && p0("K4").ok === true, p0("K4"));
montar("K5", "p5", [parte()], { status: "cancelado" });
await enviar(tkAA, "K5", [{ pid: "p5", forma: "pix", valor: 100, anexo: anexo(A) }]);
conf("pedido cancelado: nada entra", p0("K5").comprovante === null && M.pag.dp_rp5.status === "cancelado" && !M.pag.dp_rp5.comprovante, p0("K5"));
// 4) só o kit DELA, e só conta de representante
montar("K2", "p2", [parte()], { repOrigem: "Teste Dois" });
r = await enviar(tkAA, "K2", [{ pid: "p2", forma: "pix", valor: 100, anexo: anexo(A) }]);
conf("rascunho com o código de kit de OUTRA representante: o lançamento desse kit não é tocado", r.j.ok === true && p0("K2").comprovante === null && !M.pag.dp_rp2.comprovante, p0("K2"));
montar("K1", "p1", [parte()]);
r = await enviar(tkDir, "K1", [{ pid: "p1", forma: "pix", valor: 100, anexo: anexo(A) }], { rep: "Teste Um" });
conf("conta que não é de representante (Diretoria atuando como ela): o rascunho grava e o lançamento não é tocado por este caminho", r.j.ok === true && r.j.gravou === true && p0("K1").comprovante === null, p0("K1"));
// 5) rascunho atrasado (mais velho que o guardado) não leva nada
montar("K1", "p1", [parte()]);
r = await enviar(tkAA, "K1", [{ pid: "p1", forma: "pix", valor: 100, anexo: anexo(A) }], { em: 1700000000000 });
conf("rascunho mais velho que o guardado: não grava e não leva anexo", r.j.ok === true && r.j.gravou === false && p0("K1").comprovante === null, { r, p: p0("K1") });
// 6) custo: sem anexo não consulta os pagamentos; o mesmo conjunto de anexos não é conferido de novo em seguida
let n0 = nPag();
await enviar(tkAA, "K1", [{ pid: "p1", forma: "pix", valor: 100 }]); await enviar(tkAA, "K1", [{ pid: "p1", forma: "pix", valor: 100, anexo: { nome: "do-link.pdf", link: "L1" } }]); await enviar(tkAA, "K1", []);
conf("rascunho sem arquivo anexado não faz nenhuma consulta a mais", nPag() === n0, nPag() - n0);
n0 = nPag(); const agoraReal = Date.now; let fixo = agoraReal() + 31000;   // relógio do teste, já fora da espera de 30 s do passo 1
Date.now = () => fixo;
await enviar(tkAA, "K1", [{ pid: "p1", forma: "pix", valor: 100, anexo: anexo(A) }]);
conf("com o anexo de volta no rascunho, o arquivo entra", !!p0("K1").comprovante && p0("K1").comprovante.url === A.url, p0("K1"));
const n1 = nPag();
await enviar(tkAA, "K1", [{ pid: "p1", forma: "pix", valor: 100, anexo: anexo(A) }, { forma: "dinheiro", valor: 5 }]); await enviar(tkAA, "K1", [{ pid: "p1", forma: "pix", valor: 100, anexo: anexo(A) }]);
conf("o mesmo conjunto de anexos, logo em seguida, não é conferido de novo (rascunho é gravado a cada mudança da tela)", n1 > n0 && nPag() === n1, { antes: n0, depois1: n1, depois3: nPag() });
fixo += 31000; await enviar(tkAA, "K1", [{ pid: "p1", forma: "pix", valor: 100, anexo: anexo(A) }]);
conf("passados 30 s, confere de novo (o lançamento pode ter chegado depois)", nPag() > n1, nPag() - n1);
// 6b) arquivo que ainda não está guardado no servidor (foto dentro do rascunho) e arquivo que ela já tirou não entram
fixo += 31000; montar("K3", "p3", [parte()]);
await enviar(tkAA, "K3", [{ pid: "p3", forma: "pix", valor: 100, anexo: { nome: "foto.jpg", tipo: "image/jpeg", dados: "data:image/jpeg;base64,AAAA", tamanho: 4 } }]);
conf("anexo que ainda não é arquivo guardado no servidor (foto dentro do rascunho) não vai para o lançamento", p0("K3").comprovante === null, p0("K3"));
montar("K3", "p3", [parte({ compTrocas: [{ de: copia(A), para: copia(B), ts: 5, por: "Teste Um" }] })]);
await enviar(tkAA, "K3", [{ pid: "p3", forma: "pix", valor: 100, anexo: anexo(A) }]);
conf("arquivo que já saiu deste pagamento (trocado antes) não volta por um rascunho atrasado", p0("K3").comprovante === null, p0("K3"));
// 7) falha (o relógio do teste segue parado: a nova tentativa abaixo acontece dentro dos 30 s)
fixo += 31000;
// 7) falha da conferência nunca derruba o rascunho
montar("K3", "p3", [parte()]); falharPag = true; const av0 = avisos.length;
r = await enviar(tkAA, "K3", [{ pid: "p3", forma: "pix", valor: 100, anexo: anexo(B) }]); falharPag = false;
conf("falha ao levar o anexo: o rascunho é gravado do mesmo jeito e a falha fica no registro do servidor", r.status === 200 && r.j.ok === true && r.j.gravou === true && avisos.slice(av0).some((a) => /\[anexo da origem\] rascunho/.test(a)), { r, avisos: avisos.slice(av0) });
conf("depois da falha, o rascunho seguinte tenta de novo e o arquivo entra", (await enviar(tkAA, "K3", [{ pid: "p3", forma: "pix", valor: 100, anexo: anexo(B) }])).j.ok === true && !!p0("K3").comprovante && p0("K3").comprovante.url === B.url, p0("K3"));
// 8) com acerto gravado vale o acerto (a origem certa), não o rascunho
fixo += 31000;
montar("K1", "p1", [parte()]); RPF = [{ id: "ac1", kitId: "K1", tipo: "acerto", pagamentos: [{ pid: "p1", forma: "pix", valor: 100, anexo: anexo(B) }] }];
await enviar(tkAA, "K1", [{ pid: "p1", forma: "pix", valor: 100, anexo: anexo(A) }, { pid: "px", forma: "pix", valor: 1 }]);
conf("kit com acerto gravado: vale o arquivo do acerto, não o do rascunho", !!p0("K1").comprovante && p0("K1").comprovante.url === B.url && (p0("K1").compOrigem || {}).de === "acerto", p0("K1"));
Date.now = agoraReal;

console.log(falhou ? "RASCUNHO · ANEXO: " + ok + " certas, " + falhou + " FALHARAM" : "RASCUNHO · ANEXO OK: " + ok + " conferências certas, 0 falharam");
process.exit(falhou ? 1 : 0);

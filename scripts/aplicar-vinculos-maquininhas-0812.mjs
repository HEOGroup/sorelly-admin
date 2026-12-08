// CADASTRO OFICIAL DE MAQUININHAS E LINKS DE 08/12/2026 (Marcus mandou atualizar os vínculos inequívocos, com cópia, histórico e validação).
// Fonte única: módulo lp (Link de pagamento › vínculos). Este script NÃO cria cadastro paralelo, não mexe em pagamento, saldo, baixa nem confirmação.
// Regras: sem --aplicar = ENSAIO (força a simulação: o banco desfaz); com --aplicar exige SIMULACAO_ACERTOS=0 neste processo. Cópia antes em C:/Sorelly/lote-vinculos (fora do Git).
// O que faz: (1) grava o código oficial (repCod) e o ID da pessoa em cada vínculo, lidos da conta dela (sorelly.conta); (2) Sicredi 67 da "Jessica" vai para a Jessica Castro
// (a única Jessica que passa cartão; o vínculo solto "Jessica" valia para as duas); (3) tira os vínculos repetidos "Jessica" e "Leticia" (ficam em lp.vinculosAntigos);
// (4) Mariana e Leticia Moroz: Link 59; (5) Sorelly: Getnet; (6) corrige IDs repetidos (V1, V3, V7). Só mexe se o valor de ANTES for o esperado; senão PULA e avisa.
// Uso ensaio: node --import ./scripts/lib/alias-src.mjs --env-file-if-exists=.env.local scripts/aplicar-vinculos-maquininhas-0812.mjs
// Uso real  : SIMULACAO_ACERTOS=0 node --import ./scripts/lib/alias-src.mjs --env-file-if-exists=.env.local scripts/aplicar-vinculos-maquininhas-0812.mjs --aplicar
import fs from "node:fs";
const REAL = process.argv.includes("--aplicar");
if (!REAL) process.env.SIMULACAO_ACERTOS = "1";
if (REAL && String(process.env.SIMULACAO_ACERTOS || "").trim() === "1") { console.error("RECUSADO: com --aplicar a simulação precisa estar desligada NESTE processo (SIMULACAO_ACERTOS=0)."); process.exit(1); }
const { consulta } = await import("../src/server/db.js");
const { gravarModulo } = await import("../src/server/estado-modulo.js");
const { cadastroDaRep } = await import("../src/apps/montagem/domain/maquininha-rep.js");
const norm = (t) => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
const clone = (x) => JSON.parse(JSON.stringify(x));
const por = "cadastro-maquininhas-08-12-2026";

// lista oficial de 08/12/2026: nome do vínculo → começo do nome da conta (para achar código e ID sem depender só do primeiro nome), máquina e link esperados
const OFICIAL = [
  ["Francieli", "francieli", "MQ_BRAD_FRANCIELI"], ["Lysie", "lysie", "MQ_BRAD_LYSIE"], ["Bruna", "bruna", "MQ_ITAU_BRUNA"], ["Maria Eduarda", "maria eduarda", "MQ_ITAU_MARIAEDUARDA"], ["Viviane", "viviane", "MQ_ITAU_VIVIANE"],
  ["Ana Claudia", "ana claudia", "MQ_SAFRA_ANACLAUDIA"], ["Dayanne", "dayanne", "MQ_SIC59_DAYANNE"], ["Mayara", "mayara", "MQ_SIC59_MAYARA"], ["Thalita Torazzi", "thalita torazzi", "MQ_SIC59_THALITA"], ["Vanessa", "vanessa", "MQ_SIC59_VANESSA"],
  ["Anne Asley", "anne asley", "MQ_SIC67_ANNE"], ["Jessica Castro", "jessica castro", "MQ_SIC67_JESSICA"], ["Veridiana", "veridiana", "MCIELO"], ["Sorelly", "", "MGETNET"],
  ["Ana Maria", "ana maria", "", "L59"], ["Edlaine", "edlaine", "", "L59"], ["Fabila", "fabila", "", "L59"], ["Letícia Alves", "leticia alves", "", "L59"], ["Leticia Moroz", "leticia adrielle moroz", "", "L59"], ["Mariana", "mariana", "", "L59"],
  ["Nagela", "nagela", "", "L59"], ["Nayale", "nayale", "", "L59"], ["Rayssa", "rayssa", "", "L59"], ["Thainá", "thaina", "", "L59"], ["Marciane", "marciane", "", "L59"],
  ["Jessica Tobias", "jessica tobias", null, null],   // fora da lista oficial: só recebe código e ID; máquina e link ficam como estão (pendência)
];
const contas = (await consulta("select pessoa_id, nome, rep_cod from sorelly.conta where coalesce(rep_cod, '') <> '' and status = 'ativo'")).rows;
const contaDe = (ini) => { if (!ini) return null; const l = contas.filter((c) => norm(c.nome).indexOf(ini) === 0); return l.length === 1 ? l[0] : null; };

const antes = (await consulta("select conteudo, versao from sorelly.estado_modulo where modulo = 'lp'")).rows[0];
const ts = new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-");
fs.mkdirSync("C:/Sorelly/lote-vinculos", { recursive: true });
const copia = "C:/Sorelly/lote-vinculos/copia-lp-vinculos-" + ts + (REAL ? "" : "-ensaio") + ".json";
fs.writeFileSync(copia, JSON.stringify({ versao: antes.versao, meios: antes.conteudo.meios, vinculos: antes.conteudo.vinculos, seq: antes.conteudo.seq }));
console.log((REAL ? "APLICAÇÃO REAL" : "ENSAIO (nada é gravado)") + ". lp versão " + antes.versao + ". Cópia antes: " + copia);

const feitas = [], puladas = [];
await gravarModulo("lp", {}, "patch", por, (guardado, novo) => {
  const vs = clone(novo.vinculos || []), meios = novo.meios || [], antigos = clone(novo.vinculosAntigos || []), log = clone(novo.log || []);
  let seq = Number(novo.seq) || 0;
  const acha = (nome) => vs.filter((v) => norm(v.representante) === norm(nome));
  const temMeio = (id) => meios.some((m) => m.id === id && m.ativo !== false);
  const registra = (txt) => { feitas.push(txt); log.push({ em: Date.now(), por, op: "cadastro_0812", txt }); };
  const tira = (nome, espera, motivo) => { const l = acha(nome); if (l.length !== 1) return puladas.push(nome + ": esperava 1 vínculo, achei " + l.length); const v = l[0];
    if ((v.maquininhaId || "") !== espera.maq || (v.linkId || "") !== espera.link) return puladas.push(nome + ": o vínculo mudou (máquina " + (v.maquininhaId || "-") + ", link " + (v.linkId || "-") + ")");
    vs.splice(vs.indexOf(v), 1); antigos.push(Object.assign({}, v, { retiradoEm: Date.now(), retiradoPor: por, motivo })); registra("Vínculo \"" + nome + "\" retirado (" + motivo + ")"); };
  // 2 e 3. Jessica: a máquina Sicredi 67 passa para a Jessica Castro; o vínculo solto sai
  { const jc = acha("Jessica Castro"), j = acha("Jessica");
    if (jc.length === 1 && j.length === 1 && j[0].maquininhaId === "MQ_SIC67_JESSICA" && !jc[0].maquininhaId && temMeio("MQ_SIC67_JESSICA")) { jc[0].maquininhaId = "MQ_SIC67_JESSICA"; registra("Jessica Castro: maquininha vazia → Sicredi 67 (Axis)"); tira("Jessica", { maq: "MQ_SIC67_JESSICA", link: "" }, "nome valia para duas representantes; a máquina foi para Jessica Castro"); }
    else if (!(jc.length === 1 && jc[0].maquininhaId === "MQ_SIC67_JESSICA")) puladas.push("Jessica: situação diferente da esperada"); }
  if (acha("Leticia").length) tira("Leticia", { maq: "", link: "" }, "repetido de Letícia Alves");
  // 4. links das sem maquininha
  [["Mariana", "", "L59"], ["Leticia Moroz", "L46", "L59"]].forEach(([nome, de, para]) => { const l = acha(nome); if (l.length !== 1) return puladas.push(nome + ": esperava 1 vínculo, achei " + l.length); const v = l[0];
    if ((v.linkId || "") === para) return; if ((v.linkId || "") !== de || v.maquininhaId || !temMeio(para)) return puladas.push(nome + ": o vínculo mudou");
    v.linkId = para; registra(nome + ": link " + (de || "vazio") + " → " + para); });
  // 5. Sorelly: Getnet
  if (!acha("Sorelly").length) { if (temMeio("MGETNET")) { vs.push({ id: "V" + (++seq), representante: "Sorelly", maquininhaId: "MGETNET", linkId: "", confirmacao: "", informacoes: "nao_informado", semDados: false }); registra("Sorelly: vínculo novo com a Getnet"); } else puladas.push("Sorelly: Getnet não está ativa no cadastro"); }
  // 6. IDs repetidos: o segundo de cada ID recebe um novo
  { const visto = {}; vs.forEach((v) => { if (visto[v.id]) { const de = v.id; v.id = "V" + (++seq); registra(v.representante + ": ID repetido " + de + " → " + v.id); } visto[v.id] = 1; }); }
  // 1. código oficial e ID da pessoa
  OFICIAL.forEach(([nome, ini]) => { const l = acha(nome); if (l.length !== 1) return puladas.push(nome + ": esperava 1 vínculo, achei " + l.length); const c = contaDe(ini); if (!c) { if (ini) puladas.push(nome + ": conta de representante não encontrada (sem código)"); return; }
    if (l[0].repCod === c.rep_cod && l[0].pessoaId === c.pessoa_id) return; l[0].repCod = c.rep_cod; l[0].pessoaId = c.pessoa_id; registra(nome + ": código oficial " + c.rep_cod); });
  return Object.assign({}, novo, { vinculos: vs, vinculosAntigos: antigos, seq, log: log.slice(-500) });
});
console.log("\nFEITAS (" + feitas.length + "):"); feitas.forEach((x) => console.log("  " + x));
console.log("PULADAS (" + puladas.length + "):"); puladas.forEach((x) => console.log("  " + x));

// validação depois da gravação: as 25 da lista + Jessica Tobias, pelo código oficial
const dep = (await consulta("select conteudo->'meios' as meios, conteudo->'vinculos' as vinculos, versao from sorelly.estado_modulo where modulo = 'lp'")).rows[0];
console.log("\nVALIDAÇÃO (lp versão " + dep.versao + (REAL ? "" : ", ensaio: o banco voltou ao que era") + ")");
const lpD = REAL ? { meios: dep.meios, vinculos: dep.vinculos } : null;
if (lpD) { let ok = 0, ruim = 0;
  OFICIAL.forEach(([nome, ini, maq, link]) => { const c = contaDe(ini), k = cadastroDaRep(lpD, nome, c ? [c.rep_cod] : []), mq = k.maquininhas.map((m) => m.id).join("+"), lk = k.link ? k.link.id : "";
    const certo = maq === null ? true : mq === (maq || "") && (link === undefined || lk === link); if (certo) ok++; else ruim++;
    console.log("  " + (certo ? "OK   " : "FALHA") + " " + nome + " | cód " + (c ? c.rep_cod : "-") + " | máquina " + (mq || "-") + " | link " + (lk || "-")); });
  console.log(ok + " certos, " + ruim + " falhas"); if (ruim) process.exitCode = 1; }
process.exit(process.exitCode || 0);

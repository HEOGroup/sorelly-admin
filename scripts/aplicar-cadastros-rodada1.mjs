// RODADA 1 DOS CADASTROS (Marcus, 11/12/2026): ajustes de cadastro autorizados, aplicados SÓ NO AMBIENTE DE EDIÇÃO (3110).
// O que faz: lê o oficial (só leitura), põe por cima o que a 3110 já tem guardado, roda as MESMAS operações das telas (cpReduz, ffReduz, prReduz, pfReduz)
// e guarda a diferença no arquivo local da simulação (src/server/cadastro-3110.js). Nada é gravado no banco, na DevMaster nem no Git.
// Não mexe em pagamento, saldo, baixa, comprovante, conciliação, comissão nem em pagamento "sem vínculo".
// Repetir: roda de novo e não muda nada (a diferença contra o oficial sai igual).
// Chave Pix nunca fica no código: a da Didi vem de C:/Sorelly/lote-comprovantes/entrada/cadastros-rodada1.json = {"didi":{"chave":"...","tipo":"CPF"}} (fora do Git).
// Ensaio (só mostra): node --import ./scripts/lib/alias-src.mjs --env-file-if-exists=.env.local scripts/aplicar-cadastros-rodada1.mjs
// Guardar na 3110 :   o mesmo comando, com --gravar-3110 no fim
import fs from "node:fs";
process.env.SIMULACAO_ACERTOS = "1";   // este roteiro nunca grava no banco
if (process.argv.includes("--aplicar")) { console.error("RECUSADO: esta rodada não tem gravação no oficial. A aplicação no banco real é outra etapa, com ordem do Marcus."); process.exit(2); }
const GRAVAR = process.argv.includes("--gravar-3110"), POR = "rodada1-cadastros-11-12-2026", EM = Date.parse("2026-12-11T12:00:00-03:00");
const { consulta, pool } = await import("../src/server/db.js");
const cad = await import("../src/server/cadastro-3110.js");
const { cpReduz } = await import("../src/apps/montagem/domain/controle-pagamentos.js");
const { ffReduz } = await import("../src/apps/montagem/domain/financeiro-familiar.js");
const { prReduz } = await import("../src/apps/montagem/domain/producao.js");
const { pfReduz } = await import("../src/apps/montagem/domain/pf.js");

const mk = (v) => { const t = String(v == null ? "" : v); return !t ? "(vazio)" : "…" + t.replace(/[^a-z0-9]/gi, "").slice(-3) + " (" + t.length + ")"; };
const so = (v) => String(v || "").replace(/[^a-z0-9]/gi, "").toLowerCase();
const linhas = [], diz = (ok, t) => linhas.push((ok === true ? "feito   " : ok === false ? "PULADO  " : "igual   ") + t);

// ── leitura única do oficial
const r = await consulta("select modulo, conteudo, versao from sorelly.estado_modulo where modulo = any($1::text[])", [["cp", "ff", "pr", "pf", "rh", "sc"]]);
const of = {}, ver = {}; r.rows.forEach((x) => { of[x.modulo] = x.conteudo || {}; ver[x.modulo] = x.versao; });
const dados = cad.lerCadastro();
const s = { saldosContas: (of.sc || {}).saldosContas || of.sc || {}, rh: of.rh || {} };
["cp", "ff", "pr", "pf"].forEach((m) => { s[m] = cad.comCadastro(m, of[m] || {}, true, dados); });
const antes = JSON.stringify({ cp: [s.cp.destinos, s.cp.chaves, s.cp.func], ff: [s.ff.contasBanc, s.ff.prest], pr: s.pr.pessoasCasa || [], pf: s.pf.fornecedores });

const roda = (mod, reduz, acao, rotulo) => {
  const x = reduz(s, Object.assign({ por: POR }, acao)), novo = x && x.patch && x.patch[mod];
  if (!novo) { if (x && x.msg) diz(false, (rotulo || acao.op) + " · " + x.msg); else diz(null, rotulo || acao.op); return false; }
  s[mod] = novo; return true;
};
const destino = (id) => (s.cp.destinos || []).find((d) => d.id === id);
const setDestino = (id, patch, rotulo) => {
  const d = destino(id); if (!d) return diz(false, rotulo + " · destino " + id + " não existe");
  const falta = Object.keys(patch).filter((k) => (d[k] === undefined ? "" : d[k]) !== patch[k]); if (!falta.length) return diz(null, rotulo);
  const p = {}; falta.forEach((k) => { p[k] = patch[k]; });
  if (roda("cp", cpReduz, { op: "destino_set", id, patch: p })) diz(true, rotulo + " · " + falta.join(", "));
};
const func = (nome) => { const n = so(nome), k = Object.keys(s.cp.func || {}).filter((x) => so(x) === n)[0]; return k ? { nome: k, ficha: s.cp.func[k] } : null; };
const { funcionarios } = await import("../src/apps/montagem/domain/pessoas.js");
const idRh = (nome) => String(nome || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim().replace(/ /g, "-");   // o mesmo id que o RH dá a quem está no quadro (domain/rh.js)
const rhIds = new Set([...funcionarios().map((f) => idRh(f.nome)), ...Object.keys((s.rh.colab) || {}), ...Object.keys((s.rh.fichas) || {}), ...((s.rh.novos) || []).map((x) => x.id)]);

// ── 1. Funcionárias e funcionário confirmados: a ficha de chave (Chaves Pix › Funcionários) e o destino ganham o id do RH. Chave, nome e numerário não mudam.
const RH = [   // [id no RH, nome da ficha de chave, destino no Direcionar, prestador em Negociações, nomes usados na Produção em casa]
  ["michele-brito-lima-cassemiro", "Michele Brito Lima Cassemiro", "dmwux235csk4", 29, ["Michele", "Michele Brito", "Michele Cassemiro"]],
  ["amanda-de-miranda-goncalves", "Amanda de Miranda Gonçalves", "dmwux20ps63t", 14, ["Amanda de Miranda", "Amanda Gonçalves"]],
  ["amanda-de-oliveira-silva", "Amanda de Oliveira Silva", "dmx5ab6vdkk4", 46, ["Amanda de Oliveira"]],
  ["maria-claudia-stresser-de-faria", "Maria Claudia Stresser de Faria", "dmx4divkkpdu", 35, ["Maria Claudia"]],
  ["agatha-kristye-lencioni-mota", "Agatha Kristye Lencioni Mota", "dmx4dive6d1v", 37, ["Agatha"]],
  ["deysiane-portugues-da-silva", "Deysiane Portugues da Silva", "dmx4divgtaqt", 32, ["Deysiane"]],
  ["graziella-de-antoni-dos-anjos", "Graziella de Antoni dos Anjos", "dmx4divi0n0c", 33, ["Graziella"]],
  ["rayssa-alessandra-ingatain", "Rayssa Alessandra Ingatain", "dmx4divltd6h", 36, ["Rayssa"]],
  ["leci-nunes-da-rosa", "Leci Nunes da Rosa", "dmwuolsa1ukh", 27, ["Leci Rosa"]],
  ["nicole-de-oliveira-ferreira", "Nicole de Oliveira Ferreira", "dmxdi3hjtk76", 49, ["Nicole de Oliveira Ferreira"]],
  ["joao-guilherme-de-oliveira", "Joao Guilherme de Oliveira", "dmxdi3hjuc35", 52, null],   // não está na Produção em casa
  ["n-mw97g36pq5", "Sandra Mara Krefta", "d-sandra-krefta", 51, ["Sandra Mara Krefta"]],
];
RH.forEach(([colabId, nome, destinoId, fornId, nomesCasa]) => {
  if (!rhIds.has(colabId)) return diz(false, "RH · " + nome + " · id " + colabId + " não existe no RH");
  const f = func(nome), alvo = f ? f.nome : nome;
  if (f && f.ficha.colabId === colabId) diz(null, "ficha de chave · " + alvo);
  else if (f && f.ficha.colabId) diz(false, "ficha de chave · " + alvo + " já tem outro id (" + f.ficha.colabId + ")");
  else if (roda("cp", cpReduz, { op: "func_set", nome: alvo, colabId, patch: {} })) diz(true, "ficha de chave · " + alvo + " ganhou o id do RH" + (f ? " · chave " + mk(f.ficha.chave) + " mantida" : " · ficha nova, CHAVE PIX PENDENTE"));
  if (!destino(destinoId) && destinoId === "d-sandra-krefta") {   // Sandra: cadastro preparado, sem chave e sem numerário (duas pendências diferentes)
    if (roda("cp", cpReduz, { op: "destino_add", id: destinoId, nome, tipo: "PRESTADOR", ligacao: { colabId, casaId: "pc-" + colabId } })) diz(true, "destino · " + nome + " criado sem chave e sem numerário (pendências)");
  }
  setDestino(destinoId, Object.assign({ colabId, fornId }, nomesCasa ? { casaId: "pc-" + colabId } : {}), "destino · " + nome);
  if (nomesCasa) { if (roda("pr", prReduz, { op: "casa_pessoa_set", id: "pc-" + colabId, nome, tipo: "rh", colabId, destinoId, fornId, nomes: nomesCasa }, "produção em casa · " + nome)) diz(true, "produção em casa · " + nome + " = funcionária (" + nomesCasa.join(" / ") + ")"); }
});

// ── 2. Produtoras externas (sem ficha no RH): Didi e Dávila
let entrada = {}; try { entrada = JSON.parse(fs.readFileSync(process.env.CADASTROS_RODADA1_ENTRADA || "C:/Sorelly/lote-comprovantes/entrada/cadastros-rodada1.json", "utf8")); } catch { entrada = {}; }
const didi = entrada.didi && String(entrada.didi.chave || "").trim();
if (!didi) diz(false, "Didi · chave não informada no arquivo de entrada: fica CHAVE PIX PENDENTE");
else {
  const fd = (s.cp.chaves || {})["prest|Didi"];
  if (fd && so(fd.chave) === so(didi)) diz(null, "ficha de chave · Didi");
  else if (roda("cp", cpReduz, { op: "chave_set", id: "prest|Didi", base: { grupo: "prest", nome: "Didi", banco: (fd && fd.banco) || "", servico: "Produção de peças (externa)" }, patch: { chave: didi, chaveTipo: entrada.didi.tipo || "CPF", chaveEm: EM, chavePor: POR } })) diz(true, "ficha de chave · Didi · " + (entrada.didi.tipo || "CPF") + " " + mk(didi) + " em Chaves Pix › Prestadores de serviço");
}
setDestino("dmx4divjah1m", Object.assign({ casaId: "pc-didi", fornId: 38 }, (s.cp.chaves || {})["prest|Didi"] ? { chaveRef: "prest|Didi" } : {}), "destino · Ligia (Didi) aponta a ficha da Didi");
if (roda("pr", prReduz, { op: "casa_pessoa_set", id: "pc-didi", nome: "Didi", tipo: "externo", destinoId: "dmx4divjah1m", fornId: 38, chaveRef: (s.cp.chaves || {})["prest|Didi"] ? "prest|Didi" : "", nomes: ["Ligia (Didi)", "Ligia", "Lígia"] }, "produção em casa · Didi")) diz(true, "produção em casa · Didi = produtora externa (Ligia (Didi) / Ligia / Lígia)");
setDestino("dmwjobbc1k3g", { casaId: "pc-davila", fornId: 26 }, "destino · Dávila");
if (roda("pr", prReduz, { op: "casa_pessoa_set", id: "pc-davila", nome: "Dávila", tipo: "externo", destinoId: "dmwjobbc1k3g", fornId: 26, chaveRef: (destino("dmwjobbc1k3g") || {}).chaveRef || "", nomes: ["Davila Aline", "Dávila Aline"] }, "produção em casa · Dávila")) diz(true, "produção em casa · Dávila = produtora externa (Davila Aline)");

// ── 3. Sandra: a chave que está no cadastro dela em Negociações é IGUAL à da ficha de outra pessoa (Nicole). Chave copiada não vale: sai do cadastro da Sandra (fica pendente).
{ const fs51 = (s.pf.fornecedores || []).find((f) => String(f.id) === "51"), fn = func("Nicole de Oliveira Ferreira");
  if (!fs51) diz(false, "Sandra · prestador 51 não existe em Negociações");
  else if (!fs51.chavePix) diz(null, "Sandra · sem chave em Negociações (chave Pix pendente)");
  else if (fn && so(fn.ficha.chave) === so(fs51.chavePix)) { if (roda("pf", pfReduz, { op: "forn_set", id: fs51.id, patch: { chavePix: "" } }, "Sandra · chave copiada")) diz(true, "Sandra · chave " + mk(fs51.chavePix) + " (igual à da ficha da Nicole) saiu do cadastro dela: CHAVE PIX PENDENTE"); }
  else diz(false, "Sandra · a chave de Negociações " + mk(fs51.chavePix) + " não é a cópia esperada: não mexi");
}

// ── 4. Destinos repetidos: fica um por pessoa; o outro é desativado e aponta o principal (o id antigo continua valendo no histórico)
for (const [nome, a, b] of [["Nicole de Oliveira Ferreira", "dmxdi3hjtk76", "dmxdi8dxds3r"], ["João Guilherme de Oliveira", "dmxdi3hjuc35", "dmxdi8dxdd8p"]]) {
  const conta = async (id) => (await consulta("select coalesce(sum((length(conteudo::text) - length(replace(conteudo::text, $1, ''))) / length($1)), 0)::int as n from sorelly.estado_modulo where conteudo::text like '%' || $1 || '%'", [id])).rows[0].n;
  const na = await conta(a), nb = await conta(b), da = destino(a), db = destino(b);
  if (!da || !db) { diz(false, "repetido · " + nome + " · um dos dois destinos não existe"); continue; }
  if (nb > 1 && na <= 1) { diz(false, "repetido · " + nome + " · o destino " + b + " tem " + (nb - 1) + " uso(s) e o " + a + " nenhum: não desativei (decidir qual fica)"); continue; }
  setDestino(b, { ativo: false, duplicadoDe: a }, "repetido · " + nome + " · mantido " + a + " (" + (na - 1) + " uso(s) fora do cadastro) · desativado " + b + " (" + (nb - 1) + " uso(s))");
}

// ── 5. H&O: o destino da conta Sicredi H&O usa o numerário PSH e aponta a conta bancária existente. Só este destino.
{ const d = destino("dmvpp5d3ricq"), conta = ((s.saldosContas.contas) || []).find((c) => c.id === "sicredi_ho_app" && c.bloco === "HO");
  if (!d) diz(false, "H&O · destino não existe");
  else if (!conta) diz(false, "H&O · conta Sicredi H&O (sicredi_ho_app) não existe nas contas bancárias");
  else if (d.numerario !== "PHO" && d.numerario !== "PSH") diz(false, "H&O · numerário atual é '" + (d.numerario || "") + "', não PHO: não mexi");
  else setDestino("dmvpp5d3ricq", { numerario: "PSH", numerarioNome: "Pix Sicredi H&O", contaId: "sicredi_ho_app" }, "H&O · PHO → PSH, ligado à conta " + conta.nome);
}

// ── 6. Representantes confirmadas com destino antigo "prestador": numerário único RP. Só completa campo vazio.
[["Mayara", "dmx4wfn4kqaz"], ["Nagela Hess", "dmx4wfn4kaai"]].forEach(([nome, id]) => {
  const d = destino(id); if (!d) return diz(false, "RP · " + nome + " · destino não existe");
  if (d.numerario && d.numerario !== "RP") return diz(false, "RP · " + nome + " · já tem o numerário '" + d.numerario + "': não mexi");
  setDestino(id, { numerario: "RP", numerarioNome: "Pix Representantes" }, "RP · " + nome);
});

// ── 7. Telma: o destino "Fotografia Confraternização" e a prestadora "Fotógrafa" são a mesma. Só a ligação; chave, conta e pagamentos antigos não mudam.
setDestino("dmx648r2r8ik", { fornId: 47 }, "Telma · destino ligado à prestadora de Negociações");

// ── 8. Contas pessoais confirmadas da Anamaria: cada conta aponta a SUA ficha de chave (as três fichas já existem em Chaves Pix › Sócios)
const conta = (id) => (s.ff.contasBanc || []).find((c) => c.id === id);
const setConta = (id, patch, rotulo) => {
  const c = conta(id); if (!c) return diz(false, rotulo + " · conta " + id + " não existe");
  const falta = Object.keys(patch).filter((k) => (c[k] === undefined ? "" : c[k]) !== patch[k]); if (!falta.length) return diz(null, rotulo);
  const p = {}; falta.forEach((k) => { p[k] = patch[k]; });
  if (roda("ff", ffReduz, { op: "cb_set", id, patch: p })) diz(true, rotulo + " · " + falta.join(", "));
};
[["cmsno42i8000002l7frx3i351", "pes|Anamaria|Santander", { numerario: "PXA", numerarioNome: "Pix - Santander - Anamaria" }, "Santander"],
 ["cb4", "pes|Anamaria|Caixa", { numerario: "PAC", numerarioNome: "Pix - Caixa Econômica - Anamaria" }, "Caixa"],
 ["cmublm3gu000002l3hrp8oyzk", "pes|Anamaria|Itaú", { numerarioPendente: true }, "Itaú Personnalité"]].forEach(([id, ref, extra, banco]) => {
  const f = (s.cp.chaves || {})[ref];
  if (!f || !f.chave) return diz(false, "Anamaria · " + banco + " · a ficha " + ref + " não tem chave: não liguei");
  setConta(id, Object.assign({ chaveRef: ref, contaPessoal: true }, extra), "Anamaria · " + banco + " → chave " + (f.chaveTipo || "") + " " + mk(f.chave));
});
setConta("cmt7vvr6a001g02i6rx9iiaix", { chaveRef: "pes|Anamaria|Santander", aliasDe: "cmsno42i8000002l7frx3i351" }, "Anamaria · 'Pix rev. Anamaria' é outro nome da conta Santander (mesma chave; o registro continua)");
setConta("cmt80ap3b000002lc5q8a09e0", { contaPessoal: false }, "Anamaria · 'Conta Anamaria - Sicredi' fora das contas pessoais (registro mantido)");
setConta("cmsz5cwxs000002jsugbrit16", { contaPessoal: false }, "Anamaria · 'Conta Sicredi 34' é conta de empresa, fora das contas pessoais (registro mantido)");

// ── 9. Itaú Black M2: conta comum, NÃO recebe Pix. Sai só a chave que era do Itaú Marco PJ; a conta, os dados e o histórico ficam. A chave do Marco PJ (px) não é tocada.
["cbmx3pl0ffdri", "cbmx3pwvluiyh"].forEach((id) => {
  const c = conta(id); if (!c) return diz(false, "M2 · conta " + id + " não existe");
  if (!/m2/i.test(c.nome)) return diz(false, "M2 · a conta " + id + " não se chama M2 ('" + c.nome + "'): não mexi");
  setConta(id, { chavePix: "", chavePixTipo: "", semPix: true }, "M2 · " + c.nome + (c.ativo === false ? " (inativa)" : "") + " · não recebe Pix" + (c.chavePix ? " · saiu a chave " + mk(c.chavePix) : ""));
});

// ── guarda a diferença contra o oficial
const depois = JSON.stringify({ cp: [s.cp.destinos, s.cp.chaves, s.cp.func], ff: [s.ff.contasBanc, s.ff.prest], pr: s.pr.pessoasCasa || [], pf: s.pf.fornecedores });
let n = 0;
n += cad.registrarCadastro("cp", { destinos: s.cp.destinos, chaves: s.cp.chaves, func: s.cp.func }, of.cp, POR, dados);
n += cad.registrarCadastro("ff", { contasBanc: s.ff.contasBanc, prest: s.ff.prest }, of.ff, POR, dados);
n += cad.registrarCadastro("pr", { pessoasCasa: s.pr.pessoasCasa || [] }, of.pr, POR, dados);
n += cad.registrarCadastro("pf", { fornecedores: s.pf.fornecedores }, of.pf, POR, dados);
console.log((GRAVAR ? "GUARDAR NA 3110" : "ENSAIO (nada guardado)") + " · oficial lido: cp v" + ver.cp + " · ff v" + ver.ff + " · pr v" + ver.pr + " · pf v" + ver.pf);
linhas.forEach((l) => console.log(l));
const tot = (m) => Object.values((dados.colecoes || {})[m] || {}).reduce((t, c) => t + Object.keys(c).length, 0);
console.log("estado mudou nesta rodada: " + (antes !== depois) + " · itens novos ou alterados no arquivo: " + n + " · no arquivo agora: cp " + tot("cp") + " · ff " + tot("ff") + " · pr " + tot("pr") + " · pf " + tot("pf"));
if (GRAVAR && n) { cad.gravarCadastro(dados); console.log("arquivo guardado. Recarregue a tela da 3110 para ver."); }
else if (GRAVAR) console.log("nada a guardar: o arquivo já tinha tudo.");
await pool().end();

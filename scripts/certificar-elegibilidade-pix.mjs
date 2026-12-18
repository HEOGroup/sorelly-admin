// CERTIFICAÇÃO DA RODADA 9 (18/12/2026): o que o Direcionar oferece para um Pix NOVO, com a regra central (domain/elegibilidade-pix.js). SÓ LEITURA no banco.
// Uso: node --env-file=.env.local --import ./scripts/lib/alias-src.mjs scripts/certificar-elegibilidade-pix.mjs [--3110] [--detalhe]
//   --3110 = com os ajustes locais de cadastro da 3110 por cima (o que a tela da 3110 mostra). Sem a opção = o cadastro oficial puro. Chaves só pelo final.
const na3110 = process.argv.includes("--3110"), detalhe = process.argv.includes("--detalhe");
if (na3110) process.env.SIMULACAO_ACERTOS = "1"; else delete process.env.SIMULACAO_ACERTOS;
const { consulta } = await import("../src/server/db.js");
const { comCadastro } = await import("../src/server/cadastro-3110.js");
const E = await import("../src/apps/montagem/domain/elegibilidade-pix.js");
const { dadosDaConta } = await import("../src/apps/montagem/lib/chave-da-parte.js");
const { mensagemPagamento } = await import("../src/apps/montagem/lib/pagamento-publico.js");
const { chavesDoDestino } = await import("../src/apps/montagem/lib/chave-do-destino.js");
const r = await consulta("select modulo, conteudo from sorelly.estado_modulo where modulo in ('cp','ff','sc','px','pr','pf','rh','numerarios_dm')", []), m = {};
r.rows.forEach((x) => { m[x.modulo] = ["cp", "ff", "pr", "pf", "rh"].includes(x.modulo) ? comCadastro(x.modulo, x.conteudo || {}, true) : x.conteudo || {}; });
const s = { cp: m.cp, ff: m.ff, pf: m.pf, pr: m.pr, rh: m.rh, px: m.px.px || m.px, saldosContas: m.sc.saldosContas || m.sc }, nums = E.mapaNumerarios(m.numerarios_dm);
E.definirNumerariosPix(nums);
const fim = (v) => (v ? "…" + String(v).replace(/[^a-z0-9]/gi, "").slice(-4) : "sem chave");
console.log("Cadastro: " + (na3110 ? "oficial + ajustes locais da 3110" : "oficial puro") + " · numerários lidos: " + (nums ? Object.keys(nums).length : 0));
const ds = s.cp.destinos.filter((d) => d.ativo), cn = ds.filter((d) => d.tipo === "CNPJ"), fam = ds.filter((d) => d.tipo === "FAMILIA");
// ANTES (regra antiga): conta de empresa não bloqueada, não caixa, não rotativo; conta da família ativa sem "não recebe Pix"; todo destino ativo
const antesEmp = cn.flatMap((d) => s.saldosContas.contas.filter((c) => c.bloco === d.cnpjId && c.tipo !== "CAIXA" && !c.bloqueada && !/rotativo/i.test(c.nome)));
const antesFam = fam.flatMap((d) => (s.ff.contasBanc || []).filter((c) => c.personaId === d.personaId && c.ativo !== false && !c.semPix));
const outros = ds.filter((d) => !["CNPJ", "FAMILIA"].includes(d.tipo));
console.log("\nANTES: " + (antesEmp.length + antesFam.length + outros.length) + " opções (empresa " + antesEmp.length + " · família " + antesFam.length + " · demais " + outros.length + ")");
// DEPOIS
const emp = cn.flatMap((d) => s.saldosContas.contas.filter((c) => c.bloco === d.cnpjId).map((c) => ({ c, e: E.contaEmpresaPix(s, c) })));
const empOk = emp.filter((x) => x.e.ok), empFora = emp.filter((x) => !x.e.ok && antesEmp.includes(x.c));
const pes = fam.flatMap((d) => E.contasPessoaisDoSocio(s, d).map((x) => ({ d, ...x })));
const prF = fam.flatMap((d) => (s.ff.contasBanc || []).filter((c) => c.personaId === d.personaId && c.prestadorId).map((cb) => ({ d, cb, e: E.contaFamiliaPix(s, d, cb) }))).filter((x) => x.e.ok || x.e.motivo === "Chave Pix pendente");
const famFora = fam.flatMap((d) => (s.ff.contasBanc || []).filter((c) => c.personaId === d.personaId && antesFam.includes(c)).map((cb) => ({ d, cb, e: E.contaFamiliaPix(s, d, cb) }))).filter((x) => !x.e.ok && x.e.motivo !== "Chave Pix pendente");
const dupFam = pes.filter((x) => x.iguais.length);
const prIds = new Set(prF.map((x) => x.cb.prestadorId));
const vivos = outros.filter((d) => !d.duplicadoDe), mesmoVinc = vivos.filter((d) => { const p = E.prestFamDoDestinoPix(s, d); return p && prIds.has(p.id); });
const soltos = vivos.filter((d) => !mesmoVinc.includes(d)), porCtx = {};
soltos.forEach((d) => { (porCtx[E.contextoDoDestino(s, d)] = porCtx[E.contextoDoDestino(s, d)] || []).push(d); });
const total = empOk.length + pes.length + prF.length + soltos.length;
console.log("DEPOIS: " + total + " opções (empresa " + empOk.length + " · sócios " + pes.length + " · prestadores da família " + prF.length + " · " + Object.entries(porCtx).map(([k, v]) => E.GRUPO_DO_CONTEXTO[k] + " " + v.length).join(" · ") + ")");
console.log("\n1) EMPRESA (" + empOk.length + ")\n   " + empOk.map((x) => E.nomeContaEmpresaPix(x.c) + " — " + x.c.numerario).join("\n   "));
console.log("   fora da seleção (" + empFora.length + "): " + empFora.map((x) => E.nomeContaEmpresaPix(x.c) + " [" + x.c.nome + "] " + x.e.motivo).join("; "));
console.log("\n2) SÓCIOS (" + pes.length + ")\n   " + pes.map((x) => x.nome + " — " + x.numerario + (x.iguais.length ? "   (uma opção no lugar de duas: " + x.cb.nome + " = " + x.iguais.join(", ") + ")" : "")).join("\n   "));
console.log("   fora da seleção (" + famFora.length + "): " + famFora.map((x) => x.cb.nome + ": " + x.e.motivo).join("; "));
console.log("\n3) PRESTADORES DA FAMÍLIA (" + prF.length + ")\n   " + prF.map((x) => E.nomeContaFamiliaPix(s, x.d, x.cb) + " — " + x.e.numerario + (x.e.ok ? "" : "   [chave pendente]")).join("\n   "));
console.log("   destino próprio que é o mesmo vínculo (não repete): " + (mesmoVinc.map((d) => d.nome).join("; ") || "nenhum"));
Object.entries(porCtx).forEach(([k, v], i) => console.log("\n" + (4 + i) + ") " + E.GRUPO_DO_CONTEXTO[k].toUpperCase() + " (" + v.length + ")\n   " + v.map((d) => { const n = E.numerarioDoContexto(s, d), e = E.destinoPix(s, d); return d.nome + " — " + (n.cod || "sem numerário") + (n.cod !== (d.numerario || "") ? " (cadastro: " + (d.numerario || "vazio") + ")" : "") + (e.ok ? "" : " [" + e.motivo + "]"); }).join("\n   ")));
// conferências pedidas
const erros = [], confere = (n, c) => { if (!c) erros.push(n); };
confere("garantida, rotativo ou caixa interno na seleção", !empOk.some((x) => /garantida|rotativ/i.test(x.c.nome) || x.c.tipo === "CAIXA"));
confere("M2 na seleção", !pes.some((x) => x.cb.semPix || /black m2/i.test(x.cb.nome)));
confere("H&O com PSH", empOk.some((x) => x.c.bloco === "HO" && x.c.numerario === "PSH"));
confere("Marco PJ e Marco PF separados", empOk.some((x) => E.nomeContaEmpresaPix(x.c) === "Itaú • Marco PJ") && pes.some((x) => x.nome === "Itaú • Marco PF"));
confere("opção repetida", new Set(empOk.map((x) => E.nomeContaEmpresaPix(x.c)).concat(pes.map((x) => x.nome), prF.map((x) => E.nomeContaFamiliaPix(s, x.d, x.cb)))).size === empOk.length + pes.length + prF.length);
confere("Produção Casa sem PPP", (porCtx.producao || []).every((d) => E.numerarioDoContexto(s, d).cod === "PPP"));
confere("representante sem RP", (porCtx.representante || []).every((d) => E.numerarioDoContexto(s, d).cod === "RP"));
confere("prestador da família fora do numerário do sócio", prF.every((x) => x.e.numerario === (x.cb.numerario || x.d.numerario)));
// chave da conta escolhida e mensagem da v0.21.596
const PADRAO = /^💳 \*PAGAMENTO VIA PIX\*\n\n💰 \*Valor:\* R\$ 1\.537,20\n(🏦 \*Banco:\* [^*\n]+\n)?👤 \*Beneficiário:\* [^*\n]+\n\n✅ Após pagar, \*envie o comprovante aqui\*\. 🙏\n\n🔑 \*Chave Pix( \((CNPJ|CPF|E-mail|Telefone|Aleatória)\))?:\*\n\n[^\n*]+$/u;
const TP = { CNPJ: "CNPJ", CPF: "CPF", EMAIL: "E-mail", TELEFONE: "Telefone", PHONE: "Telefone", ALEATORIA: "Aleatória", RANDOM: "Aleatória" };
let msgs = 0; const amostra = [];
const testa = (rot, ref, nome) => { const x = dadosDaConta(s, rot, ref); if (!x || !x.chave) { erros.push("sem chave na conta escolhida: " + nome); return; } const msg = mensagemPagamento({ valor: 1537.2, banco: x.banco, tipo: (x.tipo || "").replace("RANDOM", "ALEATORIA").replace("PHONE", "TELEFONE"), chave: x.chave, beneficiario: x.empresa }); if (!PADRAO.test(msg)) erros.push("mensagem fora do padrão: " + nome); msgs++; if (/rebel/i.test(nome)) amostra.push(nome + " → banco " + x.banco + " · " + (TP[x.tipo] || x.tipo) + " " + fim(x.chave) + " · beneficiário " + x.empresa + " · numerário " + x.numerario); };
empOk.forEach((x) => { const d = cn.find((z) => z.cnpjId === x.c.bloco); testa(d.nome + " · " + x.c.nome, { destinoId: d.id, contaId: x.c.id, contaOrigem: "sc" }, E.nomeContaEmpresaPix(x.c)); });
pes.concat(prF.filter((x) => x.e.ok)).forEach((x) => testa(x.d.nome + " · " + x.cb.nome, { destinoId: x.d.id, contaId: x.cb.id, contaOrigem: "ff.cb" }, E.nomeContaFamiliaPix(s, x.d, x.cb)));
soltos.filter((d) => chavesDoDestino(s, d)[0]).forEach((d) => testa("Sorelly · " + d.nome, { destinoId: d.id }, d.nome));
console.log("\nMENSAGEM (v0.21.596): " + msgs + " opções com chave montaram a mensagem no padrão" + (amostra.length ? "\n   " + amostra.join("\n   ") : ""));
console.log("\nCONFERÊNCIAS: " + (erros.length ? erros.length + " problema(s): " + erros.join("; ") : "todas certas"));
if (detalhe) console.log("\nsem chave (aparecem com aviso quando têm dívida): " + soltos.filter((d) => !chavesDoDestino(s, d)[0]).map((d) => d.nome).join("; "));
process.exit(erros.length ? 1 : 0);

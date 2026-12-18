// CERTIFICAÇÃO (17/12/2026, Marcus): 1) cada cadastro ativo da Central; 2) cada destino Pix que o Direcionar oferece, do cadastro até a mensagem que a representante copia.
// SÓ LEITURA no banco: nenhum pagamento, pedido nem cadastro é gravado; o direcionamento é simulado em memória com as MESMAS funções do sistema.
// A saída mostra chaves só pelo final. Uso: node --env-file=.env.local --import ./scripts/lib/alias-src.mjs scripts/certificar-cadastros-e-destinos.mjs [--detalhe] [--mensagens=Nome,Nome]
delete process.env.SIMULACAO_ACERTOS;
const A = "../src/apps/montagem/";
const { consulta, pool } = await import("../src/server/db.js");
const { contasPixDaLinha, estadoDosModulos } = await import("../src/server/rep-pix-conta.js");
const { semInterno } = await import("../src/server/rep-pag.js");
const { fontesDoEstado } = await import(A + "domain/cadastro-fontes.js");
const { montarCentral, filtrarFichas, chaveComparavel, docValido, normNome } = await import(A + "domain/cadastro-central.js");
const { indiceDoEstado, projetarFicha } = await import(A + "domain/cadastro-ficha.js");
const { identidadeDaConta } = await import(A + "lib/conta-identidade.js");
const { identidadeEInstrucao } = await import(A + "lib/chave-da-parte.js");
const { partesDasDivisoes, estadoPagRep } = await import(A + "domain/pagamento-rep.js");
const { mensagemPagamento, contaPublica, tipoPublico } = await import(A + "lib/pagamento-publico.js");
const { DESPESAS } = await import(A + "domain/cadastro-identidades.js");
const detalhe = process.argv.includes("--detalhe"), quero = (process.argv.find((a) => a.startsWith("--mensagens=")) || "=").split("=")[1].split(",").filter(Boolean);

const r = await consulta("select modulo, conteudo, versao from sorelly.estado_modulo where modulo in ('cp','ff','pf','pr','rh','px','sc','pag')", []), m = {}, ver = {};
r.rows.forEach((x) => { m[x.modulo] = x.conteudo || {}; ver[x.modulo] = x.versao; });
const s = { cp: m.cp, ff: m.ff, pf: m.pf, pr: m.pr, rh: m.rh, px: m.px.px || m.px, saldosContas: m.sc.saldosContas || m.sc }, est = estadoDosModulos(m);
const fim = (v) => (v ? "…" + String(v).replace(/[^a-z0-9]/gi, "").slice(-4) : "sem chave"), N = (v) => chaveComparavel(v);
console.log("Dados oficiais: " + ["cp", "ff", "pf", "rh", "px", "sc", "pag"].map((k) => k + " v" + ver[k]).join(" · "));

// ── 1. CADASTROS
const f0 = fontesDoEstado(s, { viewFam: true, verCpf: true, catalogo: null }), fichas = montarCentral(f0.registros, f0.ligacoes), ativas = filtrarFichas(fichas, { situacao: "ativo" }), ix = indiceDoEstado(s);
const pr = new Map(fichas.map((f) => [f, projetarFicha(f, ix)])), prob = new Map(), dep = new Map(), poe = (mp, f, t) => mp.set(f, (mp.get(f) || []).concat([t]));
const fichaDoRid = {}; fichas.forEach((f) => f.fontes.forEach((x) => { fichaDoRid[x.rid] = f; }));
const grupo = (chave) => { const g = {}; ativas.forEach((f) => chave(f).forEach((k) => { if (k) (g[k] = g[k] || new Set()).add(f); })); return Object.entries(g).filter((x) => x[1].size > 1); };
grupo((f) => [docValido(f.doc)]).forEach(([, fs]) => fs.forEach((f) => poe(prob, f, "mesmo CPF ou CNPJ em outra ficha ativa")));
grupo((f) => [normNome(f.nomeCompleto || f.nome)]).forEach(([, fs]) => fs.forEach((f) => poe(prob, f, "mesmo nome em outra ficha ativa")));
const chavesIguais = grupo((f) => pr.get(f).contas.filter((c) => c.k && c.situacao === "Ativa").map((c) => N(c.chave)));
const docDono = {}; fichas.forEach((f) => { const d = docValido(f.doc); if (d) docDono[d] = f; });
const compart = []; chavesIguais.forEach(([, fs]) => { const l = [...fs], ch = pr.get(l[0]).contas.find((c) => c.k && l.slice(1).every((f) => pr.get(f).contas.some((x) => x.k && N(x.chave) === N(c.chave)))); compart.push({ fs: l, fim: fim(ch && ch.chave) }); });
ativas.forEach((f) => {
  const p = pr.get(f), vs = p.vinculos.filter((v) => v.situacao !== "Inativo");
  if (!vs.length) poe(prob, f, "ficha ativa sem vínculo ativo");
  p.contas.filter((c) => c.k && c.situacao === "Ativa").forEach((c) => { const d = docValido(c.chave), dono = d && docDono[d]; if (dono && dono !== f && !(f.empresa && dono.empresa)) poe(prob, f, "chave " + fim(c.chave) + " é o documento de " + dono.nomeCompleto); });
  p.pendencias.forEach((x) => poe(dep, f, x.texto));
});
// vínculos guardados por código: cada um tem que existir
const quebrados = [], existe = { colab: (id) => !!(((s.rh.colab || {})[id]) || ((s.rh.fichas || {})[id]) || ((s.rh.novos || {})[id]) || (Array.isArray(s.rh.novos) && s.rh.novos.some((x) => x.id === id)) || fichas.some((f) => f.fontes.some((x) => x.rid === "rh.colab:" + id))) };
(s.cp.destinos || []).forEach((d) => {
  if (d.colabId && !existe.colab(d.colabId)) quebrados.push("destino " + d.nome + " → RH");
  if (d.chaveRef && !(s.cp.chaves || {})[d.chaveRef]) quebrados.push("destino " + d.nome + " → Chaves Pix");
  if (d.personaId && !(s.ff.personas || []).some((x) => x.id === d.personaId)) quebrados.push("destino " + d.nome + " → Família");
  if (d.contaId && !(s.saldosContas.contas || []).some((x) => x.id === d.contaId)) quebrados.push("destino " + d.nome + " → conta bancária");
});
Object.entries(s.cp.func || {}).forEach(([k, v]) => { if (v && v.colabId && !existe.colab(v.colabId)) quebrados.push("chave de " + k + " → RH"); });
(s.ff.contasBanc || []).filter((c) => c.ativo !== false).forEach((c) => { if (c.prestadorId && !(s.ff.prest || []).some((x) => x.id === c.prestadorId)) quebrados.push("conta " + c.nome + " → prestador"); if (c.chaveRef && !(s.cp.chaves || {})[c.chaveRef]) quebrados.push("conta " + c.nome + " → Chaves Pix"); });
const ativosDest = (s.cp.destinos || []).filter((d) => d.ativo !== false);
const semFicha = ativosDest.filter((d) => !fichaDoRid["cp.destinos:" + d.id] && !DESPESAS.includes("cp.destinos:" + d.id)), inativoDisp = ativosDest.filter((d) => { const f = fichaDoRid["cp.destinos:" + d.id]; return f && f.situacao === "Inativo"; });
const dup = {}; ativosDest.forEach((d) => { const k = normNome(d.nome) + "|" + d.tipo; (dup[k] = dup[k] || []).push(d); });
const semNum = ativosDest.filter((d) => !d.numerario && !d.numerarioNome && d.tipo !== "CNPJ");
console.log("\n1) CADASTROS\nfichas " + fichas.length + " · ativas " + ativas.length + " · certificadas sem ressalva " + ativas.filter((f) => !prob.has(f) && !dep.has(f)).length);
console.log("com pendência do Financeiro: " + dep.size); dep.forEach((t, f) => console.log("   " + f.nomeCompleto + ": " + t.join("; ")));
console.log("com inconsistência: " + prob.size); prob.forEach((t, f) => console.log("   " + f.nomeCompleto + ": " + t.join("; ")));
console.log("mesma chave em duas fichas ativas: " + compart.length); compart.forEach((x) => console.log("   " + x.fs.map((f) => f.nomeCompleto).join(" = ") + " · " + x.fim));
console.log("vínculos quebrados: " + (quebrados.join("; ") || "nenhum") + "\ndestinos ativos " + ativosDest.length + " · sem ficha na Central: " + (semFicha.map((d) => d.nome).join("; ") || "nenhum") + " · de ficha inativa: " + (inativoDisp.map((d) => d.nome).join("; ") || "nenhum"));
console.log("destinos ativos repetidos: " + (Object.values(dup).filter((l) => l.length > 1).map((l) => l[0].nome).join("; ") || "nenhum") + " · sem numerário: " + (semNum.map((d) => d.nome).join("; ") || "nenhum"));
const varios = ativas.filter((f) => new Set(pr.get(f).vinculos.filter((v) => v.situacao !== "Inativo").map((v) => v.categoria)).size > 1);
console.log("com mais de uma função ativa: " + varios.length); varios.filter((f) => detalhe || quero.some((q) => normNome(f.nomeCompleto).includes(normNome(q)))).forEach((f) => console.log("   " + f.nomeCompleto + ": " + pr.get(f).vinculos.filter((v) => v.situacao !== "Inativo").map((v) => v.categoria).join(" + ")));

// ── 2. DESTINOS: Central → Direcionar → pagamento gravado → API da representante → mensagem
const opcoes = [];
ativosDest.forEach((d) => {
  if (d.tipo === "CNPJ") (s.saldosContas.contas || []).filter((c) => c.bloco === d.cnpjId && c.tipo !== "CAIXA" && !c.bloqueada && !/rotativo/i.test(c.nome)).forEach((c) => opcoes.push({ d, conta: c.nome, rid: "sc.contas:" + c.id }));
  else if (d.tipo === "FAMILIA") (s.ff.contasBanc || []).filter((c) => c.personaId === d.personaId && c.ativo !== false && !c.semPix).forEach((c) => opcoes.push({ d, conta: c.nome, cb: c }));
  else opcoes.push({ d, conta: "" });
});
const proibidos = [...new Set([].concat((s.ff.contasBanc || []).map((c) => c.nome), (s.cp.destinos || []).map((d) => d.numerarioNome), (s.saldosContas.contas || []).map((c) => c.numerarioNome)).filter((x) => x && /^(conta|pix|cart)/i.test(x)).map(normNome))];
const PADRAO = /^💳 \*PAGAMENTO VIA PIX\*\n\n💰 \*Valor:\* R\$ 1\.537,20\n(🏦 \*Banco:\* [^*\n]+\n)?🔑 \*Chave Pix( \((CNPJ|CPF|E-mail|Telefone|Aleatória)\))?:\* [^\n]+\n👤 \*Beneficiário:\* [^*\n]+\n\n✅ Após pagar, \*envie o comprovante aqui\*\. 🙏$/u;
const bons = [], ruins = [], sem = [], tipos = [];
opcoes.forEach((o) => {
  const { d, conta } = o, nome = d.nome + (conta ? " · " + conta : ""), id = conta ? identidadeDaConta(s, d, conta) : null, div = { destinoId: d.id, conta, valor: 1537.2, via: "pix", ...(id || {}) };
  const partes = partesDasDivisoes([div], 1537.2, null, (x) => (s.cp.destinos.find((y) => y.id === x) || {}).nome, (desc, dv) => identidadeEInstrucao(s, desc, dv)), linha = { tipo: "pagamento", forma: "pix", pid: "pTESTE", valor: 1537.2, enviada: true, partes };
  const api = contasPixDaLinha(JSON.parse(JSON.stringify(linha)), est), c = api.contas[0] || {}, erros = [];
  if (!c.chave) { sem.push({ o, nome, f: fichaDoRid["cp.destinos:" + d.id] }); return; }
  const msg = mensagemPagamento({ ...c, beneficiario: c.empresa, valor: c.valor }), lida = (msg.match(/Chave Pix[^:]*:\* (.+)/) || [])[1];
  if (!PADRAO.test(msg)) erros.push("fora do formato");
  if (!partes[0].pix || N(lida) !== N(partes[0].pix.chave)) erros.push("chave da mensagem ≠ chave direcionada");
  // a chave tem que ser de quem a Central diz: a ficha do destino, da conta ou do prestador ligado à conta
  const donos = [fichaDoRid["cp.destinos:" + d.id], o.cb && fichaDoRid["ff.contasBanc:" + o.cb.id], o.cb && o.cb.prestadorId && fichaDoRid["ff.prest:" + o.cb.prestadorId]].filter(Boolean), chs = donos.flatMap((f) => f.chaves.map((k) => N(k.valor)));
  if (!chs.includes(N(lida))) erros.push("chave fora da ficha da Central (" + (donos.map((f) => f.nomeCompleto).join(", ") || "sem ficha") + ")");
  const cor = d.tipo === "CNPJ" ? (s.px.contas || []).find((k) => id && k.caixaId === id.contaId && k.chave) : null; if (cor && N(cor.chave) !== N(lida)) erros.push("chave ≠ Chaves Pix dos bancos");
  const t = normNome(msg), vaza = proibidos.filter((p) => t.includes(p)); if (vaza.length || /\bnumerario|negociacao|\bPF\b|\(prod|\bMarcus Conta/i.test(msg)) erros.push("nome interno: " + vaza.join(", "));
  const rep = semInterno({ origem: "rep", id: "LFR_Pk", linhas: [linha] }), txt = JSON.stringify(rep.linhas[0].partes.map(({ descricao, ...x }) => x)); if (/numerario/i.test(txt) || "pix" in rep.linhas[0].partes[0]) erros.push("a API ainda manda a instrução interna");
  const tela = estadoPagRep([{ ...rep, id: "LFR_Pk" }], "k", "pTESTE"), rot = tela ? tela.publica : contaPublica(rep.linhas[0].partes[0]); if (proibidos.some((p) => normNome(rot).includes(p)) && d.tipo !== "CNPJ") erros.push("nome interno na tela: " + rot);
  const prst = o.cb && o.cb.prestadorId && (s.ff.prest || []).find((x) => x.id === o.cb.prestadorId); if (prst && !normNome(prst.nome).startsWith(normNome(c.titulo).split(" ")[0]) && !normNome(c.titulo).startsWith(normNome(prst.nome).split(" ")[0])) erros.push("título " + c.titulo + " não é o prestador " + prst.nome);
  const regT = partes[0].pix ? String(partes[0].pix.tipo || "").replace("RANDOM", "ALEATORIA") : ""; if (regT && regT !== c.tipo) tipos.push(nome + ": " + regT + " → " + c.tipo + " " + fim(lida));
  if (c.tipo && tipoPublico(c.tipo, lida) !== c.tipo) erros.push("tipo da chave não bate com o formato");
  (erros.length ? ruins : bons).push({ nome, c, msg, erros, d, rot });
});
console.log("\n2) DESTINOS PIX\nopções no Direcionar " + opcoes.length + " · com chave " + (bons.length + ruins.length) + " · validadas de ponta a ponta " + bons.length + " · com erro " + ruins.length + " · sem chave (a representante vê o aviso; nenhuma chave sai) " + sem.length);
ruins.forEach((x) => console.log("   ERRO " + x.nome + " [" + fim(x.c.chave) + "]: " + x.erros.join("; ")));
console.log("tipo da chave corrigido pelo formato: " + (tipos.join("; ") || "nenhum"));
const bk = {}, dono2 = {}; bons.concat(ruins).forEach((x) => { const k = N(x.c.chave); (bk[k] = bk[k] || new Set()).add(x.c.banco || ""); (dono2[k] = dono2[k] || new Set()).add(x.c.titulo); });
console.log("mesma chave com bancos diferentes: " + (bons.filter((x) => [...bk[N(x.c.chave)]].filter(Boolean).length > 1).map((x) => x.nome + " (" + x.c.banco + ")").join("; ") || "nenhuma"));
console.log("mesma chave com nomes diferentes: " + (bons.filter((x) => dono2[N(x.c.chave)].size > 1).map((x) => x.nome + " → " + x.c.titulo + " " + fim(x.c.chave)).join("; ") || "nenhuma"));
console.log("sem banco na mensagem: " + (bons.filter((x) => !x.c.banco).map((x) => x.nome).join("; ") || "nenhum") + "\ncom chave e sem numerário: " + (bons.filter((x) => !x.c.numerario).map((x) => x.nome).join("; ") || "nenhum"));
console.log("beneficiário com nome incompleto: " + (bons.filter((x) => { const f = fichaDoRid["cp.destinos:" + x.d.id]; return x.d.tipo !== "CNPJ" && x.d.tipo !== "FAMILIA" && normNome(x.c.empresa).split(" ").length < 2 || (f && x.d.tipo !== "FAMILIA" && f.nomeCompleto && normNome(f.nomeCompleto).startsWith(normNome(x.c.empresa) + " ")); }).map((x) => x.c.empresa).join("; ") || "nenhum"));
console.log("sem chave: " + sem.map((x) => x.nome).join("; "));
if (detalhe) bons.forEach((x) => console.log("   ok " + x.nome + " → " + x.c.titulo + " | " + x.c.empresa + " | " + (x.c.banco || "sem banco") + " | " + (x.c.tipo || "tipo?") + " " + fim(x.c.chave) + " | tela: " + x.rot));

// ── 3. PIX JÁ DIRECIONADOS (só conferência: nada muda neles)
let tot = 0, ok3 = 0; const div3 = [], semCh = {};
Object.entries(m.pag).forEach(([k, v]) => { if (!k.startsWith("lf_LFR_P") || !v || v.origem !== "rep") return; (v.linhas || []).forEach((l) => { const c = contasPixDaLinha(l, est); (c.contas || []).forEach((x, i) => { const p = (l.partes || [])[i] || {}; tot++; if (!x.chave) { const z = x.rotulo + (p.ok ? "" : " (aberto)"); semCh[z] = (semCh[z] || 0) + 1; return; } ok3++;
  if (p.pix && N(p.pix.chave) !== N(x.chave)) div3.push(x.rotulo + " · guardada " + fim(p.pix.chave) + " → agora " + fim(x.chave) + (p.ok ? " · confirmado" : " · aberto")); }); }); });
console.log("\n3) PIX JÁ DIRECIONADOS ÀS REPRESENTANTES\npartes " + tot + " · com chave " + ok3 + " · sem chave " + (tot - ok3) + "\nconta trocada depois (agora sai a chave da conta atual): " + div3.length); div3.forEach((x) => console.log("   " + x));
if (detalhe) console.log("   sem chave: " + Object.entries(semCh).map((x) => x[1] + "x " + x[0]).join("; "));
const masc = (t) => t.replace(/(Chave Pix[^:]*:\* )(.+)/, (_, a, b) => a + (b.length > 4 ? b.slice(0, -4).replace(/[a-z0-9]/gi, "•") + b.slice(-4) : b));
quero.forEach((q) => bons.concat(ruins).filter((x) => normNome(x.nome).includes(normNome(q))).forEach((x) => console.log("\n── " + x.nome + "\n" + masc(x.msg))));
await pool().end();
process.exitCode = prob.size || quebrados.length || semFicha.length || inativoDisp.length || ruins.length ? 1 : 0;

// Beneficiários Pix · PERMISSÃO E GRAVAÇÃO NO SERVIDOR (20/12/2026). Prova, sem banco e sem servidor ligado, quem altera cp.benef e o que o servidor garante.
// Roda o código DE VERDADE do servidor (src/server/trava-beneficiarios.js, permissoes.js, estado-modulo.js › gravarComCliente, decisoes-3110.js) contra um banco simulado em memória.
// Nomes e documentos FICTÍCIOS. Não abre conexão, não grava no banco, não toca no arquivo real da simulação.
//   node --import ./scripts/lib/alias-src.mjs scripts/testar-beneficiarios-permissao-servidor.mjs
import fs from "node:fs"; import os from "node:os"; import path from "node:path";
globalThis.localStorage = { getItem() { return null; }, setItem() {}, removeItem() {} }; globalThis.window = { localStorage: globalThis.localStorage, addEventListener() {}, removeEventListener() {}, location: { search: "" } };
delete process.env.DATABASE_URL;   // garantia: este teste nunca abre conexão
const tmp = path.join(os.tmpdir(), "cp-benef-servidor-" + process.pid + ".json"), tmpDec = path.join(os.tmpdir(), "decisoes-servidor-" + process.pid + ".json"), tmpCad = path.join(os.tmpdir(), "cadastro-servidor-" + process.pid + ".json");
process.env.CP_BENEF_3110_ARQUIVO = tmp; process.env.DECISOES_3110_ARQUIVO = tmpDec; process.env.CADASTRO_3110_ARQUIVO = tmpCad; process.env.SIMULACAO_ACERTOS = "";
const limpar = () => [tmp, tmpDec, tmpCad].forEach((f) => { try { fs.unlinkSync(f); } catch {} }); limpar();

const T = await import("@/server/trava-beneficiarios");
const { podeModulo } = await import("@/server/permissoes");
const { gravarComCliente } = await import("@/server/estado-modulo");
const D = await import("@/server/decisoes-3110");
const C = await import("@/apps/montagem/domain/beneficiarios-pix-cadastro");
const { diff } = await import("@/apps/montagem/lib/estado-patch");

let ok = 0, falha = 0; const t = (n, c, x) => { if (c) ok++; else { falha++; console.log("FALHOU:", n, x === undefined ? "" : JSON.stringify(x)); } };
const copia = (v) => JSON.parse(JSON.stringify(v));

// ── 1. QUEM PODE (identidade que o servidor monta do login: perfil, setores, pessoaId, repCod)
const fin = (pessoaId, extra) => Object.assign({ id: "u" + pessoaId, nome: "Financeiro Teste " + pessoaId, perfil: "USER", setores: ["financeiro"], pessoaId }, extra);
const pode = [["Financeiro (uma pessoa)", fin(901)], ["Financeiro (outra pessoa)", fin(902)], ["Financeiro com outro setor junto", fin(903, { setores: ["agendamento", "financeiro"] })], ["Diretoria", { id: "u1", nome: "Direção Teste", perfil: "ADMIN", setores: [], pessoaId: 900 }],
  ["Conta só de leitura com alteração liberada no Financeiro", fin(30)]];
pode.forEach(([n, eu]) => { t(n + " altera beneficiários", T.podeBeneficiarios(eu) === true); t(n + " também abre o módulo cp", podeModulo(eu, "cp") === true); });
const naoPode = [["sem login", null], ["conta sem setor", { id: "u2", perfil: "USER", setores: [], pessoaId: 910 }],
  ...["rh", "cobranca", "socios", "linkpag", "agendamento", "cadastro", "kitsnovos", "montagem", "producao", "encomendas", "pecas", "marketing", "garantia"].map((s) => ["setor " + s, { id: "u-" + s, perfil: "USER", setores: [s], pessoaId: 911 }]),
  ["representante", { id: "r1", perfil: "USER", setores: [], repCod: "123", pessoaId: null }], ["representante com setor financeiro na conta", { id: "r2", perfil: "USER", setores: ["financeiro"], repCod: "123" }],
  ["representante com perfil de diretoria", { id: "r3", perfil: "ADMIN", setores: ["financeiro"], repCod: "123" }], ["conta só de leitura sem alteração liberada", fin(31)], ["setores em formato errado", { id: "u3", perfil: "USER", setores: "financeiro", pessoaId: 912 }]];
naoPode.forEach(([n, eu]) => t(n + " NÃO altera beneficiários", T.podeBeneficiarios(eu) === false));

// ── 2. O PEDIDO de quem não pode: a chave benef sai antes de gravar
let ped = { benef: { $o: { bf_1: { $set: { id: "bf_1" } } } } }, r = T.tirarBenefSemPermissao(naoPode[4][1], ped);
t("pedido só com beneficiários de outro setor: nada sobra (a rota responde 403)", r.tirou && r.vazio && !("benef" in ped));
ped = { benef: {}, destinos: [] }; r = T.tirarBenefSemPermissao({ id: "r1", repCod: "123" }, ped);
t("pedido misto: só os beneficiários são descartados", r.tirou && !r.vazio && !("benef" in ped) && "destinos" in ped);
ped = { benef: {} }; r = T.tirarBenefSemPermissao(fin(901), ped);
t("pedido do Financeiro passa inteiro", !r.tirou && !r.vazio && "benef" in ped);
ped = { destinos: [] }; r = T.tirarBenefSemPermissao(null, ped);
t("pedido sem beneficiários não é tocado", !r.tirou && !r.vazio);
const rota = fs.readFileSync("app/api/estado/[modulo]/route.js", "utf8");
t("a rota de estado usa a trava antes de gravar", /tirarBenefSemPermissao\(eu, pedidoCp\)/.test(rota) && /protegerBeneficiarios\(guardado, novo/.test(rota) && /ajustarCp/.test(rota.split("const ajustar2 =")[1].split("\n")[0]) && rota.indexOf("tirarBenefSemPermissao(eu") < rota.indexOf("gravarModulo(modulo, b.patches"));
t("quem grava no histórico é a conta autenticada", /por: nomeDeQuemGrava\(eu\)/.test(rota) && T.nomeDeQuemGrava({ nome: " Financeiro Teste ", id: "u9" }) === "Financeiro Teste" && T.nomeDeQuemGrava({ id: "u9" }) === "u9");

// ── 3. O QUE O SERVIDOR GARANTE (protegerBeneficiarios)
const DONO = { ficha: "pf.fornecedores:901", fornId: "901", destinoId: "d901", nome: "Fornecedor Aurora", apelidos: [] }, T0 = Date.UTC(2026, 10, 2, 15), T1 = T0 + 3600000;
const criado = C.gravarBeneficiario({}, { id: "bf_a", patch: { nome: "Carla Mendes Farias", doc: "529.982.247-25", banco: "Sicredi", dono: DONO, direcionar: true, principal: true }, por: "Nome Que A Tela Mandou", agora: T0 });
let guardado = { benef: {} }, novo = { benef: copia(criado.benef) };
let notas = T.protegerBeneficiarios(guardado, novo, { por: "Financeiro Teste 901", agora: T1 });
t("vínculo novo: autoria e data são as do servidor", novo.benef.bf_a.criadoPor === "Financeiro Teste 901" && novo.benef.bf_a.criadoEm === T1 && novo.benef.bf_a.hist.length === 1 && novo.benef.bf_a.hist[0].por === "Financeiro Teste 901" && novo.benef.bf_a.hist[0].ts === T1 && !notas.length, notas);
guardado = { benef: copia(novo.benef) };
const ed = C.acaoBeneficiario(guardado.benef, { id: "bf_a", acao: "desativar", por: "Outro Nome Falso", agora: T1 + 5 });
novo = { benef: copia(ed.benef) }; novo.benef.bf_a.hist = [{ ts: 1, por: "Histórico Forjado", campo: "criado", de: "", para: "x" }];
notas = T.protegerBeneficiarios(guardado, novo, { por: "Financeiro Teste 902", agora: T1 + 100 });
const h = novo.benef.bf_a.hist;
t("edição: o histórico guardado não é reescrito pela tela", h[0].por === "Financeiro Teste 901" && h[0].ts === T1 && !h.some((x) => x.por === "Histórico Forjado" || x.por === "Outro Nome Falso"), h);
t("edição: cada campo alterado entra com responsável, data, antes e depois", h.some((x) => x.campo === "direcionar" && x.de === "sim" && x.para === "não" && x.por === "Financeiro Teste 902" && x.ts === T1 + 100) && h.some((x) => x.campo === "principal" && x.de === "sim" && x.para === "não"));
t("edição: quem criou e quando não mudam", novo.benef.bf_a.criadoPor === "Financeiro Teste 901" && novo.benef.bf_a.criadoEm === T1);
t("desativar no servidor também preserva conferir", novo.benef.bf_a.direcionar === false && novo.benef.bf_a.conferir === true);
guardado = { benef: copia(novo.benef) }; novo = { benef: {} };
notas = T.protegerBeneficiarios(guardado, novo, { por: "Financeiro Teste 901", agora: T1 + 200 });
t("vínculo que sumiu do pedido é devolvido (nada é apagado)", !!novo.benef.bf_a && JSON.stringify(novo.benef.bf_a) === JSON.stringify(guardado.benef.bf_a) && /exclusão recusada/.test(notas.join()), notas);
novo = { benef: Object.assign(copia(guardado.benef), { bf_ruim: { id: "bf_ruim", nome: "", dono: DONO } }) };
notas = T.protegerBeneficiarios(guardado, novo, { por: "Financeiro Teste 901", agora: T1 + 300 });
t("vínculo novo inválido não entra", !novo.benef.bf_ruim && notas.length === 1, notas);
novo = { benef: copia(guardado.benef) }; novo.benef.bf_a.doc = "11111111111";
notas = T.protegerBeneficiarios(guardado, novo, { por: "Financeiro Teste 901", agora: T1 + 400 });
t("edição inválida volta ao guardado", novo.benef.bf_a.doc === "52998224725" && notas.length === 1, notas);
novo = { benef: copia(guardado.benef) }; novo.benef.bf_a.excluido = true;
T.protegerBeneficiarios(guardado, novo, { por: "Financeiro Teste 901", agora: T1 + 500 });
t("marcar como excluído: o Financeiro não consegue", !novo.benef.bf_a.excluido);
novo = { benef: copia(guardado.benef) }; novo.benef.bf_a.excluido = true;
T.protegerBeneficiarios(guardado, novo, { por: "Direção Teste", agora: T1 + 600, direcao: true });
t("marcar como excluído: só a Diretoria, e fica no histórico", novo.benef.bf_a.excluido === true && novo.benef.bf_a.hist.slice(-1)[0].campo === "excluido" && novo.benef.bf_a.hist.slice(-1)[0].por === "Direção Teste");
const dois = { bf_p1: { id: "bf_p1", nome: "Diego Prates Lima", banco: "Itaú", dono: DONO, direcionar: true, principal: true, conferir: true, hist: [] }, bf_p2: { id: "bf_p2", nome: "Elisa Rocha Tavares", banco: "Nubank", dono: DONO, direcionar: true, principal: false, conferir: true, hist: [] } };
guardado = { benef: copia(dois) }; novo = { benef: copia(dois) }; novo.benef.bf_p2.principal = true;
T.protegerBeneficiarios(guardado, novo, { por: "Financeiro Teste 901", agora: T1 + 700 });
t("duas principais no mesmo dono: vale a que virou principal agora", novo.benef.bf_p2.principal === true && novo.benef.bf_p1.principal === false && novo.benef.bf_p1.hist.slice(-1)[0].campo === "principal");

// ── 4. GRAVAÇÃO DE PONTA A PONTA (gravarComCliente) com banco simulado · produção e simulação (3110)
function banco(conteudo, simula) {
  const db = { conteudo: copia(conteudo), versao: 7, log: 0 }; let tx = null;
  const q = async (sql, params) => {
    const s = String(sql).trim().toLowerCase();
    if (s === "begin") { tx = { conteudo: copia(db.conteudo), versao: db.versao, log: db.log }; return { rows: [] }; }
    if (s === "commit") { if (!simula) Object.assign(db, tx); tx = null; return { rows: [] }; }   // na simulação o servidor troca o commit por rollback (src/server/db.js)
    if (s === "rollback") { tx = null; return { rows: [] }; }
    if (s.startsWith("insert into sorelly.estado_modulo_log")) { tx.log++; return { rows: [] }; }
    if (s.startsWith("insert into sorelly.estado_modulo ")) return { rows: [] };
    if (s.startsWith("select conteudo as parte")) return { rows: [{ parte: copia(tx.conteudo), versao: tx.versao }] };
    if (s.startsWith("select (select coalesce")) { const parte = {}; params[1].forEach((k) => { if (k in tx.conteudo) parte[k] = copia(tx.conteudo[k]); }); return { rows: [{ parte, versao: tx.versao }] }; }
    if (s.startsWith("update sorelly.estado_modulo set conteudo")) { Object.assign(tx.conteudo, JSON.parse(params[1])); tx.versao++; return { rows: [{ versao: tx.versao }] }; }
    throw new Error("consulta não prevista no banco simulado: " + s.slice(0, 60));
  };
  return { db, c: { query: q } };
}
const ajustarDe = (eu, saida) => (g, n) => { T.protegerBeneficiarios(g, n, { por: T.nomeDeQuemGrava(eu), agora: T1 + 1000, direcao: eu.perfil === "ADMIN" }); (saida.devolver = saida.devolver || {}).benef = n.benef; return n; };
const oficial = { destinos: [{ id: "d901", nome: "Fornecedor Aurora", tipo: "FORNECEDOR", ativo: true }], chaves: {}, benef: { bf_of: { id: "bf_of", nome: "Oficial Teste Um", banco: "Itaú", dono: DONO, direcionar: true, conferir: true, principal: true, validado: true, hist: [] } } };
const telaCria = (base, eu) => { const g = C.gravarBeneficiario(base, { id: "bf_novo", patch: { nome: "Fabio Nunes Brito", doc: "***.321.654-**", banco: "Sicredi", dono: DONO, direcionar: true }, por: eu.nome, agora: T1 + 900 }); return { benef: diff(base, g.benef) }; };

// 4a. produção: grava no banco, com o histórico do servidor
process.env.SIMULACAO_ACERTOS = "";
let B1 = banco(oficial, false), saida = {}, euF = fin(901);
let v = await gravarComCliente(B1.c, "cp", telaCria(oficial.benef, euF), "patch", euF.id, ajustarDe(euF, saida), saida);
t("produção: a gravação do Financeiro entra no banco", v === 8 && !!B1.db.conteudo.benef.bf_novo && B1.db.conteudo.benef.bf_novo.criadoPor === euF.nome && B1.db.conteudo.benef.bf_novo.doc === "321654" && B1.db.log === 1, B1.db.conteudo.benef);
t("produção: o vínculo que já existia e os destinos ficam iguais", JSON.stringify(B1.db.conteudo.benef.bf_of) === JSON.stringify(oficial.benef.bf_of) && JSON.stringify(B1.db.conteudo.destinos) === JSON.stringify(oficial.destinos));
t("produção: a tela recebe de volta o que ficou valendo", !!saida.devolver.benef.bf_novo && saida.devolver.benef.bf_novo.hist[0].por === euF.nome);
t("produção: nenhum arquivo local é criado", !fs.existsSync(tmp));

// 4b. simulação (3110): o banco volta atrás, o arquivo guarda, a leitura devolve
process.env.SIMULACAO_ACERTOS = "1";
let B2 = banco(oficial, true); saida = {};
v = await gravarComCliente(B2.c, "cp", telaCria(oficial.benef, euF), "patch", euF.id, ajustarDe(euF, saida), saida);
t("3110: o banco não muda (simulação)", !B2.db.conteudo.benef.bf_novo && B2.db.versao === 7 && B2.db.log === 0);
t("3110: o arquivo local guarda só o vínculo novo", fs.existsSync(tmp) && Object.keys(JSON.parse(fs.readFileSync(tmp, "utf8")).benef).join() === "bf_novo");
let tela = D.sobrepor("cp", copia(B2.db.conteudo));
t("3110: depois de atualizar a tela o beneficiário continua lá, junto do oficial", Object.keys(tela.benef).sort().join() === "bf_novo,bf_of" && tela.benef.bf_novo.criadoPor === euF.nome && tela.destinos.length === 1);
// segunda gravação na simulação, por cima do que a tela leu: trocar a principal
const troca = C.acaoBeneficiario(tela.benef, { id: "bf_novo", acao: "principal", por: euF.nome, agora: T1 + 2000 }); saida = {};
await gravarComCliente(B2.c, "cp", { benef: diff(tela.benef, troca.benef) }, "patch", euF.id, ajustarDe(euF, saida), saida);
tela = D.sobrepor("cp", copia(B2.db.conteudo));
t("3110: troca de principal persiste (o vínculo oficial alterado também fica no arquivo)", tela.benef.bf_novo.principal === true && tela.benef.bf_of.principal === false && tela.benef.bf_of.hist.length === 1 && B2.db.conteudo.benef.bf_of.principal === true, [tela.benef.bf_novo.principal, tela.benef.bf_of.principal]);
// gravação de outra chave do cp na simulação não cria nem apaga beneficiário
saida = {}; await gravarComCliente(B2.c, "cp", { chaves: { $o: { "forn|Teste": { $set: { nome: "Teste", chave: "teste@exemplo.test" } } } } }, "patch", euF.id, undefined, saida);
t("3110: gravar outra chave do cp não mexe no arquivo dos beneficiários", Object.keys(JSON.parse(fs.readFileSync(tmp, "utf8")).benef).sort().join() === "bf_novo,bf_of");
// pedido de quem não pode, na ponta: a chave sai e nada chega à gravação
ped = telaCria(oficial.benef, { nome: "Agendamento Teste" }); r = T.tirarBenefSemPermissao({ id: "u7", perfil: "USER", setores: ["agendamento"], pessoaId: 913 }, ped);
t("ponta a ponta: outro setor não chega à gravação", r.tirou && r.vazio && Object.keys(ped).length === 0);
limpar();
t("o teste não deixou arquivo", ![tmp, tmpDec, tmpCad].some((f) => fs.existsSync(f)));

console.log("ok " + ok + ", falhas " + falha); process.exit(falha ? 1 : 0);

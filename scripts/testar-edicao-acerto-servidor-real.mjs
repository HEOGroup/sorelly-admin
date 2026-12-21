// EDITAR ACERTO E ASSUMIR PELO CAMINHO REAL DO SERVIDOR (20/12/2026): as ROTAS de verdade (app/api/pagamentos/editar-acerto e direcionador), com login por token,
// conta lida do "banco", gravação com transação (gravarModulo) e todas as travas do módulo pag. Sem banco de verdade e sem .env: banco de mentira em memória.
// Cobre: quem pode (por conta), o que cada um pode (editar × assumir × confirmar × exceção de saldo), corpo adulterado, motivo do bloqueio, autoria, persistência,
// NADA PELA METADE quando uma trava recusa, clique duplo, reenvio depois de timeout, falha depois do commit e erros sem laço.
// Todas as contas, nomes, chaves e valores são FICTÍCIOS (os números de pessoa são os da política do servidor, já públicos em domain/permissao-editar-acerto.js).
//   node --import ./scripts/lib/alias-src.mjs scripts/testar-edicao-acerto-servidor-real.mjs
import { criarBanco, instalarPool } from "./lib/banco-mentira-edicao.mjs";
globalThis.localStorage = { getItem() { return null; }, setItem() {}, removeItem() {} }; globalThis.window = { localStorage: globalThis.localStorage, addEventListener() {}, removeEventListener() {}, location: { search: "" } };
process.env.JWT_SECRET = "segredo-so-de-teste-" + "x".repeat(24);   // segredo de mentira, só deste processo
let ok = 0, falha = 0; const t = (n, c, x) => { if (c) ok++; else { falha++; console.log("FALHOU: " + n + (x !== undefined ? " -> " + JSON.stringify(x).slice(0, 420) : "")); } };
const avisos = []; const avisoOriginal = console.warn, erroOriginal = console.error; console.warn = (...a) => avisos.push(a.join(" ")); console.error = () => {};
const copia = (v) => JSON.parse(JSON.stringify(v));

// ---------- dados fictícios ----------
const P = await import("@/apps/montagem/domain/pf");
const hoje = new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10);
const CH = (i) => "9b9b9b9b-1111-4222-8333-abcdefabcd" + String(10 + i);
const arq = (n) => ({ nome: n + ".jpg", url: "/api/arquivo/ar_" + n.padEnd(32, "0") + ".jpg" });
const ROT34 = "CNPJ 34 · Empresa Fictícia · Banco Um 34", CONTA34 = { id: "d34", cta: "Banco Um 34", rot: ROT34 };
const linha = (valor, partes, x) => Object.assign({ tipo: "pagamento", forma: "pix", valor, isento: false, parcelas: 1, data: hoje, enviada: true, partes }, x || {});
const lfRep = (kit, pid, valor, desc) => ({ id: "LFR_P" + kit, origem: "rep", pedidoRep: kit, linhas: [linha(valor, [{ descricao: desc, valor, comprovante: arq("c" + pid.toLowerCase()), ok: false }], { pid })] });
const dpRep = (kit, pid, valor, divs) => ({ id: "r" + pid, origem: "rep", kitId: kit, pid, status: "direcionado", forma: "pix", valor, revendedora: "Revendedora Fictícia", divisoes: divs, comprovante: { nome: "c" + pid.toLowerCase() + ".jpg" } });
const d34 = (valor) => [{ destinoId: "d34", conta: "Banco Um 34", valor, via: "pix" }];
const modulos = () => ({
  sc: { saldosContas: { blocos: [{ id: "34" }, { id: "59" }], contas: [
    { id: "b34", nome: "Banco Um 34", tipo: "PJ", bloco: "34", numerario: "PI3" }, { id: "b59", nome: "Banco Dois 59", tipo: "PJ", bloco: "59", numerario: "SPS" }, { id: "b59g", nome: "Banco Dois 59 Conta Garantida", tipo: "PJ", bloco: "59", numerario: "SPS" }] } },
  px: { px: { contas: ["b34", "b59", "b59g"].map((id, i) => ({ id: "PIX " + id, caixaId: id, chave: CH(i), ativa: true })) } },
  cp: { destinos: [{ id: "d34", nome: "CNPJ 34 · Empresa Fictícia", tipo: "CNPJ", ativo: true, cnpjId: "34" }, { id: "d59", nome: "CNPJ 59 · Outra Empresa Fictícia", tipo: "CNPJ", ativo: true, cnpjId: "59" },
    { id: "dParc", nome: "Fornecedor Fictício", tipo: "FORNECEDOR", ativo: true, chave: CH(5), chaveTipo: "aleatoria", banco: "Banco Três" }], chaves: {} },
  ff: { personas: [], contasBanc: [], prest: [] }, pr: {},
  pf: Object.assign(P.pfVazio(), { fornecedores: [{ id: 3, nome: "Fornecedor Fictício", tipo: "fornecedor", cat: "Bruto", ciclo: { cortes: [31], prazoDias: 0, periodicidade: "venc" }, formas: ["pix_revendedora"] }],
    pedidos: [{ id: 7, fornId: 3, total: 300, comNF: 0, semNF: 300, data: hoje, parcelas: [{ forma: "pix_revendedora", venc: hoje, valor: 300, conta: "—", status: "Pendente" }] }], lancamentos: [] }),   // negociação aberta de R$ 300,00: é o disponível do fornecedor
  numerarios_dm: { linhas: ["PI3", "SPS"].map((c) => ({ cod: c, pdv: "Sim", situacao: "Ativo" })) },
  pag: {
    lf_LFSR_CONF: { id: "LFSR_CONF", linhas: [linha(100, [{ descricao: ROT34, valor: 100, comprovante: arq("a"), ok: false }])] },
    lf_LFSR_DIREC: { id: "LFSR_DIREC", linhas: [linha(80, [{ descricao: ROT34, valor: 80, ok: false }])] },
    lf_LFSR_OK: { id: "LFSR_OK", conferido: true, linhas: [linha(60, [{ descricao: ROT34, valor: 60, comprovante: arq("c"), ok: true, confPor: "Direção Fictícia", confEm: 1 }])] },
    lf_LFSR_MISTO: { id: "LFSR_MISTO", linhas: [linha(150, [{ descricao: ROT34, valor: 50, comprovante: arq("d"), ok: true, conc: { em: 5, titulo: "T1", mov: ["M1"] } }, { descricao: ROT34, valor: 100, comprovante: arq("e"), ok: false }])] },
    lf_LFR_PK1: lfRep("K1", "P1", 100, ROT34), dp_rP1: dpRep("K1", "P1", 100, d34(100)),
    lf_LFR_PK2: lfRep("K2", "P2", 100, "Fornecedor Fictício"), dp_rP2: dpRep("K2", "P2", 100, [{ destinoId: "dParc", conta: "", valor: 100, via: "pix", acimaDoSaldo: true }]),   // exceção de saldo já autorizada pela direção, no valor de R$ 100,00
    lf_LFR_PK3: lfRep("K3", "P3", 200, ROT34), dp_rP3: dpRep("K3", "P3", 200, d34(200)),
    lf_LFR_PK4: lfRep("K4", "P4", 100, ROT34), dp_rP4: dpRep("K4", "P4", 100, d34(100)),
    lf_LFR_PK5: lfRep("K5", "P5", 100, ROT34), dp_rP5: dpRep("K5", "P5", 100, d34(100)),
    lf_LFR_PK6: lfRep("K6", "P6", 100, ROT34), dp_rP6: dpRep("K6", "P6", 100, d34(100)),
    lf_LFR_PK7: lfRep("K7", "P7", 100, ROT34), dp_rP7: dpRep("K7", "P7", 100, d34(100)),
    lf_LFR_PK8: lfRep("K8", "P8", 100, ROT34), dp_rP8: dpRep("K8", "P8", 100, d34(100)),
  },
});
// contas fictícias (linha de sorelly.conta). O número da pessoa (pessoa_id) é o que a política do servidor usa; os nomes são inventados.
const uuid = (n) => "00000000-0000-4000-8000-" + String(n).padStart(12, "0");
const conta = (n, nome, perfil, setores, pessoa, extra) => Object.assign({ id: uuid(n), nome, email: "conta" + n + "@teste.invalid", status: "ativo", perfil, setores, pessoa_id: pessoa, login: "conta" + n, abas: null, ocultar: null, grupo: null, cid: null, rep_cod: "", rep_extra: null }, extra || {});
const C = {
  DONO: conta(1, "Dono Fictício", "ADMIN", [], 16), DIR1: conta(2, "Diretor Fictício Um", "ADMIN", [], 17), DIR2: conta(3, "Diretor Fictício Dois", "ADMIN", [], 28),
  FIN_LISTA: conta(4, "Financeiro Fictício Lista", "MEMBER", ["financeiro"], 27),     // está na lista individual: edita em qualquer etapa
  FIN_SETOR: conta(5, "Financeiro Fictício Setor", "MEMBER", ["financeiro"], 901),    // só o setor: edita na Conferência, depois de Assumir
  FIN_SETOR2: conta(6, "Financeiro Fictício Dois", "MEMBER", ["financeiro", "cobranca"], 902),
  LEITURA_FIN: conta(7, "Só Visualizar Com Financeiro", "MEMBER", ["financeiro"], 30),   // conta só para visualizar que pode alterar o Financeiro
  LEITURA: conta(8, "Só Visualizar", "MEMBER", ["financeiro"], 31),                     // somente leitura em tudo
  REP: conta(9, "Representante Fictícia", "MEMBER", ["financeiro"], 16, { rep_cod: "9001" }),   // representante, mesmo com setor e número de pessoa "fortes"
  OUTRO: conta(10, "Agendamento Fictício", "MEMBER", ["agendamento"], 903),
  ADMIN_FORA: conta(11, "Diretoria Fora Da Lista", "ADMIN", [], 904),
  BLOQUEADA: conta(12, "Conta Bloqueada", "MEMBER", ["financeiro"], 27, { status: "bloqueado" }),
};
let db;
const novoBanco = () => { db = instalarPool(criarBanco(modulos())); Object.values(C).forEach((c) => { db.contas[c.id] = copia(c); }); if (globalThis.__sorellyContas) globalThis.__sorellyContas.clear(); return db; };
novoBanco();

const { assinar } = await import("@/server/http");
const rotaEd = await import("../app/api/pagamentos/editar-acerto/route.js");
const rotaDir = await import("../app/api/pagamentos/direcionador/route.js");
const { gravarModulo } = await import("@/server/estado-modulo");
const { ehMarcus } = await import("@/apps/montagem/domain/correcao-valor");
const { MOTIVOS_EDITAR } = await import("@/apps/montagem/domain/permissao-editar-acerto");
const { podeBeneficiarios } = await import("@/server/trava-beneficiarios");
const tokens = {}; for (const k of Object.keys(C)) tokens[k] = await assinar({ id: C[k].id, conta: true, perfil: "ADMIN", setores: ["financeiro"], pessoaId: 16 });   // o que vai DENTRO do token (perfil, setores, pessoa) é ignorado: vale a conta no banco
const pedir = async (rota, metodo, caminho, quem, corpo, tk) => {
  const h = { "content-type": "application/json" }; const token = tk !== undefined ? tk : quem ? tokens[quem] : ""; if (token) h.authorization = "Bearer " + token;
  const req = new Request("http://teste.invalid/api/pagamentos/" + caminho, { method: metodo, headers: h, body: metodo === "GET" ? undefined : JSON.stringify(corpo || {}) });
  const r = await rota[metodo](req, {}); let j = {}; try { j = await r.json(); } catch { /* sem corpo */ }
  return { st: r.status, j };
};
const editar = (quem, corpo, tk) => pedir(rotaEd, "POST", "editar-acerto", quem, corpo, tk);
const perm = (quem) => pedir(rotaEd, "GET", "editar-acerto", quem);
const assumir = (quem, id) => pedir(rotaDir, "POST", "direcionador", quem, { acao: "pegar", id });
const soltar = (quem, id) => pedir(rotaDir, "POST", "direcionador", quem, { acao: "soltar", id });
const manter = (id) => ({ lfId: id, vez: "AUTO_" + id, linhas: [{ manter: true, de: [{ i: 0, j: 0 }] }] });
const valor = (id, cent, x) => Object.assign({ lfId: id, vez: "AUTO_" + id, linhas: [{ de: [{ i: 0, j: 0 }], forma: "pix", parcelas: 1, valorCent: cent, data: "", conta: null }] }, x || {});
const pag = () => db.mod.pag, lf = (id) => pag()["lf_" + id], partes = (id) => lf(id).linhas.reduce((a, q) => a.concat(q.partes || []), []);
const somaCent = (id) => lf(id).linhas.reduce((s, q) => s + Math.round(q.valor * 100), 0);
const pedidosVivos = (kit) => Object.values(pag()).filter((v) => v && v.kitId === kit && v.pid && v.status !== "cancelado");
const pedidosCancelados = (kit) => Object.values(pag()).filter((v) => v && v.kitId === kit && v.pid && v.status === "cancelado");
const abatimentos = () => (db.mod.pf.lancamentos || []).filter((l) => !l.retirado);

// ---------- 1. QUEM PODE O QUÊ, PELA ROTA (conta autenticada lida do banco) ----------
t("sem login: 401 no editar, no Assumir e na leitura da permissão", (await editar(null, manter("LFSR_CONF"))).st === 401 && (await assumir(null, "AUTO_LFSR_CONF")).st === 401 && (await perm(null)).st === 401);
t("token com assinatura errada: 401", (await editar(null, manter("LFSR_CONF"), tokens.DONO.slice(0, -4) + "AAAA")).st === 401);
t("conta bloqueada no banco: 401 mesmo com token válido", (await editar("BLOQUEADA", manter("LFSR_CONF"))).st === 401);
const permissoes = {}; for (const k of Object.keys(C)) permissoes[k] = await perm(k);
const pe = (k, todas, conferencia) => permissoes[k].st === 200 && permissoes[k].j.todas === todas && permissoes[k].j.conferencia === conferencia;
t("permissão: dono e os dois diretores da lista editam em qualquer etapa", pe("DONO", true, true) && pe("DIR1", true, true) && pe("DIR2", true, true), permissoes.DONO);
t("permissão: Financeiro da lista individual edita em qualquer etapa", pe("FIN_LISTA", true, true));
t("permissão: Financeiro só pelo setor edita só na Conferência", pe("FIN_SETOR", false, true) && pe("FIN_SETOR2", false, true), permissoes.FIN_SETOR);
t("permissão: conta só para visualizar com alteração no Financeiro mantém a permissão individual", pe("LEITURA_FIN", true, true), permissoes.LEITURA_FIN);
t("permissão: somente leitura não edita (mesmo com o setor Financeiro na conta)", pe("LEITURA", false, false), permissoes.LEITURA);
t("permissão: outro setor e Diretoria fora da lista não editam", pe("OUTRO", false, false) && pe("ADMIN_FORA", false, false));
t("permissão: representante é recusada na própria rota (403)", permissoes.REP.st === 403, permissoes.REP);
t("o conteúdo do token não dá permissão: vale a conta no banco", pe("OUTRO", false, false) && pe("FIN_SETOR", false, true));

// editar na Conferência SEM Assumir
let r = await editar("FIN_SETOR", manter("LFSR_CONF"));
t("Financeiro (setor) sem Assumir: 409 com o motivo escrito", r.st === 409 && r.j.erro === MOTIVOS_EDITAR.semVez, r);
for (const k of ["DONO", "DIR1", "DIR2", "FIN_LISTA", "LEITURA_FIN"]) { r = await editar(k, manter("LFSR_CONF")); t(k + " (lista individual) passa na Conferência", r.st === 200 && r.j.ok === true && r.j.igual === true, r); }
r = await editar("LEITURA", manter("LFSR_CONF")); t("somente leitura: 403 com o motivo", r.st === 403 && /só para visualizar/.test(r.j.erro || ""), r);
r = await editar("REP", manter("LFSR_CONF")); t("representante: 403 com o motivo", r.st === 403 && !!r.j.erro, r);
r = await editar("OUTRO", manter("LFSR_CONF")); t("outro setor: 403 com o motivo", r.st === 403 && r.j.erro === MOTIVOS_EDITAR.semPermissao, r);
r = await editar("ADMIN_FORA", manter("LFSR_CONF")); t("Diretoria fora da lista e sem o setor: 403 com o motivo", r.st === 403 && r.j.erro === MOTIVOS_EDITAR.semPermissao, r);
// Assumir
r = await assumir("LEITURA", "AUTO_LFSR_CONF"); t("Assumir: somente leitura não assume (403)", r.st === 403, r);
r = await assumir("REP", "AUTO_LFSR_CONF"); t("Assumir: representante não assume (403)", r.st === 403, r);
r = await assumir("FIN_SETOR", "AUTO_LFSR_CONF"); t("Assumir: Financeiro (setor) assume", r.st === 200 && r.j.ok === true && r.j.por === "Financeiro Fictício Setor", r);
r = await assumir("FIN_SETOR2", "AUTO_LFSR_CONF"); t("Assumir: a segunda pessoa recebe o nome de quem está com o acerto", r.st === 200 && r.j.ok === false && r.j.por === "Financeiro Fictício Setor", r);
r = await editar("FIN_SETOR", manter("LFSR_CONF")); t("Financeiro (setor) com a vez, na Conferência: passa", r.st === 200 && r.j.ok === true, r);
r = await editar("FIN_SETOR2", manter("LFSR_CONF")); t("a segunda pessoa do Financeiro: 409 com o nome", r.st === 409 && /Financeiro Fictício Setor está com este acerto/.test(r.j.erro || ""), r);
r = await editar("DONO", manter("LFSR_CONF")); t("nem o dono edita o acerto que está com outra pessoa: 409 com o nome", r.st === 409 && /Financeiro Fictício Setor está com este acerto/.test(r.j.erro || ""), r);
await soltar("FIN_SETOR", "AUTO_LFSR_CONF");
r = await assumir("LEITURA_FIN", "AUTO_LFSR_CONF"); t("conta só para visualizar com alteração no Financeiro: assume", r.st === 200 && r.j.ok === true, r); await soltar("LEITURA_FIN", "AUTO_LFSR_CONF");
// outras etapas
await assumir("FIN_SETOR", "AUTO_LFSR_DIREC"); r = await editar("FIN_SETOR", manter("LFSR_DIREC"));
t("Financeiro (setor) antes da Conferência: 403 com o motivo, mesmo com a vez", r.st === 403 && r.j.erro === MOTIVOS_EDITAR.foraConferencia, r); await soltar("FIN_SETOR", "AUTO_LFSR_DIREC");
r = await editar("FIN_LISTA", manter("LFSR_DIREC")); t("lista individual antes da Conferência: permissão preservada", r.st === 200 && r.j.ok === true, r);
await assumir("FIN_SETOR", "AUTO_LFSR_OK"); r = await editar("FIN_SETOR", { lfId: "LFSR_OK", vez: "AUTO_LFSR_OK", linhas: [] });
t("Financeiro (setor) em acerto confirmado: 403 com o motivo (a direção reabre antes)", r.st === 403 && r.j.erro === MOTIVOS_EDITAR.confirmado, r); await soltar("FIN_SETOR", "AUTO_LFSR_OK");
t("permissão de administrar beneficiários continua à parte (setor Financeiro e Diretoria; nunca representante, outro setor ou somente leitura)",
  podeBeneficiarios({ perfil: "MEMBER", setores: ["financeiro"], pessoaId: 901 }) && podeBeneficiarios({ perfil: "ADMIN", setores: [], pessoaId: 904 }) && !podeBeneficiarios({ perfil: "MEMBER", setores: ["agendamento"], pessoaId: 903 })
  && !podeBeneficiarios({ perfil: "MEMBER", setores: ["financeiro"], pessoaId: 31 }) && !podeBeneficiarios({ perfil: "MEMBER", setores: ["financeiro"], pessoaId: 16, repCod: "9001" }));
t("até aqui nenhuma recusa e nenhum 'sem alteração' gravou nada", db.commits === 0 && db.log.length === 0, { commits: db.commits, log: db.log.length });

// ---------- 2. CORPO ADULTERADO: campo de permissão, autoria e confirmação mandados pela tela não valem ----------
const veneno = { perfil: "ADMIN", pessoaId: 16, setores: ["financeiro"], repCod: "", todas: true, conferencia: true, eu: { pessoaId: 16, perfil: "ADMIN" }, por: "Dono Fictício", NOME_EDITOR: "Dono Fictício", conferido: true, etapa: "conferencia", minha: true };
let foto = db.foto();
r = await editar("OUTRO", Object.assign({}, veneno, valor("LFSR_CONF", 9000)));
t("outro setor com campos de permissão no corpo: 403, nada gravado", r.st === 403 && db.foto() === foto, r);
await assumir("FIN_SETOR", "AUTO_LFSR_DIREC"); r = await editar("FIN_SETOR", Object.assign({}, veneno, valor("LFSR_DIREC", 7000)));
t("Financeiro (setor) fora da Conferência dizendo no corpo que é Conferência e que é o dono: 403, nada gravado", r.st === 403 && db.foto() === foto, r); await soltar("FIN_SETOR", "AUTO_LFSR_DIREC");
await assumir("FIN_SETOR2", "AUTO_OUTRO_ACERTO"); r = await editar("FIN_SETOR2", Object.assign(valor("LFSR_CONF", 9000), { vez: "AUTO_OUTRO_ACERTO" }));
t("vez de OUTRO acerto mandada no corpo não vale: 409, nada gravado", r.st === 409 && db.foto() === foto, r); await soltar("FIN_SETOR2", "AUTO_OUTRO_ACERTO");
// com a vez, na Conferência: a edição entra, mas a confirmação e a autoria falsas não
await assumir("FIN_SETOR", "AUTO_LFSR_CONF");
r = await editar("FIN_SETOR", Object.assign({}, veneno, { lfId: "LFSR_CONF", vez: "AUTO_LFSR_CONF", linhas: [{ de: [{ i: 0, j: 0 }], forma: "pix", parcelas: 1, valorCent: 9000, data: "", conta: null, ok: true, confPor: "Dono Fictício", confEm: 1, conc: { em: 1, titulo: "X", mov: ["Z"] }, isento: true, por: "Dono Fictício" }] }));
const pConf = partes("LFSR_CONF")[0], hConf = lf("LFSR_CONF").edAcerto.hist.slice(-1)[0];
t("edição com a vez entra (R$ 100,00 → R$ 90,00)", r.st === 200 && pConf.valor === 90 && somaCent("LFSR_CONF") === 9000, r);
t("tentar CONFIRMAR pelo editor não confirma: a parte fica pendente, sem carimbo, sem conciliação e sem isenção", pConf.ok === false && !pConf.confPor && !pConf.confEm && !pConf.conc && lf("LFSR_CONF").conferido !== true && lf("LFSR_CONF").linhas[0].isento === false, pConf);
t("autoria: o histórico leva o nome da CONTA autenticada, nunca o nome mandado no corpo", hConf.por === "Financeiro Fictício Setor" && lf("LFSR_CONF").linhas[0].corr.hist.slice(-1)[0].por === "Financeiro Fictício Setor", hConf);
const ultimoLog = db.log.filter((x) => x.modulo === "pag").slice(-1)[0];
t("autoria: o registro da gravação leva o id da conta autenticada", ultimoLog && ultimoLog.por === C.FIN_SETOR.id, ultimoLog && ultimoLog.por);
t("autoria: nada do que foi gravado cita o dono nem outra conta", !/Dono Fictício|Diretor Fictício|Marcus/.test(JSON.stringify(lf("LFSR_CONF"))) && !/Dono Fictício|Marcus/.test(JSON.stringify(ultimoLog)));
await soltar("FIN_SETOR", "AUTO_LFSR_CONF");

// ---------- 3. CONFIRMAR É OUTRA PERMISSÃO (a gravação comum de quem não é o dono não confirma) ----------
const confirmarComo = async (k, id) => { const eu = { id: C[k].id, nome: C[k].nome, perfil: C[k].perfil, setores: C[k].setores, pessoaId: C[k].pessoa_id }, v = copia(lf(id)); v.conferido = true; v.linhas[0].partes[0] = { ...v.linhas[0].partes[0], ok: true, confPor: C[k].nome, confEm: 5 };
  const saida = !ehMarcus(eu) ? { naoMarcus: true, soMarcusConfirma: true } : {};   // o mesmo que a rota /api/estado/pag monta
  await gravarModulo("pag", { ["lf_" + id]: v }, "chaves", String(eu.id), undefined, saida); return partes(id)[0]; };
let pc = await confirmarComo("FIN_SETOR", "LFSR_CONF"); t("confirmar pela conta do Financeiro (setor): devolvido, a parte continua pendente", pc.ok === false && lf("LFSR_CONF").conferido !== true, pc);
pc = await confirmarComo("FIN_LISTA", "LFSR_CONF"); t("confirmar por quem só tem a permissão de EDITAR: devolvido", pc.ok === false, pc);
pc = await confirmarComo("DIR1", "LFSR_CONF"); t("confirmar por diretor que não é o dono: devolvido (regra de 08/12/2026 preservada)", pc.ok === false, pc);
pc = await confirmarComo("DONO", "LFSR_CONF"); t("confirmar pela conta do dono, com comprovante: confirma", pc.ok === true && lf("LFSR_CONF").conferido === true, pc);
// parte conciliada
foto = db.foto(); await assumir("FIN_SETOR", "AUTO_LFSR_MISTO");
r = await editar("FIN_SETOR", { lfId: "LFSR_MISTO", vez: "AUTO_LFSR_MISTO", linhas: [{ de: [{ i: 0, j: 0 }], forma: "pix", parcelas: 1, valorCent: 4000, data: "", conta: null }, { manter: true, de: [{ i: 0, j: 1 }] }] });
t("mexer na parte conciliada: 422 com o motivo, nada gravado", r.st === 422 && /confirmado ou isento não se edita/.test(r.j.erro || "") && db.foto() === foto, r);
r = await editar("DONO", { lfId: "LFSR_MISTO", linhas: [{ de: [{ i: 0, j: 0 }], forma: "pix", parcelas: 1, valorCent: 4000, data: "", conta: null }, { manter: true, de: [{ i: 0, j: 1 }] }] });
t("nem o dono edita parte conciliada pelo editor (reabre antes): 409 ou 422, nada gravado", (r.st === 422 || r.st === 409) && db.foto() === foto, r);
r = await editar("FIN_SETOR", { lfId: "LFSR_MISTO", vez: "AUTO_LFSR_MISTO", linhas: [{ de: [{ i: 0, j: 1 }], forma: "pix", parcelas: 1, valorCent: 9000, data: "", conta: null }] });
const pm = partes("LFSR_MISTO");
t("editar a parte pendente guarda a conciliada intacta e pendente continua pendente", r.st === 200 && pm.some((p) => p.ok === true && p.conc && p.conc.mov[0] === "M1" && p.valor === 50) && pm.some((p) => !p.ok && p.valor === 90) && pm.length === 2, pm);
await soltar("FIN_SETOR", "AUTO_LFSR_MISTO");

// ---------- 4. PERSISTÊNCIA DEPOIS DE RECARREGAR ----------
const recarregado = JSON.parse(db.foto());   // o que uma tela nova leria do banco
t("recarga: o valor editado e o histórico estão no banco", recarregado.mod.pag.lf_LFSR_MISTO.linhas[0].partes.some((p) => p.valor === 90) && recarregado.mod.pag.lf_LFSR_MISTO.edAcerto.hist.length === 1);
globalThis.__sorellyContas.clear();
t("recarga: a permissão lida de novo é a mesma", JSON.stringify((await perm("FIN_SETOR")).j) === JSON.stringify(permissoes.FIN_SETOR.j) && JSON.stringify((await perm("OUTRO")).j) === JSON.stringify(permissoes.OUTRO.j));
await perm("FIN_SETOR2");   // a instância guarda a conta lida por até 30 s
db.contas[C.FIN_SETOR2.id].setores = ["agendamento"];   // a direção tirou o setor Financeiro da conta
const aindaVale = (await perm("FIN_SETOR2")).j.conferencia;   // guarda de 30 s por instância (src/server/http.js)
globalThis.__sorellyContas.clear();
t("permissão retirada no banco vale no servidor assim que a guarda de 30 s da instância vence", aindaVale === true && (await perm("FIN_SETOR2")).j.conferencia === false && (await editar("FIN_SETOR2", manter("LFSR_DIREC"))).st === 403);

// ---------- 5. NADA PELA METADE: quando uma trava do servidor recusa o Pix da edição, NADA da edição é gravado ----------
novoBanco(); avisos.length = 0; foto = db.foto();
r = await editar("FIN_LISTA", { lfId: "LFR_PK1", linhas: [{ de: [{ i: 0, j: 0 }], forma: "pix", parcelas: 1, valorCent: 10000, data: "", conta: { id: "d59", cta: "Banco Dois 59 Conta Garantida", rot: "CNPJ 59 · Outra Empresa Fictícia · Banco Dois 59 Conta Garantida" } }] });
t("conta que não pode receber Pix novo: a edição é recusada (422) com o motivo", r.st === 422 && /Conta Garantida|não pode receber|elegível/i.test(r.j.erro || ""), r);
t("conta inelegível: lançamento, pedido, Negociações, versão e histórico ficam como estavam", db.foto() === foto, { lf: partes("LFR_PK1")[0].descricao, dp: pag().dp_rP1.divisoes });
r = await editar("FIN_LISTA", { lfId: "LFR_PK1", linhas: [{ de: [{ i: 0, j: 0 }], forma: "pix", parcelas: 1, valorCent: 50000, data: "", conta: { id: "dParc", cta: "", rot: "Fornecedor Fictício" } }] });
t("Pix para fornecedor acima do disponível (R$ 500,00 > R$ 200,00: negociação de R$ 300,00 menos R$ 100,00 já direcionados em outro acerto): recusado (422) com o motivo", r.st === 422 && /dispon[ií]vel/i.test(r.j.erro || "") && !/\.\./.test(r.j.erro || ""), r);
t("acima do disponível: nada gravado e NENHUM abatimento criado em Negociações", db.foto() === foto && abatimentos().length === 0, { lf: partes("LFR_PK1")[0].descricao, abat: abatimentos().map((l) => l.valor) });
r = await editar("FIN_LISTA", { lfId: "LFR_PK1", linhas: [{ de: [{ i: 0, j: 0 }], forma: "pix", parcelas: 1, valorCent: 15000, data: "", conta: { id: "dParc", cta: "", rot: "Fornecedor Fictício" } }] });
t("dentro do disponível (R$ 150,00 ≤ R$ 200,00): a edição entra inteira (lançamento, pedido e um abatimento)", r.st === 200 && partes("LFR_PK1")[0].descricao === "Fornecedor Fictício" && pag().dp_rP1.divisoes[0].destinoId === "dParc" && pag().dp_rP1.valor === 150 && abatimentos().length === 1 && abatimentos()[0].valor === 150, { r, abat: abatimentos().map((l) => l.valor) });

// ---------- 6. AUTORIZAR EXCEÇÃO DE SALDO NÃO É EDITAR ----------
novoBanco(); foto = db.foto();
await assumir("FIN_SETOR", "AUTO_LFR_PK2");
r = await editar("FIN_SETOR", valor("LFR_PK2", 500000));
t("Financeiro sobe pela edição um Pix que tinha exceção de saldo autorizada (R$ 100,00 → R$ 5.000,00): recusado (422) com o motivo", r.st === 422 && /dispon[ií]vel|dire[cç][aã]o/i.test(r.j.erro || ""), r);
t("exceção não herdada: nada gravado", db.foto() === foto && pag().dp_rP2.valor === 100 && abatimentos().length === 0, { dp: pag().dp_rP2.valor, abat: abatimentos().map((l) => l.valor) });
r = await editar("FIN_SETOR", valor("LFR_PK2", 8000));
t("Financeiro BAIXA o valor do mesmo Pix (R$ 100,00 → R$ 80,00): entra, e a autorização antiga continua registrada", r.st === 200 && pag().dp_rP2.valor === 80 && pag().dp_rP2.divisoes[0].acimaDoSaldo === true, r);
await soltar("FIN_SETOR", "AUTO_LFR_PK2");
r = await editar("DONO", valor("LFR_PK2", 500000));
t("a conta do dono mantém a autoridade de exceção (autorização financeira existente preservada)", r.st === 200 && pag().dp_rP2.valor === 5000, r);

// ---------- 7. CLIQUE DUPLO E REENVIO: uma operação só ----------
novoBanco();
const novoPag = { lfId: "LFR_PK3", linhas: [{ manter: true, de: [{ i: 0, j: 0 }] }, { de: [], forma: "pix", parcelas: 1, valorCent: 5000, data: "", conta: CONTA34 }] };
const [c1, c2] = await Promise.all([editar("FIN_LISTA", novoPag), editar("FIN_LISTA", novoPag)]);
t("clique duplo (dois envios iguais ao mesmo tempo): os dois respondem 200 e só um diz que já estava aplicado (a tela nunca mostra erro para o que deu certo)", c1.st === 200 && c2.st === 200 && [c1, c2].filter((z) => z.j.repetida === true).length === 1, { c1: c1.st, c2: c2.st, rep: [c1.j.repetida, c2.j.repetida] });
t("clique duplo: UM pagamento novo (R$ 200,00 + R$ 50,00), um pedido novo, nenhum pedido cancelado, uma linha no histórico", somaCent("LFR_PK3") === 25000 && lf("LFR_PK3").linhas.length === 2 && pedidosVivos("K3").length === 2 && pedidosCancelados("K3").length === 0 && lf("LFR_PK3").edAcerto.hist.length === 1,
  { soma: somaCent("LFR_PK3"), linhas: lf("LFR_PK3").linhas.length, vivos: pedidosVivos("K3").length, cancelados: pedidosCancelados("K3").length, hist: lf("LFR_PK3").edAcerto.hist.length });
foto = db.foto(); const commitsAntes = db.commits;
r = await editar("FIN_LISTA", novoPag);
t("reenvio depois de timeout (o mesmo pedido de novo): responde 200 dizendo que já estava aplicado e devolve o estado atual", r.st === 200 && r.j.ok === true && r.j.repetida === true && !!(r.j.itens && r.j.itens.lf_LFR_PK3), r);
t("reenvio: nada muda (mesmo estado, mesma versão, mesmo histórico)", db.foto() === foto, { soma: somaCent("LFR_PK3"), vivos: pedidosVivos("K3").length, cancelados: pedidosCancelados("K3").length });
r = await editar("FIN_LISTA", { lfId: "LFR_PK3", linhas: [{ manter: true, de: [{ i: 0, j: 0 }] }, { manter: true, de: [{ i: 1, j: 0 }] }, { de: [], forma: "pix", parcelas: 1, valorCent: 5000, data: "", conta: CONTA34 }] });
t("pedido NOVO de verdade (tela atualizada, mais um pagamento de R$ 50,00) não é confundido com reenvio", r.st === 200 && !r.j.repetida && somaCent("LFR_PK3") === 30000 && lf("LFR_PK3").linhas.length === 3, { r: r.j.repetida, soma: somaCent("LFR_PK3") });
r = await editar("DIR1", { lfId: "LFR_PK3", linhas: [{ manter: true, de: [{ i: 0, j: 0 }] }, { manter: true, de: [{ i: 1, j: 0 }] }, { de: [], forma: "pix", parcelas: 1, valorCent: 5000, data: "", conta: CONTA34 }] });
t("o mesmo corpo vindo de OUTRA conta não é tratado como reenvio (cai na conferência normal)", !(r.st === 200 && r.j.repetida === true), r);
t("commits contados: reenvio idêntico não abriu gravação nova no módulo pag", db.log.filter((x) => x.modulo === "pag").length >= 2 && commitsAntes > 0);
// anexo novo reenviado: o arquivo não entra duas vezes
novoBanco();
const comAnexo = { lfId: "LFR_PK4", linhas: [{ de: [{ i: 0, j: 0 }], forma: "pix", parcelas: 1, valorCent: 10000, data: "", conta: null, compNovo: [{ nome: "novo.png", url: "data:image/png;base64,iVBORw0KGgo" + "A".repeat(6000) }] }] };   // maior que 4 KB: o servidor guarda o arquivo fora do módulo e deixa só o link
r = await editar("FIN_LISTA", comAnexo); const arquivos1 = [partes("LFR_PK4")[0].comprovante].concat(partes("LFR_PK4")[0].extras || []).length; foto = db.foto();
const r2 = await editar("FIN_LISTA", comAnexo); const arquivos2 = [partes("LFR_PK4")[0].comprovante].concat(partes("LFR_PK4")[0].extras || []).length;
t("anexo novo: entra uma vez e vira link do servidor", r.st === 200 && arquivos1 === 2 && db.anexos.size === 1 && !/data:image/.test(JSON.stringify(lf("LFR_PK4"))), { st: r.st, arquivos1, anexos: db.anexos.size });
t("reenvio do mesmo anexo: 200 'já aplicado', o arquivo não entra em dobro e nada muda", r2.st === 200 && r2.j.repetida === true && arquivos2 === 2 && db.foto() === foto, { st: r2.st, rep: r2.j.repetida, arquivos2 });

// ---------- 8. FALHAS: antes do commit, depois do commit, em Negociações ----------
novoBanco(); foto = db.foto();
db.antes = async (i) => { if (i.sql.startsWith("update sorelly.estado_modulo set conteudo") && i.params[0] === "pag") { db.antes = null; throw new Error("conexão caiu (simulado)"); } };
r = await editar("FIN_LISTA", valor("LFR_PK5", 9000)); db.antes = null;
t("falha ANTES do commit: 500 com mensagem simples e NADA gravado", r.st === 500 && !!r.j.erro && db.foto() === foto && db.rollbacks >= 1, r);
r = await editar("FIN_LISTA", valor("LFR_PK5", 9000));
t("nova tentativa depois da falha: entra uma vez", r.st === 200 && !r.j.repetida && somaCent("LFR_PK5") === 9000 && lf("LFR_PK5").edAcerto.hist.length === 1, r);
// falha DEPOIS do commit: o banco gravou, a resposta se perdeu
let disparou = false; db.depoisDoCommit = () => { if (!disparou && db.mod.pag.lf_LFR_PK6.edAcerto) { disparou = true; db.depoisDoCommit = null; throw new Error("resposta perdida (simulado)"); } };
r = await editar("FIN_LISTA", { lfId: "LFR_PK6", linhas: [{ manter: true, de: [{ i: 0, j: 0 }] }, { de: [], forma: "pix", parcelas: 1, valorCent: 3000, data: "", conta: CONTA34 }] }); db.depoisDoCommit = null;
t("falha DEPOIS do commit: a tela recebe erro (500), mas o banco tem a edição inteira", disparou && r.st === 500 && somaCent("LFR_PK6") === 13000 && pedidosVivos("K6").length === 2, { st: r.st, soma: somaCent("LFR_PK6") });
foto = db.foto();
r = await editar("FIN_LISTA", { lfId: "LFR_PK6", linhas: [{ manter: true, de: [{ i: 0, j: 0 }] }, { de: [], forma: "pix", parcelas: 1, valorCent: 3000, data: "", conta: CONTA34 }] });
t("reenvio depois da falha pós-commit: 200 'já aplicado' com o estado atual (a reconsulta recupera o resultado)", r.st === 200 && r.j.repetida === true && !!r.j.itens.lf_LFR_PK6 && r.j.itens.lf_LFR_PK6.linhas.length === 2, r);
t("reenvio pós-commit: continua UMA operação (R$ 130,00, dois pedidos vivos, nenhum cancelado, um histórico)", db.foto() === foto && somaCent("LFR_PK6") === 13000 && pedidosVivos("K6").length === 2 && pedidosCancelados("K6").length === 0 && lf("LFR_PK6").edAcerto.hist.length === 1);
// Negociações falha depois de o pagamento estar gravado: aviso na resposta, e o reenvio completa o abatimento UMA vez
const paraFornecedor = { lfId: "LFR_PK7", linhas: [{ de: [{ i: 0, j: 0 }], forma: "pix", parcelas: 1, valorCent: 10000, data: "", conta: { id: "dParc", cta: "", rot: "Fornecedor Fictício" } }] };
db.antes = async (i) => { if (i.sql.startsWith("update sorelly.estado_modulo set conteudo") && i.params[0] === "pf") { db.antes = null; throw new Error("Negociações fora do ar (simulado)"); } };
r = await editar("FIN_LISTA", paraFornecedor); db.antes = null;
t("Negociações falha depois do pagamento gravado: 200 com o aviso escrito (nunca silêncio)", r.st === 200 && (r.j.negociacoes || []).some((x) => /NÃO foi atualizada/.test(x)) && pag().dp_rP7.divisoes[0].destinoId === "dParc" && abatimentos().length === 0, r);
r = await editar("FIN_LISTA", paraFornecedor);
t("reenvio completa Negociações: um abatimento de R$ 100,00", r.st === 200 && abatimentos().length === 1 && abatimentos()[0].valor === 100, { st: r.st, rep: r.j.repetida, abat: abatimentos().map((l) => l.valor) });
r = await editar("FIN_LISTA", paraFornecedor);
t("mais um reenvio: continua UM abatimento (nunca em dobro)", r.st === 200 && abatimentos().length === 1 && (db.mod.pf.lancamentos || []).length === 1, { abat: abatimentos().length, lanc: (db.mod.pf.lancamentos || []).length });

// ---------- 9. ERROS SEM LAÇO: cada pedido recusado faz no máximo UMA tentativa de gravação ----------
novoBanco();
const tentativas = async (f) => { let begins = 0; db.antes = async (i) => { if (i.sql === "begin") begins++; }; const antes = db.consultas, x = await f(); db.antes = null; return { st: x.st, begins, consultas: db.consultas - antes }; };
let e = await tentativas(() => editar(null, valor("LFR_PK8", 9000))); t("401: nenhuma consulta de gravação, nenhuma repetição", e.st === 401 && e.begins === 0 && e.consultas === 0, e);
e = await tentativas(() => editar("OUTRO", valor("LFR_PK8", 9000))); t("403: nenhuma transação aberta", e.st === 403 && e.begins === 0, e);
await assumir("FIN_SETOR", "AUTO_LFR_PK8"); e = await tentativas(() => editar("FIN_SETOR2", valor("LFR_PK8", 9000))); t("409 (acerto com outra pessoa): nenhuma transação aberta", e.st === 409 && e.begins === 0, e); await soltar("FIN_SETOR", "AUTO_LFR_PK8");
e = await tentativas(() => editar("FIN_LISTA", { lfId: "NAO_EXISTE", linhas: [] })); t("404: nenhuma transação aberta", e.st === 404 && e.begins === 0, e);
e = await tentativas(() => editar("FIN_LISTA", { lfId: "LFR_PK8", linhas: [{ de: [{ i: 0, j: 0 }], forma: "boleto", parcelas: 1, valorCent: 100, data: "", conta: null }] })); t("422 (pedido inválido): nenhuma transação aberta", e.st === 422 && e.begins === 0, e);
e = await tentativas(() => editar("FIN_LISTA", { lfId: "LFR_PK8", linhas: "x" })); t("400: nenhuma transação aberta", e.st === 400 && e.begins === 0, e);
db.antes = null; let falhas5 = 0; const antesDe = db.antes;
db.antes = async (i) => { if (i.sql === "begin") falhas5++; if (i.sql.startsWith("select conteudo as parte, versao from sorelly.estado_modulo where modulo = $1 for update")) throw new Error("banco fora do ar (simulado)"); };
r = await editar("FIN_LISTA", valor("LFR_PK8", 9000)); db.antes = antesDe;
t("5xx (banco fora do ar na gravação): UMA tentativa, sem laço, nada gravado", r.st === 500 && falhas5 === 1 && somaCent("LFR_PK8") === 10000, { st: r.st, falhas5 });
// conflito de versão: outra gravação muda o acerto entre a leitura e a gravação da edição
let feito = false; db.antes = async (i) => { if (i.sql === "begin" && !feito) { feito = true; const v = copia(db.mod.pag.lf_LFR_PK8); v.linhas[0].partes[0].descricao = "Conta Trocada Por Outra Gravação"; db.mod.pag.lf_LFR_PK8 = v; db.versao.pag++; } };
foto = null; r = await editar("FIN_LISTA", valor("LFR_PK8", 9000)); db.antes = null;
t("o acerto mudou entre a leitura e a gravação: 409 pedindo para atualizar a tela, a edição não entra por cima", r.st === 409 && /mudou/.test(r.j.erro || "") && somaCent("LFR_PK8") === 10000 && partes("LFR_PK8")[0].descricao === "Conta Trocada Por Outra Gravação", r);
// tela parada (marca do que a tela viu): a segunda pessoa abriu o editor ANTES da edição da primeira
novoBanco();
const { marcaDoAcerto } = await import("@/apps/montagem/domain/permissao-editar-acerto");
t("existe a marca do acerto para a tela mandar junto (base)", typeof marcaDoAcerto === "function" && typeof marcaDoAcerto(lf("LFR_PK3")) === "string" && marcaDoAcerto(lf("LFR_PK3")).length >= 8);
if (typeof marcaDoAcerto === "function") {
  const baseVelha = marcaDoAcerto(lf("LFR_PK3"));
  t("a marca não depende da ordem das chaves guardadas no banco", marcaDoAcerto(copia(modulos().pag.lf_LFR_PK3)) === baseVelha);
  r = await editar("FIN_LISTA", Object.assign({ base: baseVelha }, novoPag)); t("edição com a marca certa entra", r.st === 200 && lf("LFR_PK3").linhas.length === 2, r);
  foto = db.foto();
  r = await editar("DIR1", { lfId: "LFR_PK3", base: baseVelha, linhas: [{ de: [{ i: 0, j: 0 }], forma: "pix", parcelas: 1, valorCent: 15000, data: "", conta: null }] });   // a tela velha não conhece o pagamento novo: sem a marca, ele seria RETIRADO
  t("tela parada (marca antiga): 409 pedindo para atualizar, e o pagamento que a outra pessoa criou não é retirado", r.st === 409 && /mudou|atualize/i.test(r.j.erro || "") && db.foto() === foto, r);
  r = await editar("DIR1", { lfId: "LFR_PK3", base: marcaDoAcerto(lf("LFR_PK3")), linhas: [{ de: [{ i: 0, j: 0 }], forma: "pix", parcelas: 1, valorCent: 15000, data: "", conta: null }, { manter: true, de: [{ i: 1, j: 0 }] }] });
  t("tela atualizada (marca nova): entra", r.st === 200 && somaCent("LFR_PK3") === 20000, r);
}

console.warn = avisoOriginal; console.error = erroOriginal;
console.log("edição pelo caminho real do servidor: " + ok + " OK, " + falha + " falha(s)");
process.exit(falha ? 1 : 0);

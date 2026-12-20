// Prova no SERVIDOR (edicao-acerto.js) quem passa na trava de "Editar acerto". Não grava nada: com corpo vazio, quem passa a trava recebe 400; quem não passa, 403.
//   node --import ./scripts/lib/alias-src.mjs --env-file-if-exists=.env.local scripts/testar-permissao-editar-acerto-servidor.mjs
// 20/12/2026 (Marcus): mais a equipe do setor Financeiro na Conferência, o Assumir (vez do acerto), duas pessoas ao mesmo tempo, a confirmação à parte e o pagamento conciliado.
// Tudo com dados FICTÍCIOS e SEM banco: o modo simulação fica ligado, a vez do acerto vive na memória e o lançamento de teste vem de um arquivo temporário (nunca do banco).
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
const pasta = fs.mkdtempSync(path.join(os.tmpdir(), "sorelly-teste-editar-"));
process.env.SIMULACAO_ACERTOS = "1";   // nada grava no banco (toda escrita vira ROLLBACK) e a vez do acerto fica na memória
process.env.DECISOES_3110_ARQUIVO = path.join(pasta, "decisoes.json");
globalThis.localStorage = { getItem() { return null; }, setItem() {}, removeItem() {} }; globalThis.window = { localStorage: globalThis.localStorage, addEventListener() {}, removeEventListener() {}, location: { search: "" } };
const { editarAcerto } = await import("@/server/edicao-acerto");
const { pool } = await import("@/server/db");
const { pegarTrava, soltarTrava } = await import("@/server/direcionador");
const { permissaoEditarAcerto, etapaServidor, guardaEditarAcerto, nomeDoEditor, motivoParteTravada, MOTIVOS_EDITAR } = await import("@/apps/montagem/domain/permissao-editar-acerto");
const { aplicarEdicaoAcerto, parteEditavel } = await import("@/apps/montagem/domain/edicao-acerto");
const { travarConfirmacaoSoMarcus } = await import("@/server/trava-confirmar-marcus");
const { bloqueiaEscrita } = await import("@/server/permissoes");
const cod = async (eu, b) => { try { await editarAcerto(eu, b || {}); return 200; } catch (e) { return e.statusCode || 500; } };
const ver = async (eu, b) => { try { return { cod: 200, r: await editarAcerto(eu, b) }; } catch (e) { return { cod: e.statusCode || 500, erro: String((e && e.message) || e) }; } };
let ok = 0, falha = 0; const t = (n, c) => { if (c) ok++; else { falha++; console.log("FALHOU:", n); } };

// 1) LISTA INDIVIDUAL (19/12/2026): continua igual
const liberados = { Marcus: 16, Nickolas: 17, Lucas: 28, Nayale: 27, Anamaria: 29, "Bruna (Financeiro)": 36, "Ana Beatriz": 30 };
for (const [n, id] of Object.entries(liberados)) t(n + " passa a trava (400, não 403)", (await cod({ id: "u" + id, pessoaId: id })) === 400);
const barrados = { "Ana Maria (Agendamento)": 24, Mariana: 25, Tamara: 26, "sem pessoa": null, "pessoa qualquer": 99, "id como texto de nome": "Anamaria" };
for (const [n, id] of Object.entries(barrados)) t(n + " é barrado (403)", (await cod({ id: "u", pessoaId: id })) === 403);
t("representante é barrada mesmo com id liberado", (await cod({ id: "r", pessoaId: 16, repCod: "123" })) === 403);
t("sem usuário é barrado", (await cod(null)) === 403);

// 2) QUEM PODE (20/12/2026). Contas fictícias: o que vale é o SETOR da conta, nunca o nome.
const FIN = { id: "conta-fin-1", nome: "Pessoa Financeiro Um", perfil: "MEMBER", setores: ["financeiro", "cobranca"], pessoaId: 901 };
const FIN2 = { id: "conta-fin-2", nome: "Pessoa Financeiro Dois", perfil: "MEMBER", setores: ["financeiro"], pessoaId: 902 };
const OUTRO_SETOR = { id: "conta-ag-1", nome: "Pessoa Agendamento", perfil: "MEMBER", setores: ["agendamento"], pessoaId: 903 };
const DIRETORIA_FORA = { id: "conta-dir-9", nome: "Pessoa Diretoria", perfil: "ADMIN", setores: [], pessoaId: 904 };
const INDIVIDUAL = { id: "conta-lista-1", nome: "Qualquer nome", perfil: "MEMBER", setores: ["financeiro"], pessoaId: 27 };
const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);
t("setor Financeiro: só na Conferência", igual(permissaoEditarAcerto(FIN), { todas: false, conferencia: true }));
t("lista individual: todas as etapas", igual(permissaoEditarAcerto(INDIVIDUAL), { todas: true, conferencia: true }));
t("outro setor: não edita", igual(permissaoEditarAcerto(OUTRO_SETOR), { todas: false, conferencia: false }));
t("perfil Diretoria fora da lista e sem o setor: não edita (não foi pedido)", igual(permissaoEditarAcerto(DIRETORIA_FORA), { todas: false, conferencia: false }));
t("representante com setor Financeiro: não edita", igual(permissaoEditarAcerto({ ...FIN, repCod: "9X" }), { todas: false, conferencia: false }));
t("sem conta: não edita", igual(permissaoEditarAcerto(null), { todas: false, conferencia: false }));
t("equipe do Financeiro passa a 1ª trava do servidor (400, não 403)", (await cod(FIN)) === 400);
t("outro setor é barrado no servidor (403)", (await cod(OUTRO_SETOR)) === 403);
t("histórico: quem editou pelo setor aparece com o nome da própria conta", nomeDoEditor(FIN) === "Pessoa Financeiro Um" && nomeDoEditor({ id: "c9", setores: ["financeiro"] }) === "Conta c9");
t("histórico: a lista individual continua com o nome oficial", nomeDoEditor({ id: "u", pessoaId: 16, nome: "outro texto" }) === "Marcus Hess");
t("conta só para visualizar com alteração no Financeiro: assume e edita", !bloqueiaEscrita({ perfil: "MEMBER", pessoaId: 30 }, "/api/pagamentos/editar-acerto") && !bloqueiaEscrita({ perfil: "MEMBER", pessoaId: 30 }, "/api/pagamentos/direcionador"));
t("conta só para visualizar sem setor nenhum: continua sem gravar", bloqueiaEscrita({ perfil: "MEMBER", pessoaId: 31 }, "/api/pagamentos/editar-acerto") && bloqueiaEscrita({ perfil: "MEMBER", pessoaId: 31 }, "/api/pagamentos/direcionador"));
t("conta só para visualizar: outras rotas de pagamento seguem fechadas", bloqueiaEscrita({ perfil: "MEMBER", pessoaId: 30 }, "/api/pagamentos/corrigir-valor"));

// 3) ETAPA LIDA PELO SERVIDOR (lançamentos fictícios)
const arq = (n) => ({ nome: n + ".jpg", url: "/api/arquivo/ar_" + n.padEnd(32, "0") + ".jpg" });
const linha = (valor, partes, x) => Object.assign({ tipo: "pagamento", forma: "pix", valor, isento: false, parcelas: 1, data: "2026-01-10", enviada: true, partes }, x || {});
const LF_CONF = { id: "LFTESTE_CONF", linhas: [linha(100, [{ descricao: "Conta A", valor: 100, comprovante: arq("a"), ok: false }])] };
const LF_DIREC = { id: "LFTESTE_DIREC", linhas: [linha(80, [{ descricao: "Conta A", valor: 80, ok: false }])] };
const LF_CONFIRMADO = { id: "LFTESTE_OK", conferido: true, linhas: [linha(60, [{ descricao: "Conta A", valor: 60, comprovante: arq("c"), ok: true, confPor: "Direção", confEm: 1 }])] };
const LF_MISTO = { id: "LFTESTE_MISTO", linhas: [linha(150, [{ descricao: "Conta A", valor: 50, comprovante: arq("d"), ok: true, conc: { em: 5, titulo: "T1", mov: ["M1"] } }, { descricao: "Conta B", valor: 100, comprovante: arq("e"), ok: false }])] };
t("etapa: pendente com comprovante = Conferência", etapaServidor(LF_CONF, []) === "conferencia");
t("etapa: pendente sem comprovante = antes da Conferência", etapaServidor(LF_DIREC, []) === "antes");
t("etapa: tudo confirmado = confirmado", etapaServidor(LF_CONFIRMADO, []) === "confirmado");
t("etapa: parte conciliada + parte pendente com comprovante = Conferência", etapaServidor(LF_MISTO, []) === "conferencia");
t("etapa: um pendente sem comprovante segura o acerto antes da Conferência", etapaServidor({ id: "X", linhas: [linha(100, [{ valor: 100, comprovante: arq("f"), ok: false }]), linha(30, [{ valor: 30, ok: false }])] }, []) === "antes");
t("etapa: comprovante no pedido conta", etapaServidor({ id: "X", linhas: [linha(30, [{ valor: 30, ok: false }], { pid: "P1" })] }, [{ id: "d1", pid: "P1", status: "direcionado", comprovante: { nome: "c.jpg" } }]) === "conferencia");
t("etapa: movido à mão para a Conferência vale", etapaServidor({ id: "X", linhas: [linha(30, [{ valor: 30, ok: false }], { pid: "P1" })] }, [{ id: "d1", pid: "P1", status: "direcionado", etapaManual: { et: 2 } }]) === "conferencia");
t("etapa: movido à mão para Direcionados vale sobre o comprovante", etapaServidor({ id: "X", linhas: [linha(30, [{ valor: 30, comprovante: arq("g"), ok: false }], { pid: "P1" })] }, [{ id: "d1", pid: "P1", status: "direcionado", etapaManual: { et: 1 } }]) === "antes");
t("etapa: pedido solto sem comprovante não herda o Confirmado do acerto", etapaServidor({ ...LF_CONFIRMADO, internoId: "" }, [{ id: "d9", pid: "PX", status: "direcionado" }]) === "antes");
t("etapa: pedido cancelado não conta", etapaServidor(LF_CONF, [{ id: "d9", pid: "PX", status: "cancelado" }]) === "conferencia");
t("etapa: acerto sem lançamento, pedido com comprovante = Conferência", etapaServidor({ id: "", semLf: true, dpId: "d1", linhas: [] }, [{ id: "d1", status: "direcionado", comprovante: { nome: "c.jpg" } }]) === "conferencia");
t("etapa: acerto sem lançamento, pedido na fila sem comprovante = antes", etapaServidor({ id: "", semLf: true, dpId: "d1", linhas: [] }, [{ id: "d1", status: "fila" }]) === "antes");

// 4) GUARDA COMPLETA (a mesma função que o servidor chama)
const g = (eu, etapa, vez) => guardaEditarAcerto(eu, etapa, vez);
t("Financeiro na Conferência com a vez: edita", g(FIN, "conferencia", { minha: true, outro: "" }).ok === true);
let x = g(FIN, "conferencia", { minha: false, outro: "" });
t("Financeiro sem Assumir: barrado com o motivo", !x.ok && x.status === 409 && x.erro === MOTIVOS_EDITAR.semVez && /Assumir/.test(x.erro));
x = g(FIN, "conferencia", { minha: false, outro: "Pessoa Financeiro Dois" });
t("outra pessoa com a vez: barrado com o nome dela", !x.ok && x.status === 409 && /Pessoa Financeiro Dois está com este acerto/.test(x.erro));
x = g(FIN, "antes", { minha: true, outro: "" });
t("Financeiro fora da Conferência (fila ou Direcionados): barrado com o motivo", !x.ok && x.status === 403 && x.erro === MOTIVOS_EDITAR.foraConferencia);
x = g(FIN, "confirmado", { minha: true, outro: "" });
t("Financeiro em acerto confirmado: barrado com o motivo", !x.ok && x.status === 403 && x.erro === MOTIVOS_EDITAR.confirmado);
t("lista individual fora da Conferência: vale a permissão antiga", g(INDIVIDUAL, "antes", { minha: false, outro: "" }).ok === true && g(INDIVIDUAL, "confirmado", { minha: false, outro: "" }).ok === true);
x = g(INDIVIDUAL, "antes", { minha: false, outro: "Pessoa Financeiro Um" });
t("lista individual: também não edita o acerto que está com outra pessoa", !x.ok && x.status === 409);
x = g(OUTRO_SETOR, "conferencia", { minha: true, outro: "" });
t("outro setor: barrado mesmo na Conferência e com a vez", !x.ok && x.status === 403 && x.erro === MOTIVOS_EDITAR.semPermissao);

// 5) SERVIDOR DE PONTA A PONTA, sem banco: o lançamento fictício vem do arquivo temporário e a vez da memória do modo simulação.
const semDb = (lf) => !lf.internoId && !lf.pedidoRep && lf.linhas.every((q) => !q.pid);   // sem atendimento, kit e pedido o servidor não consulta o banco
t("lançamentos de teste não levam o servidor ao banco", [LF_CONF, LF_DIREC, LF_CONFIRMADO, LF_MISTO].every(semDb));
fs.writeFileSync(process.env.DECISOES_3110_ARQUIVO, JSON.stringify({ versao: 1, registro: [], overlay: { pag: { lf_LFTESTE_CONF: LF_CONF, lf_LFTESTE_DIREC: LF_DIREC, lf_LFTESTE_OK: LF_CONFIRMADO, lf_LFTESTE_MISTO: LF_MISTO } } }));
const corpo = (id, linhas) => ({ lfId: id, dpId: "AUTO_" + id, vez: "AUTO_" + id, linhas: linhas || [{ manter: true, de: [{ i: 0, j: 0 }] }] });
let r = await ver(FIN, corpo("LFTESTE_CONF"));
t("servidor: Financeiro sem Assumir é barrado (409) com o motivo", r.cod === 409 && r.erro === MOTIVOS_EDITAR.semVez);
t("servidor: Assumir do Financeiro funciona", (await pegarTrava("AUTO_LFTESTE_CONF", FIN)).ok === true);
r = await ver(FIN, corpo("LFTESTE_CONF"));
t("servidor: Financeiro com a vez, na Conferência, passa (nada a mudar = nada gravado)", r.cod === 200 && r.r.ok === true && r.r.igual === true);
r = await ver(FIN2, corpo("LFTESTE_CONF"));
t("servidor: a segunda pessoa é barrada (409) com o nome de quem está com o acerto", r.cod === 409 && /Pessoa Financeiro Um está com este acerto/.test(r.erro));
t("servidor: a segunda pessoa não consegue Assumir enquanto a vez vale", (await pegarTrava("AUTO_LFTESTE_CONF", FIN2)).ok === false);
r = await ver(INDIVIDUAL, corpo("LFTESTE_CONF"));
t("servidor: nem a lista individual edita o acerto que está com outra pessoa", r.cod === 409);
await soltarTrava("AUTO_LFTESTE_CONF", FIN);
t("servidor: soltou, a outra pessoa assume e passa", (await pegarTrava("AUTO_LFTESTE_CONF", FIN2)).ok === true && (await ver(FIN2, corpo("LFTESTE_CONF"))).cod === 200);
await soltarTrava("AUTO_LFTESTE_CONF", FIN2);
await pegarTrava("AUTO_LFTESTE_DIREC", FIN);
r = await ver(FIN, corpo("LFTESTE_DIREC"));
t("servidor: Financeiro fora da Conferência é barrado (403) mesmo com a vez", r.cod === 403 && r.erro === MOTIVOS_EDITAR.foraConferencia);
await soltarTrava("AUTO_LFTESTE_DIREC", FIN);
r = await ver(INDIVIDUAL, corpo("LFTESTE_DIREC"));
t("servidor: fora da Conferência a lista individual continua passando", r.cod === 200 && r.r.igual === true);
await pegarTrava("AUTO_LFTESTE_OK", FIN);
r = await ver(FIN, corpo("LFTESTE_OK", []));
t("servidor: Financeiro em acerto confirmado é barrado (403) com o motivo", r.cod === 403 && r.erro === MOTIVOS_EDITAR.confirmado);
await soltarTrava("AUTO_LFTESTE_OK", FIN);
t("servidor: chave de outro acerto não vale como vez", (await pegarTrava("AUTO_OUTRO_ACERTO", FIN)).ok === true && (await ver(FIN, { ...corpo("LFTESTE_CONF"), vez: "AUTO_OUTRO_ACERTO" })).cod === 409);
await soltarTrava("AUTO_OUTRO_ACERTO", FIN);

// 6) PAGAMENTO CONCILIADO E CONFIRMADO CONTINUAM TRAVADOS (também para quem tem a vez)
t("parte conciliada não é editável; a pendente é", parteEditavel(LF_MISTO, 0, 0) === false && parteEditavel(LF_MISTO, 0, 1) === true);
t("motivo da linha conciliada aparece escrito", /conciliado/i.test(motivoParteTravada(LF_MISTO.linhas[0], LF_MISTO.linhas[0].partes[0])) && motivoParteTravada(LF_MISTO.linhas[0], LF_MISTO.linhas[0].partes[1]) === "");
t("motivo da linha confirmada aparece escrito", /confirmado/i.test(motivoParteTravada(LF_CONFIRMADO.linhas[0], LF_CONFIRMADO.linhas[0].partes[0])));
await pegarTrava("AUTO_LFTESTE_MISTO", FIN);
r = await ver(FIN, corpo("LFTESTE_MISTO", [{ de: [{ i: 0, j: 0 }], forma: "pix", parcelas: 1, valorCent: 4000, data: "", conta: null }, { manter: true, de: [{ i: 0, j: 1 }] }]));
t("servidor: mexer na parte conciliada é recusado (422) com o motivo", r.cod === 422 && /confirmado ou isento não se edita/.test(r.erro));
await soltarTrava("AUTO_LFTESTE_MISTO", FIN);
const ed = aplicarEdicaoAcerto(JSON.parse(JSON.stringify(LF_MISTO)), {}, { linhas: [{ de: [{ i: 0, j: 1 }], forma: "pix", parcelas: 1, valorCent: 9000, data: "", conta: null }] }, { por: nomeDoEditor(FIN), ts: 1000 });
const partesEd = ed.ok ? ed.lf.linhas.reduce((a, q) => a.concat(q.partes || []), []) : [];
t("editar a parte pendente guarda a conciliada como estava", ed.ok && partesEd.some((p) => p.ok === true && p.conc && p.conc.mov[0] === "M1" && p.valor === 50) && partesEd.some((p) => !p.ok && p.valor === 90));
const hist = ed.ok ? ed.lf.edAcerto.hist.slice(-1)[0] : null;
t("alteração registrada com quem editou, a hora, o valor anterior e o novo", !!hist && hist.por === "Pessoa Financeiro Um" && hist.ts === 1000 && JSON.stringify(hist.antes).includes('"valor":100') && /150,00 para 140,00/.test(hist.resumo.join(" ")) && ed.lf.linhas[0].corr.hist[0].por === "Pessoa Financeiro Um" && ed.lf.linhas[0].corr.hist[0].de === 15000 && ed.lf.linhas[0].corr.hist[0].para === 14000);

// 7) CONFIRMAÇÃO DEFINITIVA CONTINUA À PARTE: editar nunca confirma, e a gravação de quem não é a direção não leva o acerto para Confirmados
t("editar não confirma nenhuma parte nem o acerto", ed.ok && ed.lf.conferido === false && partesEd.filter((p) => p.ok).length === 1);
const guardado = { lf_T: { id: "T", linhas: [linha(100, [{ descricao: "Conta A", valor: 100, comprovante: arq("h"), ok: false }])] } };
const novo = JSON.parse(JSON.stringify(guardado)); novo.lf_T.conferido = true; novo.lf_T.linhas[0].partes[0] = { ...novo.lf_T.linhas[0].partes[0], ok: true, confPor: "Pessoa Financeiro Um", confEm: 5 };
const devolvidos = travarConfirmacaoSoMarcus(guardado, novo, ["lf_T"]);
t("confirmação feita por conta do Financeiro é devolvida pelo servidor", devolvidos.length >= 1 && novo.lf_T.linhas[0].partes[0].ok === false && !novo.lf_T.linhas[0].partes[0].confPor && novo.lf_T.conferido !== true);

try { fs.rmSync(pasta, { recursive: true, force: true }); } catch {}
console.log("ok " + ok + ", falhas " + falha); try { await pool.end(); } catch {} process.exit(falha ? 1 : 0);

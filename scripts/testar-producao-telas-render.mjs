// Produção em três telas: renderiza Produção, Estoque e Fechamento por perfil (Diretoria, RH, Rayssa, Sandra, Deysiane, Crisbele) e confere o que cada um vê. Dados de demonstração, nada grava. 01/12/2026
import { createJiti } from "jiti"; import path from "node:path";
const raiz = process.cwd(); const jiti = createJiti(path.join(raiz, "x.js"), { alias: { "@": path.join(raiz, "src") }, interopDefault: true });
const React = (await jiti.import("react")).default || (await jiti.import("react")); const { renderToStaticMarkup } = await jiti.import("react-dom/server");
const { Ctx } = await jiti.import("@/apps/montagem/state/context"); const p = await jiti.import("@/apps/montagem/domain/producao"); const a = await jiti.import("@/apps/montagem/domain/autorizacoes");
const { AbaProdEstoque } = await jiti.import("@/apps/montagem/pages/producao/ProdEstoque"); const { AbaProdFechamento } = await jiti.import("@/apps/montagem/pages/producao/ProdFechamento"); const { AbaProdGrade } = await jiti.import("@/apps/montagem/pages/producao/ProdGrade");
a.definirAutorizacoes({ producao_envio: [16, 17, 28, 42, 43, 59, 32], producao_ver: [38], producao_confere: [16, 17, 28, 11, 59, 38], producao_libera: [16, 17, 28, 38] });
const pr = p.prDemo();
const ver = (Comp, usuario) => { try { return renderToStaticMarkup(React.createElement(Ctx.Provider, { value: { state: { pr, usuario }, dispatch() {} } }, React.createElement(Comp))); } catch (er) { return "ERRO " + er.message; } };
const tem = (h, t) => h.includes(t);
const { AbaProdFechamentoPessoa } = await jiti.import("@/apps/montagem/pages/producao/ProdFechamento"); const { prExemplo } = await jiti.import("@/apps/montagem/domain/producao-fechamento");
let ok = 0, falha = 0; const t = (n, c) => { if (c) { ok++; console.log("  OK   " + n); } else { falha++; console.log("  FALHA " + n); } };
const dir = { e: ver(AbaProdEstoque, 16), f: ver(AbaProdFechamento, 16), g: ver(AbaProdGrade, 16) };
t("Diretoria: Estoque tem os 3 grupos de blocos", tem(dir.e, "Estoque em posse das produtoras") && tem(dir.e, "Notas registradas") && tem(dir.e, "Envio · produção externa") && !dir.e.startsWith("ERRO"));
t("Diretoria: Fechamento abre com seletor Visão e Mês, sem Exemplo", tem(dir.f, "Visão") && tem(dir.f, "Mês") && !tem(dir.f, "Origem") && !tem(dir.f, "Exemplo") && !tem(dir.f, "Refazer") && !dir.f.startsWith("ERRO"));
t("Diretoria: Produção tem o botão Cadastro e + Adicionar lançamento", tem(dir.g, ">Cadastro<") && tem(dir.g, "Adicionar lançamento"));
const rh = { e: ver(AbaProdEstoque, 38), f: ver(AbaProdFechamento, 38), g: ver(AbaProdGrade, 38) };
t("RH (38): Estoque só leitura (sem formulário de envio) mas com notas", tem(rh.e, "Notas registradas") && !tem(rh.e, "Registrar envio") && tem(rh.e, "Estoque em posse das produtoras"));
t("RH: Fechamento com seletor Visão", tem(rh.f, "Visão"));
t("RH: Produção sem botão Cadastro", !tem(rh.g, ">Cadastro<"));
const ray = ver(AbaProdEstoque, 42);
t("Rayssa (só envio): vê Envio e notas, não vê estoque das produtoras", tem(ray, "Registrar envio") && tem(ray, "Notas registradas") && !tem(ray, "Estoque em posse das produtoras"));
const san = ver(AbaProdFechamento, 59);
t("Sandra (confere): Fechamento sem seletor Visão", !tem(san, "Visão") && !san.startsWith("ERRO") && tem(san, "Mês") && !tem(san, "Exemplo"));
const dey = ver(AbaProdFechamento, 11);
t("Deysiane (confere): Fechamento sem seletor Visão", !tem(dey, "Visão") && tem(dey, "Mês") && !tem(dey, "Exemplo"));
const cri = ver(AbaProdEstoque, 60);
t("Crisbele (sem permissão): Estoque recusa", tem(cri, "Somente a diretoria"));
// Fechamento com produção de verdade (dados de exemplo só do teste, mês 2026-12): as duas visões, Consolidado e Por pessoa
const prEx = prExemplo(); const verEx = (props, usuario) => { try { return renderToStaticMarkup(React.createElement(Ctx.Provider, { value: { state: { pr: prEx, usuario }, dispatch() {} } }, React.createElement(AbaProdFechamentoPessoa, Object.assign({ mesInicial: "2026-12" }, props)))); } catch (er) { return "ERRO " + er.message; } };
const cons = verEx({ modo: "consolidado", veValores: true }, 16), pes = verEx({ modo: "pessoa", pessoa: "Dávila (exemplo)", veValores: true }, 16), pesConf = verEx({ modo: "pessoa", pessoa: "Dávila (exemplo)", veValores: false }, 59);
t("Consolidado: indicadores, quem recebe, vencimentos e totais", !cons.startsWith("ERRO") && tem(cons, "Totais de dezembro") && tem(cons, "Quem recebe") && tem(cons, "Vencimentos em aberto") && tem(cons, "Total da produção externa"));
t("Por pessoa: resultados, regra, calendário, produção diária, anteriores, saldo, conferência", !pes.startsWith("ERRO") && tem(pes, "Valores de ") && tem(pes, "Regra de remuneração") && tem(pes, "Calendário de pagamento") && tem(pes, "Produção diária") && tem(pes, "Pagamentos anteriores") && tem(pes, "Saldo de ") && tem(pes, "Conferência dos lotes"));
t("Por pessoa (Diretoria): mostra os pagamentos por ciclo do Financeiro", tem(pes, "Pagamentos da produção"));
t("Por pessoa (quem só confere): sem os blocos de pagamento", !pesConf.startsWith("ERRO") && !tem(pesConf, "Pagamentos da produção") && tem(pesConf, "Conferência dos lotes"));
t("Fechamento: nada de Exemplo na tela operacional", !tem(cons, "Refazer o exemplo") && !tem(cons, "Origem"));

console.log("\n" + ok + " ok, " + falha + " falha(s)"); process.exit(falha ? 1 : 0);

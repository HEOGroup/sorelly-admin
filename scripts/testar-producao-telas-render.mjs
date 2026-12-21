// Produção em três telas: renderiza Produção, Estoque e Fechamento por perfil (Diretoria, RH, Rayssa, Sandra, Deysiane, Crisbele) e confere o que cada um vê. Dados de demonstração, nada grava. 01/12/2026
import { createJiti } from "jiti"; import path from "node:path";
const raiz = process.cwd(); const jiti = createJiti(path.join(raiz, "x.js"), { alias: { "@": path.join(raiz, "src") }, interopDefault: true });
const React = (await jiti.import("react")).default || (await jiti.import("react")); const { renderToStaticMarkup } = await jiti.import("react-dom/server");
const { Ctx } = await jiti.import("@/apps/montagem/state/context"); const p = await jiti.import("@/apps/montagem/domain/producao"); const a = await jiti.import("@/apps/montagem/domain/autorizacoes");
const { AbaProdEstoque } = await jiti.import("@/apps/montagem/pages/producao/ProdEstoque"); const { AbaProdFechamento } = await jiti.import("@/apps/montagem/pages/producao/ProdFechamento"); const { AbaProdRegras } = await jiti.import("@/apps/montagem/pages/producao/ProdRegras"); const { AbaProdGrade } = await jiti.import("@/apps/montagem/pages/producao/ProdGrade");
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
t("Sandra (confere): Visão só com pessoas, sem Geral", tem(san, "Visão") && !tem(san, ">Geral<") && !san.startsWith("ERRO") && tem(san, "Mês") && !tem(san, "Exemplo"));
const dey = ver(AbaProdFechamento, 11);
t("Deysiane (confere): Visão só com pessoas, sem Geral", tem(dey, "Visão") && !tem(dey, ">Geral<") && tem(dey, "Mês") && !tem(dey, "Exemplo"));
const cri = ver(AbaProdEstoque, 60);
t("Crisbele (sem permissão): Estoque recusa", tem(cri, "Somente a diretoria"));
// Fechamento com produção de verdade (dados de exemplo só do teste, mês 2026-12): as duas visões, Consolidado e Por pessoa
const prEx = prExemplo(); const verEx = (props, usuario) => { try { return renderToStaticMarkup(React.createElement(Ctx.Provider, { value: { state: { pr: prEx, usuario }, dispatch() {} } }, React.createElement(AbaProdFechamentoPessoa, Object.assign({ mesInicial: "2026-12" }, props)))); } catch (er) { return "ERRO " + er.message; } };
const cons = verEx({ modo: "geral", veValores: true }, 16), pes = verEx({ modo: "pessoa", pessoa: "Carla (exemplo)", veValores: true }, 16), pesConf = verEx({ modo: "pessoa", pessoa: "Dávila (exemplo)", veValores: false }, 59);
t("Geral: três blocos iguais, produção diária, sem conferência nem liberação", !cons.startsWith("ERRO") && tem(cons, "md:grid-cols-3") && tem(cons, "Resultado da produção") && tem(cons, "Resultado financeiro") && tem(cons, ">Pagamentos<") && tem(cons, "Total pendente") && !tem(cons, "Regras de remuneração") && tem(cons, "Produção diária") && tem(cons, "Funcionária") && !tem(cons, "Mostrar") && !tem(cons, "Resultado por pessoa") && tem(cons, "Total geral") && tem(cons, "Copiar relatório") && !tem(cons, "Pagamentos do ciclo") && !tem(cons, "Liberar para o Financeiro") && !tem(cons, "Retirar liberação") && !tem(cons, "Aguardando liberação") && !tem(cons, "Aguardando o RH") && !tem(cons, "Conferência dos lotes") && !tem(cons, "Situação geral") && !tem(cons, "Conferir pendentes") && !tem(cons, "Reabrir conferidos"));
t("Por pessoa: três blocos (produção, financeiro, pagamentos) e produção detalhada", !pes.startsWith("ERRO") && tem(pes, "md:grid-cols-3") && tem(pes, "Resultado da produção") && tem(pes, "Produção domiciliar") && tem(pes, "Dias com produção") && tem(pes, "Resultado financeiro") && tem(pes, "Modalidade") && tem(pes, "Total geral") && tem(pes, "Resultado financeiro") && tem(pes, "Bônus pela empresa") && tem(pes, "Bônus domiciliar") && tem(pes, "Total devido") && tem(pes, "Total pago") && tem(pes, "Saldo a pagar") && tem(pes, "Total pendente") && tem(pes, ">Pagamentos<") && !tem(pes, "Regras de remuneração") && tem(pes, "Total geral") && !tem(pes, "Calendário de pagamentos") && !tem(pes, "Pagamentos anteriores") && !tem(pes, "Pagamentos pendentes") && !tem(pes, "Liberar para o Financeiro") && !tem(pes, "Retirar liberação") && !tem(pes, "Aguardando liberação") && !tem(pes, "Aguardando o RH") && !tem(pes, "Conferência dos lotes") && !tem(pes, "Situação geral") && !tem(pes, "Conferir pendentes") && !tem(pes, "Reabrir conferidos"));
t("Por pessoa: produção detalhada com as colunas pedidas e sem a coluna Nota", ["Sorelly", "Serenity", "Domiciliar", "Total"].every((c) => tem(pes, c)) && tem(pes, "Produção diária") && !tem(pes, ">Nota<") && !tem(pes, ">Conferência<"));
t("Por pessoa (Diretoria): linhas de pagamento abrem os detalhes", tem(pes, "cursor-pointer"));
t("Por pessoa (quem só confere): abre sem erro e sem botão de conferência", !pesConf.startsWith("ERRO") && tem(pesConf, "Resultado da produção") && !tem(pesConf, "Conferir pendentes"));
t("Aba Regras: Sorelly, Serenity e Externa com R$ 0,30, 08/12, faixas e ciclo 22 a 21; sem quinta nem terça a segunda", (() => { const rg = ver(AbaProdRegras, 16); return !rg.startsWith("ERRO") && ["Sorelly", "Serenity", "Externa", "R$ 0,30", "R$ 0,45", "R$ 25,00", "Entrega do dia 22 ao dia 21", "Dia 21 encerra a competência", "08/12/2026", "Crisbele"].every((c) => tem(rg, c)) && !tem(rg, "quinta") && !tem(rg, "terça a segunda"); })());
t("Fechamento: sem Exemplo, sem tabela ITEM e VALOR", !tem(cons, "Refazer o exemplo") && !tem(cons, ">Item<") && !tem(pes, ">Item<"));

// REGRESSÃO (02/12/2026): o menu do setor Produção tem SÓ três telas (Produção, Estoque, Fechamento); as seis antigas não voltam
const { SETORES } = await jiti.import("@/apps/montagem/navigation/setores"); const setorProd = SETORES.filter((x) => x.id === "producao")[0];
const menuProd = (setorProd.menu || []).map((m) => m.aba), telasProd = [].concat(...setorProd.areas.map((ar) => ar.telas));
t("Menu da Produção: Produção, Estoque, Fechamento e Regras", JSON.stringify(menuProd) === JSON.stringify(["producao", "prodestoque", "prodfechamento", "prodregras"]) && telasProd.length === 4);

console.log("\n" + ok + " ok, " + falha + " falha(s)"); process.exit(falha ? 1 : 0);

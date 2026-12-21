// Produção em TRÊS telas (Marcus, 01/12/2026): Produção, Estoque, Fechamento. Confere menu, endereços antigos e o acesso de quem tinha as telas antigas. Nada grava no servidor.
import { createJiti } from "jiti"; import path from "node:path";
const raiz = process.cwd(); const jiti = createJiti(path.join(raiz, "x.js"), { alias: { "@": path.join(raiz, "src") }, interopDefault: true });
const perfis = await jiti.import("@/apps/montagem/navigation/perfis"); const sl = await jiti.import("@/apps/montagem/router/slugs"); const ab = await jiti.import("@/apps/montagem/navigation/abas"); const st = await jiti.import("@/apps/montagem/navigation/setores");
let ok = 0, falha = 0; const t = (nome, cond, extra) => { if (cond) { ok++; console.log("  OK   " + nome); } else { falha++; console.log("  FALHA " + nome + (extra ? " · " + extra : "")); } };
const ids = ab.ABAS.map((a) => a[0]);
const setor = st.SETORES.find((s) => s.id === "producao"); const telas = setor.areas.flatMap((a) => a.telas.map((x) => x.aba));
t("o setor tem as três telas e a aba Regras (20/12/2026: a aba Regras entrou na v0.21.629)", telas.join(",") === "producao,prodestoque,prodfechamento,prodregras", telas.join(","));
t("as seis telas antigas saíram das abas, as três existem", ["prodcasa", "prodpagproducao", "prodnotas", "prodfunc", "prodcod", "prodpag"].every((k) => !ids.includes(k)) && ["producao", "prodestoque", "prodfechamento"].every((k) => ids.includes(k)));
t("endereços novos", sl.ENDERECO_DA_ABA.producao === "producao/resumo" && sl.ENDERECO_DA_ABA.prodestoque === "producao/estoque" && sl.ENDERECO_DA_ABA.prodfechamento === "producao/fechamento");
t("link antigo de Produção externa abre o Estoque", sl.caminhoNovoDoAntigo("/producao-casa") === "/producao/estoque");
t("link antigo de Envio e devolução abre o Estoque", sl.caminhoNovoDoAntigo("/producao-envio-e-devolucao") === "/producao/estoque");
t("link antigo de Pagamento por produção abre o Fechamento", sl.caminhoNovoDoAntigo("/producao-pagamento-por-producao") === "/producao/fechamento");
t("link antigo do Cadastro abre a Produção", sl.caminhoNovoDoAntigo("/producao-funcionarias") === "/producao/resumo");
const l = perfis.comAbasProducao(["producao", "prodnotas"]); t("quem tinha Envio e devolução abre o Estoque", l.includes("prodestoque") && l.includes("prodnotas") && !l.includes("prodfechamento"));
const l2 = perfis.comAbasProducao(["prodpagproducao"]); t("quem tinha Pagamento por produção abre o Fechamento", l2.includes("prodfechamento") && !l2.includes("prodestoque"));
const l3 = perfis.comAbasProducao(["prodfechamento", "prodcasa"]); t("sem repetir tela", l3.filter((k) => k === "prodfechamento").length === 1 && l3.includes("prodestoque"));
t("lista vazia ou nula não quebra", perfis.comAbasProducao(null) === null && perfis.comAbasProducao([]).length === 0);
console.log("\n" + ok + " ok, " + falha + " falha(s)"); process.exit(falha ? 1 : 0);

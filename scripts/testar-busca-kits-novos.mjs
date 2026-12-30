// TESTE (30/12/2026): busca do quadro de Kits novos acha a revendedora com o nome inteiro, fora de ordem, pelo telefone formatado ou pelo código.
// Dados INVENTADOS, em memória. Uso: node scripts/testar-busca-kits-novos.mjs (saída 1 = falha).
import { createJiti } from "jiti"; import path from "node:path";
const raiz = process.cwd();
const jiti = createJiti(path.join(raiz, "x.js"), { alias: { "@": path.join(raiz, "src") }, interopDefault: true });
const { bateBusca: b, filtrar } = await jiti.import("@/apps/kits-novos/components/filtros");
let ok = 0, bad = 0; const t = (n, c) => { if(c){ ok++; console.log("  OK   "+n); } else { bad++; console.log("  FALHA "+n); } };

const curto = { nome: "Maria Souza", bai: "Centro", cid: "Curitiba", prof: "Manicure", rep: "Rep Teste", tel: "41999990000", dm: { cod: "012345" } };
const outra = { nome: "Maria Oliveira", bai: "Boqueirão", cid: "Curitiba", prof: "", rep: "", tel: "41988887777" };
const uma = { nome: "Joana", bai: "Água Verde", cid: "Curitiba", prof: "", rep: "", tel: "" };

t("nome curto do cartão: como antes", b(curto, "maria souza"));
t("nome inteiro digitado acha o cartão de nome curto (modo solto)", b(curto, "Ana Maria de Souza Lima", true));
t("sem acento e maiúscula", b(curto, "MARIA SOUZA"));
t("fora de ordem", b(curto, "souza maria"));
t("pedaço de palavra", b(curto, "mari sou"));
t("telefone formatado", b(curto, "(41) 99999-0000"));
t("telefone sem DDD", b(curto, "99999-0000"));
t("código da DevMaster com ou sem zeros", b(curto, "12345") && b(curto, "012345"));
t("bairro continua achando", b(curto, "centro"));
t("nome inteiro de outra pessoa não acha", !b(outra, "Ana Maria de Souza Lima", true));
t("sobrenome diferente não acha", !b(curto, "Maria Oliveira"));
t("cartão de um nome só não acha pelo nome inteiro de outra", !b(uma, "Joana Ribeiro", true));
t("cartão de um nome só: nome digitado igual acha", b(uma, "joana"));
t("palavra que não existe não acha", !b(curto, "maria pereira"));
t("busca vazia mostra tudo", b(curto, "") && b(curto, "   "));

t("pedaço no meio da palavra não acha (ana não acha Mariana)", !b({ nome: "Mariana Costa", bai: "", cid: "", prof: "", rep: "", tel: "" }, "costa ana"));
t("modo normal não usa a regra do nome curto", !b(curto, "Ana Maria de Souza Lima"));
const so = (busca, dados) => filtrar({ dados, filtro: { busca } }).map((c) => c.nome);
const longo = { nome: "Ana Maria de Souza Lima", bai: "", cid: "Curitiba", prof: "", rep: "", tel: "" };
t("quadro: nome inteiro que existe mostra só ele", JSON.stringify(so("Ana Maria de Souza Lima", [curto, outra, longo])) === JSON.stringify(["Ana Maria de Souza Lima"]));
t("quadro: nome inteiro sem cartão igual cai no nome curto", JSON.stringify(so("Ana Maria de Souza Lima", [curto, outra])) === JSON.stringify(["Maria Souza"]));

console.log("\n" + ok + " ok, " + bad + " falha(s)");
process.exit(bad ? 1 : 0);

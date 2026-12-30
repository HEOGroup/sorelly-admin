// TESTE (29/12/2026): a resposta da IA na leitura de comprovante (src/server/json-da-ia.js). Dados INVENTADOS. Não abre banco, rede nem IA.
// Uso: node scripts/testar-json-da-ia.mjs
import { formaDaResposta, objetoDaResposta } from "../src/server/json-da-ia.js";
let ok = 0, falha = 0;
const t = (nome, cond, extra) => { if (cond) { ok++; console.log("  ok    " + nome); } else { falha++; console.log("  FALHA " + nome + (extra === undefined ? "" : "  → " + JSON.stringify(extra))); } };
const base = { legivel: true, valor: 100.5, data: "2026-01-02", modalidade: "pix", beneficiario: { nome: "LOJA FICTICIA LTDA", doc: "**.**1.234/0001-**" }, txid: "E000TESTE" };
const j = JSON.stringify(base);
const antigo = (texto) => { try { return JSON.parse(texto.slice(texto.indexOf("{"), texto.lastIndexOf("}") + 1)); } catch (x) { return null; } };

console.log("1. o que já funcionava continua igual");
for (const [nome, texto] of [["só o JSON", j], ["JSON com cerca", "```json\n" + j + "\n```"], ["texto antes e depois", "Segue a leitura:\n" + j + "\nFim."], ["JSON indentado", JSON.stringify(base, null, 2)]]) {
  const r = objetoDaResposta(texto); t(nome, JSON.stringify(r.obj) === j && JSON.stringify(antigo(texto)) === j && r.motivo === "", r);
}
console.log("2. desvios de forma que derrubavam a leitura");
{
  const quebrado = j.replace('"E000TESTE"', '"E000TES\nTE"');
  t("o jeito antigo falhava com quebra de linha dentro do valor", antigo(quebrado) === null);
  const r = objetoDaResposta(quebrado); t("quebra de linha dentro do valor: lê e mantém o que estava impresso", r.obj && r.obj.txid === "E000TES\nTE" && r.obj.valor === 100.5, r);
  const tab = objetoDaResposta(j.replace("LOJA FICTICIA", "LOJA\tFICTICIA")); t("tabulação dentro do valor", tab.obj && tab.obj.beneficiario.nome === "LOJA\tFICTICIA LTDA", tab);
  const virg = '{"legivel":true,"valor":10,"beneficiario":{"nome":"A, B}",},}'; t("o jeito antigo falhava com vírgula sobrando", antigo(virg) === null);
  const rv = objetoDaResposta(virg); t("vírgula sobrando sai; vírgula e chave dentro das aspas ficam", rv.obj && rv.obj.valor === 10 && rv.obj.beneficiario.nome === "A, B}", rv);
  const prosa = "Campos {entre chaves} citados no texto. " + j + " Observação: {nada}."; t("o jeito antigo falhava com chaves no texto em volta", antigo(prosa) === null);
  t("chaves no texto em volta não atrapalham", JSON.stringify(objetoDaResposta(prosa).obj) === j);
  t("o mesmo objeto repetido vale uma vez", JSON.stringify(objetoDaResposta(j + "\n" + j).obj) === j);
  t("aspas escapadas e chave dentro do valor", objetoDaResposta('{"legivel":true,"obs":"disse \\"ok\\" {x}"}').obj.obs === 'disse "ok" {x}');
}
console.log("3. o que continua fora do formato (nunca adivinha)");
{
  const dois = objetoDaResposta(j + "\n" + JSON.stringify(Object.assign({}, base, { valor: 999 })));
  t("dois objetos diferentes: não escolhe", dois.obj === null && dois.motivo === "mais de um objeto" && dois.objetos === 2, dois);
  t("sem objeto", objetoDaResposta("Não consegui ler o documento.").motivo === "sem objeto" && objetoDaResposta("").obj === null && objetoDaResposta(null).obj === null);
  t("resposta cortada (chave que não fecha)", objetoDaResposta('{"legivel":true,"valor":10,"beneficiario":{"nome":"A').obj === null);
  t("lista não é objeto", objetoDaResposta("[1,2,3]").obj === null);
  t("objeto com erro de verdade continua inválido", objetoDaResposta('{"legivel":verdadeiro}').motivo === "json inválido");
  t("nada é completado: campo que não veio continua faltando", objetoDaResposta('{"legivel":true}').obj.valor === undefined);
}
console.log("4. a forma da resposta que não serviu (sem conteúdo)");
{
  const txt = "Nome do cliente fictício " + j + JSON.stringify({ legivel: false }), r = objetoDaResposta(txt), f = formaDaResposta(txt, "end_turn", r);
  t("traz parada, tamanho, objetos e motivo", f === "parada=end_turn; tamanho=" + txt.length + "; objetos=2; motivo=mais de um objeto; cerca=não", f);
  t("não traz o texto da resposta", !/fict|LOJA|100\.5/.test(f));
  t("cabe no erro da fila", formaDaResposta("x".repeat(5000), "max_tokens", objetoDaResposta("x")).length <= 76);
}
console.log("\n" + ok + " ok, " + falha + " falha(s)");
process.exit(falha ? 1 : 0);

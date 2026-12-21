// TESTE: "CONFIRMAR EXIGE O ARQUIVO DE VERDADE" LIGADO NA GRAVAÇÃO (20/12/2026, rodada do Direcionar, pedido H 5.6).
// A regra pura (src/server/trava-confirmar-anexo.js) já tinha teste. Este confere que a GRAVAÇÃO do módulo pag (src/server/estado-modulo.js, gravarComCliente) chama a regra:
// confirmar parte de Pix, cartão ou link cujo arquivo NÃO EXISTE no banco volta ao que estava; se a consulta falhar, a confirmação passa (a gravação nunca cai por causa da conferência).
// Dados INVENTADOS, tudo em memória: nada de banco real, nada de rede, nada de .env. Uso: node --import ./scripts/lib/alias-src.mjs scripts/testar-confirmar-anexo-ligado.mjs   (saída 1 = falhou)
import { createJiti } from "jiti";
import fs from "node:fs"; import path from "node:path";
const raiz = process.env.BASE || process.cwd();
delete process.env.SIMULACAO_ACERTOS; delete process.env.DATABASE_URL;
const jiti = createJiti(path.join(raiz, "x.js"), { alias: { "@": path.join(raiz, "src") }, interopDefault: true });
const { gravarComCliente } = await jiti.import("@/server/estado-modulo");
let ok = 0, falhou = 0;
const t = (n, c, x) => { if (c) { ok++; console.log("  ok      " + n); } else { falhou++; console.log("  FALHOU  " + n + (x !== undefined ? " -> " + JSON.stringify(x).slice(0, 500) : "")); } };
const copia = (v) => JSON.parse(JSON.stringify(v));
const avisos = [], avisoDoNode = console.warn; console.warn = (...a) => { avisos.push(a.join(" ")); if (process.env.VER) avisoDoNode(...a); };

const id = (c) => "ar_" + c.repeat(32), link = (c) => "/api/arquivo/" + id(c) + ".jpg";
function banco(pag, arquivos, opc) {
  const b = { pag: copia(pag), versao: 1, feitas: [], arquivos: new Set(arquivos || []), quebrar: !!(opc && opc.quebrar) };
  b.cliente = () => ({ async query(sql, p) {
    const q = String(typeof sql === "string" ? sql : sql.text).replace(/\s+/g, " ").trim(); b.feitas.push(q.slice(0, 70));
    if (/^select id from sorelly\.anexo_modulo where id = any/i.test(q)) { if (b.quebrar) throw new Error("banco fora do ar (simulado)"); return { rows: p[0].filter((x) => b.arquivos.has(x)).map((x) => ({ id: x })) }; }
    if (/^select \(select coalesce\(jsonb_object_agg\(e\.key, e\.value\)/i.test(q) && p && p[0] === "pag" && Array.isArray(p[1])) { const parte = {}; p[1].forEach((k) => { if (k in b.pag) parte[k] = copia(b.pag[k]); }); return { rows: [{ parte, versao: b.versao }] }; }
    if (/^update sorelly\.estado_modulo set conteudo/i.test(q)) { Object.assign(b.pag, JSON.parse(p[1])); b.versao++; return { rows: [{ versao: b.versao }] }; }
    return { rows: [], rowCount: 0 };
  }, release() {} });
  b.gravar = async (chegou, saida) => { const s = saida || {}; const versao = await gravarComCliente(b.cliente(), "pag", copia(chegou), "chaves", "teste", undefined, s); return { versao, saida: s }; };
  return b;
}
const parte = (x) => Object.assign({ descricao: "PIX - CONTA TESTE", valor: 100, ok: false, comprovante: null }, x);
const lanc = (linhas) => ({ id: "LFT1", origem: "interno", nome: "Cliente Teste", conferido: false, linhas });
const linha = (forma, partes, x) => Object.assign({ tipo: "pagamento", forma, valor: partes.reduce((s, q) => s + q.valor, 0), pid: "p_" + forma, enviada: true, partes }, x);
const confirmar = (lf, i, j) => { const n = copia(lf); n.linhas[i].partes[j || 0] = Object.assign({}, n.linhas[i].partes[j || 0], { ok: true, confPor: "16", confEm: 9 }); return n; };
const K = "lf_LFT1";

console.log("1) arquivo que existe: a confirmação passa");
{
  const g = lanc([linha("pix", [parte({ comprovante: { nome: "a.jpg", url: link("a") } })])]), b = banco({ [K]: g }, [id("a")]);
  const r = await b.gravar({ [K]: confirmar(g, 0) });
  t("a parte fica confirmada no banco", b.pag[K].linhas[0].partes[0].ok === true && b.pag[K].linhas[0].partes[0].confPor === "16", b.pag[K].linhas[0].partes[0]);
  t("nada é devolvido à tela", !(r.saida.devolver && K in r.saida.devolver), r.saida);
  t("a conferência do arquivo rodou dentro da gravação (uma consulta, com ponto de retorno)", b.feitas.filter((q) => /anexo_modulo/.test(q)).length === 1 && b.feitas.some((q) => /^savepoint anexo_existe/.test(q)) && b.feitas.some((q) => /^release savepoint anexo_existe/.test(q)), b.feitas);
}
console.log("2) arquivo que NÃO existe: a confirmação volta");
{
  const g = lanc([linha("pix", [parte({ comprovante: { nome: "a.jpg", url: link("a") } })]), linha("credito", [parte({ descricao: "CRÉDITO", valor: 50, comprovante: { nome: "b.jpg", url: link("b") } })])]), b = banco({ [K]: g }, [id("b")]), a0 = avisos.length;
  let n = confirmar(g, 0); n = confirmar(n, 1); n.conferido = true; n.conferidoPor = "16";
  const r = await b.gravar({ [K]: n });
  t("a parte cujo arquivo não existe NÃO fica confirmada", b.pag[K].linhas[0].partes[0].ok === false && b.pag[K].linhas[0].partes[0].confPor === undefined, b.pag[K].linhas[0].partes[0]);
  t("o comprovante (o link) continua na parte: nada se perde", (b.pag[K].linhas[0].partes[0].comprovante || {}).url === link("a"));
  t("a outra parte, com arquivo que existe, fica confirmada", b.pag[K].linhas[1].partes[0].ok === true);
  t("o lançamento não fica conferido (sobrou parte sem confirmar)", b.pag[K].conferido === false && b.pag[K].conferidoPor === undefined, { c: b.pag[K].conferido });
  t("a tela recebe de volta o lançamento como ficou", !!r.saida.devolver && !!r.saida.devolver[K] && r.saida.devolver[K].linhas[0].partes[0].ok === false, r.saida.devolver);
  t("o registro do servidor avisa", avisos.slice(a0).some((x) => /\[confirmar exige o arquivo\]/.test(x) && x.includes(K)), avisos.slice(a0));
}
console.log("3) a consulta falha: a confirmação passa (a gravação nunca cai por causa da conferência)");
{
  const g = lanc([linha("pix", [parte({ comprovante: { nome: "a.jpg", url: link("a") } })])]), b = banco({ [K]: g }, [], { quebrar: true }), a0 = avisos.length;
  let erro = null, r = null; try { r = await b.gravar({ [K]: confirmar(g, 0) }); } catch (e) { erro = e; }
  t("a gravação não cai", !erro && !!r && r.versao === 2, erro && erro.message);
  t("a confirmação entra como chegou", b.pag[K].linhas[0].partes[0].ok === true, b.pag[K].linhas[0].partes[0]);
  t("a transação volta ao ponto de retorno e termina com commit", b.feitas.some((q) => /^rollback to savepoint anexo_existe/.test(q)) && b.feitas[b.feitas.length - 1] === "commit", b.feitas.slice(-4));
  t("o registro do servidor diz que a conferência não rodou", avisos.slice(a0).some((x) => /\[confirmar exige o arquivo\] conferência não rodou/.test(x)), avisos.slice(a0));
}
console.log("4) o que não é conferido aqui segue como antes");
{
  const g = lanc([linha("pix", [parte()]), linha("dinheiro", [parte({ descricao: "DINHEIRO", valor: 30 })]), linha("link", [parte({ descricao: "LINK", valor: 20, comprovante: { nome: "antigo.pdf" } })]), linha("debito", [parte({ descricao: "DÉBITO", valor: 10, comprovante: { nome: "c.jpg", url: link("c") }, extras: [{ nome: "d.jpg", url: link("d"), rep: true }] })])]);
  const b = banco({ [K]: g }, [id("d")]);
  let n = confirmar(g, 0); n = confirmar(n, 1); n = confirmar(n, 2); n = confirmar(n, 3);
  const r = await b.gravar({ [K]: n });
  t("[regressão] Pix sem nenhum comprovante continua barrado pela trava de antes", b.pag[K].linhas[0].partes[0].ok === false);
  t("dinheiro confirma sem arquivo", b.pag[K].linhas[1].partes[0].ok === true);
  t("comprovante em formato antigo (só o nome): não dá para conferir, a confirmação passa", b.pag[K].linhas[2].partes[0].ok === true);
  t("parte com dois arquivos em que UM existe: a confirmação passa", b.pag[K].linhas[3].partes[0].ok === true, r.saida.devolver);
  const g2 = lanc([linha("pix", [parte({ ok: true, confPor: "16", comprovante: { nome: "z.jpg", url: link("e") } })])]), b2 = banco({ [K]: g2 }, []);
  const n2 = copia(g2); n2.obs = "anotação"; await b2.gravar({ [K]: n2 });
  t("o que já estava confirmado não é desfeito (sem consulta nenhuma)", b2.pag[K].linhas[0].partes[0].ok === true && b2.pag[K].obs === "anotação" && !b2.feitas.some((q) => /anexo_modulo/.test(q)));
  const g3 = lanc([linha("pix", [parte({ comprovante: { nome: "a.jpg", url: link("a") } })])]), b3 = banco({ [K]: g3 }, []), n3 = confirmar(g3, 0); n3.linhas[0].partes[0].conc = { em: 5, titulo: "1" };
  await b3.gravar({ [K]: n3 });
  t("confirmação por conciliação passa", b3.pag[K].linhas[0].partes[0].ok === true);
  const b4 = banco({ [K]: g3 }, []); await b4.gravar({ [K]: Object.assign(copia(g3), { obs: "só texto" }) });
  t("gravação que não confirma nada não faz a consulta", !b4.feitas.some((q) => /anexo_modulo|anexo_existe/.test(q)), b4.feitas);
}
console.log("5) ordem na gravação");
{
  const txt = fs.readFileSync(path.join(raiz, "src/server/estado-modulo.js"), "utf8"), iSem = txt.indexOf("travarConfirmacaoSemComprovante(guardado, novo, chaves)"), iArq = txt.indexOf("travarConfirmacaoAnexoInexistente("), iRep = txt.indexOf("tirarPartesRepetidas(", iSem);
  t("a conferência do arquivo vem logo depois da trava \"confirmar exige comprovante\" e antes de gravar", iSem > 0 && iArq > iSem && (iRep < 0 || iArq < iRep) && txt.indexOf("update sorelly.estado_modulo set conteudo") > iArq, { iSem, iArq, iRep });
}
console.log(falhou ? "\nCONFIRMAR EXIGE O ARQUIVO (ligado): " + ok + " ok, " + falhou + " FALHOU" : "\nCONFIRMAR EXIGE O ARQUIVO (ligado): " + ok + " ok, 0 FALHOU");
process.exit(falhou ? 1 : 0);

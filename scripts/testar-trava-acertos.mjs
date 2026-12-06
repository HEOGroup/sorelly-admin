// Teste da trava dos acertos repetidos no servidor (src/server/trava-acertos.js; diretoria, 05/12/2026; auditoria dos acertos, item D3).
// Só memória: o "banco" é um objeto e a consulta é simulada. Não toca em banco, servidor nem acerto real.
// Rodar: node scripts/testar-trava-acertos.mjs
import { acertosInternosQueChegaram, tirarRepetidos, tirarOrfaos, parciaisQueChegaram, protegerAcertosRepetidos } from "../src/server/trava-acertos.js";
import { aplicar, diff } from "../src/apps/montagem/lib/estado-patch.js";

let ok = 0, falhas = 0;
const confere = (nome, cond, extra) => { if (cond) ok++; else { falhas++; console.log("FALHOU: " + nome + (extra ? " -> " + extra : "")); } };
const acerto = (id, internoId, extra) => Object.assign({ id, internoId, tipo: "acerto", origem: "interno", rev: "Rev " + internoId, valorDevido: 650, pagamentos: [] }, extra);

// "banco": conteúdo do módulo aci. consulta() responde as duas perguntas que a trava faz, como o Postgres faria.
function banco(conteudo) {
  const consulta = async (sql, params) => {
    if (sql.includes("unnest")) return { rows: params[0].filter((k) => k in conteudo).map((k) => ({ chave: k })) };
    return { rows: Object.keys(conteudo).filter((k) => k.startsWith("a_") && conteudo[k] && typeof conteudo[k] === "object" && conteudo[k].tipo === "acerto" && params[0].includes(conteudo[k].internoId) && !conteudo[k]._apagado && !conteudo[k].cancelado).map((k) => ({ chave: k, interno: conteudo[k].internoId })) };
  };
  // grava como a rota: trava primeiro, depois aplica o que sobrou
  const gravar = async (chegou, modo) => { const tirados = await protegerAcertosRepetidos(chegou, modo, consulta); Object.keys(chegou).forEach((k) => { conteudo[k] = modo === "patch" ? aplicar(conteudo[k], chegou[k]) : chegou[k]; }); return tirados; };
  return { conteudo, gravar };
}
const quantos = (c, interno) => Object.keys(c).filter((k) => c[k] && c[k].tipo === "acerto" && c[k].internoId === interno).length;

// 1. primeiro acerto do atendimento entra
{ const b = banco({}); const t = await b.gravar({ a_AC1: { $set: acerto("AC1", "IRV1") } }, "patch");
  confere("primeiro acerto entra", t.length === 0 && quantos(b.conteudo, "IRV1") === 1); }

// 2. segundo acerto do MESMO atendimento, em outra chave, não entra (o caso de 30/11: dois cliques, duas telas)
{ const b = banco({ a_AC1: acerto("AC1", "IRV1") }); const t = await b.gravar({ a_AC2: { $set: acerto("AC2", "IRV1") } }, "patch");
  confere("repetido não entra", quantos(b.conteudo, "IRV1") === 1 && !("a_AC2" in b.conteudo), JSON.stringify(Object.keys(b.conteudo)));
  confere("a trava diz qual já existe", t.length === 1 && t[0].chave === "a_AC2" && t[0].ja === "a_AC1" && t[0].internoId === "IRV1"); }

// 3. tela antiga ({chaves}, registro inteiro) também é barrada
{ const b = banco({ a_AC1: acerto("AC1", "IRV1") }); await b.gravar({ a_AC9: acerto("AC9", "IRV1") }, "chaves");
  confere("repetido de tela antiga não entra", quantos(b.conteudo, "IRV1") === 1); }

// 4. atualizar o MESMO registro passa (confirmar pagamento, conferir recebimento)
{ const guard = acerto("AC1", "IRV1"); const b = banco({ a_AC1: guard });
  const novo = Object.assign({}, guard, { recebimento: { ok: true } }); const t = await b.gravar({ a_AC1: diff(guard, novo) }, "patch");
  confere("edição do mesmo registro passa", t.length === 0 && b.conteudo.a_AC1.recebimento.ok === true && b.conteudo.a_AC1.internoId === "IRV1");
  const t2 = await b.gravar({ a_AC1: { $set: Object.assign({}, novo, { obs: "x" }) } }, "patch");
  confere("regravar o mesmo registro inteiro passa", t2.length === 0 && b.conteudo.a_AC1.obs === "x"); }

// 5. outro atendimento entra; acerto de representante (sem internoId) não é olhado
{ const b = banco({ a_AC1: acerto("AC1", "IRV1") }); const t = await b.gravar({ a_AC2: { $set: acerto("AC2", "IRV2") }, a_AC3: { $set: { id: "AC3", tipo: "acerto", kitId: "K1", rev: "Rev K" } }, a_AC4: { $set: { id: "AC4", tipo: "acerto", kitId: "K1", rev: "Rev K" } } }, "patch");
  confere("outro atendimento entra", t.length === 0 && quantos(b.conteudo, "IRV2") === 1);
  confere("acerto sem atendimento interno não é barrado aqui", "a_AC3" in b.conteudo && "a_AC4" in b.conteudo); }

// 6. dois repetidos na MESMA gravação: fica um só (a menor chave = o mais antigo, "AC" + hora)
{ const b = banco({}); const t = await b.gravar({ a_AC1796000000002: { $set: acerto("AC1796000000002", "IRV5") }, a_AC1796000000001: { $set: acerto("AC1796000000001", "IRV5") } }, "patch");
  confere("mesma gravação: um só", quantos(b.conteudo, "IRV5") === 1 && "a_AC1796000000001" in b.conteudo && t.length === 1 && t[0].chave === "a_AC1796000000002"); }

// 7. acerto guardado cancelado ou apagado não segura o atendimento
{ const b = banco({ a_AC1: acerto("AC1", "IRV1", { cancelado: true }) }); const t = await b.gravar({ a_AC2: { $set: acerto("AC2", "IRV1") } }, "patch");
  confere("cancelado não barra o novo", t.length === 0 && "a_AC2" in b.conteudo);
  const b2 = banco({ a_AC1: { _apagado: true } }); const t2 = await b2.gravar({ a_AC2: { $set: acerto("AC2", "IRV1") } }, "patch");
  confere("apagado não barra o novo", t2.length === 0 && "a_AC2" in b2.conteudo); }

// 8. o que já está repetido no banco NÃO é mexido (os 15 registros antigos ficam para a análise da diretoria); um terceiro não entra
{ const b = banco({ a_AC1: acerto("AC1", "IRV1"), a_AC2: acerto("AC2", "IRV1") }); const antes = JSON.stringify(b.conteudo);
  const t = await b.gravar({ a_AC3: { $set: acerto("AC3", "IRV1") } }, "patch");
  confere("antigos intactos e terceiro barrado", JSON.stringify(b.conteudo) === antes && t.length === 1 && t[0].ja === "a_AC1"); }

// 9. a tela que teve o repetido recusado edita o registro que só ela tem: a diferença parcial não cria pedaço de acerto
{ const b = banco({ a_AC1: acerto("AC1", "IRV1") }); const local = acerto("AC2", "IRV1");
  const t = await b.gravar({ a_AC2: diff(local, Object.assign({}, local, { recebimento: { ok: true } })) }, "patch");
  confere("edição de registro que o servidor não tem não entra", !("a_AC2" in b.conteudo) && t.length === 1 && t[0].ja === "sem registro no servidor");
  confere("parciais só em modo patch", parciaisQueChegaram({ a_AC2: { recebimento: {} } }, "chaves").length === 0);
  const ch = { a_X: { $o: { obs: { $set: "a" } } }, a_Y: { $o: { obs: { $set: "b" } } }, outro: { $o: {} } }; const fora = tirarOrfaos(ch, "patch", ["a_X"]);
  confere("tirarOrfaos tira só a chave a_ que não existe", fora.length === 1 && fora[0] === "a_Y" && "a_X" in ch && "outro" in ch); }

// 10. gravação sem acerto interno não consulta o banco
{ let chamadas = 0; const t = await protegerAcertosRepetidos({ cfg: { $set: 1 }, a_AC3: { $set: { id: "AC3", tipo: "acerto", kitId: "K1" } } }, "patch", async () => { chamadas++; return { rows: [] }; });
  confere("sem acerto interno, sem consulta", chamadas === 0 && t.length === 0);
  confere("leitura do que chegou", acertosInternosQueChegaram({ a_AC1: { $set: acerto("AC1", "IRV1") }, x: 1 }, "patch").length === 1 && tirarRepetidos({}, "patch", []).length === 0); }

console.log("\nRESUMO: " + ok + " certos, " + falhas + " errados"); if (falhas) process.exit(1);

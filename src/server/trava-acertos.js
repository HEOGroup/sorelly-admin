// TRAVA DOS ACERTOS REPETIDOS DO ATENDIMENTO INTERNO (diretoria, 05/12/2026; auditoria dos acertos, item D3).
// O que aconteceu: o mesmo atendimento (internoId) foi gravado 2 a 5 vezes em 11/11, 13/11 e 30/11/2026 (10 atendimentos, 15 registros a mais).
// Cada gravação cria um registro novo ("AC" + hora) e a trava da tela (state/reducer.js, INT_ACERTO_REGISTRAR) depende da lista de acertos que o navegador tem carregada.
// Aqui o servidor é a última conferência: um acerto NOVO de um atendimento que JÁ TEM acerto gravado em outra chave não entra. O primeiro registro fica como está.
// Não apaga nem altera nada que já está guardado (os 15 registros antigos ficam para a análise da diretoria). Atualizar o MESMO registro (mesma chave) passa sempre.
// ATÔMICA (05/12/2026, 2ª etapa): a rota chama esta conferência DENTRO da transação da gravação (parâmetro `antes` de gravarModulo, src/server/estado-modulo.js),
// com a linha do módulo travada (select ... for update). Duas gravações no mesmo instante passam uma de cada vez: a segunda só confere depois que a primeira gravou.
// Teste de concorrência: scripts/testar-trava-acertos-atomica.mjs.
// Este arquivo não abre o banco: a rota entrega a função de consulta. Assim o teste (scripts/testar-trava-acertos.mjs) roda só em memória.
import { aplicar } from "../apps/montagem/lib/estado-patch.js";

const objeto = (v) => !!v && typeof v === "object" && !Array.isArray(v);
const vivo = (v) => objeto(v) && !v._apagado && !v.cancelado;

// valor completo de uma chave que chegou: {chaves} traz o registro inteiro; {patches} traz a diferença (registro novo = diferença sobre o vazio)
function valorQueChegou(v, modo) {
  if (modo !== "patch") return v;
  try { return aplicar(undefined, v); } catch { return null; }
}
// acertos de atendimento interno que vieram nesta gravação: [{chave, internoId}]
export function acertosInternosQueChegaram(chegou, modo) {
  const out = [];
  Object.keys(chegou || {}).forEach((k) => {
    if (!k.startsWith("a_")) return;
    const v = valorQueChegou(chegou[k], modo);
    if (vivo(v) && v.tipo === "acerto" && v.internoId) out.push({ chave: k, internoId: String(v.internoId) });
  });
  return out;
}
// PURA: tira de `chegou` o acerto novo cujo atendimento já tem acerto em OUTRA chave (guardada no banco, ou anterior nesta mesma gravação). Devolve o que tirou.
// guardados = [{chave, internoId}] que já existem no banco para os atendimentos desta gravação.
export function tirarRepetidos(chegou, modo, guardados) {
  const dono = {};   // internoId → chave que fica
  (guardados || []).slice().sort((a, b) => (a.chave < b.chave ? -1 : a.chave > b.chave ? 1 : 0)).forEach((g) => { if (!dono[g.internoId]) dono[g.internoId] = g.chave; });
  const tirados = [];
  acertosInternosQueChegaram(chegou, modo).sort((a, b) => (a.chave < b.chave ? -1 : a.chave > b.chave ? 1 : 0)).forEach((n) => {
    if (!dono[n.internoId]) { dono[n.internoId] = n.chave; return; }      // primeiro acerto deste atendimento
    if (dono[n.internoId] === n.chave) return;                            // é o mesmo registro sendo atualizado
    delete chegou[n.chave]; tirados.push({ chave: n.chave, internoId: n.internoId, ja: dono[n.internoId] });
  });
  return tirados;
}
// EDIÇÃO DE REGISTRO QUE O SERVIDOR NÃO TEM. A tela que teve o acerto repetido recusado continua com ele na memória até recarregar. Se ela editar esse registro,
// manda só a diferença ($o/$d); aplicada sobre o vazio, a diferença criaria um pedaço de acerto (sem tipo, sem atendimento) que nenhuma trava reconhece.
// Diferença parcial numa chave a_ que não existe no banco não entra. Registro novo de verdade vem inteiro ($set) e passa.
export function parciaisQueChegaram(chegou, modo) {
  if (modo !== "patch") return [];
  return Object.keys(chegou || {}).filter((k) => k.startsWith("a_") && objeto(chegou[k]) && !("$set" in chegou[k]) && (chegou[k].$o || chegou[k].$d));
}
// PURA: tira de `chegou` as diferenças parciais de chaves que não estão em `existentes` (lista de chaves guardadas). Devolve as chaves tiradas.
export function tirarOrfaos(chegou, modo, existentes) {
  const tem = new Set(existentes || []), tirados = [];
  parciaisQueChegaram(chegou, modo).forEach((k) => { if (!tem.has(k)) { delete chegou[k]; tirados.push(k); } });
  return tirados;
}
// ADMIN DAS REPRESENTANTES (módulo rpf, src/server/rep-gravar.js): o mesmo kit não ganha um segundo acerto. PURA; a rota já roda numa transação com o módulo travado.
// guardados = o que está no banco ({chave: valor}) · novos = o que esta mesma gravação já aceitou. Acerto reaberto (cancelado) não segura o kit.
// Devolve a chave do acerto que já existe, ou null.
export function acertoDoMesmoKit(guardados, novos, chave, v) {
  if (!objeto(v) || v.tipo !== "acerto" || !v.kitId) return null;
  const kit = String(v.kitId);
  const acha = (o) => Object.keys(o || {}).sort().find((k) => k !== chave && k.startsWith("a_") && vivo(o[k]) && o[k].tipo === "acerto" && String(o[k].kitId || "") === kit);
  return acha(novos) || acha(guardados) || null;
}
// Rota PUT /api/estado/aci: chama antes de gravar. Só consulta o banco quando a gravação traz acerto de atendimento interno ou edição de acerto; devolve só chave e atendimento (nunca o registro).
// Devolve [{chave, internoId, ja}] do que tirou (ja = chave do acerto que já existe; "sem registro no servidor" quando era edição de registro que o servidor não tem).
export async function protegerAcertosRepetidos(chegou, modo, consulta) {
  const tirados = [];
  const parciais = parciaisQueChegaram(chegou, modo);
  if (parciais.length) {
    const r0 = await consulta("select k as chave from unnest($1::text[]) k where exists (select 1 from sorelly.estado_modulo m where m.modulo = 'aci' and m.conteudo ? k)", [parciais]);
    tirarOrfaos(chegou, modo, r0.rows.map((x) => x.chave)).forEach((k) => tirados.push({ chave: k, internoId: "", ja: "sem registro no servidor" }));
  }
  const novos = acertosInternosQueChegaram(chegou, modo);
  if (!novos.length) return tirados;
  const ids = Array.from(new Set(novos.map((n) => n.internoId)));
  const r = await consulta(
    "select e.key as chave, e.value->>'internoId' as interno from sorelly.estado_modulo m cross join lateral jsonb_each(m.conteudo) e " +
    "where m.modulo = 'aci' and e.key like 'a\\_%' and jsonb_typeof(e.value) = 'object' and e.value->>'tipo' = 'acerto' and e.value->>'internoId' = any($1::text[]) " +
    "and coalesce(e.value->>'_apagado', '') <> 'true' and coalesce(e.value->>'cancelado', '') <> 'true'", [ids]);
  return tirados.concat(tirarRepetidos(chegou, modo, r.rows.map((x) => ({ chave: x.chave, internoId: x.interno }))));
}

// DIFERENÇA DO BRINDE DO ATENDIMENTO INTERNO PAGA OU ISENTA À PARTE (direção, 07/12/2026, auditoria financeira).
//
// O problema: no atendimento interno a diferença do brinde não entra nos pagamentos do acerto. Ela vira uma linha própria do lançamento do Financeiro (tipo "brinde"),
// paga ou isenta no Direcionar. O registro do acerto (módulo aci) só guardava os pagamentos do acerto, então a diferença já paga ficava como "falta" e voltava como
// dívida anterior no acerto seguinte e na Inadimplência (36 acertos, R$ 2.877,06 no banco oficial em 07/12/2026).
//
// A correção: o registro do acerto guarda brindeAParte = {pago, isento}. O valor vem SEMPRE do lançamento gravado (módulo pag, chave lf_LF<atendimento>), pela função
// brindeAParteDoLanc (a mesma regra da tela). Quem escreve o campo é só o servidor, em dois momentos:
//   1. gravação do módulo aci (carimbarBrindeAParte, dentro da transação): todo acerto interno que chega recebe a marca do que está gravado em pag. O que a tela mandou no campo não vale.
//   2. gravação do módulo pag (internosComBrindeMudado + marcarBrindeNoAcerto, depois de gravar): mudou o estado da linha do brinde (comprovante, conferência, isenção, estorno) = o acerto é remarcado.
// ACERTO REPETIDO (mais de um registro vivo do MESMO atendimento, de antes da trava de 05/12/2026): o lançamento é um só. Só recebe a marca o registro cuja diferença do brinde
// é igual à diferença cobrada no lançamento; os outros ficam sem marca (caso para a direção, a auditoria de acertos repetidos já lista).
// Não muda pagamento, venda, comissão, recebimento nem saldo: a conta (domain/comissoes.js, brindeAParteDe) só usa a marca até o limite da diferença do brinde e do que ainda falta.
// Falha aqui NUNCA derruba a gravação: a marca fica como estava (no pior caso a diferença continua aparecendo em aberto, como antes) e scripts/conferir-brinde-a-parte.mjs acerta depois.
import { brindeAParteDoLanc } from "@/apps/montagem/domain/atendimento-interno";

const ehObjeto = (v) => !!v && typeof v === "object" && !Array.isArray(v);
export const ehAcertoInterno = (r) => ehObjeto(r) && r.tipo === "acerto" && r.origem === "interno" && !!r.internoId;
const temMarca = (b) => !!b && ((Number(b.pago) || 0) > 0.004 || (Number(b.isento) || 0) > 0.004);
export const mesmaMarca = (a, b) => Math.abs((Number((a || {}).pago) || 0) - (Number((b || {}).pago) || 0)) < 0.005 && Math.abs((Number((a || {}).isento) || 0) - (Number((b || {}).isento) || 0)) < 0.005;
export const chaveDoLanc = (internoId) => "lf_LF" + internoId;
// o lançamento cobra a MESMA diferença de brinde do registro (b.total = diferença cobrada no lançamento, antes de isenção)
export const mesmoBrinde = (r, b) => !!b && Math.abs((Number(b.total) || 0) - (Number(r.excedenteBrinde) || 0)) < 0.011;
// acertos vivos de um atendimento (a mesma leitura da trava dos acertos repetidos, src/server/trava-acertos.js)
const SQL_ACERTOS_DO_ATENDIMENTO = "select e.key as chave, e.value->>'internoId' as interno from sorelly.estado_modulo m cross join lateral jsonb_each(m.conteudo) e " +
  "where m.modulo = 'aci' and e.key like 'a\\_%' and jsonb_typeof(e.value) = 'object' and e.value->>'tipo' = 'acerto' and e.value->>'internoId' = any($1::text[]) " +
  "and coalesce(e.value->>'_apagado', '') <> 'true' and coalesce(e.value->>'cancelado', '') <> 'true'";

// registro com a marca certa (ou sem o campo, quando não há nada pago nem isento à parte). Devolve o MESMO objeto quando já está certo.
export function comMarca(r, b) {
  const quer = temMarca(b) && r.excedenteBrinde > 0 ? { pago: Math.round((Number(b.pago) || 0) * 100) / 100, isento: Math.round((Number(b.isento) || 0) * 100) / 100 } : null;
  const tem = ehObjeto(r.brindeAParte) ? r.brindeAParte : null;
  if (!quer && !("brindeAParte" in r)) return r;
  if (quer && tem && tem.pago === quer.pago && tem.isento === quer.isento && Object.keys(tem).length === 2) return r;
  const o = Object.assign({}, r); if (quer) o.brindeAParte = quer; else delete o.brindeAParte; return o;
}

// (1) gravação do módulo aci. q = consulta da própria transação. Mexe em `novo` (e em `chegou`, só no modo soMarca, para o histórico guardar o registro inteiro).
// soMarca = chamada do próprio servidor só para remarcar: o registro é o que está GUARDADO (nunca cria acerto, nunca troca outro campo). Devolve as chaves cuja marca ficou diferente do que chegou.
export async function carimbarBrindeAParte(q, guardado, novo, chaves, soMarca, chegou) {
  const alvos = [], mudadas = [];
  (chaves || []).forEach((k) => {
    if (!/^a_/.test(k)) return;
    if (soMarca) { if (ehObjeto(guardado[k])) novo[k] = guardado[k]; else { delete novo[k]; if (chegou) delete chegou[k]; return; } }
    const r = novo[k]; if (!ehObjeto(r)) return;
    if (ehAcertoInterno(r) && r.excedenteBrinde > 0) alvos.push(k);
    else if ("brindeAParte" in r) { novo[k] = comMarca(r, null); mudadas.push(k); }   // só acerto interno com diferença de brinde tem a marca
  });
  if (!alvos.length) return mudadas;
  const ids = [...new Set(alvos.map((k) => chaveDoLanc(novo[k].internoId)))];
  const at = await q("select (select coalesce(jsonb_object_agg(e.key, e.value), '{}'::jsonb) from jsonb_each(conteudo) e where e.key = any($1::text[])) as parte from sorelly.estado_modulo where modulo = 'pag'", [ids]);
  const lfs = (at.rows[0] && at.rows[0].parte) || {}, marca = {};
  alvos.forEach((k) => { marca[k] = brindeAParteDoLanc(lfs[chaveDoLanc(novo[k].internoId)]); });
  // lançamento com diferença de brinde DIFERENTE da do registro: só vale se este for o único acerto vivo do atendimento
  const duvida = alvos.filter((k) => temMarca(marca[k]) && !mesmoBrinde(novo[k], marca[k]));
  if (duvida.length) {
    const ir = await q(SQL_ACERTOS_DO_ATENDIMENTO, [[...new Set(duvida.map((k) => String(novo[k].internoId)))]]);
    duvida.forEach((k) => { const id = String(novo[k].internoId); if (ir.rows.some((x) => x.interno === id && x.chave !== k) || alvos.some((o) => o !== k && String(novo[o].internoId) === id)) marca[k] = null; });
  }
  alvos.forEach((k) => {
    const r = novo[k], n = comMarca(r, marca[k]);
    if (n !== r) { novo[k] = n; mudadas.push(k); }
    if (soMarca && chegou) chegou[k] = novo[k];
  });
  return mudadas;
}
// conferência falhou: a marca que a tela mandou não vale; fica a que estava guardada (acerto novo fica sem marca).
export function manterMarcaGuardada(guardado, novo, chaves) {
  (chaves || []).forEach((k) => { const r = novo[k]; if (!/^a_/.test(k) || !ehObjeto(r)) return; const g = ehObjeto(guardado[k]) ? guardado[k].brindeAParte : null; novo[k] = comMarca(r, g || null); });
}

// (2) gravação do módulo pag: atendimentos cuja linha do brinde mudou de estado nesta gravação (mudou = chaves que mudaram de verdade).
export function internosComBrindeMudado(guardado, mudou) {
  const out = [];
  Object.keys(mudou || {}).forEach((k) => {
    if (!/^lf_/.test(k)) return; const a = guardado[k], b = mudou[k], id = (ehObjeto(b) && b.internoId) || (ehObjeto(a) && a.internoId); if (!id || k !== chaveDoLanc(id)) return;
    if (!mesmaMarca(brindeAParteDoLanc(ehObjeto(a) ? a : null), brindeAParteDoLanc(ehObjeto(b) ? b : null)) && out.indexOf(String(id)) < 0) out.push(String(id));
  });
  return out;
}
// remarca os acertos desses atendimentos. consultar = leitura fora de transação; gravar = gravarModulo. Devolve quantos registros foram olhados.
export async function marcarBrindeNoAcerto(internos, consultar, gravar) {
  if (!internos || !internos.length) return 0;
  const r = await consultar(SQL_ACERTOS_DO_ATENDIMENTO, [internos]);
  if (!r.rows.length) return 0;
  const chegou = {}; r.rows.forEach((x) => { chegou[x.chave] = {}; });
  await gravar("aci", chegou, "chaves", "servidor:brinde-a-parte", undefined, { soMarcaBrinde: true });
  return r.rows.length;
}

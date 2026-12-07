// NÚMERO DO ACERTO (Marcus, 07/12/2026): número sequencial, único e permanente, gerado SÓ pelo servidor, para acerto de representante e de atendimento interno.
// Aparece como "Acerto nº 000125". Nasce quando o acerto já tem os dados comerciais gravados, antes de qualquer pedido de pagamento, e segue a operação inteira.
// Usa a identidade técnica que já existe: kitId ("U…") no acerto da representante e internoId no atendimento interno. Nunca cria outro acerto.
// Guardado no módulo "nac" ({ <chave>: {n, tipo, data, em}, _max }). A conta do próximo número roda com a linha do módulo travada (gravarModulo + antes):
// duas gravações juntas passam uma de cada vez, então o mesmo número nunca sai para dois acertos. Na 3110 (simulação) o módulo fica no registro local, como "pag".
import { consulta } from "./db.js";
import { overlayDe } from "./decisoes-3110.js";
// gravarModulo entra por import dinâmico: estado-modulo.js chama travarPedidoInterno daqui (sem ciclo na carga)

export const formatarNumeroAcerto = (n) => (Number(n) > 0 ? "Acerto nº " + String(Math.floor(Number(n))).padStart(6, "0") : "");
const obj = (v) => !!v && typeof v === "object" && !Array.isArray(v);

// mapa inteiro (leitura): {chave: {n, tipo, data}}
export async function mapaNumeros() {
  const r = await consulta("select conteudo from sorelly.estado_modulo where modulo = 'nac'");
  return Object.assign({}, (r.rows[0] && r.rows[0].conteudo) || {}, overlayDe("nac"));
}

// itens: [{chave, tipo: "rep" | "interno", data}] → {chave: número}. Acerto que já tem número devolve o mesmo; os novos recebem o próximo, na ordem recebida.
export async function garantirNumeros(itens, por) {
  const lista = (itens || []).filter((x) => x && x.chave), out = {};
  if (!lista.length) return out;
  const chegou = {}, { gravarModulo } = await import("./estado-modulo.js");
  await gravarModulo("nac", chegou, "chaves", por || "número do acerto", null, { correcaoServidor: true }, async (q) => {
    const r = await q("select conteudo from sorelly.estado_modulo where modulo = 'nac'");
    const atual = Object.assign({}, (r.rows[0] && r.rows[0].conteudo) || {}, overlayDe("nac"));
    let max = Number(atual._max) || 0;
    Object.keys(atual).forEach((k) => { if (obj(atual[k]) && Number(atual[k].n) > max) max = Number(atual[k].n); });
    lista.forEach((x) => {
      const k = String(x.chave);
      if (obj(atual[k]) && Number(atual[k].n) > 0) { out[k] = Number(atual[k].n); return; }
      if (chegou[k]) { out[k] = chegou[k].n; return; }
      max += 1; chegou[k] = { n: max, tipo: x.tipo === "interno" ? "interno" : "rep", data: String(x.data || "").slice(0, 10), em: Date.now() }; out[k] = max;
    });
    if (Object.keys(chegou).length) chegou._max = max;
  });
  return out;
}

// TRAVA DO ATENDIMENTO INTERNO (07/12/2026, Marcus: "nenhuma solicitação de pagamento de venda poderá ser gerada sem um acerto válido e persistido, com seus respectivos dados comerciais").
// Módulo "pag", dentro da gravação (q = consulta da própria transação). Pedido NOVO do Direcionar (dp_) com internoId só entra se:
//   - o atendimento está gravado (módulo int, chave i_<internoId>) e
//   - o pedido traz os dados comerciais (vendas ou valor a pagar).
// Na 3110 (simulação) o atendimento novo não fica no banco: lá vale só a segunda condição. Lote do servidor (correcaoServidor) não passa por aqui.
// Depois carimba o número do acerto (numeroAcerto) em todo pedido e lançamento do atendimento interno que chegou sem ele. Devolve as chaves recusadas.
// COBRANÇA DE FUNCIONÁRIOS FORA DO DIRECIONAR (Marcus, 07/12/2026): lançamento novo de origem "func" (tela Cobrança de funcionários) não entra no módulo de pagamentos.
// A regra olha a NATUREZA do registro (origem "func" / cfPagId), nunca o nome de quem lançou. Os que já existem ficam guardados como estão.
export function travarCobrancaFunc(guardado, novo, chaves) {
  const fora = [];
  (chaves || Object.keys(novo || {})).forEach((k) => { const v = novo[k]; if (!k.startsWith("lf_") || !v || typeof v !== "object") return; if ((v.origem === "func" || v.cfPagId) && !(guardado && guardado[k])) { delete novo[k]; fora.push(k); } });
  return fora;
}
export async function travarPedidoInterno(q, guardado, novo, chaves, opc) {
  const recusados = [], sim = String(process.env.SIMULACAO_ACERTOS || "").trim() === "1";
  const novos = (chaves || []).filter((k) => /^dp_/.test(k) && (guardado[k] === undefined || guardado[k] === null) && obj(novo[k]) && novo[k].internoId && !novo[k]._apagado);
  if (novos.length && !(opc && opc.correcaoServidor)) {
    const ids = [...new Set(novos.map((k) => "i_" + String(novo[k].internoId)))];
    const r = sim ? { rows: [] } : await q("select (select coalesce(jsonb_agg(e.key), '[]'::jsonb) from jsonb_each(conteudo) e where e.key = any($1::text[])) as tem from sorelly.estado_modulo where modulo = 'int'", [ids]);
    const tem = new Set((r.rows[0] && r.rows[0].tem) || []);
    novos.forEach((k) => { const v = novo[k];
      if ((!sim && !tem.has("i_" + String(v.internoId))) || !(Number(v.vendas) > 0 || Number(v.aPagar) > 0)) { delete novo[k]; recusados.push(k + " (" + (v.quem || v.internoId) + ")"); } });
  }
  const semN = (chaves || []).filter((k) => /^(dp|lf)_/.test(k) && obj(novo[k]) && novo[k].internoId && !(Number(novo[k].numeroAcerto) > 0));
  if (semN.length) {
    const nums = await ((opc && opc.numeros) || garantirNumeros)([...new Set(semN.map((k) => String(novo[k].internoId)))].map((id) => ({ chave: id, tipo: "interno" })), "atendimento interno");
    semN.forEach((k) => { const n = nums[String(novo[k].internoId)]; if (n) novo[k] = Object.assign({}, novo[k], { numeroAcerto: n }); });
  }
  return recusados;
}

// CADASTRO NA 3110 (11/12/2026, rodada 1 dos cadastros · Marcus). Só funciona com SIMULACAO_ACERTOS=1 (a 3110). Na 3000 nada disto roda.
// Problema: na simulação o banco desfaz toda gravação. Ajuste de CADASTRO (chave Pix, conta, destino, vínculo entre pessoas) sumia ao recarregar a tela.
// Solução: o que mudou nas COLEÇÕES DE CADASTRO fica num arquivo FORA do Git e FORA do banco, item a item e campo a campo, e volta por cima de toda leitura.
//   cp.destinos · cp.chaves · cp.func  (Direcionar e Chaves Pix)      ff.contasBanc · ff.prest  (Financeiro familiar)
//   pr.pessoasCasa  (Produção em casa)                                pf.fornecedores  (Negociações)
//   rh.colab: SÓ o campo cpf (17/12/2026, rodada 7). Salário, situação, férias e o resto da ficha do RH continuam fora daqui.
// Regras:
//   1. Só estas coleções. Pagamento, saldo, baixa, comprovante, dívida e lançamento NÃO passam por aqui (cada um tem o seu registro em decisoes-3110.js).
//   2. OFICIAL MAIS NOVO VENCE, campo a campo: cada campo guarda o valor oficial de quando foi alterado (`confere`). Se o oficial mudou depois, o campo local deixa de valer.
//   3. Item criado aqui (`novo`) entra no fim da lista; se o oficial passar a ter o mesmo id, vale o oficial.
//   4. Exclusão NÃO é registrada (uma tela com cópia antiga apagaria cadastro novo do oficial). Para tirar de uso: desativar.
//   5. Nada daqui vai para a produção sozinho. O arquivo é a lista do que aplicar no oficial, com ordem do Marcus.
import fs from "node:fs";
import path from "node:path";

const ARQ = () => process.env.CADASTRO_3110_ARQUIVO || "C:/Sorelly/lote-comprovantes/cadastro-3110.json";
const ligado = () => String(process.env.SIMULACAO_ACERTOS || "").trim() === "1";
export const COLECOES = {
  cp: { destinos: "lista", chaves: "mapa", func: "mapa" },
  ff: { contasBanc: "lista", prest: "lista" },
  pr: { pessoasCasa: "lista" },
  pf: { fornecedores: "lista" },
  rh: { colab: "mapa" },
};
// Coleção que só guarda alguns campos: o resto da diferença é ignorado e item novo não entra.
const SO_CAMPOS = { rh: { colab: ["cpf"] } };
function soCampos(dif, campos) {
  if (!campos) return dif;
  const out = {};
  Object.entries(dif).forEach(([id, en]) => {
    if (en.novo || !en.confere) return;
    const fica = (o) => Object.fromEntries(Object.entries(o || {}).filter(([c]) => campos.includes(c)));
    const confere = fica(en.confere), tira = (en.tira || []).filter((c) => campos.includes(c));
    if (Object.keys(confere).length) out[id] = tira.length ? { set: fica(en.set), confere, tira } : { set: fica(en.set), confere };
  });
  return out;
}
export const cadastroAtivo = (modulo) => ligado() && !!COLECOES[modulo];

const canon = (v) => (v === null || typeof v !== "object" ? JSON.stringify(v === undefined ? null : v) : Array.isArray(v) ? "[" + v.map(canon).join(",") + "]" : "{" + Object.keys(v).filter((k) => v[k] !== undefined).sort().map((k) => JSON.stringify(k) + ":" + canon(v[k])).join(",") + "}");
const igual = (a, b) => canon(a) === canon(b);
const ehObj = (v) => !!v && typeof v === "object" && !Array.isArray(v);
const pares = (tipo, col) => (tipo === "lista" ? (Array.isArray(col) ? col : []).filter((x) => x && x.id != null).map((x) => [String(x.id), x]) : Object.entries(ehObj(col) ? col : {}));

/** o que `novo` tem de diferente do `oficial`, item a item e campo a campo. PURA. Item que só existe no oficial não entra (exclusão não é registrada). */
export function diferencaColecao(tipo, oficial, novo) {
  const out = {}, of = new Map(pares(tipo, oficial));
  pares(tipo, novo).forEach(([id, item]) => {
    if (!of.has(id)) { out[id] = { novo: true, item }; return; }
    const o = of.get(id);
    if (!ehObj(item) || !ehObj(o)) { if (!igual(o, item)) out[id] = { valor: item, confereValor: o === undefined ? null : o }; return; }
    const set = {}, confere = {}, tira = [];
    new Set([...Object.keys(o), ...Object.keys(item)]).forEach((c) => {
      if (igual(o[c], item[c])) return;
      confere[c] = o[c] === undefined ? null : o[c];
      if (item[c] === undefined) tira.push(c); else set[c] = item[c];
    });
    if (Object.keys(confere).length) out[id] = tira.length ? { set, confere, tira } : { set, confere };
  });
  return out;
}

function aplicarItem(o, en) {
  if (en.novo) return o;   // o oficial passou a ter o item: vale o oficial
  if ("valor" in en) return igual(o, en.confereValor) ? en.valor : o;
  if (!ehObj(o)) return o;
  let r = o; const conf = en.confere || {};
  Object.keys(conf).forEach((c) => {
    if (!igual(o[c], conf[c])) return;   // o oficial mudou este campo depois: o oficial vale
    if (r === o) r = { ...o };
    if ((en.tira || []).includes(c)) delete r[c]; else r[c] = (en.set || {})[c];
  });
  return r;
}
/** a coleção oficial com os ajustes locais por cima. PURA: não muda o que recebeu. `oficial` ausente = coleção que só existe aqui (entram os itens novos). */
export function aplicarColecao(tipo, oficial, entradas) {
  const ids = Object.keys(entradas || {}); if (!ids.length) return oficial;
  if (tipo === "lista") {
    const lista = Array.isArray(oficial) ? oficial : [], tem = new Set(lista.map((x) => (x && x.id != null ? String(x.id) : "")));
    const out = lista.map((x) => { const en = x && x.id != null ? entradas[String(x.id)] : null; return en ? aplicarItem(x, en) : x; });
    ids.forEach((id) => { const en = entradas[id]; if (en && en.novo && !tem.has(id)) out.push(en.item); });
    return out;
  }
  const out = { ...(ehObj(oficial) ? oficial : {}) };
  ids.forEach((id) => { const en = entradas[id]; if (!en) return; if (id in out) out[id] = aplicarItem(out[id], en); else if (en.novo) out[id] = en.item; });
  return out;
}

let cache = { mtime: -1, dados: null };
export function lerCadastro() {
  const f = ARQ();
  try {
    const m = fs.statSync(f).mtimeMs;
    if (cache.dados && cache.mtime === m) return cache.dados;
    const d = JSON.parse(fs.readFileSync(f, "utf8")); d.colecoes = d.colecoes || {}; d.registro = d.registro || [];
    cache = { mtime: m, dados: d }; return d;
  } catch { return { versao: 1, colecoes: {}, registro: [] }; }
}
export function gravarCadastro(d) {
  const f = ARQ(); fs.mkdirSync(path.dirname(f), { recursive: true });
  const tmp = f + ".tmp"; fs.writeFileSync(tmp, JSON.stringify(d, null, 1)); fs.renameSync(tmp, f);   // troca inteira: nunca fica arquivo pela metade
  cache = { mtime: -1, dados: null };
}

/**
 * LEITURA: devolve o conteúdo do módulo com os ajustes locais por cima.
 * inteiro = a leitura trouxe o módulo inteiro. Em leitura parcial só as coleções que vieram são ajustadas (não há lista oficial para completar as outras).
 */
export function comCadastro(modulo, conteudo, inteiro, dados) {
  if (!(dados || cadastroAtivo(modulo)) || !COLECOES[modulo] || !ehObj(conteudo)) return conteudo;
  const cols = ((dados || lerCadastro()).colecoes || {})[modulo] || {}; let out = conteudo;
  Object.keys(COLECOES[modulo]).forEach((k) => {
    const en = cols[k]; if (!en || !Object.keys(en).length) return;
    if (!(k in conteudo) && !inteiro) return;
    const novo = aplicarColecao(COLECOES[modulo][k], conteudo[k], en);
    if (novo !== conteudo[k]) { if (out === conteudo) out = { ...conteudo }; out[k] = novo; }
  });
  return out;
}

/** GRAVAÇÃO: as coleções de cadastro que entram na base da gravação (as que chegaram; todas quando a gravação lê o módulo inteiro), já com os ajustes locais. Devolve só as chaves trocadas. */
export function cadastroNaGravacao(modulo, guardado, chaves, tudo) {
  if (!cadastroAtivo(modulo)) return {};
  const cols = (lerCadastro().colecoes || {})[modulo] || {}, out = {};
  Object.keys(COLECOES[modulo]).forEach((k) => {
    const en = cols[k]; if (!en || !Object.keys(en).length || !(tudo || (chaves || []).includes(k))) return;
    const novo = aplicarColecao(COLECOES[modulo][k], (guardado || {})[k], en);
    if (novo !== undefined && novo !== (guardado || {})[k]) out[k] = novo;
  });
  return out;
}

const mascara = (v) => { if (v === null || v === undefined || typeof v === "boolean" || typeof v === "number") return v; const t = typeof v === "string" ? v : JSON.stringify(v); return t.length <= 6 ? t : t.slice(0, 2) + "…" + t.slice(-3) + " (" + t.length + ")"; };
/**
 * GRAVAÇÃO: recebe o que a gravação mudaria (`mudou`, por chave do módulo) e o oficial CRU das mesmas chaves. Guarda a diferença de cada coleção de cadastro.
 * A diferença é refeita inteira contra o oficial de agora: o que voltou a ser igual ao oficial sai do arquivo sozinho. Devolve quantos itens mudaram no arquivo.
 */
export function registrarCadastro(modulo, mudou, oficialCru, por, dados) {
  if (!(dados || cadastroAtivo(modulo)) || !COLECOES[modulo] || !mudou) return 0;
  const chaves = Object.keys(COLECOES[modulo]).filter((k) => k in mudou); if (!chaves.length) return 0;
  const d = dados || lerCadastro(); d.colecoes = d.colecoes || {}; d.registro = d.registro || [];
  const doMod = (d.colecoes[modulo] = d.colecoes[modulo] || {}), ts = new Date().toISOString(); let n = 0;
  chaves.forEach((k) => {
    const antes = doMod[k] || {}, depois = soCampos(diferencaColecao(COLECOES[modulo][k], (oficialCru || {})[k], mudou[k]), (SO_CAMPOS[modulo] || {})[k]);
    new Set([...Object.keys(antes), ...Object.keys(depois)]).forEach((id) => {
      if (igual(antes[id], depois[id])) return; n++;
      const en = depois[id];   // o registro é a trilha (quem, quando, o quê); os valores ficam mascarados nele. O valor inteiro está só em `colecoes`.
      d.registro.push({ ts, por: String(por || ""), modulo, colecao: k, id, acao: !en ? "voltou ao oficial" : en.novo ? "criado" : "alterado", campos: en && en.confere ? Object.keys(en.confere) : [], depois: en && en.set ? Object.fromEntries(Object.keys(en.set).map((c) => [c, /chave|cpf|cnpj/i.test(c) ? mascara(en.set[c]) : en.set[c]])) : undefined });
    });
    if (Object.keys(depois).length) doMod[k] = depois; else delete doMod[k];
  });
  if (d.registro.length > 3000) d.registro = d.registro.slice(-3000);
  if (n && !dados) gravarCadastro(d);
  return n;
}

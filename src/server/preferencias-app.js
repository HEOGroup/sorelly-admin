// Preferências do kit lidas DIRETO do app da revendedora (só leitura, nunca grava no app). Marcus, 02/11/2026: "de todas, não amostra".
// Rotas usadas no app (guia em docs/app-sorelly/API-LEITURA.md): GET /revendedoras/kit-preferences (lista, 100 por página) e GET /revendedoras/kit-preferences/:id (respostas).
// MOBILE_API_URL já termina em /api; MOBILE_API_KEY é o ADMIN_SECRET do app (só no servidor). A carga roda em SEGUNDO PLANO e guarda tudo no banco
// (sorelly.preferencia_app): a tela abre na hora e cada atualização relê só quem mudou desde a última vez. Sem telefone e sem e-mail: a tela não precisa.
import http from "node:http";
import https from "node:https";
import { consulta } from "./db.js";
import { agenteTls } from "./representantes-app.js";
import { listaRevendedoras } from "./revendedoras.js";

const G = globalThis;
// 04/12/2026 (Marcus): a base pesada (todas as preferências do app) é renovada na PRIMEIRA consulta de cada dia, no horário de São Paulo, e reusada o resto do dia.
// O botão Atualizar força uma leitura nova. Nunca rodam duas leituras juntas (s.rodando). Leitura que falha não apaga nada: a última base válida continua no banco.
const diaSP = (ms) => new Date(ms - 3 * 3600 * 1000).toISOString().slice(0, 10);
const SIMULTANEAS = 8;
const estado = () => (G.__sorellyPrefApp = G.__sorellyPrefApp || { rodando: false, etapa: "", feitos: 0, total: 0, erro: "", concluidaEm: 0, verificouBanco: false });

function config() {
  const base = (process.env.MOBILE_API_URL || "").trim().replace(/\/+$/, ""), chave = (process.env.MOBILE_API_KEY || "").trim();
  if (!base || !chave) throw Object.assign(new Error("A API do app ainda não está configurada no servidor (MOBILE_API_URL e MOBILE_API_KEY)."), { statusCode: 503 });
  return { base, chave };
}

// GET com até 3 novas tentativas (o app responde 429 ou 5xx de vez em quando). 404 não tenta de novo (revendedora que não existe).
// 04/12/2026: o `fetch` do Node não usa as autoridades do sistema, então o Avast do PC do Marcus derrubava a leitura com "fetch failed (UNABLE_TO_VERIFY_LEAF_SIGNATURE)".
// Agora a chamada usa o mesmo agente TLS do painel das representantes (src/server/representantes-app.js: autoridades padrão + do sistema). A verificação do certificado continua LIGADA.
function pedirApp(rota, base, chave) {
  const url = new URL(base + rota), lib = url.protocol === "http:" ? http : https;
  return new Promise((resolve, reject) => {
    const req = lib.request(url, { method: "GET", ...(lib === https ? { agent: agenteTls() } : {}), headers: { Authorization: "Bearer " + chave, "X-App-Version": "3.5.0", Accept: "application/json" }, timeout: 30000 }, (res) => {
      const partes = [];
      res.on("data", (c) => partes.push(c));
      res.on("end", () => resolve({ status: res.statusCode, texto: Buffer.concat(partes).toString("utf8") }));
    });
    req.on("timeout", () => req.destroy(Object.assign(new Error("tempo esgotado"), { code: "TIMEOUT" })));
    req.on("error", reject);
    req.end();
  });
}
export async function lerApp(rota, tentativa = 0) {
  const { base, chave } = config();
  try {
    const r = await pedirApp(rota, base, chave);
    if (r.status === 404) throw Object.assign(new Error("Revendedora não encontrada no app."), { statusCode: 404 });
    if (r.status < 200 || r.status >= 300) throw new Error("o app respondeu " + r.status);
    return JSON.parse(r.texto);
  } catch (x) {
    if (x && x.statusCode === 404) throw x;
    if (tentativa < 3) { await new Promise((z) => setTimeout(z, 800 * (tentativa + 1))); return lerApp(rota, tentativa + 1); }
    // 04/12/2026: "fetch failed" sozinho não diz nada; a causa de verdade (certificado, DNS, tempo esgotado, conexão recusada) vem em x.cause.code
    const causa = x && x.cause ? (x.cause.code || x.cause.name || "") : (x && x.code) || "";
    throw Object.assign(new Error("O app não respondeu: " + (x && x.message) + (causa ? " (" + causa + ")" : "")), { statusCode: 503 });
  }
}
const ler = lerApp;

// 18/11/2026 (Fila de montagem, migrada do admin antigo): a lista guarda também telefone, categorias respondidas e ouro/prata que o próprio app calcula.
export async function garantirTabela() {
  if (G.__sorellyPrefAppTabela) return;
  await consulta(`create table if not exists sorelly.preferencia_app (
    id int primary key, nome text not null default '', cidade text not null default '', estado text not null default '',
    tem_prefs boolean not null default false, atualizado_em timestamptz, observacoes text not null default '', respostas jsonb not null default '{}'::jsonb,
    lido_em timestamptz not null default now())`);
  await consulta(`alter table sorelly.preferencia_app add column if not exists telefone text not null default '',
    add column if not exists categorias int not null default 0, add column if not exists ouro numeric, add column if not exists prata numeric`);
  await consulta("create table if not exists sorelly.preferencia_app_estado (id int primary key, concluida_em timestamptz, total int)");
  G.__sorellyPrefAppTabela = true;
}

// item da lista do app -> colunas guardadas (resumoGeral[0] = ouro/prata da revendedora, como o admin antigo mostrava)
const resumoDe = (x) => { const p = x.preferencias || {}, m = (p.resumoGeral || [])[0] || null; return { tel: x.telefone || "", cat: Number(p.categoriasRespondidas) || 0, ouro: m ? Number(m.ouro) : null, prata: m ? Number(m.prata) : null }; };

// grava a lista (nome, região, telefone, resumo) de um lote de revendedoras do app; as respostas ficam como estão
async function gravarLista(l) {
  for (let k = 0; k < l.length; k += 500) {
    const p = l.slice(k, k + 500), r = p.map(resumoDe);
    await consulta(`insert into sorelly.preferencia_app (id, nome, cidade, estado, tem_prefs, telefone, categorias, ouro, prata)
      select * from unnest($1::int[], $2::text[], $3::text[], $4::text[], $5::boolean[], $6::text[], $7::int[], $8::numeric[], $9::numeric[])
      on conflict (id) do update set nome = excluded.nome, cidade = excluded.cidade, estado = excluded.estado, tem_prefs = excluded.tem_prefs,
        telefone = excluded.telefone, categorias = excluded.categorias, ouro = excluded.ouro, prata = excluded.prata, lido_em = now()`,
    [p.map((x) => x.id), p.map((x) => x.nome || ""), p.map((x) => (x.regiao && x.regiao.cidade) || ""), p.map((x) => (x.regiao && x.regiao.estado) || ""), p.map((x) => !!(x.preferencias && x.preferencias.temPreferencias)),
      r.map((x) => x.tel), r.map((x) => x.cat), r.map((x) => x.ouro), r.map((x) => x.prata)]);
  }
}

// grava as respostas lidas agora (detalhe de cada revendedora: data da atualização, observações e respostas por bloco)
async function gravarRespostas(itens) {
  for (let k = 0; k < itens.length; k += 200) {
    const l = itens.slice(k, k + 200);
    await consulta(`update sorelly.preferencia_app t set atualizado_em = v.quando, observacoes = v.obs, respostas = v.resp::jsonb, tem_prefs = v.quando is not null
      from unnest($1::int[], $2::timestamptz[], $3::text[], $4::text[]) as v(id, quando, obs, resp) where t.id = v.id`,
    [l.map((x) => x.id), l.map((x) => (x.preferencias || {}).atualizadoEm || null), l.map((x) => (x.preferencias || {}).observations || ""), l.map((x) => JSON.stringify((x.preferencias || {}).answers || {}))]);
  }
}

// Detalhe de UMA revendedora lido agora do app (janela de montar): atualiza a cópia guardada para a Fila e a Análise ficarem iguais.
export async function guardarDetalhe(d) {
  if (!d || d.id == null) return;
  await garantirTabela();
  const p = d.preferencias || {};
  await gravarLista([{ id: d.id, nome: d.nome, telefone: d.telefone, regiao: d.regiao, preferencias: { temPreferencias: !!p.temPreferencias, categoriasRespondidas: p.categoriasRespondidas, resumoGeral: p.resumoGeral } }]);
  await gravarRespostas([d]);
}

// LEITURA RÁPIDA (Fila de montagem): o app ordena por "atualizado por último"; lê página por página só até achar uma página sem novidade.
// Assim quem salvou as preferências agora aparece na Fila em segundos, sem reler as 3 mil revendedoras.
const RAPIDA_A_CADA = 2 * 60 * 1000;
export async function sincronizarRecentes({ forcar = false } = {}) {
  const s = estado();
  if (s.rodando || s.rapida) return;
  if (!forcar && s.rapidaEm && Date.now() - s.rapidaEm < RAPIDA_A_CADA) return;
  s.rapida = true;
  try {
    await garantirTabela();
    const guardado = new Map((await consulta("select id, atualizado_em from sorelly.preferencia_app where atualizado_em is not null")).rows.map((x) => [x.id, new Date(x.atualizado_em).getTime()]));
    const novos = [];
    for (let pag = 1; pag <= 30; pag++) {
      const j = await ler("/revendedoras/kit-preferences?page=" + pag + "&pageSize=100&orderBy=atualizadoEm&order=desc");
      const lista = (j.data || []).filter((x) => x.preferencias && x.preferencias.atualizadoEm);
      const mudou = lista.filter((x) => guardado.get(x.id) !== new Date(x.preferencias.atualizadoEm).getTime());
      novos.push(...mudou);
      if (!mudou.length || lista.length < (j.data || []).length || pag >= (j.totalPages || 1)) break;   // página sem novidade, ou já chegou em quem não tem preferências
    }
    if (novos.length) {
      await gravarLista(novos);
      const det = [];
      for (const x of novos.slice(0, 200)) { try { det.push(await ler("/revendedoras/kit-preferences/" + x.id)); } catch (e) { /* a próxima leitura tenta de novo */ } }
      await gravarRespostas(det);
    }
    s.rapidaEm = Date.now();
  } catch (x) {
    s.rapidaEm = Date.now() - RAPIDA_A_CADA + 30000;   // app fora do ar: tenta de novo em 30 s
  } finally { s.rapida = false; }
}

// Lê a lista inteira e depois só as respostas de quem é novo ou atualizou. Nunca roda duas vezes ao mesmo tempo.
export async function sincronizarPreferencias() {
  const s = estado();
  if (s.rodando) return;
  s.rodando = true; s.erro = ""; s.feitos = 0; s.total = 0; s.etapa = "Lendo a lista do app";
  try {
    await garantirTabela();
    const lista = []; let pag = 1, paginas = 1;
    while (pag <= paginas) {
      const j = await ler("/revendedoras/kit-preferences?page=" + pag + "&pageSize=100&orderBy=nome&order=asc");
      paginas = j.totalPages || 1; lista.push(...(j.data || [])); pag++;
      s.etapa = "Lendo a lista do app (" + lista.length + " de " + (j.total || "?") + ")";
    }
    const guardado = new Map((await consulta("select id, atualizado_em, tem_prefs from sorelly.preferencia_app")).rows.map((x) => [x.id, x]));
    const mudou = (x) => { const g = guardado.get(x.id), quando = x.preferencias.atualizadoEm; return x.preferencias.temPreferencias && (!g || !g.tem_prefs || !g.atualizado_em || new Date(g.atualizado_em).getTime() !== new Date(quando).getTime()); };
    const fila = lista.filter(mudou); s.total = fila.length; s.etapa = "Lendo as respostas de " + fila.length + " revendedoras";
    const detalhes = new Map();
    await Promise.all(Array.from({ length: SIMULTANEAS }, async () => {
      while (fila.length) { const x = fila.shift(); try { detalhes.set(x.id, await ler("/revendedoras/kit-preferences/" + x.id)); } catch (e) { s.erro = "Algumas respostas não vieram; a próxima leitura tenta de novo."; } s.feitos++; }
    }));
    s.etapa = "Guardando no banco";
    // 1) quem existe no app (nome, região, telefone e resumo; as respostas já guardadas ficam como estão)
    await gravarLista(lista);
    // 2) respostas lidas agora (data da atualização, observações e respostas por bloco)
    await gravarRespostas(lista.filter((x) => detalhes.has(x.id)).map((x) => ({ id: x.id, preferencias: Object.assign({}, detalhes.get(x.id).preferencias || {}, { atualizadoEm: x.preferencias.atualizadoEm }) })));
    const n = await consulta("select count(*)::int as n from sorelly.preferencia_app");
    await consulta("insert into sorelly.preferencia_app_estado (id, concluida_em, total) values (1, now(), $1) on conflict (id) do update set concluida_em = now(), total = $1", [n.rows[0].n]);
    s.concluidaEm = Date.now(); s.etapa = "";
  } catch (x) {
    s.erro = (x && x.message) || "Falhou a leitura do app."; s.etapa = "";
  } finally { s.rodando = false; }
}

// Dispara a leitura em segundo plano quando nunca houve ou já passou o prazo (ou quando a Diretoria pede).
export async function iniciarPreferencias({ forcar = false } = {}) {
  const s = estado();
  if (s.rodando) return;
  if (!s.verificouBanco) {
    s.verificouBanco = true;
    try { await garantirTabela(); const r = await consulta("select concluida_em from sorelly.preferencia_app_estado where id = 1"); if (r.rows[0] && r.rows[0].concluida_em) s.concluidaEm = new Date(r.rows[0].concluida_em).getTime(); } catch (x) { /* sem banco: tenta ler do app mesmo assim */ }
  }
  if (forcar || !s.concluidaEm || diaSP(s.concluidaEm) !== diaSP(Date.now())) sincronizarPreferencias().catch(() => {});
}

// ISO em UTC -> horário de São Paulo ("2026-11-02T19:12:41"), igual ao resto do módulo
const sp = (d) => (d ? new Date(new Date(d).getTime() - 3 * 3600 * 1000).toISOString().slice(0, 19) : null);

const norm = (x) => String(x || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z ]/g, " ").replace(/s+/g, " ").trim();
const SEM_KIT = ["Expositor", "Encomenda"];   // revendedora "com kit" = tem condicional aberto que NÃO seja só expositor ou encomenda (kit principal, kit novo ou reposição): 2.047 em 02/11/2026, igual à conta do Marcus

// A lista da DevMaster (kit ativo) leva até 2 minutos para montar num servidor novo (o cache dela é de 10 min, só na memória do servidor).
// 18/11/2026: a tela não espera mais do que 10 s por ela. Sem a lista, vão todas as revendedoras do app (semFiltro, devmasterCarregando) e a tela pergunta de novo;
// a carga continua no servidor (uma só por vez) e a próxima leitura já vem filtrada.
const ESPERA_DEVMASTER = 10000, NO_PRAZO = Symbol("prazo");
function listaComPrazo() {
  if (!G.__sorellyPrefDm) {
    const p = listaRevendedoras();
    G.__sorellyPrefDm = p;
    p.catch(() => {}).finally(() => { if (G.__sorellyPrefDm === p) G.__sorellyPrefDm = null; });
  }
  let t;
  return Promise.race([G.__sorellyPrefDm, new Promise((z) => { t = setTimeout(() => z(NO_PRAZO), ESPERA_DEVMASTER); })]).finally(() => clearTimeout(t));
}

// Só entram na tela as revendedoras com kit ativo na DevMaster (Marcus, 02/11/2026: as outras ficam guardadas, mas não aparecem nem contam).
// 04/12/2026 (Marcus): UMA linha por código da DevMaster (duas condicionais de kit = uma linha). O cruzamento é pelo CÓDIGO (o id do app é o código do cliente na DevMaster);
// o nome só decide quando o código não bate. Quem tem kit ativo e não tem cadastro no app TAMBÉM entra, sem resposta. Expositor ou encomenda sozinhos não contam como kit.
// Respostas de quem não tem kit ativo continuam guardadas no banco (nada é apagado).
const cod6 = (c) => String(c == null ? "" : c).replace(/\D/g, "").padStart(6, "0");
const primeira = (n) => norm(n).split(" ")[0] || "";
export async function dadosPreferencias() {
  await garantirTabela();
  const r = await consulta("select id, nome, cidade, estado, tem_prefs, atualizado_em, observacoes, respostas from sorelly.preferencia_app order by nome");
  const s = estado();
  let ativos = null, devmasterCarregando = false;
  try {
    const l = await listaComPrazo();
    if (l === NO_PRAZO) devmasterCarregando = true;
    else ativos = l.itens.filter((i) => (i.conds || []).some((c) => !SEM_KIT.includes(c.t)));
  } catch (x) { ativos = null; }   // DevMaster fora do ar: mostra todas, avisando
  const linha = (x, k) => ({ id: x.id, idExterno: k ? String(k.cod || x.id) : x.id, nome: x.nome, cidade: x.cidade, estado: x.estado, representante: k ? k.representante : "",
    preferencias: x.tem_prefs && x.atualizado_em ? { atualizadoEm: sp(x.atualizado_em), fonte: "app", atualizadoPor: "app", observacoes: x.observacoes || "", respostas: x.respostas || {} } : null });
  let revendedoras, cruzamento = null, foraComRespostas = 0;
  if (!ativos) revendedoras = r.rows.map((x) => linha(x, null));
  else {
    const porCod = new Map(), porNome = new Map();
    ativos.forEach((i) => { const c = cod6(i.cod); if (c !== "000000" && !porCod.has(c)) porCod.set(c, i); if (!porNome.has(norm(i.nome))) porNome.set(norm(i.nome), i); });
    const dona = new Map();   // código da DevMaster -> registro do app que ficou com a linha
    cruzamento = { porCodigo: 0, porNome: 0, repetidas: 0, semApp: 0 };
    const melhor = (a1, b1) => { if (!!a1.tem_prefs !== !!b1.tem_prefs) return a1.tem_prefs ? a1 : b1; return new Date(b1.atualizado_em || 0) > new Date(a1.atualizado_em || 0) ? b1 : a1; };
    r.rows.forEach((x) => {
      const pc = porCod.get(cod6(x.id));
      let k = pc && (norm(pc.nome) === norm(x.nome) || primeira(pc.nome) === primeira(x.nome)) ? pc : null, via = "porCodigo";
      if (!k) { k = porNome.get(norm(x.nome)) || null; via = "porNome"; }
      if (!k) { if (x.tem_prefs) foraComRespostas++; return; }
      const c = cod6(k.cod), ja = dona.get(c);
      if (ja) { cruzamento.repetidas++; dona.set(c, { x: melhor(ja.x, x), k, via: ja.via }); } else { dona.set(c, { x, k, via }); cruzamento[via]++; }
    });
    revendedoras = [...dona.values()].map(({ x, k }) => linha(x, k));
    ativos.forEach((i) => { const c = cod6(i.cod); if (dona.has(c)) return; dona.set(c, null); cruzamento.semApp++;
      revendedoras.push({ id: "dm" + c, idExterno: String(i.cod), nome: i.nome, cidade: i.cidade || "", estado: i.uf || "", representante: i.representante || "", semApp: true, preferencias: null }); });
    revendedoras.sort((a1, b1) => String(a1.nome).localeCompare(String(b1.nome), "pt-BR"));
  }
  // "Já montado" (18/11/2026): última montagem de cada revendedora (Fila de montagem e Listagens), no horário de São Paulo
  let registros = [];
  try { const { ultimasMontagens } = await import("./montagem-kit.js"); registros = [...(await ultimasMontagens()).entries()].map(([id, em]) => ({ id: "m" + id, revendedoraId: id, concluidoEm: sp(em) })); } catch (x) { registros = []; }
  return {
    registros,
    status: { rodando: s.rodando, etapa: s.etapa, feitos: s.feitos, total: s.total, erro: s.erro, concluidaEm: s.concluidaEm || null, baseDeHoje: !!s.concluidaEm && diaSP(s.concluidaEm) === diaSP(Date.now()) },
    total: r.rows.length,                                   // todas as revendedoras do app
    semFiltro: !ativos,                                     // true = a DevMaster não respondeu (ou ainda está carregando), nada foi filtrado
    devmasterCarregando,                                    // true = a lista de kit ativo ainda está carregando no servidor: a tela pergunta de novo
    comKitNaDevmaster: ativos ? ativos.length : null,       // revendedoras com kit ativo na DevMaster (uma por código)
    cruzamento,                                             // como cada linha foi achada: pelo código, pelo nome, registros repetidos do app e kit ativo sem cadastro no app
    foraDoKit: ativos ? r.rows.length - (cruzamento.porCodigo + cruzamento.porNome + cruzamento.repetidas) : 0,   // do app, guardadas, sem kit ativo: não aparecem nem contam
    foraDoKitComRespostas: foraComRespostas,
    revendedoras,
  };
}

// Fotos de catálogo × DevMaster (10/11/2026, pedido do Marcus: "todo dia, na hora que entrar código novo que a Rayssa cadastra, atualiza").
// Lê da DevMaster API 2 (SÓ LEITURA) a tabela de produtos dmaaa: código, descrição, data de cadastro e o caminho da foto (aaa_foto: preenchido = a foto já está no sistema DevMaster).
//   produtosRecentes()        lista os produtos dos últimos N dias (cache de 2 minutos; a tela usa pela rota /api/fotos/dm)
//   sincronizarFotosDm()      grava no módulo "fc" (um registro por código, c_<código>), SEM depender de tela aberta. Mesma regra da ação dm_sync da tela (domain/fotos-catalogo.js).
// Quem chama: /api/automatico/fotos-dm (agendador da Vercel ou pessoa logada) e rodarAutomaticoDoDia (automatico-dia.js). O relógio do instrumentation.js saiu em 30/11/2026.
import { consulta } from "./db.js";
import { todasAsPaginas } from "./devmaster2.js";
import { gravarModulo } from "./estado-modulo.js";
import { juntarCache } from "./cache-servidor.js";

const TTL = 2 * 60 * 1000;
const G = globalThis;

function inicioDaJanela(dias) {
  const d = new Date(Date.now() - dias * 86400000);
  return d.toISOString().slice(0, 10) + "T00:00:00";
}
const agoraBR = () => new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "medium" }).format(new Date()).replace(" ", "T");
const hojeBR = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());

// TODOS os produtos da DevMaster (com e sem foto), sem limite de data (18/11/2026; 19/11/2026: passou a trazer também os sem foto, para a bipagem achar qualquer código): peças antigas que o sistema já controla e ganharam foto lá não eram vistas, porque a leitura normal só olha os últimos 120 dias. Cache de 10 minutos.
async function codigosComFoto() {
  const c = (G.__sorellyFotosDmTodos = G.__sorellyFotosDmTodos || {});
  if (c.mapa && Date.now() - c.em < 10 * 60 * 1000) return c.mapa;
  const linhas = await todasAsPaginas("dmaaa", { campos: ["aaa_codigo", "aaa_descricao", "aaa_datacadastro", "aaa_foto"] }, 400);   // a DevMaster tem 37.518 produtos: o limite padrão de 60 páginas cortava em 30.500 e deixava peças de fora (CL2450J)
  const mapa = new Map();   // código -> { dia, desc, foto }
  linhas.forEach((x) => { const cod = String(x.aaa_codigo || "").trim().toUpperCase(); if (cod) mapa.set(cod, { dia: String(x.aaa_datacadastro || "").slice(0, 10), desc: String(x.aaa_descricao || "").trim(), foto: !!String(x.aaa_foto || "").trim() }); });
  c.mapa = mapa; c.em = Date.now();
  return mapa;
}

// produtos cadastrados nos últimos N dias: [{id, cod, desc, dia:"2026-11-09", foto:true|false}]
export async function produtosRecentes({ dias = 60, forcar = false } = {}) {
  const chave = String(dias), c = (G.__sorellyFotosDm = G.__sorellyFotosDm || {});
  if (!forcar && c[chave] && Date.now() - c[chave].em < TTL) return c[chave].dados;
  const linhas = await todasAsPaginas("dmaaa", { campos: ["dm_id", "aaa_codigo", "aaa_descricao", "aaa_datacadastro", "aaa_foto"], filtro: { aaa_datacadastro: { gte: inicioDaJanela(dias) } } });
  const itens = linhas
    .map((x) => ({ id: x.dm_id, cod: String(x.aaa_codigo || "").trim().toUpperCase(), desc: String(x.aaa_descricao || "").trim(), dia: String(x.aaa_datacadastro || "").slice(0, 10), foto: !!String(x.aaa_foto || "").trim() }))
    .filter((x) => x.cod && /^\d{4}-\d{2}-\d{2}$/.test(x.dia));
  const dados = { dias, geradoEm: new Date().toISOString(), itens };
  c[chave] = { em: Date.now(), dados };
  return dados;
}

// Mesma regra da ação dm_sync da tela: código que não existe entra com a data de cadastro; foto já na DevMaster marca Foto, Editada e Sistema como "dm" (a Ana coloca a foto lá depois de editar).
// Conta o que mudaria a partir de `atual` (o que está guardado). so = só estas chaves (usado dentro da trava para refazer a conta). Devolve {mudou, contagens}.
const codValido = (cod) => /^[A-Z0-9]{2,12}$/.test(cod) && /[0-9]/.test(cod);
function calcular(atual, itens, comFotoMapa, hoje, agora, so) {
  const mudou = {}, entra = (k) => !so || so.has(k);
  let novos = 0, subiram = 0;
  for (const it of itens) {
    if (!codValido(it.cod) || it.dia > hoje) continue;
    const chave = "c_" + it.cod; if (!entra(chave)) continue;
    const existente = mudou[chave] || atual[chave];
    const tem = existente && typeof existente === "object";
    const c = tem ? JSON.parse(JSON.stringify(existente)) : { cod: it.cod, dia: it.dia, por: "DevMaster" };
    let alterou = !tem;
    if (!tem) novos++;
    if (!c.dia) { c.dia = it.dia; alterou = true; }
    if (it.desc && !c.desc) { c.desc = String(it.desc).slice(0, 140); alterou = true; }
    if (it.foto && !c.subEm) { if (!c.dmFoto) c.dmFoto = agora; if (!c.fotoEm) c.fotoEm = "dm"; if (!c.edEm) c.edEm = "dm"; c.subEm = "dm"; if (c.esp) delete c.esp; alterou = true; subiram++; }   // o Castilho tira a foto, a Ana edita e coloca na DevMaster: só então o sistema enxerga a foto
    if (alterou) mudou[chave] = c;
  }
  // peças antigas (fora dos 120 dias) que o sistema já controla e já têm foto na DevMaster: marca Foto, Editada e Sistema como "dm". A data da foto é a do cadastro (antiga), então NÃO entra na meta da semana.
  let antigasMarcadas = 0, espPuladas = 0, antigasNovas = 0;
  if (comFotoMapa) {
    for (const k of Object.keys(atual)) {
      if (k.indexOf("c_") !== 0 || !entra(k)) continue;
      const cod = k.slice(2);
      const info = comFotoMapa.get(cod);
      if (!info || !info.foto) continue;
      const existente = mudou[k] || atual[k];
      if (!existente || typeof existente !== "object" || existente.subEm) continue;
      if (existente.esp) { espPuladas++; continue; }   // peça que a equipe marcou de propósito (Diversas, Aguardando, Repetido...): não mexe
      const c = JSON.parse(JSON.stringify(existente)), dia = info.dia;
      if (!c.dmFoto) c.dmFoto = (/^\d{4}-\d{2}-\d{2}$/.test(dia) ? dia : "2000-01-01") + "T00:00:00";
      if (!c.fotoEm) c.fotoEm = "dm";
      if (!c.edEm) c.edEm = "dm";
      c.subEm = "dm"; if (c.esp) delete c.esp;
      mudou[k] = c; antigasMarcadas++;
    }
    // 19/11/2026 (Marcus): o sistema tem que conhecer TODOS os códigos da DevMaster. Peça antiga que não estava na lista entra aqui (a bipagem dava "Código não encontrado", ex.: CL2450J). Com foto na DevMaster: já entra como Sistema feito, com a data do cadastro (não conta na meta). Sem foto: entra pendente.
    for (const [cod, info] of comFotoMapa) {
      if (!codValido(cod)) continue;
      const k = "c_" + cod;
      if (!entra(k) || mudou[k] || (atual[k] && typeof atual[k] === "object")) continue;
      const dia = /^d{4}-d{2}-d{2}$/.test(info.dia) && info.dia <= hoje ? info.dia : "2000-01-01";
      const c = { cod, dia, por: "DevMaster" };
      if (info.desc) c.desc = info.desc.slice(0, 140);
      if (info.foto) { c.dmFoto = dia + "T00:00:00"; c.fotoEm = "dm"; c.edEm = "dm"; c.subEm = "dm"; }
      mudou[k] = c; antigasNovas++;
    }
  }
  return { mudou, novos, subiram, antigasMarcadas, antigasNovas, espPuladas };
}

// gravar:false = só simula (conta o que mudaria, sem gravar nada). antigas:true = também olha as peças com mais de 120 dias (leitura pesada de uns 37 mil produtos;
// roda à parte, uma vez por dia, em /api/automatico/fotos-dm?antigas=1).
// 30/11/2026 (desempenho): antes a rodada (a cada 10 min) regravava o módulo fc INTEIRO (38 mil códigos, ~5 MB) e subia a versão mesmo sem nada novo, só para
// atualizar a hora (m.dmEm); cada navegador baixava tudo de novo. Agora: lê só os códigos que importam, grava SÓ os códigos que mudaram, por gravarModulo
// (módulo travado + histórico; dentro da trava a conta é refeita com o que está guardado, para não pisar em quem marca uma etapa na tela), e nada é gravado
// quando nada mudou. A hora da leitura e o diário (dmEm, dmTentativa, dmErro) ficam em sorelly.cache_servidor (chave DIARIO), fora do fc.
// A tela mostra a "Última atualização" da leitura que ela mesma faz ao abrir (/api/fotos/dm); o m.dmEm antigo do fc fica parado.
const DIARIO = "fotos-dm:diario";
export async function sincronizarFotosDm({ dias = 120, gravar = true, antigas = false } = {}) {
  const dm = await produtosRecentes({ dias, forcar: true }), hoje = hojeBR(), agora = agoraBR();
  const comFotoMapa = antigas ? await codigosComFoto() : null;
  // antigas: precisa de todos os códigos guardados; rodada normal: só os códigos lidos da DevMaster
  const chaves = [...new Set(dm.itens.filter((it) => codValido(it.cod) && it.dia <= hoje).map((it) => "c_" + it.cod))];
  const r = antigas
    ? await consulta("select (select coalesce(jsonb_object_agg(e.key, e.value), '{}'::jsonb) from jsonb_each(conteudo) e where left(e.key, 2) = 'c_') as parte from sorelly.estado_modulo where modulo = 'fc'")
    : await consulta("select (select coalesce(jsonb_object_agg(e.key, e.value), '{}'::jsonb) from jsonb_each(conteudo) e where e.key = any($1::text[])) as parte from sorelly.estado_modulo where modulo = 'fc'", [chaves]);
  if (!r.rows[0]) return { novos: 0, subiram: 0, motivo: "O módulo das fotos ainda não existe: abra a tela Fotos de catálogo uma vez." };
  const conta = calcular(r.rows[0].parte || {}, dm.itens, comFotoMapa, hoje, agora);
  const { novos, subiram, antigasMarcadas, antigasNovas, espPuladas } = conta, lidos = dm.itens.length;
  if (!gravar) return { novos, subiram, antigasMarcadas, antigasNovas, espPuladas, lidos, simulacao: true };
  if (Object.keys(conta.mudou).length) {
    const so = new Set(Object.keys(conta.mudou));
    await gravarModulo("fc", conta.mudou, "chaves", "automatico", (guardado) => Object.assign({}, guardado, calcular(guardado, dm.itens, comFotoMapa, hoje, agora, so).mudou));
  }
  const resumo = { novos, subiram, antigasMarcadas, antigasNovas, lidos };
  await juntarCache(DIARIO, { dmEm: agora, ultima: Object.assign({ antigas }, resumo) }).catch(() => {});
  return resumo;
}

// Diário da leitura (18/11/2026): a hora de cada tentativa do agendador (dmTentativa) e o motivo, se falhou (dmErro; vazio = deu certo). Serve para saber,
// olhando o banco, se a rotina está rodando. 30/11/2026: sai do módulo fc (antes regravava o jsonb inteiro do fc a cada tentativa) para sorelly.cache_servidor,
// chave "fotos-dm:diario" (select valor from sorelly.cache_servidor where chave = 'fotos-dm:diario').
export async function registrarTentativa(erro) {
  try {
    await juntarCache(DIARIO, { dmTentativa: agoraBR(), dmErro: String(erro || "").slice(0, 300) });
  } catch (e) { /* o diário nunca derruba a leitura */ }
}

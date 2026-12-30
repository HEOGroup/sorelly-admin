// Leitura de comprovantes por IA, com cache (Marcus, 05/12/2026). A IA só LÊ o comprovante e devolve JSON; quem compara é domain/comprovante-conferir.js.
// - Cache por arquivo: o id /api/arquivo/ar_<hash> é o hash do conteúdo, então comprovante trocado = id novo = leitura nova; o antigo fica sem uso.
//   Memória do servidor + tabela sorelly.comprovante_leitura (em simulação a gravação volta atrás, e a memória segura a leitura até religar).
// - A IA só roda com COMPROVANTES_IA=1 no .env.local E com "confirmo" no pedido: nada de custo novo sem o Marcus mandar.
// - Nunca grava pagamento, conta nem valor. Usa o mesmo cliente Anthropic de separar-pecas.js.
import https from "node:https";
import tls from "node:tls";
import Anthropic from "@anthropic-ai/sdk";
import { consulta } from "./db.js";
import { bytesDoArquivo, idDoLink } from "./arquivos-modulo.js";
import { chaveAnexoValida } from "./anexos.js";
import { formaDaResposta, objetoDaResposta } from "./json-da-ia.js";

export const garantirTabelaLeitura = () => garantirTabela();
export const VERSAO_LEITURA = 1;   // subir quando o texto do pedido ou o formato mudar: as leituras antigas deixam de valer
// 20/12/2026 (rodada 3): o pedido passou a trazer a CHAVE PIX DE DESTINO, o tipo, a agência e a conta de quem recebeu. São campos A MAIS e opcionais: a versão NÃO subiu de propósito
// (subir invalidaria o estoque inteiro e mandaria reler tudo). Leitura antiga continua valendo; quem precisa da chave relê só aquele comprovante (lerComprovante com reler:"chave").
const MODELO = "claude-sonnet-5-5";
const MEMORIA = new Map();   // id -> leitura
export const MODELO_LEITOR = MODELO;   // só leitura (o robô e os testes conferem que o modelo do leitor não mudou)
export const esquecerMemoriaDeLeitura = () => MEMORIA.clear();   // testes: simula outro processo (função fria), que só enxerga o que está gravado no banco
let pronta = null;
function garantirTabela() {
  if (!pronta) pronta = consulta(`create table if not exists sorelly.comprovante_leitura (   -- performance-ok: create table if not exists, uma vez por processo; a migração está em banco/migracoes/2026-12-06-comprovante-leitura.sql
    arquivo text primary key, versao int not null, leitura jsonb not null, modelo text, entrada int, saida int, criado_em timestamptz not null default now())`).catch((e) => { pronta = null; throw e; });
  return pronta;
}

// A chave Pix de destino distingue duas contas do mesmo titular no mesmo banco (nome, documento e banco são iguais): tem de vir como está impressa, com a máscara.
const REGRA_CHAVE = "beneficiario.chave = a chave Pix de QUEM RECEBEU (rótulos: Chave Pix, Chave, Chave do recebedor, Chave de destino), EXATAMENTE como impressa, inclusive asteriscos, pontos, parênteses e +55. Nunca use chave, telefone ou documento de quem PAGOU. Não copie o CPF ou o CNPJ do recebedor para a chave quando o comprovante não diz que ele é a chave. Sem chave impressa = null. beneficiario.chave_tipo = o tipo que o comprovante informa (cpf, cnpj, telefone, email ou aleatoria); se o comprovante não informa e o desenho não deixa claro, null.";
// RELEITURA SÓ DA CHAVE (20/12/2026, rodada 3): pedido curto para o comprovante que já tem leitura guardada. Devolve só os campos de destino; o resto da leitura antiga não muda (juntarChaveNaLeitura).
export const PEDIDO_CHAVE = [
  "Você lê comprovantes de pagamento brasileiros para o Financeiro de uma empresa. Leia SOMENTE o que está escrito. Não deduza, não corrija e não complete. Campo que não aparece = null.",
  REGRA_CHAVE,
  "beneficiario.agencia e beneficiario.conta = agência e conta de QUEM RECEBEU, com dígito, como impressas; sem elas, null.",
  'Responda SÓ com um JSON, sem texto fora dele: {"legivel":true,"beneficiario":{"chave":null,"chave_tipo":null,"agencia":null,"conta":null}}. Se a imagem não for um comprovante ou estiver ilegível: {"legivel":false}.',
].join("\n");

const PEDIDO = [
  "Você lê comprovantes de pagamento brasileiros (Pix, TED, cartão de maquininha, link de pagamento) para o Financeiro de uma empresa.",
  "Leia SOMENTE o que está escrito no documento. Não deduza, não corrija e não complete. Campo que não aparece = null.",
  "Responda SÓ com um JSON, sem texto fora dele, neste formato:",
  '{"legivel":true,"valor":1234.56,"data":"2026-12-04","modalidade":"pix|credito|debito|boleto|ted|link","parcelas":1,"banco_origem":"banco ou app de quem pagou","beneficiario":{"nome":"quem recebeu","doc":"CNPJ ou CPF só com os dígitos que aparecem","banco":"banco ou instituição de quem recebeu","agencia":"agência de quem recebeu ou null","conta":"conta de quem recebeu ou null","chave":"chave Pix de quem recebeu, como impressa, ou null","chave_tipo":"cpf|cnpj|telefone|email|aleatoria ou null"},"adquirente":"maquininha ou gateway (Safrapay, Cielo, Laranjinha, e-SiTef, InfinitePay...) ou null","txid":"identificador da transação, ID Pix, NSU ou autorização","situacao":"aprovado|pendente|recusado"}',
  "valor = o valor pago, em reais, número. Se houver mais de um valor, use o total pago. parcelas = 1 se for à vista ou Pix.",
  REGRA_CHAVE,
  "situacao: aprovado se o comprovante mostra o pagamento efetivado; pendente se for agendado ou em processamento; recusado se negado, cancelado ou estornado.",
  "Se a imagem não for um comprovante ou estiver ilegível, responda {\"legivel\":false}.",
].join("\n");

function clienteIa() {
  const chave = (process.env.ANTHROPIC_API_KEY || "").trim();
  if (!chave) throw Object.assign(new Error("A IA não está ligada no servidor (falta a chave no .env.local)."), { statusCode: 503 });
  let ca; try { ca = [...tls.getCACertificates("default"), ...tls.getCACertificates("system")]; } catch (x) { ca = undefined; }
  return new Anthropic({ apiKey: chave, ...(ca ? { fetchOptions: { agent: new https.Agent({ ca, keepAlive: true }) } } : {}), maxRetries: 2, timeout: 110000 });
}

export const iaLigada = () => String(process.env.COMPROVANTES_IA || "").trim() === "1";
// anexo do pf (an_..., 08/12/2026, Marcus): o comprovante guardado como anexo também pode ser lido (antes só /api/arquivo/ar_...)
const idValido = (a) => { if (chaveAnexoValida(a)) return { id: a, anexo: true, mime: null }; const i = idDoLink("/api/arquivo/" + a); return i ? i : null; };
async function bytesDoAnexo(key) {
  const r = await consulta("select mime, url from sorelly.anexo_modulo where id = $1 and modulo = 'pf'", [key]);
  const a = r.rows[0]; const d = a && /^data:([^;,]+);base64,(.*)$/.exec(a.url || ""); if (!d) return null;
  return { mime: a.mime || d[1], bytes: Buffer.from(d[2], "base64") };
}

// CACHE LOCAL (só na 3110, com SIMULACAO_ACERTOS=1): as leituras já feitas pelo script de lote ficam em C:Sorellylote-comprovantesleituras.json (fora do Git).
// Entram na memória do servidor sem custo e sem gravar no banco. O arquivo é relido quando muda.
const PASTA_LOTE = "C:/Sorelly/lote-comprovantes";
let localEm = {};
// 08/12/2026: além do lote principal, lê as subpastas da auditoria de contas (pontual, auditoria); entrada com erro não vale como leitura
const ARQS_LOCAIS = ["/leituras.json", "/pontual/leituras.json", "/auditoria/leituras.json"];
async function carregarLocal() {
  if (String(process.env.SIMULACAO_ACERTOS || "").trim() !== "1") return;
  const fs = await import("node:fs");
  for (const nome of ARQS_LOCAIS) {
    try {
      const f = PASTA_LOTE + nome; const m = fs.statSync(f).mtimeMs; if (m === localEm[nome]) continue; localEm[nome] = m;
      const o = JSON.parse(fs.readFileSync(f, "utf8"));
      Object.keys(o).forEach((a) => { if (!o[a] || o[a].erro) return; const m0 = MEMORIA.get(a); if (!m0 || m0.modelo === "cache local do lote") MEMORIA.set(a, { versao: VERSAO_LEITURA, leitura: o[a], modelo: "cache local do lote", em: new Date(m).toISOString() }); });   // a 2ª leitura grava por cima da local (a 1ª fica em leituras-1a.json)
    } catch (e) { /* sem arquivo local: segue */ }
  }
}
// todas as leituras guardadas (memória + banco) e a lista de homologação (só 3110): uma chamada só, para a tela
export async function todasLeituras() {
  await carregarLocal();
  try { await garantirTabela(); const r = await consulta("select arquivo, versao, leitura, modelo, criado_em from sorelly.comprovante_leitura where versao = $1 limit 3000", [VERSAO_LEITURA]); r.rows.forEach((x) => { if (!MEMORIA.has(x.arquivo)) MEMORIA.set(x.arquivo, { versao: x.versao, leitura: x.leitura, modelo: x.modelo, em: x.criado_em }); }); } catch (e) { /* tabela indisponível */ }
  const out = {}; MEMORIA.forEach((v, a) => { if (v.versao === VERSAO_LEITURA) out[a] = v; });
  let homologacao = []; try { const fs = await import("node:fs"); homologacao = JSON.parse(fs.readFileSync(PASTA_LOTE + "/homologacao.json", "utf8")); } catch (e) { /* sem lista */ }
  return { leituras: out, homologacao: Array.isArray(homologacao) ? homologacao : [] };
}

// só o que já foi lido (sem custo)
export async function leiturasGuardadas(arquivos) {
  await carregarLocal();
  const ids = [...new Set((arquivos || []).map(String))].filter((a) => idValido(a)).slice(0, 400);
  const out = {}, faltam = [];
  ids.forEach((a) => { const m = MEMORIA.get(a); if (m && m.versao === VERSAO_LEITURA) out[a] = m; else faltam.push(a); });
  if (faltam.length) {
    try {
      await garantirTabela();
      const r = await consulta("select arquivo, versao, leitura, modelo, criado_em from sorelly.comprovante_leitura where arquivo = any($1) and versao = $2", [faltam, VERSAO_LEITURA]);
      r.rows.forEach((x) => { const v = { versao: x.versao, leitura: x.leitura, modelo: x.modelo, em: x.criado_em }; MEMORIA.set(x.arquivo, v); out[x.arquivo] = v; });
    } catch (e) { console.error("[comprovante-leitura] cache:", e && e.message); }
  }
  return out;
}

// Chamada mínima (8 tokens) para checar chave, modelo, conexão e crédito; devolve o erro REAL da API (status e mensagem), sem expor a chave.
export async function testarIa() {
  try { const r = await clienteIa().messages.create({ model: MODELO, max_tokens: 8, messages: [{ role: "user", content: "Responda ok" }] }); return { ok: true, modelo: MODELO, uso: r.usage || null }; }
  catch (e) { const d = e && e.error && e.error.error; return { ok: false, modelo: MODELO, status: e && e.status || null, tipo: d && d.type || (e && e.name) || null, mensagem: String((d && d.message) || (e && e.message) || e).slice(0, 300), causa: e && e.cause && (e.cause.code || e.cause.message) || null }; }
}

// Chamada compacta à IA: recebe os bytes e devolve o JSON lido. Sem banco: o script de lote usa só esta função (isolado, só com a chave da IA).
export async function lerBytesComIa(bytes, mime, pedido) {
  const b64 = Buffer.from(bytes).toString("base64");
  const bloco = mime === "application/pdf" ? { type: "document", source: { type: "base64", media_type: "application/pdf", data: b64 } } : { type: "image", source: { type: "base64", media_type: mime, data: b64 } };
  const r = await clienteIa().messages.create({ model: MODELO, max_tokens: 1500, messages: [{ role: "user", content: [bloco, { type: "text", text: pedido || PEDIDO }] }] });
  const texto = (r.content || []).filter((x) => x.type === "text").map((x) => x.text).join("");
  // 29/12/2026: a resposta vale quando tem UM objeto JSON, mesmo com texto em volta, quebra de linha dentro de um valor ou vírgula sobrando (src/server/json-da-ia.js).
  // Quando não serve, o erro leva a FORMA da resposta (parada, tamanho, quantos objetos), sem o conteúdo: fica gravado na fila e o caso não precisa ser reproduzido.
  const lido = objetoDaResposta(texto), obj = lido.obj;
  const usoR = r.usage ? { entrada: r.usage.input_tokens, saida: r.usage.output_tokens } : null;
  if (!obj || typeof obj !== "object") throw Object.assign(new Error("A IA respondeu fora do formato."), { statusCode: 503, uso: usoR, detalhe: formaDaResposta(texto, r.stop_reason, lido) });   // a resposta fora do formato também foi cobrada: o uso segue no erro para entrar no teto do mês
  return { obj, uso: r.usage ? { entrada: r.usage.input_tokens, saida: r.usage.output_tokens } : null };
}

// SEGUNDA LEITURA (05/12/2026, Marcus): só para os comprovantes que continuam "conta divergente" depois do motor corrigido. Instruções mais precisas sobre quem RECEBEU (não quem pagou), documento exatamente como impresso (inclusive máscara), banco ou adquirente do recebedor, agência e conta. Mesmo formato do JSON, com campos extras para auditoria.
export const PEDIDO_BENEFICIARIO = [
  "Você lê comprovantes de pagamento brasileiros para o Financeiro de uma empresa. Esta é uma SEGUNDA leitura, focada em IDENTIFICAR QUEM RECEBEU o dinheiro.",
  "Leia SOMENTE o que está escrito. Não deduza, não corrija, não complete. Campo que não aparece = null. Responda SÓ com um JSON, sem texto fora dele.",
  "Regras de identificação:",
  "1) beneficiario = quem RECEBEU (campos: Favorecido, Destinatário, Recebedor, Para, Nome do estabelecimento). Nunca use quem PAGOU (Pagador, De, Origem, Conta debitada) como beneficiário.",
  "2) beneficiario.doc = CPF ou CNPJ do recebedor EXATAMENTE como impresso, inclusive asteriscos e pontos (ex.: ***.792.189-**). Em doc_digitos coloque só os dígitos visíveis. Não complete dígitos escondidos.",
  "3) beneficiario.banco = o banco ou instituição do RECEBEDOR por extenso, como impresso (ex.: ITAU UNIBANCO S.A., COOPERATIVA DE CREDITO..., Sicredi). banco_origem = o banco de quem PAGOU. Nunca troque um pelo outro.",
  "4) beneficiario.agencia e beneficiario.conta = agência e conta do recebedor, se aparecerem (com dígito, como impresso). Chave Pix do recebedor, se aparecer, em beneficiario.chave, EXATAMENTE como impressa (com máscara); o tipo dela (cpf, cnpj, telefone, email ou aleatoria) em beneficiario.chave_tipo. Nunca a chave de quem pagou.",
  "5) Maquininha, link ou cartão: adquirente = nome da maquininha ou gateway (Safrapay, Cielo, Laranjinha, e-SiTef, InfinitePay, Getnet, Sicredi...). estabelecimento = nome e CNPJ do estabelecimento como impresso. bandeira e parcelas, se aparecerem. Se for cartão, o beneficiário é o estabelecimento.",
  "6) Se houver dois nomes que poderiam ser o recebedor, escreva os dois em observacao e use em beneficiario só o que está sob o rótulo de quem recebe.",
  'Formato: {"legivel":true,"valor":1234.56,"data":"2026-12-04","modalidade":"pix|credito|debito|boleto|ted|link","parcelas":1,"banco_origem":"...","beneficiario":{"nome":"...","doc":"como impresso","doc_digitos":"só dígitos","banco":"...","agencia":null,"conta":null,"chave":null,"chave_tipo":null},"adquirente":null,"estabelecimento":null,"bandeira":null,"txid":"...","situacao":"aprovado|pendente|recusado","observacao":null}',
  "valor = valor pago em reais (número). situacao: aprovado se efetivado; pendente se agendado; recusado se negado, cancelado ou estornado. Se não for comprovante ou estiver ilegível: {\"legivel\":false}.",
].join("\n");

// lê UM comprovante com a IA (e guarda). Só com a IA ligada E autorizada no pedido.
// reler:"chave" (20/12/2026, rodada 3): comprovante que já tem leitura SEM a chave Pix de destino é lido de novo só para a chave, a agência e a conta; valor, data, nome, documento e banco ficam os da leitura guardada.
// Relê uma vez só (a leitura fica marcada em releitura). Nenhuma rota passa "reler": a releitura é escolhida comprovante a comprovante, com autorização de custo.
// deps (rodada DIR-20261220) = {lerIa(bytes, mime, pedido), bytes(arquivo)}: leitor e arquivo SIMULADOS, só para os testes do ciclo (scripts/testar-robo-ciclo.mjs). Nenhuma rota, gancho nem agendador passa deps:
// em produção o leitor é sempre lerBytesComIa (modelo fixo) atrás de iaLigada() e da confirmação de custo.
// A leitura é guardada pelo IDENTIFICADOR DO ARQUIVO (ar_<hash do conteúdo>): comprovante trocado é OUTRO arquivo, com outra linha. Resultado de leitura antiga nunca cai em cima do arquivo novo.
// guardou:false = a IA respondeu, mas a leitura não foi gravada no banco (fica só na memória deste processo, marcada para gravar de novo): quem chama NÃO tira o arquivo da fila.
const gravarLeitura = (arquivo, obj, uso) => garantirTabela().then(() => consulta(`insert into sorelly.comprovante_leitura (arquivo, versao, leitura, modelo, entrada, saida) values ($1, $2, $3, $4, $5, $6)
      on conflict (arquivo) do update set versao = excluded.versao, leitura = excluded.leitura, modelo = excluded.modelo, entrada = excluded.entrada, saida = excluded.saida, criado_em = now()`,
[arquivo, VERSAO_LEITURA, JSON.stringify(obj), MODELO, uso ? uso.entrada : null, uso ? uso.saida : null]));
export async function lerComprovante(arquivo, { confirmo, por, reler, deps } = {}) {
  const i = idValido(arquivo); if (!i) throw Object.assign(new Error("Arquivo inválido."), { statusCode: 400 });
  const d = deps || {};
  const g = await leiturasGuardadas([arquivo]), antiga = g[arquivo] || null, lt = antiga && antiga.leitura;
  const falta = !!lt && reler === "chave" && lt.legivel !== false && !lt.releitura && !(lt.beneficiario && lt.beneficiario.chave);
  if (antiga && antiga.semGravar && !falta) {   // lida antes, sem conseguir gravar: tenta gravar de novo, sem chamar a IA
    try { await gravarLeitura(arquivo, antiga.leitura, antiga.semGravar.uso); const limpa = { ...antiga }; delete limpa.semGravar; MEMORIA.set(arquivo, limpa); return { ...limpa, deCache: true, guardou: true }; }
    catch (e) { return { ...antiga, deCache: true, guardou: false }; }
  }
  if (antiga && !falta) return { ...antiga, deCache: true };
  if (!d.lerIa && !iaLigada()) throw Object.assign(new Error("A leitura por IA está desligada (precisa da autorização do Marcus e de COMPROVANTES_IA=1)."), { statusCode: 503 });
  if (!confirmo) throw Object.assign(new Error("Falta a confirmação de custo no pedido."), { statusCode: 400 });
  const a = d.bytes ? await d.bytes(arquivo) : i.anexo ? await bytesDoAnexo(arquivo) : await bytesDoArquivo("/api/arquivo/" + arquivo); if (!a) throw Object.assign(new Error("Arquivo não encontrado."), { statusCode: 400 });
  const lida = await (d.lerIa || lerBytesComIa)(a.bytes, i.mime || a.mime, falta ? PEDIDO_CHAVE : undefined), uso = (lida && lida.uso) || null;
  if (!lida || !lida.obj || typeof lida.obj !== "object" || Array.isArray(lida.obj)) throw Object.assign(new Error("A IA respondeu fora do formato."), { statusCode: 503, uso });
  const obj = falta ? (await import("@/apps/montagem/domain/comprovante-conferir")).juntarChaveNaLeitura(lt, lida.obj) : lida.obj;   // importado só na releitura: este arquivo continua abrindo sozinho nos scripts de lote
  if (falta) Object.assign(obj.releitura, { em: new Date().toISOString(), modelo: MODELO });
  const r = { usage: uso ? { input_tokens: uso.entrada, output_tokens: uso.saida } : null };
  const v = { versao: VERSAO_LEITURA, leitura: obj, modelo: MODELO, em: new Date().toISOString() };
  MEMORIA.set(arquivo, v);
  let guardou = true;
  try { await gravarLeitura(arquivo, obj, uso); }
  catch (e) { guardou = false; MEMORIA.set(arquivo, { ...v, semGravar: { uso } }); console.error("[comprovante-leitura] gravar:", e && e.message); }
  return { ...v, deCache: false, guardou, uso: r.usage ? { entrada: r.usage.input_tokens, saida: r.usage.output_tokens } : null };
}

// LOTE (05/12/2026): lista os comprovantes dos acertos ainda NÃO conferidos que ainda não foram lidos. Só leitura do banco e do cache: não chama a IA.
// Estimativa de uso por comprovante (referência do piloto): imagem ~1.600 tokens de entrada, PDF ~3.000, resposta ~250. É estimativa, não preço.
export async function planejarLote() {
  const r = await consulta("select conteudo from sorelly.estado_modulo where modulo = 'pag'");
  const c = (r.rows[0] && r.rows[0].conteudo) || {};
  const arqs = new Map();   // arquivo -> {pdf, acertos:Set}
  Object.keys(c).forEach((k) => {
    if (!/^lf_/.test(k)) return; const l = c[k]; if (!l || l.conferido || !Array.isArray(l.linhas)) return;
    l.linhas.forEach((q) => (q.partes || []).forEach((p) => {
      const u = p && p.comprovante && p.comprovante.url; const i = idDoLink(u); if (!i) return;
      const nome = String(u).split("/").pop(); const x = arqs.get(nome) || { pdf: i.ext === "pdf", acertos: new Set() }; x.acertos.add(l.id); arqs.set(nome, x);
    }));
  });
  const todos = [...arqs.keys()], lidos = await leiturasGuardadas(todos);
  const faltam = todos.filter((a) => !lidos[a]);
  const pdfs = faltam.filter((a) => arqs.get(a).pdf).length, imgs = faltam.length - pdfs;
  return { comprovantes: todos.length, jaLidos: todos.length - faltam.length, faltam: faltam.length, imagens: imgs, pdfs, acertos: new Set(todos.flatMap((a) => [...arqs.get(a).acertos])).size,
    estimativaTokens: { entrada: imgs * 1600 + pdfs * 3000, saida: faltam.length * 250 }, arquivos: faltam, iaLigada: iaLigada() };
}

// roda o lote (só com a IA ligada e "confirmo"): `limite` comprovantes por chamada, 3 por vez
export async function lerLote({ limite, confirmo, por }) {
  if (!iaLigada()) throw Object.assign(new Error("A leitura por IA está desligada (precisa da autorização do Marcus e de COMPROVANTES_IA=1)."), { statusCode: 503 });
  if (!confirmo) throw Object.assign(new Error("Falta a confirmação de custo no pedido."), { statusCode: 400 });
  const plano = await planejarLote(), fila = plano.arquivos.slice(0, Math.max(1, Math.min(Number(limite) || 25, 100)));
  const out = { lidos: 0, erros: [] };
  for (let i = 0; i < fila.length; i += 3) {
    await Promise.all(fila.slice(i, i + 3).map((a) => lerComprovante(a, { confirmo: true, por }).then(() => { out.lidos++; }).catch((e) => { out.erros.push({ arquivo: a, erro: String((e && e.message) || e).slice(0, 120) }); })));
  }
  return { ...out, faltavam: plano.faltam, restam: Math.max(0, plano.faltam - out.lidos) };
}

// EXPORTAR (05/12/2026): grava em disco o plano (partes dos acertos não conferidos + grupos de arquivo) e os arquivos ainda não lidos, para o script de lote
// ler com a chave da IA num processo isolado, sem banco e sem .env. Só LÊ o banco; escreve apenas na pasta de saída local.
export async function exportarLote(pasta) {
  const fs = await import("node:fs"), path = await import("node:path");
  const r = await consulta("select conteudo from sorelly.estado_modulo where modulo = 'pag'");
  const c = (r.rows[0] && r.rows[0].conteudo) || {};
  const lfs = Object.keys(c).filter((k) => /^lf_/.test(k)).map((k) => c[k]).filter((l) => l && Array.isArray(l.linhas));
  const grupos = {}, partes = [], arqs = new Set();
  lfs.forEach((l) => l.linhas.forEach((q, i) => (q.partes || []).forEach((p, j) => {
    const u = p && p.comprovante && p.comprovante.url; const id = idDoLink(u); if (!id) return; const nome = String(u).split("/").pop();
    (grupos[nome] = grupos[nome] || []).push({ id: l.id + "|" + i + "." + j, valorCent: Math.round((Number(p.valor) || 0) * 100) });
    if (!l.conferido && q.tipo === "pagamento" && !q.isento) { partes.push({ lf: l.id, rev: l.revendedora || l.nome || "", parte: i + "." + j, valor: Number(p.valor) || 0, forma: q.forma, desc: p.descricao || "", parcelas: Number(q.parcelas) || 0, arq: nome }); arqs.add(nome); }
  })));
  fs.mkdirSync(path.join(pasta, "entrada"), { recursive: true });
  let gravados = 0;
  for (const a of arqs) { const dest = path.join(pasta, "entrada", a); if (fs.existsSync(dest)) continue; const f = await bytesDoArquivo("/api/arquivo/" + a); if (!f) continue; fs.writeFileSync(dest, Buffer.from(f.bytes)); gravados++; }
  fs.writeFileSync(path.join(pasta, "plano.json"), JSON.stringify({ partes, grupos }));
  return { partes: partes.length, comprovantes: arqs.size, gravados };
}

// EXPORTAR UMA LISTA (08/12/2026, Marcus: Pontual 12/11 a 30/11): grava os arquivos pedidos (ar_... ou an_...) numa subpasta própria, sem mexer no plano.json do lote.
// Só LÊ o banco; escreve só na pasta local. Pula os que já têm leitura guardada. O script scripts/ler-lista-comprovantes.mjs lê essa pasta com a chave no próprio processo.
export async function exportarLista(pasta, lista) {
  const fs = await import("node:fs"), path = await import("node:path");
  const ids = [...new Set((lista || []).map(String))].filter((a) => idValido(a)).slice(0, 400);
  const ja = await leiturasGuardadas(ids), EXT = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif", "application/pdf": "pdf" };
  fs.mkdirSync(path.join(pasta, "entrada"), { recursive: true });
  const itens = []; let gravados = 0;
  for (const a of ids) {
    if (ja[a]) continue;
    const i = idValido(a), b = i.anexo ? await bytesDoAnexo(a) : await bytesDoArquivo("/api/arquivo/" + a);
    if (!b) { itens.push({ arquivo: a, erro: "não encontrado" }); continue; }
    const nome = i.anexo ? a + "." + (EXT[b.mime] || "jpg") : a, dest = path.join(pasta, "entrada", nome);
    if (!fs.existsSync(dest)) { fs.writeFileSync(dest, Buffer.from(b.bytes)); gravados++; }
    itens.push({ arquivo: a, nome });
  }
  fs.writeFileSync(path.join(pasta, "lista.json"), JSON.stringify({ em: new Date().toISOString(), itens }));
  return { pedidos: ids.length, jaLidos: Object.keys(ja).length, exportados: itens.filter((x) => x.nome).length, gravados };
}

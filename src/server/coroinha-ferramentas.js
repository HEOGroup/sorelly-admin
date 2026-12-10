// Coroinha › FERRAMENTAS DE CONSULTA (09/12/2026, pedido do Leonardo: "a IA precisa consultar as coisas, banco de dados e tal").
// O Coroinha só LÊ. Nada aqui grava, aprova, apaga ou chama a DevMaster para mudar algo.
//
// Regra de acesso (decisão do Leonardo, 09/12/2026): "só o que a pessoa já vê".
//   · consultar_sistema chama as MESMAS rotas de leitura que as telas usam, com o login da própria pessoa: cada rota confere a permissão dela
//     (podeModulo, só Diretoria, só Financeiro...). O Coroinha nunca enxerga mais do que a pessoa enxergaria abrindo a tela.
//   · Só rotas GET da lista ROTAS abaixo (nada de rota automática, sincronização, chat, denúncias, clima, RH pessoal ou arquivos).
//   · consultar_banco (SQL direto) só para a Diretoria que já abre tudo (perfil ADMIN, fora de PESSOAS_SEM_RH), numa transação SOMENTE LEITURA.
//   · Em toda resposta saem senha, hash e token; para quem não é da Diretoria saem também CPF, RG e documento.
// O que a ferramenta devolve vai para a OpenAI junto com a conversa (o Leonardo pediu o Coroinha com acesso aos dados).
import { pool } from "./db.js";
import { podeModulo, SETORES_DO_MODULO, PESSOAS_SEM_RH } from "./permissoes.js";

const LIMITE_SAIDA = 14000;   // letras que voltam ao GPT por consulta
const LIMITE_LINHAS_SQL = 200;

// ── Rotas de leitura liberadas: caminho (sem /api), para que serve e filtros (?a=&b=). [x] = parte do caminho.
export const ROTAS = [
  ["estado/[modulo]", "Conteúdo de um módulo do sistema (ver listar_modulos). Prefira ler_modulo.", ""],
  ["revendedoras", "Lista das revendedoras com condicional aberto (DevMaster).", "rep=<código da representante>&basico=1"],
  ["revendedoras/[cod]", "Ficha de UMA revendedora: cadastro e condicionais abertas.", ""],
  ["revendedoras/[cod]/vendas", "As 3 últimas vendas da revendedora na DevMaster.", ""],
  ["devmaster/revendedoras", "Busca de revendedora na DevMaster por nome ou telefone.", "busca=<nome>&vendedor=<código>"],
  ["clientes-busca", "Busca de clientes na DevMaster por nome ou código.", "q=<texto>&ficha=1"],
  ["condicionais-kits", "Condicionais ABERTAS de várias revendedoras.", "cods=<cod1,cod2>"],
  ["representante/condicionais", "Condicionais abertas de uma revendedora com as peças.", "cod=<código>&resumo=1"],
  ["consolidado/condicionais-revendedora", "Todas as condicionais da revendedora (abertas e fechadas).", "cod=<código>"],
  ["consolidado/pecas-condicionais", "Peças de condicionais.", "conds=<n1,n2>"],
  ["kits-atrasados", "Kits em aberto há mais de N dias.", "dias=<n>"],
  ["agenda-revendedoras", "Agenda do Agendamento: revendedoras com kit ativo e data prevista.", ""],
  ["acertos-previstos", "Acertos previstos por mês (devolução prevista dos kits).", ""],
  ["metas/revendedoras", "Metas das revendedoras do mês.", "mes=AAAA-MM"],
  ["encomendas/ranking", "Ranking de vendas dos últimos 3 meses.", ""],
  ["encomendas/vendas", "Top 50: vendas por mês das revendedoras do setor.", ""],
  ["precos-pecas", "Preço de venda das peças.", "codigos=<SP0615,BB0252>"],
  ["produtos-dm", "Preço e custo das peças.", "codigos=<SP0615,BB0252>"],
  ["contas-receber", "Contas a receber das revendedoras.", ""],
  ["contas-receber/titulos", "Pagamentos (títulos) de um mês, linha por linha.", "ano=AAAA&mes=MM"],
  ["contas-receber/venda", "A venda de um pagamento.", "cod=<código>&data=AAAA-MM-DD&nota=<n>"],
  ["contas-receber/venda-revendedora", "Vendas da revendedora perto de uma data.", "nome=<nome>&data=AAAA-MM-DD"],
  ["contas-receber/antecipados", "Pix pagos antes do acerto.", ""],
  ["contas-dm", "Contas a pagar e pagas da DevMaster.", "ano=AAAA"],
  ["arrumar-devmaster", "Títulos com problema para arrumar na DevMaster.", ""],
  ["atividades-fin", "O que cada pessoa fez no financeiro da DevMaster.", "dias=<n>"],
  ["cadastro-fin", "Formas de pagamento e bancos da DevMaster.", ""],
  ["point-nf", "Boletos da Point ligados à nota fiscal.", ""],
  ["numerarios", "Tipos de numerário da DevMaster.", ""],
  ["acerto-numeros", "Número de cada acerto (por kit ou atendimento interno).", ""],
  ["expositores/revendedoras", "Revendedoras com expositor.", ""],
  ["pos-vendas/contatos", "Revendedoras com kit ativo e uso do app.", ""],
  ["representantes/painel", "Painel das representantes com dados do app.", ""],
  ["preferencias-app", "Preferências do kit das revendedoras (app).", ""],
  ["preferencias-financeiro", "Venda no app, comissão e acerto do ciclo de cada revendedora.", ""],
  ["montagem/fila", "Fila de montagem de kits.", ""],
  ["montagem/registros", "Registros de montagem (quem montou, valor, horários).", ""],
  ["montagem/revendedoras/[id]", "Preferências de uma revendedora e montagens dela.", ""],
  ["montagem/revendedoras/[id]/vendas", "Vendas da revendedora (montagem).", ""],
  ["montagem/composicao", "Peças vendidas por tipo nos últimos acertos.", "cod=<código>"],
  ["montagem/bonus", "Bônus de produtividade da montagem.", "de=AAAA-MM-DD&ate=AAAA-MM-DD"],
  ["media-kit", "Base da média do kit.", "cods=<cod1,cod2>"],
  ["vendas-faturamento", "Vendas e notas fiscais.", "mes=AAAA-MM&filial=01&cod=<código>"],
  ["condicionais-estoque", "Condicionais e estoque (base própria).", "cond=<número>"],
  ["perfil/equipe", "Quem está no sistema (pessoas ativas e situação).", ""],
  ["rotina/itens", "Rotina do dia: itens de cada pessoa.", ""],
  ["rotina/registros", "Checks da rotina de um dia.", "data=AAAA-MM-DD"],
  ["pagamentos/rep-mei", "Pix direto para representante MEI.", ""],
  ["encomendas/link/recebidos", "Pedidos por link ainda fora do Funil.", ""],
  ["cadastro/leads", "Aprovação de cadastros (leads da Kommo).", ""],
  ["cadastro/desempenho", "Funil Desempenho da Kommo.", "de=AAAA-MM-DD&ate=AAAA-MM-DD"],
  ["kommo/cadastro", "Funil Cadastro da Kommo.", ""],
  ["avaliacoes/estado", "Avaliações e perguntas das revendedoras.", ""],
  ["indicacoes/estado", "Indicações: funil, prêmios e moedas.", ""],
  ["indicacoes/revendedoras", "Busca de revendedora para Indicações.", "busca=<nome>"],
  ["devmaster2", "DevMaster API 2: tabelas que o token libera (Diretoria).", ""],
  ["devmaster2/[codigo]", "Registros de uma tabela da DevMaster (Diretoria). Ex.: dmaam = clientes.", "registros=20&pagina=0&campos=a,b&ordem=c&filtro={\"campo\":valor}&empresa=01"],
];
const PADROES = ROTAS.map(([r]) => new RegExp("^" + r.replace(/\[[a-z]+\]/g, "[A-Za-z0-9_.-]{1,40}") + "$"));
const PARAMS_FORA = new Set(["atualizar", "agora", "desde", "versao", "v"]);   // forçar atualização ou leitura parcial: o Coroinha sempre lê o que já está pronto

// ── Para que serve cada módulo (chave = nome do módulo em sorelly.estado_modulo)
const MODULOS = {
  nav: "dados gerais das telas (atendimentos antigos, perfis, alertas, regras, formas de pagamento, rotina)",
  rhsol: "pedidos de mudança de cadastro para o RH", rh: "RH: colaboradores, presença, horários", eq: "RH: equipes",
  cf: "cobrança", ff: "financeiro da família (Pix etc.)", inad: "inadimplência: dívidas, pagamentos, Serasa, kits em atraso",
  ce: "estoque de materiais", pf: "pagamento de fornecedores", cp: "contas a pagar", px: "Pix do financeiro",
  lp: "link de pagamento e maquininha", contasEmpresa: "contas bancárias da empresa", agend: "agendamento dos acertos",
  av: "avaliações", cl: "cadastro de revendedoras", ind: "indicações", ercrono: "cronograma do ranking", er: "encomendas e reposições",
  pk: "kits (montagem/cadastro)", pr: "produção", ex: "expositores", cpc: "cadastro de peças", mk: "marketing", gr: "garantia",
  fc: "fotos de catálogo", sg: "PGR e PCMSO", jp: "pagamento em joias", mr: "relatório diário do marketing", mod: "modelos/influencers",
  tp: "tráfego pago", rc: "quem é Kit 100% Prata", cpe: "contas a pagar: baixas, CNPJ, empresa/família", dpc: "configuração do Direcionar",
  sc: "saldos das contas bancárias", es: "estoque Sorelly (posição mensal)", fx: "fiscal: notas e contas por CNPJ", pfmes: "resumo do mês dos fornecedores",
  agrev: "alterações da agenda de revendedoras", ri: "revendedoras do atendimento interno", chathor: "horário de trabalho de cada colaborador",
  kndados: "planilha de kits novos", lst: "listagens de retirada e os kits", aci: "registros de acerto do atendimento interno",
  int: "atendimentos do atendimento interno em andamento", pag: "pedidos de conta / pagamentos das representantes (fila do Direcionar)",
  kn: "kits novos direcionados às representantes", mel: "solicitações de melhorias", inicio: "comunicados da página inicial",
  revdia: "total de revendedoras do dia", contasreceber: "tela Contas a receber", fd: "faturamento e contas pagas por dia",
  fatdia: "faturamento do dia anterior", rpo: "operação das representantes: listagens e kits", comis: "comissões das representantes",
  rpf: "financeiro das representantes: acertos, entregas de kit novo e reposições",
};

export const ehDiretoriaTotal = (eu) => eu?.perfil === "ADMIN" && !PESSOAS_SEM_RH.includes(eu?.pessoaId);

// ── Definição das ferramentas para o GPT (formato Chat Completions)
export function definicoes(eu) {
  const lista = ROTAS.map(([r, d, q]) => `- ${r}: ${d}${q ? " Filtros: ?" + q : ""}`).join("\n");
  const f = [
    { name: "listar_modulos", description: "Lista os módulos do sistema que esta pessoa pode ler, com o que cada um guarda.", parameters: { type: "object", properties: {}, additionalProperties: false } },
    { name: "ler_modulo", description: "Lê um módulo do sistema (sorelly.estado_modulo). Sem 'chave' e sem 'buscar' devolve o mapa do módulo (chaves e tamanhos). Use 'buscar' para achar registros por nome, código, data etc.",
      parameters: { type: "object", properties: {
        modulo: { type: "string", description: "nome do módulo, ex.: rpf, aci, pag, lst" },
        chave: { type: "string", description: "opcional: só esta chave de primeiro nível" },
        buscar: { type: "string", description: "opcional: palavras que o registro precisa conter (todas), ex.: 'franciele 2026-12'" } },
        required: ["modulo"], additionalProperties: false } },
    { name: "consultar_sistema", description: "Lê uma rota de leitura do sistema com o acesso desta pessoa (se ela não puder, volta o erro de acesso). Rotas liberadas:\n" + lista,
      parameters: { type: "object", properties: {
        caminho: { type: "string", description: "caminho sem /api, com os filtros, ex.: revendedoras/012345 ou kits-atrasados?dias=90" },
        buscar: { type: "string", description: "opcional: palavras para filtrar a resposta (todas precisam aparecer no registro)" } },
        required: ["caminho"], additionalProperties: false } },
  ];
  if (ehDiretoriaTotal(eu)) f.push(
    { name: "listar_tabelas", description: "Diretoria: tabelas e colunas do banco do sistema (schemas sorelly e public).", parameters: { type: "object", properties: { filtro: { type: "string", description: "opcional: parte do nome da tabela" } }, additionalProperties: false } },
    { name: "consultar_banco", description: "Diretoria: roda UM SELECT no banco do sistema (Postgres), somente leitura, até " + LIMITE_LINHAS_SQL + " linhas, 10 s. Úteis: sorelly.estado_modulo(modulo, conteudo jsonb, versao), sorelly.estado_modulo_log(modulo, tipo, dados jsonb, por, em) = toda gravação dos últimos 45 dias (quem mudou o quê), sorelly.estado_item(modulo, chave, ...), sorelly.conta (contas de acesso).",
      parameters: { type: "object", properties: { sql: { type: "string", description: "um SELECT (ou WITH ... SELECT)" } }, required: ["sql"], additionalProperties: false } });
  return f.map((x) => ({ type: "function", function: x }));
}

// ── Limpeza do que volta ao GPT
const norm = (t) => String(t || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const SEMPRE_FORA = /senha|password|hash|token|secret|segredo/i;
const PESSOAL = /^(cpf|rg|documento|doc|cpf_cnpj|cpfcnpj)$/i;
function limpar(v, diretoria, prof = 0) {
  if (prof > 30) return "…";
  if (typeof v === "string") return v.startsWith("data:") ? "[arquivo]" : v.length > 400 ? v.slice(0, 400) + "…" : v;
  if (Array.isArray(v)) return v.map((x) => limpar(x, diretoria, prof + 1));
  if (v && typeof v === "object") {
    const o = {};
    for (const [k, x] of Object.entries(v)) {
      if (SEMPRE_FORA.test(k)) continue;
      if (!diretoria && PESSOAL.test(k)) { o[k] = "[oculto]"; continue; }
      o[k] = limpar(x, diretoria, prof + 1);
    }
    return o;
  }
  return v;
}
// achar registros que contêm todas as palavras (desce até achar o pedaço pequeno que casa)
function buscarEm(v, termos, caminho = "", out = [], tam = { n: 0 }) {
  if (tam.n > LIMITE_SAIDA) return out;
  const s = JSON.stringify(v) || "", sn = norm(s);
  if (!termos.every((t) => sn.includes(t))) return out;
  if (s.length <= 2500 || !v || typeof v !== "object") { out.push({ caminho: caminho || "(raiz)", valor: v }); tam.n += s.length; return out; }
  for (const [k, x] of Object.entries(v)) buscarEm(x, termos, caminho ? caminho + "." + k : k, out, tam);
  return out;
}
// mapa de um objeto grande: chaves, tipo e tamanho, com amostra pequena
function mapa(v, prof = 0) {
  if (Array.isArray(v)) return { lista: v.length, exemplo: v.length ? resumoCurto(v[0], prof) : null };
  if (v && typeof v === "object") {
    const ks = Object.keys(v);
    if (prof >= 1 || ks.length > 60) return { chaves: ks.length, primeiras: ks.slice(0, 15), exemplo: ks.length ? resumoCurto(v[ks[0]], prof) : null };
    const o = {}; ks.forEach((k) => { o[k] = mapa(v[k], prof + 1); }); return o;
  }
  return v;
}
const resumoCurto = (x) => { const s = JSON.stringify(x) || ""; return s.length > 600 ? s.slice(0, 600) + "…" : x; };
function saida(v, buscar) {
  const termos = norm(buscar).split(/\s+/).filter(Boolean);
  if (termos.length) {
    const achados = buscarEm(v, termos);
    if (!achados.length) return `Nada encontrado com "${buscar}".`;
    const s = JSON.stringify({ encontrados: achados.length, resultados: achados });
    return s.length > LIMITE_SAIDA ? s.slice(0, LIMITE_SAIDA) + "… (cortado: refine a busca)" : s;
  }
  const s = JSON.stringify(v);
  if (s.length <= LIMITE_SAIDA) return s;
  const m = JSON.stringify({ aviso: "Resposta grande: este é só o MAPA. Use 'buscar' ou 'chave' para ver registros.", mapa: mapa(v) });
  return m.length > LIMITE_SAIDA ? m.slice(0, LIMITE_SAIDA) + "…" : m;
}

// ── Chamada a uma rota do próprio sistema com o login da pessoa
async function lerRota(caminho, ctx) {
  const [base, qs = ""] = String(caminho || "").replace(/^\/?(api\/)?/, "").split("?");
  if (!PADROES.some((r) => r.test(base))) return { erro: "Rota não liberada para a Sorelly IA: " + base };
  const p = new URLSearchParams(qs); [...p.keys()].forEach((k) => { if (PARAMS_FORA.has(k)) p.delete(k); });
  const url = ctx.origem + "/api/" + base + (p.toString() ? "?" + p : "");
  const r = await fetch(url, { headers: { authorization: ctx.autorizacao }, signal: AbortSignal.timeout(30000) });
  const j = await r.json().catch(() => null);
  if (!r.ok) return { erro: (j && j.erro) || "A rota respondeu " + r.status };
  return { dados: j };
}

async function sqlSomenteLeitura(sql) {
  const q = String(sql || "").trim().replace(/;\s*$/, "");
  if (!/^(select|with)\b/i.test(q) || q.includes(";")) return "Só um SELECT por vez.";
  if (SEMPRE_FORA.test(q)) return "Consulta recusada: não leio senhas, hashes ou tokens.";
  const cli = await pool().connect();
  try {
    await cli.query("BEGIN TRANSACTION READ ONLY");
    await cli.query("SET LOCAL statement_timeout = '10s'");
    const r = await cli.query(`select * from (${q}) as coroinha limit ${LIMITE_LINHAS_SQL}`);   // performance-ok: só limita a consulta que a própria IA escreveu (as colunas são as dela)
    return saida({ linhas: r.rowCount, colunas: r.fields.map((f) => f.name), dados: limpar(r.rows, true) }, "");
  } catch (e) { return "Erro na consulta: " + ((e && e.message) || e); }
  finally { await cli.query("ROLLBACK").catch(() => {}); cli.release(); }
}

// ── Executa uma ferramenta pedida pelo GPT. ctx = {eu, origem, autorizacao}. Devolve {texto, aviso} (aviso = o que a tela mostra enquanto consulta).
export function avisoDe(nome, a = {}) {
  if (nome === "listar_modulos") return "Vendo o que você pode consultar";
  if (nome === "ler_modulo") return "Consultando " + (MODULOS[a.modulo] || a.modulo || "o sistema");
  if (nome === "consultar_sistema") return "Consultando " + String(a.caminho || "").split("?")[0];
  if (nome === "listar_tabelas") return "Vendo as tabelas do banco";
  if (nome === "consultar_banco") return "Consultando o banco";
  return "Consultando";
}
export async function executar(nome, a, ctx) {
  const dir = ctx.eu?.perfil === "ADMIN";
  try {
    if (nome === "listar_modulos") {
      const l = Object.keys(SETORES_DO_MODULO).filter((m) => podeModulo(ctx.eu, m)).map((m) => `${m}: ${MODULOS[m] || "-"}`);
      return l.length ? l.join("\n") : "Esta pessoa não abre nenhum módulo.";
    }
    if (nome === "ler_modulo") {
      const m = String(a.modulo || "");
      if (!/^[a-z][a-zA-Z0-9_]{0,29}$/.test(m)) return "Módulo inválido.";
      if (!podeModulo(ctx.eu, m)) return "Esta pessoa não tem acesso ao módulo " + m + ".";
      const r = await lerRota("estado/" + m, ctx);
      if (r.erro) return r.erro;
      let c = (r.dados && r.dados.conteudo) || {};
      if (a.chave) { if (!(a.chave in c)) return `A chave "${a.chave}" não existe. Chaves: ${Object.keys(c).slice(0, 80).join(", ")}`; c = { [a.chave]: c[a.chave] }; }
      return saida(limpar(c, dir), a.buscar);
    }
    if (nome === "consultar_sistema") {
      const r = await lerRota(a.caminho, ctx);
      return r.erro ? r.erro : saida(limpar(r.dados, dir), a.buscar);
    }
    if (nome === "listar_tabelas" || nome === "consultar_banco") {
      if (!ehDiretoriaTotal(ctx.eu)) return "Só a Diretoria consulta o banco direto.";
      if (nome === "consultar_banco") return await sqlSomenteLeitura(a.sql);
      const f = a.filtro ? `%${String(a.filtro).slice(0, 40)}%` : "%";
      return await sqlSomenteLeitura(`select table_schema||'.'||table_name as tabela, string_agg(column_name||' '||data_type, ', ' order by ordinal_position) as colunas from information_schema.columns where table_schema in ('sorelly','public') and table_name ilike '${f.replace(/'/g, "''")}' group by 1 order by 1`);
    }
    return "Ferramenta desconhecida.";
  } catch (e) {
    console.error("Coroinha: ferramenta", nome, (e && e.message) || e);
    return "A consulta falhou: " + ((e && e.message) || "erro");
  }
}

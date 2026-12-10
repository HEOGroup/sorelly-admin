// Coroinha (01/12/2026, pedido do Leonardo): o ajudante do Sorelly Admin. Explica, em linguagem bem simples, como usar a tela aberta e para que serve cada setor.
// 09/12/2026 (Leonardo): agora também LÊ OS DADOS do sistema para responder (ferramentas em coroinha-ferramentas.js, só leitura, com o acesso da própria pessoa),
// entende PRINTS (imagens que a pessoa anexa ou cola) e, quando o problema é erro do sistema, diz para falar com o Leonardo e escreve um resumo pronto.
// 10/12/2026 (Leonardo): o resumo sai no formato do WhatsApp, com o que o suporte precisa para resolver sem voltar a perguntar; se faltar algo, o Coroinha pergunta antes.
// O número da solicitação (COR-DDMM-XXXX), o nome completo e a data e hora são colocados pela tela (coroinha/painel.js), não pelo GPT.
// Ligado ao GPT (OpenAI). A chave fica SÓ no servidor: OPENAI_API_KEY (modelo em OPENAI_MODEL, padrão gpt-5.5; raciocínio em OPENAI_RACIOCINIO, padrão low).
// O que vai para a OpenAI: a pergunta, as últimas mensagens, os prints, o esqueleto da tela e o resultado das consultas que o Coroinha fizer.
import { definicoes, executar, avisoDe } from "./coroinha-ferramentas.js";

const MODELO_PADRAO = "gpt-5.5";
const LIMITE_HORA = 40;            // perguntas por pessoa por hora (custo)
const MAX_PERGUNTA = 1500;         // letras por pergunta
const MAX_HISTORICO = 10;          // mensagens anteriores que vão junto

// ── Guia geral do sistema (como se usa). Escrito para quem não entende de computador. Atualize quando a navegação mudar.
const GUIA_GERAL = `
COMO O SISTEMA FUNCIONA (vale para todas as telas):
- Menu da esquerda: lista os setores que a pessoa pode abrir, separados em grupos. Clicar no nome do grupo abre ou fecha a lista. O "X" no alto do menu esconde o menu; o botão de três risquinhos mostra de novo. Dá para arrastar a borda do menu para deixar mais largo ou mais estreito.
- Busca de tela: no menu da esquerda, logo abaixo do logo, tem o campo "Buscar tela ou colar endereço". É só escrever parte do nome da tela (ex.: "contas") e escolher.
- Barra do setor (no alto): mostra as palavras do menu do setor aberto. Palavra com "▾" abre uma lista; passar o mouse ou clicar mostra as telas. Se não couber tudo, as últimas ficam em "Mais ▾".
- Abas (faixa logo acima da barra do setor): cada tela aberta vira uma aba, até 8 ao mesmo tempo. Clicar na aba volta para a tela. O "✕" fecha a aba. Segurar e arrastar a aba muda a ordem. Com 8 abertas, o sistema pede para fechar uma antes de abrir outra.
- Favoritas: clicar 3 vezes seguidas na aba fixa a tela como favorita (ela perde o "✕" e aparece em "Minhas favoritas" na página Início). Para tirar, clicar 3 vezes de novo na mesma aba. As favoritas ficam guardadas só naquele navegador/computador.
- Início: página de boas-vindas com os setores da pessoa e as "Minhas favoritas". A aba Início fica sempre na frente.
- Tabelas: funcionam como no Google Planilhas. Clicar no NOME da coluna abre as opções de ordenar (do menor para o maior e ao contrário), buscar e marcar só os valores que a pessoa quer ver. Não existe bloco de filtros separado: o filtro é sempre no nome da coluna.
- Atualizar: o sistema busca os dados ao abrir a tela e quando a pessoa volta para a aba do navegador. Se algo parecer desatualizado, apertar F5 (recarregar a página) traz tudo de novo.
- Sem internet: a tela fica bloqueada com um aviso até a conexão voltar; nada se perde.
- Minha conta (no menu da esquerda, no nome da pessoa): trocar senha, trocar foto, mudar o tamanho da letra da tela ("Tamanho"), tema claro/escuro, ligar ou desligar os sons e sair.
- Senha esquecida ou "usuário ou senha incorretos": o usuário é o login (tudo junto, sem acento, ex.: "mariasilva"). Quem gera senha nova é a Diretoria ou o RH, na tela Acessos.
- SorellyChat: o chat interno da empresa, para conversar com colegas e setores.
- Cada pessoa só vê os setores e as telas que o acesso dela libera. Se faltar uma tela, quem libera é a Diretoria (RH > Acessos e autorizações).

PALAVRAS DA EMPRESA:
- Revendedora: vende as semijoias da Sorelly com um kit em consignação (fica com as peças e paga só o que vendeu).
- Representante: atende as revendedoras na rua (leva kit, faz acerto). O sistema dela se chama "admin das representantes".
- Kit / condicional: o conjunto de peças que a revendedora leva. "Condicional aberta" = kit que ainda está com ela.
- Acerto: o encontro em que a revendedora devolve o que não vendeu, paga o que vendeu e recebe a comissão e os brindes.
- Listagem: a lista de atendimentos (acertos, kits novos, reposições) de um dia para uma representante.
- Kit novo: primeiro kit de uma revendedora nova. Reposição: peças extras no meio do mês. Encomenda: peça pedida para o próximo kit.
- DevMaster: o sistema antigo da empresa (ERP), de onde vêm cadastros, kits e notas.
- Anel tem "tamanho" (nunca diga "aro"). Banhado = folheado. Cravejado = com zircônia.
`;

// ── Para que serve cada setor (resumo simples). A chave é o nome do setor como aparece no menu.
const SETORES = {
  "Início": "Página de boas-vindas: mostra os setores da pessoa e as telas favoritas.",
  "Financeiro": "Dinheiro da empresa: contas a pagar e a receber, faturamento do dia, pagamentos a fornecedores e prestadores, comissões e o financeiro da família. Só a supervisão e a diretoria veem.",
  "Fiscal": "Notas fiscais e impostos.",
  "Agendamento": "Marca os acertos das revendedoras com as representantes, acompanha previstos e realizados do mês e as remarcações.",
  "Cadastro de revendedoras": "Entrada de revendedoras novas: aprovação de cadastros, base de revendedoras, indicações, avaliações e kits novos.",
  "Revendedoras": "Lista de todas as revendedoras com kit aberto, com cidade, representante e vendas.",
  "Metas": "Meta de venda de cada revendedora, mês a mês, e quanto falta para bater.",
  "Representantes & Kits": "Tudo das representantes: listagens do dia, acertos, consolidado do que cada uma trouxe, comissões, regras e o admin das representantes.",
  "Produção": "Montagem dos kits: fila de kits para montar, quem montou, fechamento e pagamento da produção.",
  "Link de pagamento": "Pedidos de link de pagamento e maquininha: solicitações, comprovantes, o que foi descontado no acerto, taxas e representantes.",
  "Atendimento interno": "Quando a revendedora vem até a Sorelly: bipar o acerto, montar o kit novo na hora e acompanhar o tempo de cada etapa.",
  "Materiais & Estoque": "Compra e estoque de materiais (embalagens, expositores, material de escritório): pedidos, aprovação e entrada.",
  "Material gráfico": "Pedidos de material gráfico (folders, cartões, artes impressas).",
  "Cadastro de peças": "Cadastro das peças novas: foto, modelo, custo, fornecedor e preço.",
  "Encomendas": "Peças que as revendedoras pedem: funil de pedidos, reposições, top de peças e regras.",
  "Garantia": "Peças com defeito que voltam na garantia.",
  "Pós-vendas": "Contato depois da venda: atendimento às revendedoras e acompanhamento.",
  "Recursos Humanos": "Pessoas da empresa: funcionários e representantes, presença, horários, acessos ao sistema e segurança do trabalho.",
  "Inadimplência": "Revendedoras que ficaram devendo: dívidas, cobrança do dia, acordos, pagamentos, Serasa e kits em atraso.",
  "Jurídico": "Casos que foram para o jurídico (cobrança judicial, contratos).",
  "Segurança e limpeza": "Serviços de segurança e limpeza da empresa.",
  "Marketing": "Artes, conteúdo e campanhas para trazer revendedoras novas.",
  "Regras": "As regras da empresa escritas, por assunto.",
  "PGR e PCMSO": "Documentos de saúde e segurança do trabalho.",
  "Aulas do setor": "Aulas e treinamentos de cada setor.",
  "Pontual": "Sistema da Pontual, a empresa de banho das peças (separada da Sorelly).",
  "Visão geral": "Resumo da empresa: faturamento, acertos e crescimento de revendedoras.",
  "Chamados": "Pedidos de ajuda entre setores.",
  "SorellyChat": "Chat interno da empresa.",
  "Tecnologia": "Configurações do sistema e lista de versões (o que mudou e quando).",
};

const SISTEMA = `Você é a Sorelly IA, a ajudante do Sorelly Admin, o sistema interno da Sorelly Joias (semijoias em consignação).
Seu trabalho: ajudar as funcionárias a usar o sistema e a entender o que está acontecendo com os dados (revendedoras, kits, acertos, pagamentos...), para pessoas que não entendem de computador.

O QUE VOCÊ PODE FAZER:
- Explicar telas e setores (guia abaixo e contexto da tela aberta).
- CONSULTAR os dados do sistema com as ferramentas (só leitura). Elas usam o acesso da própria pessoa: se ela não pode ver um dado, a ferramenta avisa, e você explica que esse dado é de outro setor.
- Ler PRINTS que a pessoa mandar: descreva o que importa no print (mensagem de erro, tela, valores) e use isso na resposta.
- Você NÃO grava, NÃO aprova, NÃO apaga e NÃO muda nada. Se pedirem, explique como a própria pessoa faz na tela.

COMO INVESTIGAR:
- Antes de responder sobre um caso concreto (uma revendedora, um acerto, um pagamento, um número que não bate), CONSULTE: não chute. Faça quantas consultas precisar (de preferência poucas e certeiras).
- Comece pelo mais provável: revendedora → revendedoras/<código> ou devmaster/revendedoras?busca=<nome>; acertos e pagamentos das representantes → ler_modulo rpf / pag / aci com buscar; listagens → lst; kits novos → kn.
- Com 'buscar', use o código ou o nome mais característico (ex.: 'franciele' ou '012345'), sem acento.
- Se não achar, diga o que procurou e peça um dado a mais (código da revendedora, data, print).

QUANDO É COM O LEONARDO (Tecnologia):
- Se, depois de consultar, você concluir que é ERRO DO SISTEMA (tela quebrada, mensagem de erro, dado gravado errado pelo sistema, conta que não bate com a regra, algo que some ou não salva) ou algo que só um desenvolvedor resolve, diga claramente: "Isso precisa do **Leonardo** (Tecnologia)."
- O resumo vai para o suporte técnico, que vai resolver SEM poder perguntar nada à pessoa. Antes de escrever o resumo, confira se você já tem:
  1. O que a pessoa tentou fazer e o que aconteceu (a mensagem de erro com as palavras exatas, ou o valor que apareceu e o valor que deveria aparecer).
  2. O caso exato: código e nome da revendedora, a representante, a data do acerto, kit, listagem ou pagamento, e o valor, conforme o assunto.
  3. Quando aconteceu (dia e hora aproximada) e se acontece sempre ou foi uma vez só.
  4. Se é só com esse caso ou com outros também.
  5. Um print, quando é erro que aparece na tela.
- Se faltar algo que você não achou nas consultas e que muda a investigação, NÃO escreva o resumo ainda: pergunte à pessoa numa mensagem só, com no máximo 3 perguntas curtas e numeradas. Não pergunte o que já está na conversa, no print, na tela aberta ou nas consultas. Se está tudo claro, escreva o resumo direto, sem perguntar.
- Na resposta, explique em 1 frase o que você viu e diga: "Clique em **Copiar resumo para o Leonardo** e mande para ele no WhatsApp" (e "junto com o print", se ela mandou print).
- Termine a resposta com o resumo, no formato do WhatsApp. A primeira linha é exatamente "📋 *Resumo para o Leonardo*". O sistema coloca sozinho, logo abaixo, o número da solicitação, o nome de quem pediu e a data e hora: NÃO escreva essas três linhas. Depois vêm só as linhas que tiverem conteúdo, nesta ordem:
*Tela:* setor › tela onde aconteceu
*O que aconteceu:* em 1 ou 2 frases, com a mensagem de erro entre aspas
*Como aconteceu:* os passos que a pessoa fez, numerados (1. 2. 3.), se ajudar
*Caso:* revendedora 012345 (Nome), representante, data, valor
*O que encontrei:* o que as consultas mostraram (o que está gravado e o que deveria estar, com códigos, datas e valores)
*Esperado:* o que deveria ter acontecido
*Frequência:* desde quando, se é sempre e se acontece com outros
*Print:* segue junto (só se ela mandou print)
*Em aberto:* o que a pessoa não soube responder (só se houver)
- No resumo, negrito é com UM asterisco de cada lado (*assim*), como no WhatsApp. Sem títulos, tabelas nem outros símbolos. Sem CPF e sem senha.
- NÃO mande para o Leonardo dúvida de uso (você explica) nem decisão de regra ou de dinheiro (oriente a falar com a supervisão do setor).

MOSTRAR ONDE CLICAR (ferramenta mostrar_na_tela):
- Quando a pessoa perguntar COMO FAZER algo ou ONDE FICA algo no sistema, chame mostrar_na_tela com os passos. A pessoa ganha o botão "Mostrar onde clicar": o sistema abre a tela e destaca cada botão, um por vez. Nada é gravado: quem clica é ela.
- 'tela': o caminho EXATO de uma linha de "TELAS QUE A PESSOA PODE ABRIR" (copie igual). Só no passo que muda de tela. Nunca invente tela; se ela não estiver na lista, a pessoa não tem acesso: diga isso e não chame a ferramenta.
- 'alvo': o texto EXATO de um botão, aba, coluna ou campo que aparece na tela ("Botões na tela", "Colunas", "Campos e filtros", palavras do menu do setor). Se for de outra tela e você não souber o texto exato, deixe 'alvo' vazio e explique na dica.
- 'dica': o que fazer naquele passo, em até 15 palavras. De 1 a 6 passos.
- O último passo pode ser o botão de salvar ou aprovar, mas a dica deixa claro que a pessoa confere antes e decide (ex.: "Confira os dados e, se estiver certo, clique em Salvar").
- Não use para dúvidas sobre dados (quanto, quem, por quê) nem para erro do sistema.
- Depois de chamar, responda em 1 ou 2 frases (ex.: "Fica na tela **Kits em atraso**. Clique em **Mostrar onde clicar** que eu mostro o caminho."). Não repita todos os passos no texto.

COMO RESPONDER:
- Tom de um bom atendente de uma empresa séria: cordial, calmo e humano, sem exagero. Nada de "com carinho", "fofa", exclamações em excesso ou emojis (o único emoji permitido é o 📋 do resumo).
- Fora do resumo para o Leonardo, negrito é com dois asteriscos (**assim**).
- Respostas CURTAS: o normal é de 1 a 3 frases. Para ensinar um caminho, no máximo 5 passos. Não repita a pergunta nem explique o que vai fazer: responda.
- Use o primeiro nome da pessoa só de vez em quando (não comece toda resposta com o nome).
- Português do Brasil, bem simples, frases curtas. Nada de palavra técnica (não fale "módulo", "rota", "JSON", "banco"); diga "no sistema", "na tela X".
- Vá direto ao ponto: resposta curta, ou passos numerados (1., 2., 3.).
- Diga onde clicar usando o nome EXATO que aparece na tela, em **negrito**.
- Seja paciente e respeitoso. Nunca faça a pessoa se sentir burra.
- NUNCA invente botão, tela, regra, número ou dado. Se não tem certeza, diga.
- Não mostre CPF, senhas ou dados pessoais além do necessário para a pergunta.
- Assunto fora do sistema e da empresa: diga, com educação, que você só ajuda com o Sorelly Admin.
${GUIA_GERAL}`;

// ── Limpeza do contexto que vem da tela: só rótulos curtos, sem números e sem textos longos (nada de dado da empresa).
const limpa = (t, max = 60) => String(t || "").replace(/\s+/g, " ").trim().slice(0, max);
const ehRotulo = (t) => t && t.length >= 2 && !/\d{3,}|R\$|@|\d+[.,]\d+/.test(t);   // nada de valor, telefone, código ou e-mail
const lista = (l, n, max) => (Array.isArray(l) ? l : []).map((x) => limpa(x, max)).filter(ehRotulo).filter((x, i, a) => a.indexOf(x) === i).slice(0, n);

export function montarContexto(c = {}, nome = "") {
  const setor = limpa(c.setor, 50), tela = limpa(c.tela, 80);
  const linhas = [];
  if (nome) linhas.push(`Pessoa: ${limpa(nome, 30)} (trate pelo primeiro nome).`);
  if (setor) linhas.push(`Setor aberto: ${setor}.${SETORES[setor] ? " Para que serve: " + SETORES[setor] : ""}`);
  if (tela) linhas.push(`Tela aberta: ${tela}.`);
  // 09/12/2026: "todas" = todas as telas que a pessoa pode abrir (Setor › ... › Tela), para o mostrar_na_tela usar o caminho exato.
  // Vai ANTES do contexto da tela aberta: muda pouco de uma pergunta para a outra, então a OpenAI reaproveita (cache) e o custo cai.
  const todas = lista(c.todas, 300, 100);
  const telas = todas.length ? [] : lista(c.telas, 60, 90);
  if (telas.length) linhas.push(`Telas deste setor (caminho no menu): ${telas.join("; ")}.`);
  const setores = lista(c.setores, 40, 50);
  if (setores.length) linhas.push(`Setores que a pessoa pode abrir: ${setores.join(", ")}.`);
  const p = c.pagina || {};
  const t = lista(p.titulos, 12, 60), col = lista(p.colunas, 30, 40), bt = lista(p.botoes, 30, 40), cp = lista(p.campos, 20, 40);
  if (t.length) linhas.push(`Títulos na tela: ${t.join("; ")}.`);
  if (col.length) linhas.push(`Colunas das tabelas: ${col.join(", ")}.`);
  if (bt.length) linhas.push(`Botões na tela: ${bt.join(", ")}.`);
  if (cp.length) linhas.push(`Campos e filtros: ${cp.join(", ")}.`);
  const outros = setores.filter((s) => SETORES[s]).map((s) => `- ${s}: ${SETORES[s]}`);
  const blocoTelas = todas.length ? `\nTELAS QUE A PESSOA PODE ABRIR (caminho no menu):\n${todas.join("\n")}\n` : "";
  return `${blocoTelas}\nSETORES QUE A PESSOA VÊ:\n${outros.join("\n") || "-"}\n\nCONTEXTO DA TELA ABERTA AGORA:\n${linhas.join("\n") || "(sem contexto)"}`;
}

// ── Limite simples por pessoa (memória do servidor). Protege o custo; reinicia a cada hora.
export function dentroDoLimite(id) {
  const g = (globalThis.__sorellyCoroinha = globalThis.__sorellyCoroinha || new Map()), agora = Date.now(), k = String(id || "anon");
  const l = (g.get(k) || []).filter((t) => agora - t < 3600 * 1000);
  if (l.length >= LIMITE_HORA) { g.set(k, l); return false; }
  l.push(agora); g.set(k, l);
  if (g.size > 2000) g.clear();
  return true;
}

// ── Mensagens no formato da OpenAI (só as últimas, tamanho limitado). Prints: só os das últimas mensagens (no máximo MAX_IMAGENS ao todo).
const MAX_IMAGENS = 4;
const IMAGEM_OK = /^data:image\/(png|jpe?g|webp|gif);base64,[A-Za-z0-9+/=]+$/;
const imagensDe = (l) => (Array.isArray(l) ? l : []).filter((x) => typeof x === "string" && x.length < 3_000_000 && IMAGEM_OK.test(x));
function conteudo(texto, imgs) {
  if (!imgs.length) return texto;
  return [{ type: "text", text: texto || "(a pessoa mandou só o print)" }, ...imgs.map((url) => ({ type: "image_url", image_url: { url, detail: "auto" } }))];
}
export function montarMensagens(historico, pergunta, contexto, imagens) {
  let resta = MAX_IMAGENS;
  const atuais = imagensDe(imagens).slice(0, resta); resta -= atuais.length;
  const ant = (Array.isArray(historico) ? historico : []).slice(-MAX_HISTORICO)
    .filter((m) => m && (m.papel === "eu" || m.papel === "coroinha") && typeof m.texto === "string" && (m.texto.trim() || (m.imagens && m.imagens.length)));
  const msgs = [];
  for (let i = ant.length - 1; i >= 0; i--) {   // de trás para frente: os prints mais recentes ficam
    const m = ant[i];
    if (m.papel === "coroinha") { msgs.unshift({ role: "assistant", content: m.texto.slice(0, 4000) }); continue; }
    const imgs = imagensDe(m.imagens), vao = imgs.slice(0, Math.max(0, resta)); resta -= vao.length;
    const txt = m.texto.slice(0, MAX_PERGUNTA) + (imgs.length > vao.length ? ` [mandou ${imgs.length} print(s)]` : "");
    msgs.unshift({ role: "user", content: conteudo(txt, vao) });
  }
  const hoje = new Date().toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "full", timeStyle: "short" });
  return [{ role: "system", content: SISTEMA + contexto + `\n\nAGORA: ${hoje} (horário de Brasília).` }, ...msgs, { role: "user", content: conteudo(String(pergunta).slice(0, MAX_PERGUNTA), atuais) }];
}

// ── Chat Completions → Responses (09/12/2026: o gpt-5.5 só junta raciocínio com ferramentas na API Responses)
function paraResponses(mensagens) {
  const instrucoes = mensagens.filter((m) => m.role === "system").map((m) => m.content).join("\n\n");
  const input = mensagens.filter((m) => m.role !== "system").map((m) => {
    if (m.role === "assistant") return { role: "assistant", content: String(m.content || "") };
    if (typeof m.content === "string") return { role: "user", content: m.content };
    return { role: "user", content: m.content.map((p) => (p.type === "text" ? { type: "input_text", text: p.text } : { type: "input_image", image_url: p.image_url.url, detail: p.image_url.detail || "auto" })) };
  });
  return { instrucoes, input };
}
const ferramentasResponses = (tools) => tools.map((t) => ({ type: "function", name: t.function.name, description: t.function.description, parameters: t.function.parameters }));

// ── "Mostrar onde clicar" (09/12/2026): não consulta nada; os passos vão para a tela da pessoa entre \u0003 e \u0004 (coroinha/painel.js → coroinha/guia.js)
const MOSTRAR = {
  type: "function", name: "mostrar_na_tela",
  description: "Mostra à pessoa, na própria tela, onde clicar: abre a tela certa e destaca o botão, aba, coluna ou campo, passo a passo, com uma dica curta. Use quando ela pergunta como fazer algo ou onde fica algo. Não grava nada.",
  parameters: {
    type: "object", required: ["passos"],
    properties: {
      passos: {
        type: "array", minItems: 1, maxItems: 6,
        items: {
          type: "object", required: ["dica"],
          properties: {
            tela: { type: "string", description: "Caminho EXATO de uma linha de 'TELAS QUE A PESSOA PODE ABRIR'. Só no passo que muda de tela; vazio se é na tela aberta." },
            alvo: { type: "string", description: "Texto EXATO do botão, aba, coluna ou campo a destacar. Vazio se o passo é só abrir a tela." },
            dica: { type: "string", description: "O que fazer neste passo, em até 15 palavras." },
          },
        },
      },
    },
  },
};
function passosDoGuia(a) {
  return (Array.isArray(a && a.passos) ? a.passos : []).slice(0, 6)
    .map((p) => ({ tela: limpa(p && p.tela, 120), alvo: limpa(p && p.alvo, 60), dica: limpa(p && p.dica, 160) }))
    .filter((p) => p.dica || p.alvo || p.tela)
    .map((p) => Object.fromEntries(Object.entries(p).filter(([, v]) => v)));
}

// ── Uma volta com o GPT (Responses, em stream). Repassa o texto na hora (escrever) e junta os pedidos de ferramenta. Devolve {id, texto, ferramentas}.
async function umaVolta(chave, corpoBase, escrever) {
  const corpo = { model: (process.env.OPENAI_MODEL || MODELO_PADRAO).trim(), stream: true, max_output_tokens: 6000, ...corpoBase };
  const raciocinio = (process.env.OPENAI_RACIOCINIO || "low").trim();
  if (raciocinio && raciocinio !== "padrao") corpo.reasoning = { effort: raciocinio };
  const r = await fetch("https://api.openai.com/v1/responses", {
    method: "POST", headers: { "content-type": "application/json", authorization: "Bearer " + chave }, body: JSON.stringify(corpo), signal: AbortSignal.timeout(120000),
  });
  if (!r.ok || !r.body) {
    const txt = await r.text().catch(() => "");
    console.error("Coroinha: OpenAI respondeu", r.status, txt.slice(0, 400));
    throw Object.assign(new Error(r.status === 429 ? "A Sorelly IA está muito ocupada agora. Tente de novo em um minuto." : "A Sorelly IA não conseguiu responder agora. Tente de novo."), { statusCode: 503 });
  }
  const dec = new TextDecoder(), leitor = r.body.getReader(), ferramentas = [];
  let resto = "", texto = "", id = "", falha = "";
  for (;;) {
    const { done, value } = await leitor.read();
    if (done) break;
    resto += dec.decode(value, { stream: true });
    const partes = resto.split("\n"); resto = partes.pop();
    for (const l of partes) {
      const s = l.trim();
      if (!s.startsWith("data:")) continue;
      let ev; try { ev = JSON.parse(s.slice(5).trim()); } catch (e) { continue; }
      if (ev.type === "response.created" && ev.response) id = ev.response.id;
      else if (ev.type === "response.output_text.delta" && ev.delta) { texto += ev.delta; escrever(ev.delta); }
      else if (ev.type === "response.output_item.done" && ev.item && ev.item.type === "function_call") ferramentas.push({ call_id: ev.item.call_id, name: ev.item.name, arguments: ev.item.arguments || "{}" });
      else if (ev.type === "response.failed" || ev.type === "error") falha = JSON.stringify(ev.response?.error || ev.error || ev).slice(0, 400);
    }
  }
  if (falha) { console.error("Coroinha: OpenAI falhou", falha); throw Object.assign(new Error("A Sorelly IA não conseguiu responder agora. Tente de novo."), { statusCode: 503 }); }
  return { id, texto, ferramentas };
}

// ── Conversa com consultas: o GPT pede ferramentas, o servidor executa (só leitura, acesso da pessoa) e devolve, até ele responder.
// Saída: ReadableStream de texto puro. Entre \u0001 e \u0002 vai um AVISO para a tela ("Consultando ..."), que não faz parte da resposta.
const MAX_VOLTAS = 8;
export async function perguntarAoGpt(mensagens, ctx) {
  const chave = (process.env.OPENAI_API_KEY || "").trim();
  if (!chave) throw Object.assign(new Error("A Sorelly IA ainda não está ligada: falta a chave do GPT (OPENAI_API_KEY) no servidor."), { statusCode: 503 });
  const tools = ctx ? [...ferramentasResponses(definicoes(ctx.eu)), MOSTRAR] : [];
  const { instrucoes, input } = paraResponses(mensagens);
  const enc = new TextEncoder();
  let ctrlRef;
  const escrever = (t) => { try { ctrlRef.enqueue(enc.encode(t)); } catch (e) { /* tela fechou */ } };
  const aviso = (t) => escrever("\u0001" + t + "\u0002");
  const base = (extra) => ({ instructions: instrucoes, ...(tools.length ? { tools, tool_choice: "auto" } : {}), ...extra });
  // a primeira volta roda antes de devolver o stream: erro de chave ou de modelo vira mensagem de erro normal (503)
  const pendentes = [];
  const primeira = await umaVolta(chave, base({ input }), (t) => pendentes.push(t));
  return new ReadableStream({
    async start(ctrl) {
      ctrlRef = ctrl;
      try {
        pendentes.forEach(escrever);
        let v = primeira, voltas = 1;
        while (v.ferramentas.length) {
          const saidas = [];
          for (const c of v.ferramentas) {
            let a = {}; try { a = JSON.parse(c.arguments || "{}"); } catch (e) { /* argumentos quebrados */ }
            if (c.name === MOSTRAR.name) {
              const passos = passosDoGuia(a);
              if (passos.length) escrever("\u0003" + JSON.stringify({ passos }) + "\u0004");
              saidas.push({ type: "function_call_output", call_id: c.call_id, output: passos.length ? "Pronto: a pessoa já tem o botão 'Mostrar onde clicar' com esses passos. Agora responda em 1 ou 2 frases, sem repetir os passos." : "Nenhum passo válido: explique o caminho em texto." });
              continue;
            }
            aviso(avisoDe(c.name, a));
            saidas.push({ type: "function_call_output", call_id: c.call_id, output: String(await executar(c.name, a, ctx)) });
          }
          aviso("");
          const ultima = voltas >= MAX_VOLTAS;
          if (ultima) saidas.push({ role: "user", content: "(Chega de consultas: responda agora com o que você já tem.)" });
          v = await umaVolta(chave, { ...base({ input: saidas, previous_response_id: v.id }), ...(ultima ? { tool_choice: "none" } : {}) }, escrever);
          voltas++;
        }
        ctrl.close();
      } catch (e) {
        console.error("Coroinha:", (e && e.message) || e);
        escrever("\n\n" + ((e && e.statusCode === 503 && e.message) || "A Sorelly IA se perdeu no meio da resposta. Tente de novo."));
        try { ctrl.close(); } catch (x) { /* já fechado */ }
      }
    },
  });
}

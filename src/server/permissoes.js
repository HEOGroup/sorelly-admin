import { MODULOS_REP } from "./rep-filtro.js";
// Quem pode abrir cada módulo (provisório: por SETOR da pessoa; ajustar aqui com o Marcus).
// A Diretoria (perfil ADMIN) abre tudo. Os demais abrem o módulo se um dos setores da pessoa (usuario_login.setores) estiver na lista dele; "*" = todo mundo logado.
// ATENÇÃO: neste atalho a permissão é por MÓDULO inteiro. "Ver só os próprios pedidos" dentro de um módulo continua sendo regra da tela, não do servidor; por isso dados sensíveis ficam em módulos de setor restrito.
// Chaves = nomes do estado do sistema (s.rh, s.cf, s.ce ...).
export const SETORES_DO_MODULO = {
  mav: ["montagem"],   // montagens avulsas (10/12/2026): setor Montagem e Diretoria; não mexe em listagem, estoque nem acerto
  nav: ["*"],   // 25/11/2026: o que antes ficava só no navegador de cada um (atendimentos antigos, perfis, alertas, regras, formas de pagamento, rotina...); antes TODO navegador já tinha tudo isso, então o acesso não muda
  rhsol: ["*"],   // solicitações de mudança de cadastro: quem pede (supervisão do setor) e quem confirma (RH) precisam ler e gravar
  rh: ["rh"], eq: ["rh"],
  cf: ["cobranca"], ff: ["socios"],
  inad: ["cobranca"],   // setor de Inadimplência (11/11/2026): dívidas, pagamentos, Serasa e kits em atraso; uma chave por registro. Só a Amanda de Miranda (setor cobranca) e a Diretoria
  ce: ["*"],
  pf: ["financeiro"], cp: ["financeiro"], px: ["financeiro"], lp: ["financeiro", "linkpag", "agendamento"],   // Link de pagamento: o Agendamento (atendimento interno) lê os links já pagos da revendedora e registra o link pago por fora (11/11/2026)
  contasEmpresa: ["financeiro"],
  agend: ["agendamento", "financeiro"],
  av: ["rh", "cadastro"], cl: ["cadastro"], ind: ["cadastro", "kitsnovos"],
  ercrono: ["encomendas", "marketing"],   // cronograma de postagens do ranking (23/11/2026): situação de cada dia; o Marketing já grava quando o Marcus liberar a tela
  er: ["encomendas"],   // Encomendas e reposições (30/10/2026): pedidos, Top 50 e horários, compartilhados pelo setor Encomendas (Diretoria abre tudo)
  pk: ["montagem", "cadastro"], pr: ["producao", "montagem"], ex: ["encomendas", "montagem", "agendamento"], cpc: ["pecas"],   // agendamento dá baixa quando o expositor volta (09/11/2026); cpc = Cadastro de peças (a chave estava dentro do comentário e ficou sem efeito)
  mk: ["marketing"], gr: ["garantia"],
  fc: ["marketing"],   // Marketing › Fotos de catálogo (10/11/2026): controle das fotos das peças novas; só Marketing e Diretoria
  sg: ["*"],   // PGR e PCMSO por CNPJ (17/11/2026): todo colaborador logado lê e abre os documentos; a tela mostra só os do CNPJ de cada um, e só RH e diretoria anexam (autorização sg_gerir)
  jp: ["rh", "pecas"],   // RH › Pagamento em joias (17/11/2026): RH e cadastro de peças (separa as joias); a Diretoria abre tudo; quem autoriza é a autorização joias_autoriza
  mr: ["marketing"],   // Marketing › Relatório diário (17/11/2026): só Marketing e Diretoria
  mod: [],   // Marketing › Modelos (veio das Encomendas em 12/11/2026): Diretoria e as pessoas de PESSOAS_DO_MODULO (Castilho); a tela também confere a autorização modelos_ver
  tp: ["marketing"],   // Marketing › Tráfego pago (05/11/2026): investimento em anúncios, leads e cadastradas do Diego; só Marketing e Diretoria
  rc: ["*"],   // quem é Kit 100% Prata (12/11/2026): todo mundo logado lê (atendimento, agendamento, representantes) e a marcação vale igual em todos os computadores
  cpe: ["financeiro"],   // Contas a pagar (18/11/2026): baixas dadas no sistema, CNPJ trocado, marca Empresa/Família, contas lançadas à mão e histórico; Financeiro e Diretoria
  dpc: ["financeiro"],   // configuração do Direcionar (18/11/2026): contas fixas das representantes, regras e valor fora do normal
  sc: ["financeiro"],   // saldos das contas bancárias (Financeiro › Contas bancárias): compartilhados entre quem lança (Nayale, Marcus), 28/10/2026
  es: ["financeiro"],   // Estoque Sorelly (Financeiro, 09/11/2026): posição mensal do estoque de peças, números altos; só Financeiro e Diretoria
  fx: ["financeiro"],   // Fiscal (Financeiro, 09/11/2026): notas de entrada, saídas e contas por CNPJ, carregados do admin antigo; só Financeiro e Diretoria
  pfmes: ["financeiro"],   // resumo do mês dos fornecedores (planilha Pag Fornecedores, RESUMO MÊS): gravado por scripts/planilha-fornecedores.mjs, lido pelo Direcionar Pix (28/10/2026)
  agrev: ["agendamento"],   // alterações da Agenda de revendedoras (troca de representante, data do acerto, observação) feitas pela Ana Maria enquanto a DevMaster ainda manda (29/10/2026)
  ri: ["agendamento"],   // revendedoras do atendimento interno (lista, contatos e agenda da Tamara): Agendamento e Diretoria (28/10/2026)
  chathor: ["*"],   // horário de trabalho de cada colaborador para a faixa do alto da conversa do SorellyChat (só nome, entrada, saída e dias; sem salário nem CPF)
  kndados: ["kitsnovos", "cadastro"],   // planilha de kits novos da Michele (03/11/2026): dados reais só no servidor, nunca no Git
  lst: ["*"],   // listagens de retirada e os kits delas (05/11/2026, Marcus): a Montagem, a Bipagem, as Condicionais e as representantes veem a MESMA listagem em qualquer aparelho. Dados reais só no servidor, nunca no Git.
  aci: ["*"],   // registros de acerto do atendimento interno (10/11/2026): o Consolidado Sorelly precisa do mesmo registro em todos os computadores; uma chave por acerto
  int: ["*"],   // atendimentos do Atendimento interno (10/11/2026, Marcus): quem atende e quem acompanha veem o mesmo atendimento em andamento; uma chave por atendimento
  pag: ["*"],   // pedidos de conta (09/11/2026, Marcus): o atendimento interno e as representantes ENVIAM, e TODO o Financeiro recebe na fila do Direcionar; uma chave por pedido
  kn: ["*"],   // kits novos direcionados pela Michele às representantes (29/10/2026): todo mundo logado lê, para o kit chegar no app da representante em qualquer aparelho
  mel: ["*"],   // solicitações de melhorias (28/10/2026): todo funcionário lê e envia; quem responde (Diretoria e Desenvolvimento) é regra da tela
  inicio: ["*"],   // comunicados da página inicial (27/10/2026): todo mundo logado lê; quem publica é a Diretoria (regra da tela)
  revdia: ["*"],   // total de revendedoras do dia (automático, DevMaster): todo mundo logado pode ler
  contasreceber: ["financeiro"],   // tela Contas a receber (DevMaster, só leitura): Financeiro e Diretoria (27/10/2026)
  fd: ["financeiro"],   // faturamento e contas pagas por dia lançados pela equipe (corte do admin antigo, 29/10/2026): Financeiro e Diretoria
  fatdia: ["financeiro"],   // faturamento do dia anterior (automático, DevMaster): só financeiro (e Diretoria, que já abre tudo)
  // App real da representante (05/11/2026, src/server/estado-itens.js): uma linha por item, o app grava pelo servidor e a equipe pelo navegador.
  rpo: ["montagem", "kitsnovos", "cadastro", "agendamento", "encomendas", "financeiro", "producao"],   // operação: listagens e kits das representantes (sem valores de acerto)
  comis: ["financeiro"],   // comissões das representantes (23/11/2026): percentuais, gasolina, km e pagamentos lançados; Financeiro e Diretoria gravam. A conta de representante lê só a parte dela (rep-filtro.js)
  rpf: ["financeiro", "agendamento"],   // financeiro: acertos, entregas de kit novo e reposições registrados no app (Consolidado, Comissões, Inadimplência)
};

// Módulos que uma PESSOA específica abre além da Diretoria e dos setores da lista (Marcus, 12/11/2026): Castilho (47, Marketing) abre Modelos e Metas.
// MONTADORAS (12/12/2026, Marcus: "preciso que consigam montar os kits pelo sistema"): a conta delas é básica, SEM setor. O que a tela delas pede ao
// servidor abre pela PESSOA. Mesmos números das montadoras ativas de domain/equipe.js (o teste scripts/testar-acesso-montadoras.mjs confere).
// Vale só para a tela de montar: Fila, análise, bônus, edição de registro e venda em dinheiro continuam só do setor Montagem e da Diretoria.
export const MONTADORAS_ACESSO = [1, 2, 3, 4, 5, 6, 7, 19, 21, 64, 65];
export const ehMontadora = (usuario) => !usuario?.repCod && MONTADORAS_ACESSO.includes(usuario?.pessoaId);
export const podeTelaMontadora = (usuario) => usuario?.perfil === "ADMIN" || (usuario?.setores || []).includes("montagem") || ehMontadora(usuario);

export const PESSOAS_DO_MODULO = { mod: [47, 61], metas: [47], mav: MONTADORAS_ACESSO, pk: MONTADORAS_ACESSO };   // pk = as perguntas das preferências: a montadora só LÊ (bloqueiaEscrita)

// Acesso total SEM o RH (Marcus, 24/11/2026): Priscila (37) e Amanda de Miranda (32) abrem tudo, menos os dados do RH (cadastro, folha, equipes).
export const PESSOAS_SEM_RH = [37, 32, 63];   // 63 = Nicole (Marcus, 26/11/2026)
const MODULOS_DO_RH = ["rh", "eq"];

export function podeModulo(usuario, modulo) {
  if (usuario?.repCod) return MODULOS_REP.includes(modulo);   // conta de representante (rep_cod): só rpo e rpf (filtrados por ela no servidor), comunicados e a marca do Kit Prata
  if (usuario?.perfil === "ADMIN") return !(PESSOAS_SEM_RH.includes(usuario.pessoaId) && MODULOS_DO_RH.includes(modulo));   // Acesso total, menos o RH (Marcus, 24/11/2026)
  if ((PESSOAS_DO_MODULO[modulo] || []).includes(usuario?.pessoaId)) return true;
  const lista = SETORES_DO_MODULO[modulo];
  if (!lista) return false;
  if (lista.includes("*")) return true;
  return (usuario?.setores || []).some((s) => lista.includes(s));
}

// Faturamento e Estoque › Vendas e Notas fiscais (proposta de 06/12/2026, aguardando a aprovação do Marcus): dado comercial e fiscal, por ABA e independente das Condicionais e do Estoque (que seguem abertos a todo funcionário).
// Abre: Diretoria (perfil ADMIN), setor Financeiro, ou conta com a aba liberada em RH › Acessos (aba "vendcentral" ou "nfcentral", ou o setor inteiro "set_condest"). Conta de representante nunca.
// A mesma regra vale na tela (App.js, ABAS_FATURAMENTO) e AQUI, nas APIs: esconder a aba não basta.
export const ABAS_FATURAMENTO = { vendas: "vendcentral", notas: "nfcentral" };
export const SETORES_FATURAMENTO = ["financeiro"];
export function podeFaturamento(usuario, tela) {
  const aba = ABAS_FATURAMENTO[tela];
  if (!aba || !usuario || usuario.repCod) return false;
  if (usuario.perfil === "ADMIN") return true;
  if ((usuario.setores || []).some((x) => SETORES_FATURAMENTO.includes(x))) return true;
  return Array.isArray(usuario.abas) && (usuario.abas.includes(aba) || usuario.abas.includes("set_condest"));
}

export const SETORES_VALIDOS = ["rh", "cobranca", "socios", "financeiro", "linkpag", "agendamento", "cadastro", "kitsnovos", "montagem", "producao", "encomendas", "pecas", "marketing", "garantia"];

// Contas SÓ PARA VISUALIZAR (Marcus, 29/10/2026): veem os módulos que o setor deixa, mas não gravam nada, exceto onde a lista diz.
// chave = pessoaId; valor = setores em que a pessoa PODE alterar. Ana Beatriz (30): só Financeiro. Marco Antonio (31): em nenhum.
// Chat, perfil (foto e senha) e pedidos de melhoria continuam livres para todos.
const SOMENTE_LEITURA = { 30: ["financeiro"], 31: [] };
export const ehSomenteLeitura = (usuario) => usuario?.perfil !== "ADMIN" && usuario?.pessoaId != null && Object.prototype.hasOwnProperty.call(SOMENTE_LEITURA, usuario.pessoaId);
// true = a gravação deve ser recusada (caminho = pathname da rota; só chamar para métodos que alteram)
export function bloqueiaEscrita(usuario, caminho) {
  // montadora lê a configuração das preferências (pk) para a tela de montar; mudar continua sendo do setor Montagem, do Cadastro e da Diretoria
  if (ehMontadora(usuario) && usuario?.perfil !== "ADMIN" && /^\/api\/estado\/pk(\/|$)/.test(caminho) && !(usuario?.setores || []).some((s) => SETORES_DO_MODULO.pk.includes(s))) return true;
  if (!ehSomenteLeitura(usuario)) return false;
  if (/^\/api\/(chat|perfil|auth)\//.test(caminho) || caminho === "/api/coroinha") return false;   // Coroinha (01/12/2026) só responde pergunta: não grava nada
  const podem = SOMENTE_LEITURA[usuario.pessoaId];
  const m = /^\/api\/estado\/([^/]+)/.exec(caminho);
  if (m) {
    if (m[1] === "mel") return false;
    const lista = SETORES_DO_MODULO[m[1]] || [];
    return !lista.some((s) => podem.includes(s));
  }
  if (/^\/api\/faturamento\//.test(caminho)) return !podem.includes("financeiro");
  if (/^\/api\/pagamentos\/trocar-conta/.test(caminho)) return !podem.includes("financeiro");   // troca de conta do Pix pelo Financeiro (09/12/2026)
  if (/^\/api\/pagamentos\/(editar-acerto|direcionador)(\/|$)/.test(caminho)) return !podem.includes("financeiro");   // 20/12/2026 (Marcus): Assumir e Editar acerto são do Financeiro; quem pode alterar o Financeiro passa (a regra de quem edita fica em domain/permissao-editar-acerto.js)
  return true;
}

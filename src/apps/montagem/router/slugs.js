// Sorelly Admin · montagem e bipagem — router/slugs.js
//
// No HTML original a tela ativa era `state.aba` (uma string curta, guardada no
// localStorage). Aqui a chave `aba` continua a mesma — o reducer não mudou —
// e ganha um slug legível que é o que aparece na URL.
//
// Para criar uma página nova: acrescente a aba em navigation/abas.js, o slug
// aqui e a rota em router/rotas.js. Nada mais precisa ser tocado.

import { SETORES, ondeEsta, primeiraTelaDoSetor } from "@/apps/montagem/navigation/setores";

function noMenu(lista, aba) {
  return (lista || []).some(function (n) { return n.aba === aba || noMenu(n.itens, aba); });
}
/** Setor dono da tela: o das áreas do setor; se a tela só aparece no menu em texto do setor (campo `menu`), esse. */
export function setorDaAba(aba) {
  var o = ondeEsta(aba);
  if (o) return o.setor;
  return SETORES.find(function (st) { return noMenu(st.menu, aba); }) || null;
}

// Endereço novo (28/10/2026, pedido do Marcus): /setor/tela (ex.: /atendimento-interno/revendedoras), sem o "montagem".
// O prefixo "/montagem" era o nome do primeiro app do sistema; os endereços antigos (/montagem/atendimento-interno-revendedoras) continuam abrindo e levam ao novo.
// SLUG_DA_ABA guarda o nome ANTIGO de cada tela (ele serve para reconhecer os links antigos e as rotas em router/rotas.js); o endereço novo sai do menu:
// setor (nome do setor) + tela (o nome antigo sem o começo repetido do setor).
export const BASE_ANTIGA = "/montagem";

export const SLUG_DA_ABA = {
  painel: "listagens",
  agpainel: "agendamento",
  agrevs: "agendamento-revendedoras",
  agreps: "agendamento-representantes",
  agabertura: "agendamento-abertura",
  agconfig: "agendamento-configurador",
  agatividades: "agendamento-atividades",
  agpedidosapp: "agendamento-pedidos-do-app",   // pedidos de data do app real da representante (05/11/2026)
  aganalises: "agendamento-analises",
  aghistorico: "agendamento-historico",
  agbonus: "comissoes-bonus-agendamento",
  agmetas: "comissoes-metas-agendamento",
  ctapagar: "contas-a-pagar-empresa-e-familia",
  ctalista: "contas-a-pagar",
  pagaspordia: "contas-pagas",
  emprestimos: "emprestimos",
  chavespix: "chaves-pix-e-regras",
  chavespixbanco: "chaves-pix-dos-bancos",
  comlink: "comissoes-link-de-pagamento",
  adquirentes: "adquirentes-e-taxas",
  cfvisao: "cobranca-visao-geral",
  cfdevendo: "cobranca-devendo",
  cfquitados: "cobranca-quitadas",
  cfrelatorio: "cobranca-relatorios",
  cffunc: "cobranca-funcionarias",
  cfconfig: "cobranca-configuracao",
  cfregras: "cobranca-regras",
  pfresumo: "pf-resumo",
  pflanc: "pf-lancamento",
  pfneg: "pf-negociacoes",
  pfmaq: "pf-maquininha",
  pfforn: "pf-fornecedores",
  pfprest: "pf-prestadores",
  pfcadastro: "pf-cadastro",
  direcionar: "direcionar-pix",
  dirregras: "pagamentos-contas-das-representantes",
  pagauto: "pagamentos-automaticos",
  ffhome: "ff-home",
  ffcontas: "ff-contas-a-pagar",
  ffpagas: "ff-contas-pagas",
  ctafam: "contas-da-familia",
  ctafamp: "contas-pagas-da-familia",
  ffcasas: "ff-gasto-por-casa",
  ffpix: "ff-pix-revendedoras",
  ffgrupo: "ff-resumo-do-grupo",
  ffprest: "ff-prestadores",
  ffsocios: "ff-socios",
  ffprolab: "ff-pro-labores",
  ffrelatorio: "ff-relatorio",
  ffhist: "ff-historico",
  ffconfig: "ff-configuracoes",
  comdatas: "comissoes-datas-pagamento",
  meudesemp: "meu-desempenho",
  consolidado: "consolidado",
  equipe: "equipe",
  avalrep: "representantes",
  registros: "registros",
  regras: "regras",
  regrasrep: "regras-representantes",
  regrasacerto: "regras-acertos",
  regreposicao: "regras-reposicao",
  expositores: "expositores",
  comprasrep: "compras-joias-representantes",
  configrep: "configuracoes-representantes",
  consrep: "consolidado-representantes",
  simkits: "simulacao-inteligente-de-kits",   // 15/12/2026: só consulta, só Diretoria
  reppainel: "painel-representantes",
  comissoes: "comissoes",
  inadimp: "inadimplencia",
  comconfig: "configurador-comissoes",
  intlist: "atendimento-interno-listagens",
  intrevs: "atendimento-interno-revendedoras",
  intcalc: "atendimento-interno-calculadora",
  intcons: "atendimento-interno-consolidado",
  intbipenv: "atendimento-interno-bipagem-envio",
  condicionais: "condicionais",
  kitnovo: "revendedoras-novas",
  knpendencias: "kits-novos-pendencias",
  knconsolidado: "kits-novos-consolidado",
  knregras: "kits-novos-regras",
  knrepresentantes: "kits-novos-representantes",
  knentregues: "kits-novos-entregues",
  knconfigurador: "kits-novos-configurador",
  config: "configurador",
  aprovacaocad: "aprovacao-de-cadastros",
  indicacoes: "indicacoes",
  indresgates: "indicacoes-resgates",
  indretiradas: "indicacoes-retiradas",
  indrevs: "indicacoes-revendedoras",
  indhistorico: "indicacoes-historico",
  msgcad: "mensagens-prontas",
  regrasguias: "regras-guias",
  entradasetor: "entrada-do-setor",   // 22/11/2026: tela com os nomes das telas do setor (o setor vai em ?setor=)
  repcad: "representantes-do-setor",
  compras: "compras-e-estoque",
  cequadro: "compras-quadro",
  ceplanilha: "compras-planilha",
  cevisao: "compras-visao-geral",
  ceestoque: "compras-estoque-de-material",
  cemov: "compras-movimentos",
  cesol: "compras-pedidos-de-material",
  ceprecos: "compras-tabela-de-precos",
  cecad: "compras-cadastros",
  cecfg: "compras-configuracoes",
  gfpainel: "grafico-painel",
  gfcompras: "grafico-compras",
  gfprecos: "grafico-tabela-de-precos",
  gfestoque: "grafico-estoque",
  gfkits: "grafico-kits",
  gfvendas: "grafico-vendas",
  linkpag: "link-de-pagamento",
  linkrel: "relatorio-de-links",
  linkcomp: "link-comprovantes",
  linkconf: "link-conferencia",   // PRÉVIA 3120 (19/12/2026), fora do menu
  linkacertos: "link-solicitacoes-de-acertos",
  linkdesc: "link-descontados-no-acerto",
  linkhist: "link-historico",
  linkanal: "link-analises",
  linktaxas: "link-taxas-e-recebimentos",
  linkmeios: "link-meios-e-acessos",
  linkreps: "link-representantes",
  melhorias: "chamados",   // a tela virou Chamados (Marcus, 02/11/2026); o link antigo /melhorias continua abrindo (ABA_DO_SLUG abaixo)
  garantia: "garantia",
  garantiacred: "creditos",
  posvendas: "pos-vendas",
  marketing: "marketing",
  fotoscat: "fotos-de-catalogo",
  relmkt: "relatorio-diario",
  trafego: "trafego-pago",
  modelos: "modelos",
  inaddiv: "inadimplencia-dividas",
  inadcob: "inadimplencia-cobranca-do-dia",
  inadpag: "inadimplencia-pagamentos",
  inadser: "inadimplencia-serasa",
  inadkit: "inadimplencia-kits-em-atraso",
  inadrel: "inadimplencia-relatorios",
  inadreg: "inadimplencia-regras",   // setor de Inadimplência (11/11/2026)
  criativos: "criativos",
  muralcriativos: "mural-de-criativos",   // app das revendedoras: grupos de artes (03/12/2026)
  muralnovidades: "mural-de-novidades",
  notifapp: "notificacoes-do-app",
  encomendas: "encomendas-e-reposicoes",
  encida: "ida-na-empresa",
  enctop50: "top-50",
  encranking: "ranking-encomendas", encpremio: "premiacao-do-mes", enccrono: "cronograma-de-postagens",
  encrep: "reposicao-representantes",
  encregras: "regras-e-mensagens-reposicao",
  avaliacoes: "avaliacoes",
  equipes: "equipes",
  estoquesorelly: "estoque-sorelly",
  producao: "producao-resumo",   // setor Produção (16/11/2026): /producao/resumo, /producao/premiacao, /producao/casa, /producao/funcionarias; o link antigo /producao continua abrindo (ABA_DO_SLUG abaixo)
  prodregras: "producao-regras",   // 03/12/2026: Regras (só consulta) por modalidade
  prodfechamento: "producao-fechamento",   // 01/12/2026: Fechamento junta Pagamento por produção e Fechamento por pessoa
  prodestoque: "producao-estoque",   // 01/12/2026: Estoque junta Produção externa, Envio e devolução e o Estoque de todos
  cpcompras: "cadastro-de-pecas-compras",
  cadpecas: "cadastro-de-pecas-pedidos",
  cpsol: "cadastro-de-pecas-solicitacoes",
  cpctrl: "cadastro-de-pecas-controle-de-compras",
  cppecas: "cadastro-de-pecas-pecas",
  cpfp: "cadastro-de-pecas-faturas-pontual",
  cpfe: "cadastro-de-pecas-faturas-ellos",
  cpouro: "cadastro-de-pecas-retirar-ouro",
  cpbanho: "cadastro-de-pecas-tabela-do-banho",
  cplotes: "cadastro-de-pecas-planilhas",
  cpcalc: "cadastro-de-pecas-calculadora",
  cpforn: "cadastro-de-pecas-fornecedores",
  cpdev: "cadastro-de-pecas-devmaster",
  cpcfg: "cadastro-de-pecas-configuracoes",
  prefrev: "preferencias-das-revendedoras",   // 03/12/2026: análise gerencial (Listagem e Relatórios)
  prefkit: "preferencias-do-kit",   // 03/12/2026: virou "Configuração de Preferências" (Formulário do app e Importar); o endereço não mudou
  prefantigo: "preferencias-antigo",   // Fila de montagem do admin antigo (01/12/2026)
  prodmont: "produtividade-da-montagem",   // bônus, regras e equipe da montagem (18/11/2026)
  desempenhocad: "desempenho-do-cadastro",
  celfunc: "app-funcionarias",
  celrep: "app-representante",
  contaspagar: "contas-a-pagar-mensal",
  previsaocaixa: "previsao-de-caixa",
  fffaturas: "ff-faturas-do-cartao",   // Financeiro › Faturas (19/11/2026)
  fincontas: "bancos-cadastro",   // Financeiro › Contas bancárias › Bancos (26/11/2026)
  finpessoas: "pessoas-e-empresas",   // Financeiro › Cadastro › Pessoas e empresas (10/12/2026)
  finbancos: "bancos",   // Financeiro › Cadastro › Bancos (20/11/2026)
  findestinos: "destinos-de-pagamento",   // Destinos saiu do menu em 06/12/2026: o endereço antigo redireciona para Numerários (rotas.js)
  finnumerarios: "numerarios",   // Financeiro › Cadastro › Numerários (25/11/2026)
  finformas: "formas-de-pagamento",   // Financeiro › Cadastro › Formas de pagamento (20/11/2026)
  findm: "arrumar-na-devmaster",   // Financeiro › Arrumar na DevMaster (19/11/2026)
  finativ: "atividades-do-financeiro",   // Financeiro › Atividades (18/11/2026): só o Marcus
  resultado: "resultado-do-mes",
  previsaofat: "previsao-de-faturamento",
  revendedoras: "revendedoras",
  revbase: "revendedoras-ativas",
  revkits: "revendedoras-kits-e-vendas",
  revcond: "revendedoras-condicional",
  condcentral: "condicionais-e-estoque-condicionais",   // setor Condicionais e estoque (04/12/2026): /condicionais-e-estoque/condicionais
  vendcentral: "condicionais-e-estoque-vendas", nfcentral: "condicionais-e-estoque-notas-fiscais",
  estqcentral: "condicionais-e-estoque-estoque",        // /condicionais-e-estoque/estoque
  metrev: "metas-revendedoras",
  metacomp: "metas-acompanhamento",
  methist: "metas-historico",
  metnotif: "metas-notificacoes",
  metregras: "metas-regras",
  pontclientes: "pontual-clientes",
  pontprecos: "pontual-tabelas-de-preco",
  pontinad: "pontual-inadimplencia",
  pontposvenda: "pontual-pos-venda",
  pontregras: "pontual-regras",
  revreceber: "contas-a-receber",
  inicio: "inicio",
  apps: "apps",
  dinheiro: "dinheiro",
  comisstodos: "comissoes-de-todos",
  comisbip: "comissoes-bipagem",
  comismont: "comissoes-montagem",
  comisint: "comissoes-atendimento-interno",
  cnpjs: "cnpjs",
  caixa: "caixa",
  limitefat: "limite-de-faturamento",
  fiscal: "fiscal",
  painelacertos: "painel-dos-acertos",
  visaogeral: "visao-geral",
  rotina: "rotina-do-dia",
  pessoas: "funcionarios-e-representantes",
  rhvisao: "rh",
  rhpresenca: "rh-presenca",
  rhrelatorio: "rh-relatorio",
  rhcolab: "rh-colaboradores",
  rhseg: "rh-seguranca-trabalho",
  segdocs: "pgr-pcmso",
  denuncias: "rh-canal-denuncias",
  clima: "rh-pesquisa-clima",
  rhadv: "rh-advertencias",
  rhexp: "rh-experiencia",
  rhsolic: "rh-solicitacoes",
  aulas: "aulas",
  rhhoras: "rh-horas-extras",
  rhnegoc: "rh-negociacoes",
  comcad: "comissoes-cadastro-revendedoras",
  cominad: "comissoes-inadimplencia",
  rhescala42: "rh-escala-42h",
  joiaspag: "rh-pagamento-em-joias",
  rhconfig: "rh-configurador",
  rhcrep: "rh-contratos-representantes",
  rhcfunc: "rh-contratos-funcionarios",
  rhcterc: "rh-contratos-terceiros",
  rhcmarcus: "rh-contratos-marcus",
  rhccred: "rh-contratos-credito",
  rhcalug: "rh-contratos-alugueis",
  rhcconsor: "rh-contratos-consorcios",
  rhcmodelos: "rh-contratos-modelos",
  acessos: "acessos-por-setor",
  marcusacessos: "marcus-acessos",
  marcusprog: "marcus-progresso",
  whats: "whatssorelly",
  mapa: "mapa-do-sistema",
  breve: "em-breve",
};

export const ABA_DO_SLUG = Object.keys(SLUG_DA_ABA).reduce(function (acc, aba) {
  acc[SLUG_DA_ABA[aba]] = aba;
  return acc;
}, { producao: "producao", "producao-casa": "prodestoque", "producao-pagamentos": "prodestoque", "producao-envio-e-devolucao": "prodestoque", "producao-pagamento-por-producao": "prodfechamento", "producao-funcionarias": "producao", "producao-codigos": "producao", "producao-painel": "producao", "producao-lancamento": "producao", "producao-configuracoes": "producao", "producao-faixas": "producao", "producao-premiacao": "producao", melhorias: "melhorias", "pagamentos-regras-do-pix": "pagauto", "pix-representantes": "direcionar" });   // link antigo das Regras do Pix abre Contas das representantes (12/11/2026)   // endereço antigo dos Chamados (até 02/11/2026)

export const ABA_INICIAL = "painel";

function slugTexto(t) {
  return String(t || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/&/g, " ").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}
// Pastas de public/ e prefixos fixos: nenhum setor pode ter o mesmo nome (o arquivo estático ganharia da tela).
var RESERVADOS = { dados: 1, fotos: 1, regras: 1, api: 1, "kits-novos": 1, montagem: 1, "em-breve": 1 };

/** Endereço novo de cada aba: "setor/tela". Aba que não está em nenhum setor (início, chat, mapa...) fica com o nome antigo, solto. */
export const ENDERECO_DA_ABA = (function () {
  var out = {}, usados = {};
  Object.keys(SLUG_DA_ABA).forEach(function (aba) {
    var antigo = SLUG_DA_ABA[aba], dono = aba === "breve" ? null : setorDaAba(aba), fim = antigo;
    if (dono) {
      var setor = slugTexto(dono.nome);
      if (setor && !RESERVADOS[setor]) {
        var resto = antigo === setor ? "painel" : antigo.indexOf(setor + "-") === 0 ? antigo.slice(setor.length + 1) : antigo;
        var cand = setor + "/" + resto;
        if (usados[cand]) cand = setor + "/" + antigo;   // dois nomes iguais no mesmo setor: usa o nome antigo inteiro
        if (!usados[cand]) fim = cand;
      }
    }
    usados[fim] = aba;
    out[aba] = fim;
  });
  return out;
})();

export const ABA_DO_ENDERECO = Object.keys(ENDERECO_DA_ABA).reduce(function (acc, aba) {
  acc[ENDERECO_DA_ABA[aba]] = aba;
  return acc;
}, {});
// Só o nome do setor no endereço (ex.: /financeiro) abre a primeira tela do menu dele (Marcus, 12/11/2026: o Financeiro sempre abre no Direcionar).
SETORES.forEach(function (st) {
  if (st.direto) return;
  var chave = slugTexto(st.nome), tela = primeiraTelaDoSetor(st);
  if (chave && !RESERVADOS[chave] && !ABA_DO_ENDERECO[chave] && tela && tela.aba) ABA_DO_ENDERECO[chave] = tela.aba;
});

// 06/12/2026: Destinos saiu do menu e o endereço antigo só redireciona para Numerários (rotas.js). A aba antiga NUNCA pode sair da URL: com ela fora das telas permitidas, o App trocava a aba pela primeira e a rota redirecionava de volta (loop "Maximum update depth").
["destinos-de-pagamento", "financeiro/destinos-de-pagamento", "financeiro/vinculo-dos-destinos"].forEach(function (k) { ABA_DO_ENDERECO[k] = "finnumerarios"; ABA_DO_SLUG[k] = "finnumerarios"; });
// 06/12/2026: Contas das representantes virou a linha das representantes de Regras automáticas (tela única). O endereço antigo redireciona (rotas.js) e a aba antiga também não pode sair da URL (mesmo motivo acima).
["pagamentos-contas-das-representantes", "financeiro/pagamentos-contas-das-representantes"].forEach(function (k) { ABA_DO_ENDERECO[k] = "pagauto"; ABA_DO_SLUG[k] = "pagauto"; });

/** Caminho completo de uma aba. `breve` é o nome da tela ainda não construída. */
export function caminhoDaAba(aba, breve) {
  if (aba === "celrep") aba = "apps";   // 01/11/2026 (Marcus): tela de app só existe uma, a aba Apps; o chip antigo "App da representante" leva para lá
  var fim = ENDERECO_DA_ABA[aba] || ENDERECO_DA_ABA[ABA_INICIAL];
  if (aba === "breve" && breve) return "/" + fim + "/" + encodeURIComponent(breve);
  return "/" + fim;
}

/** Endereço novo de um link ANTIGO (/montagem/nome-antigo, ou só /nome-antigo). Devolve null se o nome não é de nenhuma tela. */
export function caminhoNovoDoAntigo(pathname) {
  var partes = String(pathname || "").replace(/^\/montagem(?=\/|$)/, "").split("/").filter(Boolean);
  var aba = ABA_DO_SLUG[partes[0]];
  if (!aba) return null;
  return aba === "breve" && partes[1] ? "/" + ENDERECO_DA_ABA[aba] + "/" + partes[1] : "/" + ENDERECO_DA_ABA[aba];
}

/** Lê a aba (e o nome da tela "em breve") a partir do pathname (endereço novo; o antigo também é aceito). */
export function abaDoCaminho(pathname) {
  var partes = String(pathname || "").replace(/^\/montagem(?=\/|$)/, "").split("/").filter(Boolean);
  var aba = ABA_DO_ENDERECO[partes[0] + "/" + partes[1]] || ABA_DO_ENDERECO[partes[0]];
  var usouDois = !!ABA_DO_ENDERECO[partes[0] + "/" + partes[1]];
  if (!aba) aba = ABA_DO_SLUG[partes[0]] || ABA_INICIAL;
  var resto = partes.slice(usouDois ? 2 : 1);
  var breve = aba === "breve" && resto[0] ? decodeURIComponent(resto[0]) : null;
  return { aba: aba, breve: breve };
}

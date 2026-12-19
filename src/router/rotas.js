// Sorelly Admin — tabela de rotas
//
// Uma entrada por página. `lazy` faz o React Router baixar o chunk da página
// antes de trocar a tela: cada página vira um arquivo .js separado no build e
// só chega ao navegador quando alguém abre aquela tela.
//
// Para criar uma página nova, acrescente uma linha aqui. Nada mais.
import { e } from "@/shared/react";
import { ErroRecarregar } from "./erro-recarregar";
import { Navigate, useLocation, useOutletContext } from "react-router-dom";
import { papelDe } from "@/apps/montagem/domain/equipe";
import { apiAtiva, pessoaDaConta } from "@/apps/montagem/lib/api";
import { ABA_DO_SLUG, ENDERECO_DA_ABA, caminhoNovoDoAntigo } from "@/apps/montagem/router/slugs";

// Montadoras e bipadoras abrem direto no SorellyChat; os demais, na página inicial
const Inicial = () => { const p = apiAtiva() && pessoaDaConta() ? papelDe(Number(pessoaDaConta())) : ""; return e(Navigate, { to: p === "montadora" || p === "bipadora" ? "whatssorelly" : "inicio", replace: true }); };

/**
 * Rota com a página carregada sob demanda.
 *
 * A casca de cada app passa os dados comuns pelo contexto do <Outlet/>; aqui
 * eles voltam a ser props, que é como as telas já esperavam recebê-los no HTML
 * original — nenhuma página precisou ser adaptada.
 */
const pagina = (path, carregar, exportado) => ({
  path,
  lazy: async () => {
    const mod = await carregar();
    const Pagina = exportado ? mod[exportado] : mod.default;
    const Rota = () => e(Pagina, useOutletContext() || null);
    Rota.displayName = "Rota(" + (exportado || "default") + ")";
    return { Component: Rota };
  },
});

/**
 * Rota de uma tela do Kits novos (Curitiba) embutida dentro do admin.
 *
 * Tela e estado (reducer/Ctx do Kits novos) vêm sempre do mesmo arquivo —
 * KitsNovosEmbutido —, cada uma exportando um componente já pronto pra rota.
 * A planilha (~2 mil linhas) é carregada uma vez só: carregarDados() guarda
 * a promessa, então abrir uma segunda tela do Kits novos não baixa de novo.
 */
const paginaKN = (path, exportado) => ({
  path,
  loader: async () => {
    const { carregarDados } = await import("@/apps/kits-novos/data/dados");
    await carregarDados();
    return null;
  },
  lazy: async () => ({ Component: (await import("@/apps/montagem/pages/KitsNovosEmbutido"))[exportado] }),
});

const montagem = {
  path: "montagem",
  lazy: async () => ({ Component: (await import("@/apps/montagem/App")).default }),
  children: [
    { index: true, element: e(Inicial) },   // por pedido do Marcus (22/10/2026): ao abrir o sistema aparece sempre a Visão geral (antes era Regras de reposição, de 07/10/2026)
    pagina("listagens", () => import("@/apps/montagem/pages/Painel"), "AbaPainel"),
    pagina("agendamento", () => import("@/apps/montagem/pages/AgendamentoPainel"), "AbaAgPainel"),
    pagina("agendamento-revendedoras", () => import("@/apps/montagem/pages/AgendamentoRevendedoras"), "AbaAgRevendedoras"),
    pagina("agendamento-representantes", () => import("@/apps/montagem/pages/Agendamento"), "AbaAgReps"),
    pagina("agendamento-abertura", () => import("@/apps/montagem/pages/AgendamentoPainel"), "AbaAgPainel"),   // 02/11/2026: a Abertura do mês deixou de existir; o endereço antigo abre o Painel
    pagina("agendamento-configurador", () => import("@/apps/montagem/pages/AgendamentoPainel"), "AbaAgPainel"),   // 02/11/2026: o Configurador do Agendamento deixou de existir (tudo vem da DevMaster); o endereço antigo abre o Painel
    pagina("agendamento-atividades", () => import("@/apps/montagem/pages/AgendamentoAtividades"), "AbaAgAtividades"),
    pagina("agendamento-pedidos-do-app", () => import("@/apps/montagem/pages/PedidosDataApp"), "AbaPedidosDataApp"),   // pedidos de data do app real da representante (05/11/2026)
    pagina("agendamento-analises", () => import("@/apps/montagem/pages/AgendamentoAnalises"), "AbaAgAnalises"),
    pagina("agendamento-historico", () => import("@/apps/montagem/pages/AgendamentoAnalises"), "AbaAgAnalises"),
    pagina("comissoes-bonus-agendamento", () => import("@/apps/montagem/pages/Agendamento"), "AbaAgComissoes"),
    pagina("ff-home", () => import("@/apps/montagem/pages/FinFamiliar"), "AbaFfHome"),
    pagina("ff-contas-a-pagar", () => import("@/apps/montagem/pages/FinFamiliar"), "AbaFfContas"),
    pagina("ff-contas-pagas", () => import("@/apps/montagem/pages/FinFamiliar"), "AbaFfPagas"),
    pagina("contas-da-familia", () => import("@/apps/montagem/pages/ContasPagarLista"), "AbaCtaFamilia"),
    pagina("contas-pagas-da-familia", () => import("@/apps/montagem/pages/ContasPagarLista"), "AbaCtaFamiliaPagas"),
    pagina("ff-gasto-por-casa", () => import("@/apps/montagem/pages/FfGastoPorCasa"), "AbaFfCasas"),
    pagina("ff-pix-revendedoras", () => import("@/apps/montagem/pages/FinFamiliar"), "AbaFfPix"),
    pagina("ff-resumo-do-grupo", () => import("@/apps/montagem/pages/ResumoGrupo"), "AbaResumoGrupo"),   // quadro do grupo dos sócios (09/11/2026)
    pagina("ff-socios", () => import("@/apps/montagem/pages/FinFamiliarSocios"), "AbaFfSocios"),
    pagina("ff-prestadores", () => import("@/apps/montagem/pages/FinFamiliar"), "AbaFfPrest"),
    pagina("ff-pro-labores", () => import("@/apps/montagem/pages/FinFamiliar"), "AbaFfProlab"),
    pagina("ff-relatorio", () => import("@/apps/montagem/pages/FinFamiliar"), "AbaFfRelatorio"),
    pagina("ff-historico", () => import("@/apps/montagem/pages/FinFamiliar"), "AbaFfHist"),
    pagina("ff-configuracoes", () => import("@/apps/montagem/pages/FinFamiliar"), "AbaFfConfig"),
    pagina("pf-resumo", () => import("@/apps/montagem/pages/pf/Resumo"), "AbaPfResumo"),
    pagina("pf-lancamento", () => import("@/apps/montagem/pages/pf/Lancamentos"), "AbaPfLanc"),
    pagina("pf-negociacoes", () => import("@/apps/montagem/pages/pf/NegAbas"), "AbaPfNegAbas"),
    pagina("pf-maquininha", () => import("@/apps/montagem/pages/pf/Maquininha"), "AbaPfMaq"),
    pagina("pf-fornecedores", () => import("@/apps/montagem/pages/pf/Fornecedores"), "AbaPfForn"),
    pagina("pf-prestadores", () => import("@/apps/montagem/pages/pf/Fornecedores"), "AbaPfPrest"),
    pagina("pf-cadastro", () => import("@/apps/montagem/pages/pf/Fornecedores"), "AbaPfCadastro"),
    pagina("direcionar-pix", () => import("@/apps/montagem/pages/DirecionarPix"), "AbaDirecionar"),
    pagina("pagamentos-automaticos", () => import("@/apps/montagem/pages/PagamentosAutomaticos"), "AbaPagamentosAutomaticos"),
    pagina("cobranca-visao-geral", () => import("@/apps/montagem/pages/CobrancaFunc"), "AbaCfVisao"),
    pagina("cobranca-devendo", () => import("@/apps/montagem/pages/CobrancaFunc"), "AbaCfDevendo"),
    pagina("cobranca-quitadas", () => import("@/apps/montagem/pages/CobrancaFunc"), "AbaCfQuitados"),
    pagina("cobranca-relatorios", () => import("@/apps/montagem/pages/CobrancaFunc"), "AbaCfRelatorio"),
    pagina("cobranca-funcionarias", () => import("@/apps/montagem/pages/CobrancaFunc"), "AbaCfFuncionarias"),
    pagina("cobranca-configuracao", () => import("@/apps/montagem/pages/CobrancaFunc"), "AbaCfConfig"),
    pagina("cobranca-regras", () => import("@/apps/montagem/pages/CobrancaFunc"), "AbaCfRegras"),
    pagina("contas-a-pagar-empresa-e-familia", () => import("@/apps/montagem/pages/ContasPagarEmpresa"), "AbaCtaPagar"),
    pagina("contas-a-pagar", () => import("@/apps/montagem/pages/ContasPagarLista"), "AbaCtaLista"),
    pagina("comissoes-datas-pagamento", () => import("@/apps/montagem/pages/ComissoesDatas"), "AbaComDatas"),
    pagina("comissoes-metas-agendamento", () => import("@/apps/montagem/pages/Agendamento"), "AbaAgMetas"),
    pagina("meu-desempenho", () => import("@/apps/montagem/pages/MeuDesempenho"), "AbaMeuDesempenho"),
    pagina("consolidado", () => import("@/apps/montagem/pages/Consolidado"), "AbaConsolidado"),
    pagina("equipe", () => import("@/apps/montagem/pages/Equipe"), "AbaEquipe"),
    pagina("representantes", () => import("@/apps/montagem/pages/AvalRep"), "AbaAvalRep"),
    pagina("registros", () => import("@/apps/montagem/pages/Registros"), "AbaRegistros"),
    pagina("regras", () => import("@/apps/montagem/pages/Regras"), "AbaRegras"),
    pagina("regras-representantes", () => import("@/apps/montagem/pages/RegrasRepresentantes"), "AbaRegrasRepresentantes"),
    pagina("regras-acertos", () => import("@/apps/montagem/pages/RegrasAcertos"), "AbaRegrasAcertos"),
    pagina("regras-reposicao", () => import("@/apps/montagem/pages/RegrasReposicao"), "AbaRegrasReposicao"),
    pagina("expositores", () => import("@/apps/montagem/pages/ExpositoresModulo"), "AbaExpositoresModulo"),   // a tela antiga (pages/Expositores.js, só fotos) virou a aba "Fotos dos kits novos"
    pagina("compras-joias-representantes", () => import("@/apps/montagem/pages/ComprasJoias"), "AbaComprasJoias"),
    pagina("consolidado-representantes", () => import("@/apps/montagem/pages/ConsolidadoRepresentantes"), "AbaConsolidadoRep"),
    pagina("simulacao-inteligente-de-kits", () => import("@/apps/montagem/pages/SimulacaoKits"), "AbaSimulacaoKits"),   // 15/12/2026: só consulta, só Diretoria
    pagina("painel-representantes", () => import("@/apps/montagem/pages/RepresentantesApp"), "AbaRepresentantesApp"),
    pagina("comissoes", () => import("@/apps/montagem/pages/Comissoes"), "AbaComissoes"),
    pagina("inadimplencia", () => import("@/apps/montagem/pages/Inadimplencia"), "AbaInadimplencia"),
    pagina("configurador-comissoes", () => import("@/apps/montagem/pages/ConfigComissoes"), "AbaConfigComissoes"),
    pagina("atendimento-interno-listagens", () => import("@/apps/montagem/pages/AtendimentoInternoListagens"), "AbaIntListagens"),
    pagina("atendimento-interno-revendedoras", () => import("@/apps/montagem/pages/RevendedorasInternas"), "AbaRevendedorasInternas"),
    pagina("atendimento-interno-consolidado", () => import("@/apps/montagem/pages/ConsolidadoInterno"), "AbaConsolidadoInterno"),
    pagina("atendimento-interno-bipagem-envio", () => import("@/apps/montagem/pages/BipagemEnvio"), "AbaBipagemEnvio"),
    pagina("atendimento-interno-calculadora", () => import("@/apps/montagem/pages/AtendimentoInternoCalculadora"), "AbaIntCalculadora"),
    pagina("configuracoes-representantes", () => import("@/apps/montagem/pages/ConfigRepresentantes"), "AbaConfigRepresentantes"),
    { path: "condicionais", element: e(Navigate, { to: "/" + ENDERECO_DA_ABA.painel, replace: true }) },   // 01/12/2026 (Marcus): Condicionais passou para dentro de Listagens; o endereço antigo abre a Listagens
    paginaKN("revendedoras-novas", "AbaKitsNovosEmbutido"),
    paginaKN("representantes-do-setor", "AbaRepCadastroEmbutido"),
    paginaKN("kits-novos-pendencias", "AbaPendenciasEmbutido"),
    paginaKN("kits-novos-consolidado", "AbaConsolidadoKNEmbutido"),
    paginaKN("kits-novos-regras", "AbaRegrasKNEmbutido"),
    paginaKN("kits-novos-representantes", "AbaKitsRepresentantesEmbutido"),
    paginaKN("kits-novos-entregues", "AbaKitsEntreguesEmbutido"),
    paginaKN("kits-novos-configurador", "AbaConfigKNEmbutido"),
    pagina("configurador", () => import("@/apps/montagem/pages/ConfiguradorGeral"), "AbaConfiguradorGeral"),
    pagina("estoque-sorelly", () => import("@/apps/montagem/pages/EstoqueSorelly"), "AbaEstoqueSorelly"),
    pagina("producao-resumo", () => import("@/apps/montagem/pages/producao/ProdGrade"), "AbaProdGrade"),
    pagina("producao-estoque", () => import("@/apps/montagem/pages/producao/ProdEstoque"), "AbaProdEstoque"),
    pagina("producao-fechamento", () => import("@/apps/montagem/pages/producao/ProdFechamento"), "AbaProdFechamento"),
    pagina("producao-regras", () => import("@/apps/montagem/pages/producao/ProdRegras"), "AbaProdRegras"),
    // 01/12/2026 (Marcus): o setor Produção ficou com TRÊS telas (Produção, Estoque, Fechamento); os endereços das seis antigas redirecionam
    { path: "producao/casa", element: e(Navigate, { to: "/producao/estoque", replace: true }) },
    { path: "producao/pagamentos", element: e(Navigate, { to: "/producao/estoque", replace: true }) },
    { path: "producao/envio-e-devolucao", element: e(Navigate, { to: "/producao/estoque", replace: true }) },
    { path: "producao/pagamento-por-producao", element: e(Navigate, { to: "/producao/fechamento", replace: true }) },
    { path: "producao/funcionarias", element: e(Navigate, { to: "/producao/resumo", replace: true }) },
    { path: "producao/codigos", element: e(Navigate, { to: "/producao/resumo", replace: true }) },
    pagina("cadastro-de-pecas-compras", () => import("@/apps/montagem/pages/CadastroPecas"), "AbaPecasCompras"),
    pagina("cadastro-de-pecas-pedidos", () => import("@/apps/montagem/pages/CadastroPecas"), "AbaCadastroPecas"),
    pagina("cadastro-de-pecas-solicitacoes", () => import("@/apps/montagem/pages/CadastroPecas"), "AbaPecasSolicitacoes"),
    pagina("cadastro-de-pecas-controle-de-compras", () => import("@/apps/montagem/pages/CadastroPecas"), "AbaPecasControle"),
    pagina("cadastro-de-pecas-pecas", () => import("@/apps/montagem/pages/CadastroPecas"), "AbaPecasFalta"),
    pagina("cadastro-de-pecas-faturas-pontual", () => import("@/apps/montagem/pages/CadastroPecas"), "AbaPecasFaturasPontual"),
    pagina("cadastro-de-pecas-faturas-ellos", () => import("@/apps/montagem/pages/CadastroPecas"), "AbaPecasFaturasEllos"),
    pagina("cadastro-de-pecas-retirar-ouro", () => import("@/apps/montagem/pages/CadastroPecas"), "AbaPecasOuro"),
    pagina("cadastro-de-pecas-tabela-do-banho", () => import("@/apps/montagem/pages/CadastroPecas"), "AbaPecasBanho"),
    pagina("cadastro-de-pecas-planilhas", () => import("@/apps/montagem/pages/CadastroPecas"), "AbaPecasLotes"),
    pagina("cadastro-de-pecas-calculadora", () => import("@/apps/montagem/pages/CadastroPecas"), "AbaPecasCalculadora"),
    pagina("cadastro-de-pecas-fornecedores", () => import("@/apps/montagem/pages/CadastroPecas"), "AbaPecasFornecedores"),
    pagina("cadastro-de-pecas-devmaster", () => import("@/apps/montagem/pages/CadastroPecas"), "AbaPecasDevMaster"),
    pagina("cadastro-de-pecas-configuracoes", () => import("@/apps/montagem/pages/CadastroPecas"), "AbaPecasConfig"),
    pagina("preferencias-das-revendedoras", () => import("@/apps/montagem/pages/PreferenciasKit"), "AbaPreferenciasRev"),
    pagina("preferencias-do-kit",() => import("@/apps/montagem/pages/PreferenciasKit"), "AbaPreferenciasKit"),
    pagina("preferencias-antigo", () => import("@/apps/montagem/pages/PreferenciasAntigo"), "AbaPreferenciasAntigo"),   // Fila de montagem do admin antigo (01/12/2026)
    pagina("produtividade-da-montagem", () => import("@/apps/montagem/pages/ProdutividadeMontagem"), "AbaProdutividadeMontagem"),
    pagina("avaliacoes", () => import("@/apps/montagem/pages/Avaliacoes"), "AbaAvaliacoes"),
    pagina("encomendas-e-reposicoes", () => import("@/apps/montagem/pages/Encomendas"), "AbaEncomendas"),
    pagina("ida-na-empresa", () => import("@/apps/montagem/pages/EncomendasTelas"), "AbaEncIda"),
    pagina("top-50", () => import("@/apps/montagem/pages/EncomendasTelas"), "AbaEncTop50"),
    pagina("ranking-encomendas", () => import("@/apps/montagem/pages/encomendas/Ranking"), "AbaEncRanking"),
    pagina("premiacao-do-mes", () => import("@/apps/montagem/pages/encomendas/Premiacao"), "AbaEncPremiacao"),
    pagina("cronograma-de-postagens", () => import("@/apps/montagem/pages/encomendas/Cronograma"), "AbaEncCronograma"),
    pagina("reposicao-representantes", () => import("@/apps/montagem/pages/EncomendasTelas"), "AbaEncRep"),
    pagina("regras-e-mensagens-reposicao", () => import("@/apps/montagem/pages/EncomendasTelas"), "AbaEncRegras"),
    pagina("marketing", () => import("@/apps/montagem/pages/Marketing"), "AbaMarketing"),
    pagina("fotos-de-catalogo", () => import("@/apps/montagem/pages/FotosCatalogo"), "AbaFotosCatalogo"),
    pagina("relatorio-diario", () => import("@/apps/montagem/pages/RelatorioMarketing"), "AbaRelatorioMarketing"),
    pagina("modelos", () => import("@/apps/montagem/pages/Modelas"), "AbaModelas"),
    pagina("trafego-pago", () => import("@/apps/montagem/pages/Trafego"), "AbaTrafego"),
    pagina("inadimplencia-dividas", () => import("@/apps/montagem/pages/inad/Dividas"), "AbaInadDividas"),
    pagina("inadimplencia-cobranca-do-dia", () => import("@/apps/montagem/pages/inad/Gestao"), "AbaInadCobranca"),
    pagina("inadimplencia-pagamentos", () => import("@/apps/montagem/pages/inad/Controles"), "AbaInadPagamentos"),
    pagina("inadimplencia-serasa", () => import("@/apps/montagem/pages/inad/Controles"), "AbaInadSerasa"),
    pagina("inadimplencia-kits-em-atraso", () => import("@/apps/montagem/pages/inad/Controles"), "AbaInadKits"),
    pagina("inadimplencia-relatorios", () => import("@/apps/montagem/pages/inad/Gestao"), "AbaInadRelatorios"),
    pagina("inadimplencia-regras", () => import("@/apps/montagem/pages/inad/Gestao"), "AbaInadRegras"),
    pagina("criativos", () => import("@/apps/montagem/pages/Criativos"), "AbaCriativos"),
    pagina("mural-de-criativos", () => import("@/apps/montagem/pages/app-marketing/MuralCriativos"), "AbaMuralCriativos"),   // Marketing do app das revendedoras (03/12/2026)
    pagina("mural-de-novidades", () => import("@/apps/montagem/pages/app-marketing/MuralNovidades"), "AbaMuralNovidades"),
    pagina("notificacoes-do-app", () => import("@/apps/montagem/pages/app-marketing/Notificacoes"), "AbaNotificacoesApp"),
    pagina("chamados", () => import("@/apps/montagem/pages/Melhorias"), "AbaMelhorias"),
    pagina("garantia", () => import("@/apps/montagem/pages/Garantia"), "AbaGarantia"),
    pagina("creditos", () => import("@/apps/montagem/pages/GarantiaCreditos"), "AbaGarantiaCreditos"),
    pagina("pos-vendas", () => import("@/apps/montagem/pages/PosVendas"), "AbaPosVendas"),
    pagina("adquirentes-e-taxas", () => import("@/apps/montagem/pages/Adquirentes"), "AbaAdquirentes"),
    pagina("comissoes-link-de-pagamento", () => import("@/apps/montagem/pages/ComissaoLink"), "AbaComissaoLink"),
    pagina("chaves-pix-e-regras", () => import("@/apps/montagem/pages/ChavesPix"), "AbaChavesPix"),
    pagina("relatorio-de-links", () => import("@/apps/montagem/pages/LinkRelatorio"), "AbaLinkRelatorio"),
    pagina("link-de-pagamento", () => import("@/apps/montagem/pages/LinkPagamento"), "AbaLinkPagamento"),
    pagina("link-comprovantes", () => import("@/apps/montagem/pages/LinkPagamento"), "AbaLinkComprovantes"),
    pagina("link-solicitacoes-de-acertos", () => import("@/apps/montagem/pages/LinkPagamento"), "AbaLinkSolAcertos"),
    pagina("link-descontados-no-acerto", () => import("@/apps/montagem/pages/LinkPagamento"), "AbaLinkDescontados"),
    pagina("link-historico", () => import("@/apps/montagem/pages/LinkPagamento"), "AbaLinkHistorico"),
    pagina("link-analises", () => import("@/apps/montagem/pages/LinkPagamento"), "AbaLinkAnalises"),
    pagina("link-taxas-e-recebimentos", () => import("@/apps/montagem/pages/LinkPagamento"), "AbaLinkTaxas"),
    pagina("link-meios-e-acessos", () => import("@/apps/montagem/pages/LinkPagamento"), "AbaLinkMeios"),
    pagina("link-representantes", () => import("@/apps/montagem/pages/LinkPagamento"), "AbaLinkRepresentantes"),
    pagina("link-conferencia", () => import("@/apps/montagem/pages/ConferenciaLinks"), "AbaConferenciaLinks"),   // PRÉVIA 3120 (19/12/2026), fora do menu
    pagina("equipes", () => import("@/apps/montagem/pages/Equipes"), "AbaEquipes"),
    pagina("compras-e-estoque", () => import("@/apps/montagem/pages/ComprasEstoque"), "AbaComprasEstoque"),
    pagina("compras-quadro", () => import("@/apps/montagem/pages/ComprasEstoque"), "AbaComprasQuadro"),
    pagina("compras-planilha", () => import("@/apps/montagem/pages/ComprasEstoque"), "AbaComprasPlanilha"),
    pagina("compras-visao-geral", () => import("@/apps/montagem/pages/ComprasEstoque"), "AbaComprasVisao"),
    pagina("compras-estoque-de-material", () => import("@/apps/montagem/pages/ComprasEstoque"), "AbaEstoqueMateriais"),
    pagina("compras-movimentos", () => import("@/apps/montagem/pages/ComprasEstoque"), "AbaEstoqueMovs"),
    pagina("compras-pedidos-de-material", () => import("@/apps/montagem/pages/ComprasEstoque"), "AbaEstoquePedidos"),
    pagina("compras-tabela-de-precos", () => import("@/apps/montagem/pages/ComprasEstoque"), "AbaComprasPrecos"),
    pagina("compras-cadastros", () => import("@/apps/montagem/pages/ComprasEstoque"), "AbaComprasCadastros"),
    pagina("compras-configuracoes", () => import("@/apps/montagem/pages/ComprasEstoque"), "AbaComprasConfig"),
    pagina("grafico-painel", () => import("@/apps/montagem/pages/MaterialGrafico"), "AbaGfPainel"),
    pagina("grafico-compras", () => import("@/apps/montagem/pages/MaterialGrafico"), "AbaGfCompras"),
    pagina("grafico-tabela-de-precos", () => import("@/apps/montagem/pages/MaterialGrafico"), "AbaGfPrecos"),
    pagina("grafico-estoque", () => import("@/apps/montagem/pages/MaterialGrafico"), "AbaGfEstoque"),
    pagina("grafico-kits", () => import("@/apps/montagem/pages/MaterialGrafico"), "AbaGfKits"),
    pagina("grafico-vendas", () => import("@/apps/montagem/pages/MaterialGrafico"), "AbaGfVendas"),
    pagina("indicacoes", () => import("@/apps/montagem/pages/Indicacoes"), "AbaIndicacoes"),
    pagina("indicacoes-resgates", () => import("@/apps/montagem/pages/Indicacoes"), "AbaIndResgatesPag"),
    pagina("indicacoes-retiradas", () => import("@/apps/montagem/pages/Indicacoes"), "AbaIndRetiradasPag"),
    pagina("indicacoes-revendedoras", () => import("@/apps/montagem/pages/Indicacoes"), "AbaIndRevendedorasPag"),
    pagina("indicacoes-historico", () => import("@/apps/montagem/pages/Indicacoes"), "AbaIndHistoricoPag"),
    pagina("mensagens-prontas", () => import("@/apps/montagem/pages/MensagensProntas"), "AbaMensagensProntas"),
    pagina("regras-guias", () => import("@/apps/montagem/pages/RegrasGuias"), "AbaRegrasGuias"),
    pagina("aprovacao-de-cadastros", () => import("@/apps/montagem/pages/AprovacaoCadastros"), "AbaAprovacaoCadastros"),
    pagina("desempenho-do-cadastro", () => import("@/apps/montagem/pages/DesempenhoCadastro"), "AbaDesempenhoCadastro"),
    pagina("app-funcionarias", () => import("@/apps/montagem/pages/CelularFuncionarios"), "AbaCelularFunc"),
    { path: "app-representante", element: e(Navigate, { to: "/apps", replace: true }) },
    { path: "financeiro/pix-representantes", element: e(Navigate, { to: "/" + ENDERECO_DA_ABA.direcionar, replace: true }) },   // 12/11/2026 (Marcus): a tela Pix representantes foi excluída; o endereço antigo abre o Direcionar   // 01/11/2026 (Marcus): tela de app só existe uma, a aba Apps
    pagina("caixa", () => import("@/apps/montagem/pages/Caixa"), "AbaCaixa"),
    pagina("emprestimos", () => import("@/apps/montagem/pages/Emprestimos"), "AbaEmprestimos"),
    pagina("chaves-pix-dos-bancos", () => import("@/apps/montagem/pages/ChavesPixBancos"), "AbaChavesPixBancos"),
    pagina("rotina-do-dia", () => import("@/apps/montagem/pages/Rotina"), "AbaRotina"),
    pagina("cnpjs", () => import("@/apps/montagem/pages/Cnpjs"), "AbaCnpjs"),
    pagina("limite-de-faturamento", () => import("@/apps/montagem/pages/LimiteFaturamento"), "AbaLimiteFaturamento"),
    pagina("fiscal", () => import("@/apps/montagem/pages/Fiscal"), "AbaFiscal"),
    pagina("contas-a-pagar-mensal", () => import("@/apps/montagem/pages/ContasPagar"), "AbaContasPagar"),
    pagina("resultado-do-mes", () => import("@/apps/montagem/pages/ResultadoMes"), "AbaResultadoMes"),
    pagina("previsao-de-caixa", () => import("@/apps/montagem/pages/PrevisaoCaixa"), "AbaPrevisaoCaixa"),
    pagina("ff-faturas-do-cartao", () => import("@/apps/montagem/pages/FinFamiliarFaturas"), "AbaFfFaturas"),   // faturas do cartão conferidas com as contas (19/11/2026)
    pagina("bancos-cadastro", () => import("@/apps/montagem/pages/ConfigContas"), "AbaContasCadastro"),   // Financeiro › Contas bancárias › Bancos (26/11/2026)
    pagina("pessoas-e-empresas", () => import("@/apps/montagem/pages/CadastroPessoas"), "AbaCadastroPessoas"),   // Central de cadastros (10/12/2026), só leitura
    pagina("bancos", () => import("@/apps/montagem/pages/CadastroFin"), "AbaFinBancos"),   // Financeiro › Cadastro (20/11/2026)
    pagina("formas-de-pagamento", () => import("@/apps/montagem/pages/CadastroFin"), "AbaFinFormas"),
    pagina("numerarios", () => import("@/apps/montagem/pages/CadastroFin"), "AbaFinNumerarios"),
    // 06/12/2026 (Marcus): as telas Destinos e Vínculo dos destinos saíram do menu; tudo se administra em Financeiro › Cadastro › Numerários (linha aberta). Os endereços antigos redirecionam.
    pagina("arrumar-na-devmaster", () => import("@/apps/montagem/pages/ArrumarDevmaster"), "AbaArrumarDevmaster"),
    pagina("atividades-do-financeiro", () => import("@/apps/montagem/pages/AtividadesFinanceiro"), "AbaAtividadesFinanceiro"),
    pagina("comissoes-de-todos", () => import("@/apps/montagem/pages/ComissoesTodos"), "AbaComissoesTodos"),
    pagina("comissoes-bipagem", () => import("@/apps/montagem/pages/ComissoesTodos"), "AbaComisBipagem"),
    pagina("comissoes-montagem", () => import("@/apps/montagem/pages/ComissoesTodos"), "AbaComisMontagem"),
    pagina("comissoes-atendimento-interno", () => import("@/apps/montagem/pages/ComissoesTodos"), "AbaComisInterno"),
    pagina("dinheiro", () => import("@/apps/montagem/pages/Dinheiro"), "AbaDinheiro"),
    pagina("apps", () => import("@/apps/montagem/pages/Apps"), "AbaApps"),
    pagina("revendedoras", () => import("@/apps/montagem/pages/BaseRevendedoras"), "AbaBaseRevendedoras"),
    pagina("revendedoras-ativas", () => import("@/apps/montagem/pages/RevendedorasAtivas"), "AbaRevendedorasAtivas"),
    pagina("revendedoras-kits-e-vendas", () => import("@/apps/montagem/pages/RevendedorasAtivas"), "AbaRevendedorasKits"),
    pagina("condicionais-e-estoque-condicionais", () => import("@/apps/montagem/pages/CondicionaisEstoque"), "AbaCondicionaisCentral"),
    pagina("condicionais-e-estoque-estoque", () => import("@/apps/montagem/pages/CondicionaisEstoque"), "AbaEstoqueCentral"),
    pagina("condicionais-e-estoque-vendas", () => import("@/apps/montagem/pages/CondicionaisEstoque"), "AbaVendasCentral"),
    pagina("condicionais-e-estoque-notas-fiscais", () => import("@/apps/montagem/pages/NotasFiscaisCentral"), "AbaNotasCentral"),
    pagina("revendedoras-condicional", () => import("@/apps/montagem/pages/CondicionalModelo"), "AbaCondicionalModelo"),
    pagina("metas-revendedoras", () => import("@/apps/montagem/pages/MetasRevendedoras"), "AbaMetasRevendedoras"),
    pagina("metas-acompanhamento", () => import("@/apps/montagem/pages/MetasAcompanhamento"), "AbaMetasAcompanhamento"),
    pagina("metas-historico", () => import("@/apps/montagem/pages/MetasHistorico"), "AbaMetasHistorico"),
    pagina("metas-notificacoes", () => import("@/apps/montagem/pages/MetasNotificacoes"), "AbaMetasNotificacoes"),
    pagina("metas-regras", () => import("@/apps/montagem/pages/MetasRegras"), "AbaMetasRegras"),
    pagina("pontual-clientes", () => import("@/apps/montagem/pages/Pontual"), "AbaPontualClientes"),
    pagina("pontual-tabelas-de-preco", () => import("@/apps/montagem/pages/Pontual"), "AbaPontualPrecos"),
    pagina("pontual-inadimplencia", () => import("@/apps/montagem/pages/Pontual"), "AbaPontualInadimplencia"),
    pagina("pontual-pos-venda", () => import("@/apps/montagem/pages/Pontual"), "AbaPontualPosVenda"),
    pagina("pontual-regras", () => import("@/apps/montagem/pages/Pontual"), "AbaPontualRegras"),
    pagina("contas-pagas", () => import("@/apps/montagem/pages/ContasPagarLista"), "AbaCtaPagas"),
    pagina("pagas-por-dia", () => import("@/apps/montagem/pages/ContasPagarLista"), "AbaCtaPagas"),   // endereço antigo continua abrindo
    pagina("contas-a-receber", () => import("@/apps/montagem/pages/ContasReceberLista"), "AbaCtaReceber"),   // 19/11/2026: clone da Contas a pagar (Marcus); a tela antiga (mapa do dinheiro) fica no endereço abaixo
    pagina("contas-a-receber-resumo", () => import("@/apps/montagem/pages/ContasReceber"), "AbaContasReceber"),
    pagina("previsao-de-faturamento", () => import("@/apps/montagem/pages/PrevisaoFaturamento"), "AbaPrevisaoFaturamento"),
    pagina("painel-dos-acertos", () => import("@/apps/montagem/pages/PainelAcertos"), "AbaPainelAcertos"),
    pagina("entrada-do-setor", () => import("@/apps/montagem/pages/EntradaSetor")),   // entrada do setor (22/11/2026)
    pagina("inicio", () => import("@/apps/montagem/pages/Inicio"), "AbaInicio"),   // página inicial de todos (27/10/2026)
    pagina("visao-geral", () => import("@/apps/montagem/pages/VisaoGeral"), "AbaVisaoGeral"),
    pagina("funcionarios-e-representantes", () => import("@/apps/montagem/pages/Pessoas"), "AbaPessoas"),
    pagina("marcus-acessos", () => import("@/apps/montagem/pages/MarcusAcessos"), "AbaMarcusAcessos"),
    pagina("marcus-progresso", () => import("@/apps/montagem/pages/MarcusProgresso"), "AbaMarcusProg"),
    pagina("mapa-do-sistema", () => import("@/apps/montagem/pages/MapaSistema"), "AbaMapa"),
    pagina("whatssorelly", () => import("@/apps/montagem/pages/WhatsSorelly"), "AbaWhats"),
    pagina("acessos-por-setor", () => import("@/apps/montagem/pages/AcessosAutorizacoes"), "AbaAcessosAutorizacoes"),
    pagina("rh", () => import("@/apps/montagem/pages/RH"), "AbaRhVisao"),
    pagina("rh-presenca", () => import("@/apps/montagem/pages/RH"), "AbaRhPresenca"),
    pagina("rh-relatorio", () => import("@/apps/montagem/pages/RH"), "AbaRhRelatorio"),
    pagina("rh-colaboradores", () => import("@/apps/montagem/pages/RH"), "AbaRhColab"),
    pagina("rh-seguranca-trabalho", () => import("@/apps/montagem/pages/RHSeguranca"), "AbaRhSeguranca"),
    pagina("pgr-pcmso", () => import("@/apps/montagem/pages/SegurancaDocumentos"), "AbaSegurancaDocs"),
    pagina("rh-canal-denuncias", () => import("@/apps/montagem/pages/Denuncias"), "AbaDenuncias"),
    pagina("rh-pesquisa-clima", () => import("@/apps/montagem/pages/PesquisaClima"), "AbaPesquisaClima"),
    pagina("rh-advertencias", () => import("@/apps/montagem/pages/RH"), "AbaRhColab"),
    pagina("rh-experiencia", () => import("@/apps/montagem/pages/RH"), "AbaRhExp"),
    pagina("rh-solicitacoes", () => import("@/apps/montagem/pages/RHSolicitacoes"), "AbaRhSolic"),
    pagina("aulas", () => import("@/apps/montagem/pages/Aulas"), "AbaAulas"),
    pagina("rh-horas-extras", () => import("@/apps/montagem/pages/RH"), "AbaRhHoras"),
    pagina("rh-negociacoes", () => import("@/apps/montagem/pages/RH"), "AbaRhNegoc"),
    pagina("comissoes-cadastro-revendedoras", () => import("@/apps/montagem/pages/MetasSetor"), "AbaComCadastro"),
    pagina("comissoes-inadimplencia", () => import("@/apps/montagem/pages/MetasSetor"), "AbaComInad"),
    pagina("rh-escala-42h", () => import("@/apps/montagem/pages/RH"), "AbaRhEscala42"),
    pagina("rh-pagamento-em-joias", () => import("@/apps/montagem/pages/RH"), "AbaRhJoias"),
    pagina("rh-configurador", () => import("@/apps/montagem/pages/RH"), "AbaRhConfig"),
    pagina("rh-contratos-representantes", () => import("@/apps/montagem/pages/RHContratos"), "AbaRhContrRep"),
    pagina("rh-contratos-funcionarios", () => import("@/apps/montagem/pages/RHContratos"), "AbaRhContrFunc"),
    pagina("rh-contratos-terceiros", () => import("@/apps/montagem/pages/RHContratos"), "AbaRhContrTerc"),
    pagina("rh-contratos-marcus", () => import("@/apps/montagem/pages/RHContratos"), "AbaRhContrMarcus"),
    pagina("rh-contratos-credito", () => import("@/apps/montagem/pages/RHContratos"), "AbaRhContrCredito"),
    pagina("rh-contratos-alugueis", () => import("@/apps/montagem/pages/RHContratos"), "AbaRhContrAluguel"),
    pagina("rh-contratos-consorcios", () => import("@/apps/montagem/pages/RHContratos"), "AbaRhContrConsorcio"),
    pagina("rh-contratos-modelos", () => import("@/apps/montagem/pages/RHContratos"), "AbaRhContrModelos"),
    pagina("em-breve",() => import("@/apps/montagem/pages/Breve"), "AbaBreve"),
    pagina("em-breve/:nome", () => import("@/apps/montagem/pages/Breve"), "AbaBreve"),
    { path: "*", element: e(Navigate, { to: "/montagem/listagens", replace: true }) },
  ],
};

// Endereço antigo do app de Kits novos (/kits-novos/...): desligado em 26/11/2026 a pedido do Marcus. Tudo leva à tela oficial.
const kitsNovos = {
  path: "kits-novos",
  children: [
    { path: "*", element: e(Navigate, { to: "/cadastro-de-revendedoras/revendedoras-novas", replace: true }) },
    { index: true, element: e(Navigate, { to: "/cadastro-de-revendedoras/revendedoras-novas", replace: true }) },
  ],
};

// Endereço novo (28/10/2026, pedido do Marcus): /setor/tela (ex.: /atendimento-interno/revendedoras), sem o "montagem".
// Cada rota de tela acima foi escrita com o nome ANTIGO; aqui o caminho vira o endereço novo (router/slugs.js). "em-breve" e os filhos sem nome de tela ficam como estão.
// O app de Kits novos continua em /kits-novos.
function Antigo() {   // link antigo (/montagem/nome-antigo ou só /nome-antigo): leva ao endereço novo; nome desconhecido vai ao início
  const l = useLocation();
  return e(Navigate, { to: (caminhoNovoDoAntigo(l.pathname) || "/inicio") + l.search + l.hash, replace: true });
}

// 06/12/2026: endereços antigos de Destinos e Vínculo dos destinos. Ficam FORA do mapa abaixo: o mapa troca o caminho das rotas listadas em ABA_DO_SLUG pelo endereço novo, e o redirecionamento deixava de existir (caía em /inicio).
const REDIRECIONA_DESTINOS = [
    // 06/12/2026 (Marcus): Contas das representantes e Regras automáticas viraram uma tela só (Regras automáticas)
    { path: "financeiro/pagamentos-contas-das-representantes", element: e(Navigate, { to: "/financeiro/pagamentos-automaticos", replace: true }) },
    { path: "pagamentos-contas-das-representantes", element: e(Navigate, { to: "/financeiro/pagamentos-automaticos", replace: true }) },
    { path: "financeiro/destinos-de-pagamento", element: e(Navigate, { to: "/financeiro/numerarios", replace: true, state: { vinculo: "Pendente" } }) },   // abre Numerários já na linha dos destinos sem numerário
    { path: "destinos-de-pagamento", element: e(Navigate, { to: "/financeiro/numerarios", replace: true, state: { vinculo: "Pendente" } }) },   // link mais antigo (sem o setor): a aba saiu do menu, então este endereço continua solto
    { path: "financeiro/vinculo-dos-destinos", element: e(Navigate, { to: "/financeiro/numerarios", replace: true }) },
];

const montagemNovo = {
  errorElement: e(ErroRecarregar),
  lazy: montagem.lazy,   // sem path: a casca do app envolve as telas, que agora moram direto na raiz
  children: montagem.children.filter((c) => c.path !== "*").map((c) => (c.path && ABA_DO_SLUG[c.path] ? { ...c, path: ENDERECO_DA_ABA[ABA_DO_SLUG[c.path]] } : c))
    .concat(REDIRECIONA_DESTINOS, { path: "*", element: e(Antigo) }),
};

export const rotas = [
  kitsNovos,
  montagemNovo,
];

export default rotas;

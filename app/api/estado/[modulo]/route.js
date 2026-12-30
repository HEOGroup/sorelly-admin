export const dynamic = "force-dynamic";
export const runtime = "nodejs";
// Estado dos módulos: cada módulo do sistema (rh, cf, ce...) guarda o seu conteúdo todo como um JSON na tabela sorelly.estado_modulo.
// É o ATALHO combinado com o Leonardo: todo mundo passa a ver os mesmos dados já, e depois cada módulo é desmembrado nas tabelas finais (as 168 do schema sorelly), um por vez.
// O conteúdo de um módulo é um objeto com chaves de primeiro nível (ex.: rh = {config, colaboradores, presenca...}). O PUT manda só as chaves que mudaram e o servidor junta com o que já existe:
// duas pessoas mexendo em chaves diferentes não se atrapalham; na mesma chave vale a última gravação.
// Regras: só abre o módulo quem tem o setor dele (permissoes.js); a PRIMEIRA gravação de um módulo (carga inicial) só a Diretoria faz, para um navegador de funcionário com dados de demonstração nunca subir por cima.
import { json, erro, rota, corpo, invalido } from "@/server/http";
import { consulta } from "@/server/db";
import { podeModulo } from "@/server/permissoes";
import { donoDaChave, ehModuloItens, emTransacao, gravarItens, versaoItens, respostaItens } from "@/server/estado-itens";
import { diferencaModulo, gravarModulo } from "@/server/estado-modulo";
import { comCadastro } from "@/server/cadastro-3110";
import { ativo as ativo3110, overlayDe, registrar as registrarDecisao, sobreporOficial } from "@/server/decisoes-3110";
import { protegerSaldos } from "@/server/trava-saldos";
import { protegerProducao } from "@/server/trava-producao";
import { protegerStatusComprador } from "@/server/trava-status-comprador";
import { protegerMontagem } from "@/server/trava-montagem";
import { protegerAvulsas } from "@/server/trava-avulsas";
import { protegerFichasRepetidas } from "@/server/trava-revint";
import { veValoresMontagem } from "@/server/valores-montagem";
import { protegerAcertosRepetidos } from "@/server/trava-acertos";
import { conferirAntesDeGravar, protegerManual } from "@/server/trava-manual";
import { conferirNaDevmaster } from "@/server/acerto-condicionais";
import { protegerCreditoAci } from "@/server/trava-creditos";
import { ehMarcus } from "@/apps/montagem/domain/correcao-valor";
import { podeConfirmarPagamento } from "@/apps/montagem/domain/permissao-confirmar";
const nomeDoConfirmador = (eu) => String((eu && (eu.nome || eu.login || eu.id)) || "").trim();
import { dadosCa2, protegerCa2 } from "@/server/trava-ca2";
import { respostaComisRep, respostaItensRep } from "@/server/rep-filtro";
import { gravarItensRep } from "@/server/rep-gravar";
import { conciliarRetornos, conferirFimDasPecas, validarCondNova } from "@/server/conciliacao-retornos";
import { travaFluxo } from "@/server/trava-fluxo";
import { gravarPagRep, respostaPagRep } from "@/server/rep-pag";
import { respostaKnRep } from "@/server/app-rep/kits-novos-rep";
import { conferenciaDeKitNovo } from "@/server/kn-condicional";
import { entregarAvisos } from "@/server/compras-chat";
import { nomeDeQuemGrava, protegerBeneficiarios, tirarBenefSemPermissao } from "@/server/trava-beneficiarios";
import { metaDaTela } from "@/server/listas-seguras";
import { reconhecerProducaoCasaNoServidor } from "@/server/producao-reconhecer";   // 29/12/2026: entrega gravada na Produção vira obrigação sem depender de tela aberta
import { aplicar as aplicarPatch } from "@/apps/montagem/lib/estado-patch";
import { comImportados, gravarItens as gravarImportados, itemImportado, ligado as importacaoLigada, precisaMandar, sobreporAci } from "@/server/importacao-acertos";

const MODULO = /^[a-z][a-zA-Z0-9_]{0,29}$/;
const nega = () => erro("Você não tem acesso a este módulo.", 403);

// Módulos "por item" (rpo, rpf: ligação com o app real da representante, src/server/estado-itens.js): uma linha por chave.
// GET ?desde=<versão> devolve só as chaves que mudaram depois (o navegador junta). PUT grava SÓ as chaves do admin (lx_, kx_, ax_);
// as do app (gravadas pelas rotas de serviço) são ignoradas aqui: um navegador com cópia velha nunca apaga o que o app mandou.
async function getItens(modulo, desde) {
  const resp = await respostaItens(modulo, desde);
  if (ativo3110(modulo)) { const ov = overlayDe(modulo); if (Object.keys(ov).length) return json(resp.igual ? { modulo, versao: resp.versao, conteudo: ov, parcial: true } : { ...resp, conteudo: { ...(resp.conteudo || {}), ...ov } }); }   // 3110 (05/12/2026): decisões do admin (ax_) por cima; o banco da simulação desfaz a gravação
  return json(resp);
}
// 22/12/2026 (decisão da direção): GRAVAÇÃO ATÔMICA da conclusão. Concluir a bipagem (bip), faturar (fat) ou gravar o número da condicional nova (condNova) num acerto com peças de Próximo mês
// exige condicional nova VÁLIDA na DevMaster, conferida agora (sem cache): mesma revendedora, códigos, quantidades, valor unitário e total em centavos, sem reaproveitamento.
// ATÔMICO POR ACERTO: se o acerto não passa, NADA dele é gravado (nem o resto da conclusão: bipagem, faturamento ou número) e a tela volta ao que vale no banco (devolver) com o aviso do que falta/sobra.
// Os outros acertos do mesmo envio gravam normalmente (um acerto ruim não trava o envio de todo mundo). DevMaster fora do ar = a conclusão fica pendente e volta a ser tentada (aviso próprio).
// Acerto anterior a 23/10/2026 não entra (não há como conferir). Número já gravado e igual ao do banco não é conferido de novo.
const COBERTURA = "2026-10-23";
async function guardarConclusao(doAdmin) {
  const bloqueios = [];
  for (const [k, v] of Object.entries(doAdmin)) {
    if (!k.startsWith("ax_") || !v || !v.recebimento) continue;
    const rec = v.recebimento, id = k.slice(3);
    const naoGravado = overlayDe("rpf")[k];   // 3110: a decisão local vale como "o que está guardado"; na 3000 é sempre vazio
    const at = await consulta("select valor->'recebimento' as rec, (select valor from sorelly.estado_item where modulo = 'rpf' and chave = $2) as base from sorelly.estado_item where modulo = 'rpf' and chave = $1", [k, "a_" + id]);
    const antes = (naoGravado && naoGravado.recebimento) || (at.rowCount && at.rows[0].rec) || {}, base = (at.rowCount && at.rows[0].base) || null;
    const noBanco = async () => { if (naoGravado) return naoGravado; const r0 = await consulta("select valor from sorelly.estado_item where modulo = 'rpf' and chave = $1", [k]); return r0.rowCount ? r0.rows[0].valor : {}; };
    const num = String((rec.condNova && rec.condNova.numero) || "").trim(), numAntes = String((antes.condNova && antes.condNova.numero) || "").trim();
    const novoBip = !!rec.bip && !antes.bip, novoFat = !!rec.fat && !antes.fat, novoNum = !!num && num !== numAntes, novoPecas = !!rec.pecasFim && !antes.pecasFim;
    // 23/12/2026: terminar a conferência das peças é refeito no servidor, peça por peça; faturar exige o retorno (bipado no Admin ou comprovado na DevMaster)
    if (novoPecas) { let pc; try { pc = await conferirFimDasPecas(id, rec); } catch { pc = { ok: false, dmFora: true, motivo: "A DevMaster não respondeu agora. A conferência das peças continua aberta: tente de novo em instantes." }; } if (!pc.ok) { bloqueios.push({ chave: k, valorBanco: await noBanco(), dmFora: !!pc.dmFora, motivo: pc.motivo }); continue; } }
    if (novoFat && !(rec.bip || antes.retDm || antes.encDm)) { let rt = null; try { rt = ((await conciliarRetornos()).porAcerto[id] || {}).ret || null; } catch { rt = null; } if (rt && rt.estado !== "comprovado") { bloqueios.push({ chave: k, valorBanco: await noBanco(), motivo: "Falta o retorno (bipagem ou comprovação na DevMaster) antes de faturar" }); continue; } }
    if (!novoBip && !novoFat && !novoNum) continue;
    if (!base) { const b2 = await consulta("select valor from sorelly.estado_item where modulo = 'rpf' and chave = $1", ["a_" + id]); if (!b2.rowCount) continue; }
    const b0 = base || (await consulta("select valor from sorelly.estado_item where modulo = 'rpf' and chave = $1", ["a_" + id])).rows[0].valor;
    if (String(b0.data || "").slice(0, 10) < COBERTURA && !novoNum) continue;
    if (!(b0.pecasProxCodigos || []).length) { if (novoFat && !(rec.ok || (rec.regHist && rec.regHist.conferencia) || antes.ok)) bloqueios.push({ chave: k, valorBanco: await noBanco(), motivo: "Termine a conferência antes de faturar" }); continue; }
    let res; try { res = await validarCondNova(id, num || String(numAntes || "")); } catch (e) { bloqueios.push({ chave: k, valorBanco: await noBanco(), dmFora: true, motivo: "A DevMaster não respondeu agora. A conclusão fica pendente e volta a ser tentada: abra a ficha de novo em instantes." }); continue; }
    if (!res.ok) { bloqueios.push({ chave: k, valorBanco: await noBanco(), numero: num || numAntes, motivo: res.motivo, estado: res.estado, faltam: res.faltam || [], sobram: res.sobram || [], esperado: res.esperado || null }); continue; }
    if (novoFat && !(rec.ok || (rec.regHist && rec.regHist.conferencia) || antes.ok)) bloqueios.push({ chave: k, valorBanco: await noBanco(), motivo: "Termine a conferência antes de faturar" });
  }
  return { bloqueios };
}
async function putItens(modulo, chaves, eu) {
  const doAdmin = {}, ignoradas = [];
  Object.entries(chaves).forEach(([k, v]) => { if (donoDaChave(k) === "admin") doAdmin[k] = v; else ignoradas.push(k); });
  // 22/12/2026: conclusão atômica (ver guardarConclusao): se algo não passa, nada do pedido é gravado
  const barradas = [], voltam = {}, avisosG = [];
  if (modulo === "rpf") { const g = await guardarConclusao(doAdmin); g.bloqueios.forEach((b) => { delete doAdmin[b.chave]; voltam[b.chave] = b.valorBanco; barradas.push({ chave: b.chave, numero: b.numero || "", motivo: b.motivo, faltam: b.faltam || [], sobram: b.sobram || [], esperado: b.esperado || null, dmFora: !!b.dmFora }); avisosG.push(b.motivo + (!/Faltam|A mais/.test(b.motivo) && b.faltam && b.faltam.length ? " Faltam: " + b.faltam.join(", ") + "." : "") + (!/Faltam|A mais/.test(b.motivo) && b.sobram && b.sobram.length ? " A mais: " + b.sobram.join(", ") + "." : "")); }); }
  const antes = { ...doAdmin };
  // 22/12/2026: quem está com a etapa, transferência, conclusão e cópia velha (src/server/trava-fluxo.js). Confere e grava na MESMA transação, com o módulo travado: dois cliques no mesmo instante passam um de cada vez.
  const temFluxo = modulo === "rpf" && Object.keys(doAdmin).some((k) => k.startsWith("ax_") && doAdmin[k] && doAdmin[k].recebimento);
  const versao = !Object.keys(doAdmin).length ? await versaoItens(modulo)
    : !temFluxo ? await gravarItens(modulo, doAdmin, "admin", eu.id)
      : await emTransacao(modulo, async (cli) => {
        (await travaFluxo(cli, doAdmin, eu, overlayDe(modulo))).forEach((b) => { delete doAdmin[b.chave]; voltam[b.chave] = b.valorBanco; barradas.push({ chave: b.chave, numero: "", motivo: b.motivo, faltam: [], sobram: [], esperado: null, dmFora: false, fluxo: true }); avisosG.push(b.motivo); });
        return Object.keys(doAdmin).length ? gravarItens(modulo, doAdmin, "admin", eu.id, cli) : versaoItens(modulo);
      });
  if (ativo3110(modulo) && Object.keys(doAdmin).length) registrarDecisao(modulo, doAdmin, {}, String(eu.id));   // 3110: guarda a decisão (só ax_)
  // KIT NOVO (09/12/2026, src/server/kn-condicional.js): o agendamento conferiu a condicional de um kit novo = Entregue no quadro da Michele.
  // 30/12/2026: chamada religada (tinha saído sem querer na v0.21.538, em 11/12; desde então a Michele avançava à mão). Só as chaves gravadas; erro aqui não desfaz a gravação.
  if (modulo === "rpf" && !ativo3110(modulo) && Object.keys(doAdmin).length) {
    try { await conferenciaDeKitNovo(doAdmin, (eu && (eu.nome || eu.login)) || "Agendamento"); } catch (e) { console.warn("[kn-condicional] " + ((e && e.message) || e)); }
  }
  // 17/12/2026: foto/assinatura que virou link no servidor volta para a tela já como link (a tela troca a cópia pesada pela leve)
  const devolver = { ...voltam }; Object.keys(doAdmin).forEach((k) => { if (doAdmin[k] !== antes[k]) devolver[k] = doAdmin[k]; });
  const extra = barradas.length ? { barradas, avisos: avisosG } : {};
  return json(Object.keys(devolver).length ? { ok: true, versao, ignoradas, devolver, ...extra } : { ok: true, versao, ignoradas, ...extra });
}

// ?desde=<versão que o navegador já tem>: se não mudou, responde só {igual:true} (poupa banda: a consulta roda a cada 20 s)
export const GET = rota(async (req, { eu, params, url }) => {
  const modulo = params.modulo;
  if (!MODULO.test(modulo)) throw invalido("módulo");
  const q = url.searchParams.get("desde");
  if (q !== null && !/^-?\d+$/.test(q)) throw invalido("desde");
  const desde = q === null ? undefined : Number(q);
  if (!podeModulo(eu, modulo)) return nega();
  if (eu.repCod) return json(modulo === "comis" ? await respostaComisRep(desde, eu.repCods) : modulo === "pag" ? await respostaPagRep(desde, eu.repCods) : modulo === "kn" ? await respostaKnRep(desde, eu.repCods) : await respostaItensRep(modulo, desde, eu.repCods));   // conta de representante: só o que é dela
  if (ehModuloItens(modulo)) return getItens(modulo, desde);
  const v = await consulta("select versao from sorelly.estado_modulo where modulo = $1", [modulo]);
  const versao = v.rows[0] ? v.rows[0].versao : 0;
  if (modulo === "aci" && importacaoLigada() && desde > 0 && precisaMandar()) {   // 3110 (29/12/2026): o lote da planilha mudou: vai por cima do que a tela já tem
    const difA = versao === desde ? { versao, parcial: true, conteudo: {} } : await diferencaModulo(modulo, desde, versao); if (difA) return json({ modulo, ...difA, conteudo: sobreporAci(difA.conteudo, false) });
  }
  if (desde !== undefined && versao > 0 && versao === desde && !(modulo === "pk" && ativo3110(modulo) && Object.keys(overlayDe(modulo)).length)) return json({ modulo, versao, igual: true });   // 3110 (19/12/2026): com a versão enxuta do formulário (pk) em arquivo, a resposta "igual" não vale: a cópia velha do navegador seria mantida
  const dif = desde > 0 ? await diferencaModulo(modulo, desde, versao) : null;   // 30/11/2026: só as chaves que mudaram depois de `desde`
  if (dif) return json({ modulo, ...dif, conteudo: comCadastro(modulo, sobreporOficial(modulo, dif.conteudo), false) });   // 3110: decisões locais por cima; depois os ajustes de cadastro (cadastro-3110.js, 11/12/2026)
  const r = await consulta("select conteudo, versao, atualizado_em from sorelly.estado_modulo where modulo = $1", [modulo]);
  const l = r.rows[0];
  return json({ modulo, versao: l ? l.versao : 0, conteudo: modulo === "aci" ? sobreporAci(l ? l.conteudo : {}, true) : comCadastro(modulo, sobreporOficial(modulo, l ? l.conteudo : {}), true), atualizadoEm: l ? l.atualizado_em : null });
});

export const PUT = rota(async (req, { eu, params }) => {
  const modulo = params.modulo;
  if (!MODULO.test(modulo)) throw invalido("módulo");
  const b = await corpo(req, 20 * 1024 * 1024);
  const obj = (v) => v && typeof v === "object" && !Array.isArray(v) && Object.keys(v).length;
  if (b.patches !== undefined ? !obj(b.patches) : !obj(b.chaves)) throw invalido("chaves");
  if (!podeModulo(eu, modulo)) return nega();
  // CONTA DE REPRESENTANTE (23/11/2026): grava só as chaves do app que são DELA, em rpo e rpf (src/server/rep-gravar.js). Nenhum outro módulo.
  // kn (kits novos, 03/12/2026): a conta dela só LÊ. Agendar e Recusar vão por POST /api/representante/kits-novos; o que a tela mandar aqui é ignorado, sem erro
  // (o espelho s.novas → s.kn da tela pode tentar subir uma cópia; responder 403 faria a tela repetir o envio).
  // comis (04/12/2026): mesma coisa. O km do período e o "Entendi" da gasolina da representante já sobem pelo rpf (km_, gv_; src/server/rep-gravar.js) e o admin junta em comis.
  // A tela dela também tentava subir a cópia de comis; o 403 deixava a gravação pendente para sempre e a listagem enviada ficava em "aguardando confirmação do sistema".
  if (eu.repCod && (modulo === "kn" || modulo === "comis")) { const v = await consulta("select versao from sorelly.estado_modulo where modulo = $1", [modulo]); return json({ ok: true, versao: v.rows[0] ? v.rows[0].versao : 0, ignoradas: Object.keys(b.chaves || b.patches || {}) }); }
  if (eu.repCod) { if (modulo === "pag" && b.chaves) return json({ ok: true, ...(await gravarPagRep(b.chaves, eu)) }); if (!ehModuloItens(modulo) || !b.chaves) return nega(); return json({ ok: true, ...(await gravarItensRep(modulo, b.chaves, eu)) }); }
  if (ehModuloItens(modulo)) { if (!b.chaves) throw invalido("chaves"); return putItens(modulo, b.chaves, eu); }
  if (eu.perfil !== "ADMIN" && modulo !== "mel" && modulo !== "kn" && modulo !== "pag" && modulo !== "int" && modulo !== "aci" && modulo !== "agrev" && modulo !== "rhsol" && modulo !== "finativ" && modulo !== "mav") {   // mel e kn: qualquer funcionário pode criar o módulo ao enviar o 1º pedido / 1º kit novo
    const ja = await consulta("select 1 from sorelly.estado_modulo where modulo = $1", [modulo]);
    if (!ja.rowCount) return erro("Este módulo ainda não recebeu a carga inicial. Peça à Diretoria.", 403);
  }
  // GUARDA TEMPORÁRIA (09/11/2026, Cadastro de peças): uma tela ANTIGA que ficou aberta (sem o cabeçalho x-sorelly-build) ainda roda a correção velha de 03/11 a cada atualização e devolve para "Banho"
  // os pedidos que a Rayssa mudou para "Chegou no banho" (a marca do erro é o statusEm igual à data de chegada). Aqui o servidor desfaz só isso. Pode sair quando todas as telas forem atualizadas (uns dias).
  if (modulo === "cpc" && b.chaves && !req.headers.get("x-sorelly-build") && Array.isArray(b.chaves.pedidos)) {
    const at = await consulta("select conteudo->'pedidos' as p from sorelly.estado_modulo where modulo = 'cpc'");
    const velhos = {};
    ((at.rows[0] && at.rows[0].p) || []).forEach((p) => { velhos[p.id] = p; });
    b.chaves.pedidos = b.chaves.pedidos.map((p) => {
      const o = velhos[p.id];
      return o && o.status === "Chegou no banho" && p.status === "Banho" && p.statusEm && p.statusEm === (p.chegPontual || p.chegEllos) ? { ...p, status: o.status, statusEm: o.statusEm } : p;
    });
  }
  // TRAVA DOS SALDOS (10/11/2026): na sexta 06/11 uma tela que ainda não tinha baixado o servidor gravou o modelo vazio de saldosContas e apagou todos os saldos lançados.
  // Aqui o servidor NUNCA deixa um dia (ou fechamento, aporte, ajuste) que já existe sumir por uma gravação que não o traz: o que faltar no que chegou é devolvido do que já está guardado.
  // O que a tela manda para um dia que ela traz vale (editar um dia, tirar uma conta). Para excluir um dia de propósito a tela grava o dia vazio ({}); telas antigas que apagam a chave não conseguem mais.
  if (modulo === "sc" && b.chaves && b.chaves.saldosContas && typeof b.chaves.saldosContas === "object" && !Array.isArray(b.chaves.saldosContas)) {
    const at = await consulta("select conteudo->'saldosContas' as s from sorelly.estado_modulo where modulo = 'sc'");
    const velho = at.rows[0] && at.rows[0].s;
    const devolvidos = protegerSaldos(velho, b.chaves.saldosContas);
    if (devolvidos) console.warn("[trava sc] gravação de " + eu.id + " não trazia " + devolvidos + " item(ns) de saldo já guardados; devolvidos");
  }
  // FORMULÁRIO DO APP (18/11/2026): os blocos do módulo pk são o que o app da revendedora mostra (GET /api/kit/preferences). Como no admin antigo,
  // só a Diretoria muda: de quem não é, o servidor descarta blocos, Observações e versão (o resto do módulo grava normalmente).
  if (modulo === "pk" && eu.perfil !== "ADMIN") {
    const pedido = b.patches || b.chaves;
    ["blocos", "obs", "config"].forEach((k) => { if (k in pedido) { delete pedido[k]; console.warn("[pk] " + eu.id + " tentou mudar o formulário do app (" + k + "); descartado"); } });
    if (!Object.keys(pedido).length) return erro("Só a Diretoria edita o formulário do app.", 403);
  }
  // BENEFICIÁRIOS PIX (20/12/2026): quem não é do Financeiro nem da Diretoria não muda cp.benef, mesmo com acesso ao módulo. O resto do pedido grava normalmente.
  const pedidoCp = modulo === "cp" ? (b.patches || b.chaves) : null;
  if (pedidoCp) { const tb = tirarBenefSemPermissao(eu, pedidoCp); if (tb.tirou) console.warn("[beneficiários pix] " + eu.id + " tentou alterar beneficiários sem ser do Financeiro; descartado"); if (tb.vazio) return erro("Só a equipe do Financeiro altera os beneficiários Pix.", 403); }
  // KITS NOVOS · CADASTRADA (25/11/2026): uma tela aberta antes desta versão não conhece a etapa Cadastrada e a troca por Liberado sem avançar
  // (sem data de liberação e sem linha nova no histórico). O servidor devolve a etapa guardada nesses casos. Pode sair quando todas as telas forem atualizadas.
  if (modulo === "kndados" && b.chaves) {
    const ids = Object.keys(b.chaves).filter((k) => k.startsWith("r_") && b.chaves[k] && b.chaves[k].st === "liberado" && !b.chaves[k].lib);
    if (ids.length) {
      const at = await consulta("select conteudo from sorelly.estado_modulo where modulo = 'kndados'");
      const guardado = (at.rows[0] && at.rows[0].conteudo) || {};
      ids.forEach((k) => { const g = guardado[k], v = b.chaves[k]; if (g && g.st === "cadastrada" && ((v.hist || []).length <= (g.hist || []).length)) v.st = "cadastrada"; });
    }
  }
  // GRAVAÇÃO SEGURA (11/11/2026, src/server/estado-modulo.js): tela nova manda só a diferença ({patches}); tela antiga ({chaves}) junta sem apagar itens que ela não traz.
  // As duas ficam registradas em sorelly.estado_modulo_log.
  // TRAVA DA PRODUÇÃO (19/11/2026, src/server/trava-producao.js): gravação de quem não é da Diretoria não muda dia fechado, produção externa nem o dia já lançado de uma funcionária (vale mesmo com a página antiga aberta).
  const ajustar = modulo === "pr" && eu.perfil !== "ADMIN" ? (guardado, novo) => { const n = protegerProducao(guardado, novo); if (n) console.warn("[trava pr] gravação de " + eu.id + " mexia em " + n + " dia(s) travado(s); devolvido(s)"); return novo; } : undefined;
  // Status comprador (30/11/2026): página desatualizada não apaga status que algum material ainda usa (vale para todos, inclusive a Diretoria)
  const ajustarCe = modulo === "ce" ? (guardado, novo) => { const n = protegerStatusComprador(guardado, novo); if (n) console.warn("[trava ce] gravação de " + eu.id + " tirava " + n + " status comprador em uso; devolvido(s)"); return novo; } : undefined;
  // Trava da montagem (04/12/2026, src/server/trava-montagem.js): duas montadoras no mesmo kit, início repetido, conclusão sem início ou duplicada. Vale para todos; só a conclusão sem início é liberada à Diretoria.
  const ajustarLst = modulo === "lst" ? (guardado, novo) => { const t = protegerMontagem(guardado, novo, { diretoria: eu.perfil === "ADMIN", supervisao: veValoresMontagem(eu), editor: eu.pessoaId != null ? eu.pessoaId : null }); if (t.devolvidos || t.valorMantido) { console.warn("[trava lst] gravação de " + eu.id + " corrigida em " + ((t.devolvidos || 0) + (t.valorMantido || 0)) + " kit(s): " + t.motivos.join("; ")); (saida.devolver = saida.devolver || {}).kits = novo.kits; } return novo; } : undefined;   // 07/12/2026: os kits corrigidos (montagem devolvida ou valor autorizado mantido) voltam para a tela na mesma resposta
  // Contas Automáticas 2.0 (07/12/2026, src/server/trava-ca2.js): faixa que mudou de conta ou foi ativada só grava se a conta for elegível pela mesma função do motor (ca2DestinoValido). Vale para tela, tela antiga e chamada direta.
  const pedidoDpc = modulo === "dpc" ? (b.patches || b.chaves) : null, baseCa2 = pedidoDpc && "ca2" in pedidoDpc ? await dadosCa2() : null;
  const ajustarDpc = baseCa2 ? (guardado, novo) => { const rc = protegerCa2(guardado, novo, baseCa2, Date.now()); if (rc.length) { console.warn("[trava ca2] gravação de " + eu.id + " recusada em: " + rc.join("; ")); (saida.devolver = saida.devolver || {}).ca2 = novo.ca2; } return novo; } : undefined;
  // montagens avulsas (10/12/2026, src/server/trava-avulsas.js): nenhuma some; quem não é supervisão só mexe nas dela
  const ajustarMav = modulo === "mav" ? (guardado, novo) => { const c = protegerAvulsas(guardado, novo, { supervisao: veValoresMontagem(eu), pessoaId: eu.pessoaId != null ? eu.pessoaId : null }); if (c.length) { console.warn("[trava mav] gravação de " + eu.id + " corrigida em " + c.join(", ")); c.forEach((k) => { if (novo[k]) (saida.devolver = saida.devolver || {})[k] = novo[k]; }); } return novo; } : undefined;
  // ficha repetida na agenda interna (18/12/2026, src/server/trava-revint.js): ficha nova com código DevMaster que já está na lista não entra; a tela recebe a lista que vale
  const ajustarRi = modulo === "ri" && (b.patches || b.chaves || {}).revInternas ? (guardado, novo) => { const rr = protegerFichasRepetidas(guardado, novo); if (rr.length) { console.warn("[trava ri] gravação de " + eu.id + " criava ficha repetida: " + rr.map((x) => x.id + " (já existe " + x.ficou + ")").join("; ")); (saida.devolver = saida.devolver || {}).revInternas = novo.revInternas; const av = rr.filter((x) => x.avulsa); if (av.length) saida.avisos = (saida.avisos || []).concat(av.map((x) => (x.nome || "Esta revendedora") + " já está na lista de revendedoras internas. A ficha nova não foi criada; use a que já existe.")); } return novo; } : undefined;
  // Beneficiários Pix (20/12/2026, src/server/trava-beneficiarios.js): cp.benef só muda pela equipe do Financeiro e pela Diretoria; nada some e o histórico é escrito aqui, com a conta autenticada
  const ajustarCp = pedidoCp && "benef" in pedidoCp ? (guardado, novo) => { const nb = protegerBeneficiarios(guardado, novo, { por: nomeDeQuemGrava(eu), agora: Date.now(), direcao: eu.perfil === "ADMIN" }); if (nb.length) console.warn("[beneficiários pix] gravação de " + eu.id + " corrigida em: " + nb.join("; ")); (saida.devolver = saida.devolver || {}).benef = novo.benef; return novo; } : undefined;
  const ajustar2 = ajustar || ajustarCe || ajustarLst || ajustarDpc || ajustarMav || ajustarRi || ajustarCp;
  // Trava dos acertos repetidos (05/12/2026, src/server/trava-acertos.js): o mesmo atendimento interno não ganha um segundo registro de acerto. Não apaga nem muda o que já está guardado.
  // ATÔMICA (05/12/2026): a conferência roda DENTRO da transação da gravação, com o módulo travado (`antes` de gravarModulo). Duas gravações no mesmo instante passam uma de cada vez.
  let acertosRepetidos = [], manuaisFora = [];
  const chegouAci = b.patches || b.chaves, modoAci = b.patches ? "patch" : "chaves";
  const manuaisConferidos = modulo === "aci" ? await conferirAntesDeGravar(chegouAci, modoAci, comImportados(consulta), eu, conferirNaDevmaster) : {};   // 29/12/2026: lê a DevMaster antes da transação; só para lançamento manual
  const antesAci = modulo === "aci" ? async (consultaTravada) => {
    acertosRepetidos = await protegerAcertosRepetidos(chegouAci, modoAci, consultaTravada);
    manuaisFora = await protegerManual(chegouAci, modoAci, comImportados(consultaTravada), eu, manuaisConferidos);   // 28/12/2026: acerto lançado à mão (src/server/trava-manual.js): quem pode, autor e condicional repetida
    // crédito de pagamento a mais (src/server/trava-creditos.js): o mesmo crédito não é usado por dois acertos, nem com duas telas ao mesmo tempo
    const cred = await protegerCreditoAci(chegouAci, modoAci, consultaTravada);
    if (cred.length) console.warn("[trava crédito] gravação de " + eu.id + ": " + cred.map((x) => x.chave + " (" + x.motivo + (x.recusado ? ", R$ " + x.recusado.toFixed(2) : "") + ")").join("; "));
  } : undefined;
  // regras na chegada (abaixo): só pedido do atendimento interno que NÃO existia antes desta gravação (reabrir ou editar na tela nunca dispara a regra)
  let novosPI = [];
  if (modulo === "pag") {
    const chegouPag = b.patches || b.chaves || {}, ks = Object.keys(chegouPag).filter((k) => k.startsWith("dp_PI") && chegouPag[k]);
    if (ks.length) { const ja = await consulta("select e.key from sorelly.estado_modulo m, jsonb_each(m.conteudo) e where m.modulo = 'pag' and e.key = any($1::text[])", [ks]); const tem = new Set(ja.rows.map((x) => x.key)), ov = overlayDe("pag"); novosPI = ks.filter((k) => !tem.has(k) && !(k in ov)); }
  }
  const confirma = modulo === "pag" && !ehMarcus(eu) && podeConfirmarPagamento(eu);   // 29/12/2026: a equipe autorizada confirma com a vez do acerto (trava-confirmar-equipe.js); os outros seguem só lendo a confirmação
  const saida = modulo === "pag" && !ehMarcus(eu) ? Object.assign({ naoMarcus: true }, confirma ? { confirmador: { id: eu.id, nome: nomeDoConfirmador(eu), pessoaId: eu.pessoaId == null ? null : eu.pessoaId, uid: eu.id } } : { soMarcusConfirma: true }) : {};   // 3110: só o Marcus confirma (trava-confirmar-marcus.js)   // 08/12/2026: etapa manual do Direcionar só na conta do Marcus (src/server/trava-etapa-isencao.js)
 //   // 30/11/2026: chaves em que o servidor trocou arquivo (data URL) por link /api/arquivo/... voltam para a tela em `devolver`
  if (modulo === "pf" || modulo === "ff") saida.tela = metaDaTela(b.meta);   // 23/12/2026: gravação de tela nas listas financeiras (src/server/listas-seguras.js)
  let versao = b.patches ? await gravarModulo(modulo, b.patches, "patch", eu.id, ajustar2, saida, antesAci) : await gravarModulo(modulo, b.chaves, "chaves", eu.id, ajustar2, saida, antesAci);
  // PRODUÇÃO CASA (29/12/2026, src/server/producao-reconhecer.js): DEPOIS de gravar o pr, o servidor reconhece a obrigação em Negociações com a mesma conta da tela. Não espera (a resposta do pr não atrasa) e
  // nunca derruba nem desfaz a gravação do pr: a falha fica no log do servidor e a próxima gravação refaz a conta. Sem PRODUCAO_CASA_AUTO_SERVIDOR=1 só observa (não grava o pf).
  if (modulo === "pr" && !saida.semGravar) reconhecerProducaoCasaNoServidor({ por: "Produção Casa (automático)" }).then((r) => { if (r && (r.mudou || r.observacao || !r.ok)) console.warn("[produção casa] depois da gravação de " + eu.id + ": " + JSON.stringify({ ok: r.ok, mudou: r.mudou, aplicadas: r.aplicadas, gravaria: r.gravaria, tentativas: r.tentativas, versao: r.versao, erro: r.erro })); }).catch(() => {});
  if (modulo === "aci" && importacaoLigada()) { const im = {}; Object.keys(chegouAci || {}).forEach((k) => { const a = itemImportado(k), v = chegouAci[k]; if (a && v && typeof v === "object") im[k] = modoAci === "patch" ? aplicarPatch(a, v) : v; }); if (Object.keys(im).length) gravarImportados(im); }   // 3110: correção de um lançamento da planilha fica no arquivo local
  if (acertosRepetidos.length) console.warn("[trava aci] gravação de " + eu.id + " repetia o acerto de " + acertosRepetidos.length + " atendimento(s): " + acertosRepetidos.map((x) => (x.internoId || x.chave) + ": " + x.ja).join("; "));
  // AVISOS DAS COMPRAS NO SORELLYCHAT (18/11/2026, src/server/compras-chat.js): DEPOIS de gravar, entrega os avisos novos dos pedidos. Nunca duplica (id fixo) e
  // nunca desfaz a gravação: se o chat falhar, o pedido continua salvo e o aviso fica pendente (o pedido mostra "Tentar de novo").
  if (modulo === "ce" && ((b.patches && b.patches.pedidos) || (b.chaves && b.chaves.pedidos))) {
    try { await entregarAvisos(null); } catch (e) { console.warn("[compras-chat] " + (e && e.message)); }
  }
  // LINK DE PAGAMENTO → APP DA REVENDEDORA (21/12/2026, Leonardo: "tem que passar pelo admin, não queremos mais acessar a Kommo", src/server/links-app.js):
  // solicitação que veio do app (appId) e foi mexida aqui manda na hora o link, o pagamento ou o cancelamento ao pedido do app. Falha aqui NUNCA desfaz a gravação: o agendador de 10 minutos tenta de novo.
  const solsLp = modulo === "lp" ? (b.patches || b.chaves || {}).solicitacoes : null;
  if (solsLp) {
    const itensLp = solsLp.$a ? solsLp.$a.u : Array.isArray(solsLp) ? solsLp : [];
    const appIds = [...new Set((itensLp || []).map((x) => x && x.appId && String(x.appId)).filter(Boolean))];
    if (appIds.length || !solsLp.$a) {
      try { const { enviarLinksApp } = await import("@/server/links-app"); await enviarLinksApp({ so: solsLp.$a ? appIds : null }); }
      catch (e) { console.warn("[links-app envio] " + ((e && e.message) || e)); }
    }
  }
  // REGRAS NA CHEGADA, 1ª ETAPA (07/12/2026, src/server/robo-noturno.js): pedido NOVO do atendimento interno (chave dp_PI<atendimento>) gravado aqui recebe na hora a conta do CNPJ do link ou da maquininha
  // e a isenção do brinde até R$ 10,00, se ainda estiver na fila. O que a regra decidir volta em `devolver`. Qualquer falha aqui NUNCA desfaz a gravação: o pedido só continua na fila.
  if (modulo === "pag" && novosPI.length && saida.devolver) novosPI = novosPI.filter((k) => saida.devolver[k] !== null);   // 07/12/2026: pedido recusado na gravação não existe; as regras de chegada não rodam para ele (antes liam 4 módulos à toa)
  if (modulo === "pag" && novosPI.length) {
    const internosFila = [...new Set(novosPI.map((k) => k.slice(5).replace(/~\d+$/, "")).filter(Boolean))];
    if (internosFila.length) {
      try {
        const { regrasNaChegada } = await import("@/server/robo-noturno");
        const rc = await regrasNaChegada({ internos: internosFila, ids: novosPI.map((k) => k.slice(3)) });
        if (rc && rc.versao) { versao = rc.versao; saida.devolver = Object.assign({}, saida.devolver, rc.chaves); }
      } catch (e) { console.warn("[regras na chegada] não rodou para " + internosFila.join(", ") + ": " + ((e && e.message) || e)); }
    }
  }
  // 29/12/2026: lançamento manual aceito volta com a hora e o autor do servidor (a tela troca a cópia dela; sem isso a próxima correção seria recusada como cópia velha)
  Object.entries(manuaisFora.aceitos || {}).forEach(([k, v]) => { saida.devolver = Object.assign({}, saida.devolver); if (!saida.devolver[k]) saida.devolver[k] = modoAci === "patch" ? v.$set : v; });
  if (manuaisFora.length) { saida.devolver = Object.assign({}, saida.devolver); manuaisFora.forEach((x) => { saida.devolver[x.chave] = x.valorBanco; }); saida.avisos = (saida.avisos || []).concat(manuaisFora.map((x) => x.motivo)); }   // 28/12/2026: acerto manual recusado volta para a tela com o aviso
  if (saida.recusada) return json({ ok: false, recusada: true, semGravar: true, versao, devolver: saida.devolver || {}, recusas: saida.recusas, avisos: saida.avisos });   // 23/12/2026: gravação recusada nunca responde "ok"
  const avisos = { ...(saida.avisos && saida.avisos.length ? { avisos: saida.avisos } : {}), ...(saida.recusas && saida.recusas.length ? { recusas: saida.recusas } : {}), ...(saida.renumerados ? { renumerados: saida.renumerados } : {}), ...(saida.semGravar ? { semGravar: true } : {}), ...(ativo3110() && !saida.semGravar ? { simulado: true } : {}) };   // 07/12/2026: recusa do servidor chega à tela como aviso (lib/sync-modulos.js mostra r.avisos)   // 29/12/2026: na simulação (3110) a gravação é desfeita no banco; a tela é avisada para não guardar a versão devolvida (lib/sync-modulos.js)
  if (acertosRepetidos.length) return json({ ok: true, versao, ...(saida.devolver ? { devolver: saida.devolver } : {}), ...avisos, ignoradas: acertosRepetidos.map((x) => x.chave) });
  return json(saida.devolver ? { ok: true, versao, devolver: saida.devolver, ...(saida.retirados ? { retirados: saida.retirados } : {}), ...avisos } : { ok: true, versao, ...avisos });
});

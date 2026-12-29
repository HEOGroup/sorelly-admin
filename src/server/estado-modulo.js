// Estado dos módulos (sorelly.estado_modulo): gravação SEGURA, registro de toda gravação e cópia diária (11/11/2026).
//
// Por quê: em 11/11/2026 sumiram os PIX de novembro do Financeiro familiar (ff.pix) e os materiais do Estoque de material (ce.materiais).
// A tela mandava a lista inteira e uma tela desatualizada gravava a cópia velha por cima. Agora:
//   1. gravarDiferenca: a tela manda só o que mudou ({patches}, ver lib/estado-patch.js) e o servidor aplica no que está guardado, dentro de uma
//      transação com o módulo travado (duas gravações juntas não se perdem).
//   2. gravarChaves: tela antiga (manda a chave inteira, {chaves}) junta SEM APAGAR itens que ela não traz. Vale até todas as telas serem atualizadas.
//   3. sorelly.estado_modulo_log: TODA gravação fica registrada (quem, quando, o que mudou), por 45 dias. Dá para refazer qualquer módulo.
//   4. sorelly.estado_modulo_copia: cópia de todos os módulos uma vez por dia (chamada pela rotina diária), por 30 dias.
import { consulta, pool } from "./db.js";
import { ativo as decisoesAtivo, baseDaGravacao, overlayDe, registrar as registrarDecisao, reconciliar } from "./decisoes-3110.js";
import { cadastroAtivo, cadastroNaGravacao, registrarCadastro } from "./cadastro-3110.js";
import { aplicar, juntarSemApagar, seqNuncaVolta, retiradoNaoVolta, valorEditadoNaoVolta, conferidoNaoVolta, cartaoNaoSome } from "../apps/montagem/lib/estado-patch.js";
import { protegerCorrecoes } from "@/apps/montagem/domain/correcao-valor";
import { protegerEdicaoAcerto, protegerTrocaConta } from "@/apps/montagem/domain/edicao-acerto";
import { protegerComprovantes, protegerComprovanteRecebido } from "@/apps/montagem/domain/comprovantes-direcao";   // 07/12/2026: comprovante tratado pela direção só muda pela rota do Marcus   // 05/12/2026: valor corrigido e histórico só mudam pela rota do servidor
import { MODULOS_ARQUIVO_FORA, extrairArquivos, gravarArquivos } from "./arquivos-modulo.js";
import { protegerDirecionamentoAuto } from "./trava-direcionamento.js";
import { travarPixInelegivel } from "./trava-elegibilidade-pix.js";
import { travarSaldoFornecedor, textoAviso } from "./trava-saldo-fornecedor.js";   // 20/12/2026: Pix novo de fornecedor/prestador não passa do disponível
import { travarCobrancaFunc, travarPedidoInterno } from "./numero-acerto.js";
import { carimbarBrindeAParte, manterMarcaGuardada, internosComBrindeMudado, marcarBrindeNoAcerto } from "./brinde-a-parte.js";   // 07/12/2026: diferença do brinde do atendimento interno paga ou isenta à parte não vira dívida falsa
import { protegerIdentidadeAcerto, tirarPartesRepetidas, protegerAbatimentoUnico, protegerConfirmados, tirarSemVinculo, ORIGEM_FF } from "./identidade-acerto.js";   // 06/12/2026: um acerto, uma identidade (o kit); parte e abatimento nunca em dobro; confirmado não volta sozinho; pagamento sem vínculo não entra
import { travarEtapaEIsencao } from "./trava-etapa-isencao.js";
import { travarConfirmacaoSoMarcus } from "./trava-confirmar-marcus.js";
import { travarConfirmacaoEquipe } from "./trava-confirmar-equipe.js";
import { arqsNovosDe, agendarLeituraImediata } from "./robo-comprovantes-gancho.js";   // 20/12/2026: comprovante anexado ou trocado é lido na hora (em segundo plano)
import { travarConfirmacaoSemComprovante } from "./trava-confirmar-sem-comprovante.js";   // 20/12/2026: Pix, cartão e link só confirmam com comprovante   // 08/12/2026: Conferência → Confirmados só na conta do Marcus   // 08/12/2026: etapa manual só do Marcus; isenção só na diferença do brinde
import { travarConfirmacaoAnexoInexistente } from "./trava-confirmar-anexo.js";   // 20/12/2026: confirmar exige que o arquivo do comprovante exista
import { comprovantePorValor } from "./comprovante-por-valor.js";   // 22/12/2026: cada comprovante no Pix do seu valor
import { devolverLfDosRecusados } from "./devolver-lf-recusado.js";   // 20/12/2026: pedido recusado pelas travas = a linha do lançamento volta sem a conta recusada

import { cartoesDeFora, chavesParaConferir, temListaProtegida, juntarListas, acertarDerivados, avisoDosRecusados, recusasDaTela, registrarAuditoria, AVISO_ANTIGA } from "./listas-seguras.js";   // 23/12/2026: lista financeira nunca é trocada inteira por uma tela
let pronta = null;
export function garantirTabelas() {
  if (!pronta) pronta = (async () => {
    await consulta(`CREATE TABLE IF NOT EXISTS sorelly.estado_modulo_log (
      id bigserial PRIMARY KEY,
      modulo text NOT NULL,
      versao integer,
      tipo text NOT NULL,
      dados jsonb NOT NULL,
      por text,
      em timestamptz NOT NULL DEFAULT now())`);
    await consulta("CREATE INDEX IF NOT EXISTS estado_modulo_log_modulo_em ON sorelly.estado_modulo_log (modulo, em)");
    await consulta(`CREATE TABLE IF NOT EXISTS sorelly.estado_modulo_copia (
      dia date NOT NULL,
      modulo text NOT NULL,
      versao integer,
      conteudo jsonb NOT NULL,
      PRIMARY KEY (dia, modulo))`);
  })().catch((e) => { pronta = null; throw e; });
  return pronta;
}

// junta o que chegou no conteúdo guardado, chave de 1º nível por chave
function juntar(conteudo, chegou, modo) {
  const novo = Object.assign({}, conteudo);
  Object.keys(chegou).forEach((k) => {
    const v = modo === "patch" ? aplicar(novo[k], chegou[k]) : juntarSemApagar(novo[k], chegou[k]);
    novo[k] = k === "seq" ? seqNuncaVolta(novo[k], v) : v;
  });
  return novo;
}

// mesmo conteúdo, qualquer ordem de campos (o jsonb do banco devolve os campos em outra ordem)
function canonico(v) {
  if (Array.isArray(v)) return v.map(canonico);
  if (v && typeof v === "object") { const o = {}; Object.keys(v).sort().forEach((k) => { if (v[k] !== undefined) o[k] = canonico(v[k]); }); return o; }
  return v;
}
const mesmoValor = (a, b) => JSON.stringify(canonico(a === undefined ? null : a)) === JSON.stringify(canonico(b === undefined ? null : b));

// ARQUIVO NÃO VAI PARA O HISTÓRICO (30/11/2026): comprovantes, assinaturas e PDFs em data URL fazem parte do módulo, mas no histórico só fica a marca.
// Antes cada gravação de um acerto repetia os PDFs no histórico: 11 GB por dia na tabela estado_modulo_log.
function semArquivos(v) {
  if (typeof v === "string") return v.length > 2048 && v.startsWith("data:") ? "[arquivo " + v.slice(5, Math.max(5, v.indexOf(";"))) + " · " + v.length + " caracteres]" : v;
  if (Array.isArray(v)) return v.map(semArquivos);
  if (v && typeof v === "object") { const o = {}; Object.keys(v).forEach((k) => { o[k] = semArquivos(v[k]); }); return o; }
  return v;
}

// grava dentro de uma transação, com a linha do módulo travada. modo = "patch" (tela nova) | "chaves" (tela antiga). Devolve a versão nova.
// DESEMPENHO (30/11/2026):
//   - lê e grava SÓ as chaves que chegaram (antes lia e regravava o módulo inteiro: o aci tem 21 MB). Com `ajustar` (travas de pr e ce) lê o módulo inteiro, porque a trava precisa dele.
//   - chave que chegou igual ao que está guardado não conta: nada mudou = nada gravado, versão igual e nenhuma linha no histórico.
//   - módulos de ARQUIVO_FORA (src/server/arquivos-modulo.js): data URL de imagem/PDF vira link /api/arquivo/... e o arquivo vai para anexo_modulo.
//     As chaves trocadas voltam em `saida.devolver` (a rota manda para a tela, que passa a usar o link).
// `antes` (05/12/2026, trava atômica dos acertos repetidos): função chamada DENTRO da transação, com a linha do módulo já travada, antes de ler e juntar.
//   Recebe a consulta da própria transação e pode tirar chaves de `chegou`. Duas gravações juntas passam uma de cada vez: a segunda só confere depois que a primeira gravou.
export async function gravarModulo(modulo, chegou, modo, por, ajustar, saida, antes) {
  await garantirTabelas();
  const c = await pool().connect(), s2 = saida || (modulo === "pag" ? {} : saida);
  let versao;
  try {
    versao = await gravarComCliente(c, modulo, chegou, modo, por, ajustar, s2, antes);
    // limpeza de vez em quando, por módulo (usa o índice (modulo, em); a limpeza da tabela inteira por data varria 36 GB)
    if (Math.random() < 0.005) consulta("delete from sorelly.estado_modulo_log where modulo = any($1::text[]) and em < now() - interval '45 days'", [[modulo, modulo + ":auditoria"]]).catch(() => {});
  } finally {
    c.release();
  }
  // 07/12/2026 (auditoria financeira): a linha do brinde de um atendimento interno mudou de estado (comprovante, conferência, isenção, estorno): o acerto dele é remarcado.
  // Roda DEPOIS de gravar e com a conexão já devolvida (nunca segura duas conexões). Falha aqui não desfaz o pagamento gravado: scripts/conferir-brinde-a-parte.mjs acerta depois.
  if (modulo === "pag" && s2 && s2.arqsNovos && s2.arqsNovos.length) await agendarLeituraImediata(s2.arqsNovos, por).catch(() => {});
  if (modulo === "pag" && s2 && s2.brindeMudou && s2.brindeMudou.length) {
    try { await marcarBrindeNoAcerto(s2.brindeMudou, consulta, gravarModulo); }
    catch (e) { console.warn("[brinde à parte] acerto não remarcado (" + s2.brindeMudou.join(", ") + "): " + ((e && e.message) || e)); }
  }
  return versao;
}
// a gravação em si, numa conexão já aberta (separada para o teste de concorrência: scripts/testar-trava-acertos-atomica.mjs entrega uma conexão simulada)
export async function gravarComCliente(c, modulo, chegou, modo, por, ajustar, saida, antes) {
  try {
    await c.query("begin");
    await c.query("insert into sorelly.estado_modulo (modulo, conteudo, versao, atualizado_por) values ($1, '{}'::jsonb, 0, $2) on conflict (modulo) do nothing", [modulo, por]);
    if (antes) {
      await c.query("select versao from sorelly.estado_modulo where modulo = $1 for update", [modulo]);   // trava a linha do módulo ANTES de conferir
      await antes((sql, params) => c.query(sql, params));
    }
    const chaves = Object.keys(chegou), confere = modo === "patch" ? chavesParaConferir(modulo, chegou) : [];   // confere: chaves lidas só para a conferência da exclusão de fornecedor (23/12/2026)
    const at = ajustar
      ? await c.query("select conteudo as parte, versao from sorelly.estado_modulo where modulo = $1 for update", [modulo])
      : await c.query("select (select coalesce(jsonb_object_agg(e.key, e.value), '{}'::jsonb) from jsonb_each(conteudo) e where e.key = any($2::text[])) as parte, versao from sorelly.estado_modulo where modulo = $1 for update", [modulo, chaves.concat(confere)]);
    const guardado = (at.rows[0] && at.rows[0].parte) || {};
    const vizinhos = {}; confere.forEach((k) => { vizinhos[k] = guardado[k]; if (!ajustar) delete guardado[k]; });
    const oficialCru = decisoesAtivo(modulo) ? { ...guardado } : null;   // 3110: o banco como está, antes das decisões locais
    if (decisoesAtivo(modulo)) { reconciliar(modulo, oficialCru); const ov = overlayDe(modulo); Object.keys(ov).forEach((k) => { if (ajustar || chaves.includes(k)) guardado[k] = baseDaGravacao(modulo, k, guardado[k], ov[k]); }); }   // 3110: a base é o que o Marcus já decidiu
    const cadCru = cadastroAtivo(modulo) ? { ...guardado } : null;   // 3110 · cadastro (11/12/2026, cadastro-3110.js): o oficial cru das coleções de cadastro; a base da gravação é o oficial com os ajustes locais
    if (cadCru) Object.assign(guardado, cadastroNaGravacao(modulo, guardado, chaves, !!ajustar));
    // LISTAS FINANCEIRAS (23/12/2026, src/server/listas-seguras.js): item a item, com a impressão do que a tela leu; tela antiga não troca, não altera e não exclui.
    const tela = saida && saida.tela, versaoAntes = at.rows[0] ? at.rows[0].versao : 0, seg = temListaProtegida(modulo, chegou) ? await juntarListas(c, modulo, guardado, chegou, modo, { tela, vizinhos }) : null;
    if (seg && seg.recusada) {
      console.warn("[lista segura] gravação de " + por + " em " + modulo + " recusada: tela desatualizada (" + chaves.filter((k) => seg.rel[k] && seg.rel[k].recusados.length).join(", ") + ")");
      saida.recusada = true; saida.recusas = recusasDaTela(seg.rel, tela); saida.avisos = (saida.avisos || []).concat([AVISO_ANTIGA + cartoesDeFora(cartaoNaoSome, guardado, chegou)]); chaves.forEach((k) => { if (guardado[k] !== undefined) (saida.devolver = saida.devolver || {})[k] = guardado[k]; });
      await registrarAuditoria(c, modulo, por, tela, seg.rel, versaoAntes, versaoAntes, "recusada");
      saida.semGravar = true; await c.query("commit"); return versaoAntes;
    }
    let novo = juntar(guardado, seg ? seg.resto : chegou, modo);
    if (seg) Object.assign(novo, seg.listas);
    if (seg || (tela && tela.nova && chegou.mqFech)) { const ac = acertarDerivados(modulo, guardado, novo, tela, vizinhos); if (saida && ac && ac.length) (saida.devolver = saida.devolver || {}).mqFech = novo.mqFech; }
    if (seg) {
      if (saida) { Object.keys(seg.rel).forEach((k) => { if (seg.rel[k].devolver) (saida.devolver = saida.devolver || {})[k] = novo[k]; }); seg.trocadas.forEach((k) => { (saida.devolver = saida.devolver || {})[k] = novo[k]; }); if (Object.keys(seg.renum).length) saida.renumerados = seg.renum; saida.recusas = recusasDaTela(seg.rel, tela); const av = avisoDosRecusados(seg.rel, tela); if (av) saida.avisos = (saida.avisos || []).concat([av]); } }
    if (modulo === "pf" && !(seg && seg.listas.mqPassadas) && !(saida && saida.correcaoServidor)) { const cs = cartaoNaoSome(guardado, novo, chegou); if (cs.corrigiu) { console.warn("[cartão não some] gravação de " + por + " corrigida na Maquininha Banho" + (cs.fora.length ? "; fora: " + cs.fora.map((x) => x.id).join(", ") : "")); if (saida) { saida.devolver = saida.devolver || {}; saida.devolver.mqPassadas = novo.mqPassadas; if (cs.fech) saida.devolver.mqFech = novo.mqFech; const mao = cs.fora.filter((x) => !x.origemPix); if (mao.length) saida.avisos = (saida.avisos || []).concat("Sua tela estava desatualizada e já foi atualizada. Confira a Maquininha Banho: " + mao.slice(0, 5).map((x) => (x.rev || "Sem nome") + " R$ " + (Number(x.valor) || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })).join(", ") + (mao.length > 5 ? " e mais " + (mao.length - 5) : "") + " não entrou por esta tela. Se faltar na lista, lance de novo."); } } }   // 23/12/2026 (Lucas): cópia atrasada não apaga cartão e dois cartões nunca dividem o mesmo número. Gravação de tela já foi conferida item a item acima (0.21.687): refazer por número desfaria a conferência
    if (modulo === "pf" && modo === "patch") { const rv = retiradoNaoVolta(guardado, novo, chegou, ["lancamentos", "pedidos", "mqPassadas"]); if (rv.length) { console.warn("[retirado não volta] gravação de " + por + " trazia de volta em Negociações: " + rv.map((x) => x.lista + " " + x.id).join(", ")); if (saida) rv.forEach((x) => { (saida.devolver = saida.devolver || {})[x.lista] = novo[x.lista]; (saida.retirados = saida.retirados || {})[x.lista] = (saida.retirados[x.lista] || []).concat([x.id]); }); } }   // 22/12/2026 (Lucas, acerto 1260)
    if (modulo === "pf") { const ve = valorEditadoNaoVolta(guardado, novo, "lancamentos"); if (ve.length) { console.warn("[valor corrigido não volta] gravação de " + por + " trazia o valor antigo em Negociações: " + ve.map((x) => x.id).join(", ")); if (saida) (saida.devolver = saida.devolver || {}).lancamentos = novo.lancamentos; } }   // 23/12/2026 (Lucas, acerto 1288)
    if (modulo === "pf" && !(saida && saida.correcaoServidor)) { const cv = conferidoNaoVolta(guardado, novo, "lancamentos"); if (cv.length) { console.warn("[conferido não volta] gravação de " + por + " trazia sem conferir em Negociações: " + cv.map((x) => x.id).join(", ")); if (saida) (saida.devolver = saida.devolver || {}).lancamentos = novo.lancamentos; } }   // 23/12/2026 (Lucas): só o botão Desfazer conferência tira a conferência
    if (modulo === "pag") { const n = protegerCorrecoes(guardado, novo, !!(saida && saida.correcaoServidor)); if (n) console.warn("[trava correção] gravação de " + por + " mexia em valor corrigido ou enviado em " + n + " item(ns); devolvido(s)"); }   // 05/12/2026: vale para tela, app da representante e qualquer chamada direta
    if (modulo === "pag") { const n = protegerEdicaoAcerto(guardado, novo, !!(saida && saida.edicaoAcerto)); if (n) console.warn("[trava edição do acerto] gravação de " + por + " desfazia a edição da direção em " + n + " lançamento(s); devolvido(s)"); }   // 08/12/2026
    if (modulo === "pag") { const n = protegerTrocaConta(guardado, novo, !!(saida && saida.trocaConta)); if (n) console.warn("[trava troca de conta] gravação de " + por + " voltava a conta trocada pelo Financeiro em " + n + " item(ns); devolvido(s)"); }   // 09/12/2026
    if (modulo === "pag") { const n = protegerComprovantes(guardado, novo, !!(saida && saida.comprovanteServidor)); if (n) console.warn("[trava comprovante] gravação de " + por + " mexia em comprovante tratado pela direção em " + n + " parte(s); devolvido(s)"); }
    if (modulo === "pag") { const n = protegerComprovanteRecebido(guardado, novo, !!(saida && saida.comprovanteServidor) || String(por || "").startsWith("rep:")); if (n) console.warn("[comprovante recebido] gravação de " + por + " apagava comprovante já enviado (representante ou atendimento interno) em " + n + " item(ns); mantido(s)"); }   // 07/12/2026 (Marcus, P0): tela com cópia antiga não apaga comprovante que acabou de chegar
    if (modulo === "pag") { const rec = await protegerIdentidadeAcerto(c, guardado, novo, chaves, { correcaoServidor: !!(saida && saida.correcaoServidor) }); if (rec.length) console.warn("[identidade do acerto] gravação de " + por + " criava acerto repetido ou de demonstração: " + rec.join("; ")); }
    if (modulo === "pag" && !(saida && saida.motorCa2)) { const dv = protegerDirecionamentoAuto(guardado, novo, chegou, modo); if (dv.length) { console.warn("[um destino só] gravação de " + por + " chegou depois do direcionamento automático em " + dv.join(", ") + ": vale o que já estava gravado"); if (saida) dv.forEach((k) => { (saida.devolver = saida.devolver || {})[k] = novo[k]; }); } }   // 07/12/2026 (Contas Automáticas 2.0)
    const devolvidasAntes = modulo === "pag" && saida && saida.devolver ? Object.keys(saida.devolver) : [];   // 20/12/2026: o que já tinha sido devolvido ANTES das duas travas abaixo (só leitura; serve ao passo "devolver lf do recusado")
    if (modulo === "pag") { { const el = await travarPixInelegivel(c, guardado, novo, chaves); if (el.length) { console.warn("[pix só em conta elegível] gravação de " + por + " recusada em: " + el.map((x) => x.k + " (" + x.motivo + ")").join("; ")); if (saida) el.forEach((x) => { (saida.devolver = saida.devolver || {})[x.k] = novo[x.k]; }); } } }   // 18/12/2026 (rodada 9): falha fechada: sem conseguir conferir, o Pix novo não passa (trava-elegibilidade-pix.js)
    if (modulo === "pag") { const sf = await travarSaldoFornecedor(c, guardado, novo, chaves, { direcao: !!saida && !saida.naoMarcus }); if (sf.length) { console.warn("[saldo do fornecedor] gravação de " + por + " recusada em: " + sf.map((x) => x.pedidos.join(",") + " (" + x.motivo + ")").join("; ")); if (saida) { sf.forEach((x) => x.pedidos.forEach((k) => { (saida.devolver = saida.devolver || {})[k] = novo[k]; })); saida.avisos = (saida.avisos || []).concat(sf.map(textoAviso)); } } }   // 20/12/2026 (Marcus): Pix novo de fornecedor/prestador não passa do disponível; a MESMA conta da tela, dentro da transação (trava-saldo-fornecedor.js)
    if (modulo === "pag" && saida && saida.devolver) { try { const dpRec = Object.keys(saida.devolver).filter((k) => k.startsWith("dp_") && !devolvidasAntes.includes(k)); const lfAj = dpRec.length ? devolverLfDosRecusados(guardado, novo, dpRec) : []; if (lfAj.length) { console.warn("[devolver lf do recusado] gravação de " + por + ": a linha do lançamento voltou sem a conta recusada em " + lfAj.join("; ")); lfAj.forEach((k) => { saida.devolver[k] = novo[k]; }); } } catch (e) { console.warn("[devolver lf do recusado] não rodou: " + ((e && e.message) || e)); } }   // 20/12/2026 (integridade): pedido recusado pelas DUAS travas acima = a linha do lançamento que veio na mesma gravação não fica com a conta recusada; tela e representante recebem o lançamento de volta (devolver-lf-recusado.js)
    if (modulo === "pag") { const te = travarEtapaEIsencao(guardado, novo, chaves, { naoMarcus: !!(saida && saida.naoMarcus) }); if (te.length) { console.warn("[trava etapa/isenção] gravação de " + por + " devolvida em: " + te.join("; ")); if (saida) te.forEach((x) => { const k = x.split(" ")[0]; (saida.devolver = saida.devolver || {})[k] = novo[k] === undefined ? null : novo[k]; }); } }   // 08/12/2026 (Marcus): etapa manual só do Marcus; isenção só na diferença do brinde
    // 06/12/2026 (Pagamentos 2.0): parte repetida na mesma linha (pag) e abatimento repetido do Direcionar em Negociações (pf) não entram.
    // A tela recebe de volta o que ficou valendo (saida.devolver). Falha nesta conferência nunca derruba a gravação.
    if (modulo === "pag" || modulo === "pf" || modulo === "ff") {   // 07/12/2026: o Pix do Direcionar na Família (ff.pix e ff.repasses) também não entra duas vezes
      try {
        // 06/12/2026 (lacunas L1, L2 e L3): pagamento novo sem vínculo não entra; cópia velha de uma tela não desfaz pedido direcionado nem parte confirmada;
        // toda confirmação nova leva o carimbo de quem gravou. Lote de correção do servidor (correcaoServidor) não passa por estas duas conferências.
        if (modulo === "pag" && !(saida && saida.correcaoServidor)) {
          const semV = tirarSemVinculo(guardado, novo, chaves);
          if (semV.length) console.warn("[pagamento sem vínculo] gravação de " + por + " criava pagamento sem acerto ou sem kit: " + semV.map((x) => x.chave + " (" + x.motivo + ")").join("; "));
          const cfFora = travarCobrancaFunc(guardado, novo, chaves); if (cfFora.length) console.warn("[pag] cobrança de funcionários fora do Direcionar:", cfFora.length);   // 07/12/2026 (Marcus)
          // 07/12/2026 (Marcus, P0): falha nesta conferência (consulta ou número do acerto) NUNCA autoriza a gravação nem pula as proteções seguintes. Antes, o erro caía no catch geral e a proteção
          // "confirmado não volta" não rodava: uma cópia velha de tela desfazia direcionamento e confirmação. Agora: o pedido NOVO do atendimento interno fica de fora e o resto segue protegido.
          let semAc = [];
          try { semAc = await travarPedidoInterno((sql, params) => c.query(sql, params), guardado, novo, chaves, { numeros: saida && saida.numeros }); }
          catch (eInt) {
            (chaves || []).forEach((k) => { if (/^dp_/.test(k) && (guardado[k] === undefined || guardado[k] === null) && novo[k] && typeof novo[k] === "object" && novo[k].internoId) { delete novo[k]; semAc.push(k + " (conferência falhou)"); } });
            console.warn("[acerto não gravado] a conferência do atendimento interno falhou em " + por + ": " + ((eInt && eInt.message) || eInt));
          }   // 07/12/2026: pedido do atendimento interno só com acerto gravado; carimba o número do acerto
          if (semAc.length) { console.warn("[acerto não gravado] gravação de " + por + " pedia pagamento sem atendimento gravado ou sem vendas: " + semAc.join("; ")); if (saida) semAc.forEach((x) => { (saida.devolver = saida.devolver || {})[x.split(" ")[0]] = null; });
            // 07/12/2026 (auditoria financeira): a recusa NUNCA é muda. A funcionária vê o aviso na hora (a tela mostra saida.avisos) e o botão de reenviar volta na Calculadora de acertos.
            if (saida) saida.avisos = (saida.avisos || []).concat(semAc.map((x) => { const k = x.split(" ")[0], nome = ((x.match(/\((.*)\)$/) || [])[1] || "").replace(/^conferência falhou$/, "");
              return /^dp_(PI)?WS/.test(k) ? "O pedido de pagamento" + (nome ? " de " + nome : "") + " NÃO foi para o Financeiro: pedido pelo chat não tem acerto gravado. Abra o atendimento na Calculadora de acertos e envie por lá."
                : "O pedido de pagamento" + (nome ? " de " + nome : "") + " NÃO foi para o Financeiro: o atendimento ainda não estava gravado no sistema. Espere alguns segundos e clique em Reenviar ao financeiro."; })); }
          // 08/12/2026 (Marcus): Conferência → Confirmados só na conta do Marcus (src/server/trava-confirmar-marcus.js); a tela recebe de volta o que ficou valendo
          if (saida && saida.soMarcusConfirma) { const sm = travarConfirmacaoSoMarcus(guardado, novo, chaves); if (sm.length) { console.warn("[só Marcus confirma] gravação de " + por + " confirmava pagamento: " + sm.map((x) => x.chave).join("; ") + "; devolvido"); sm.forEach((x) => { (saida.devolver = saida.devolver || {})[x.chave] = novo[x.chave]; }); } }
          // 29/12/2026 (Marcus): a equipe autorizada confirma, mas só o acerto que assumiu; o servidor carimba quem, quando e a origem (src/server/trava-confirmar-equipe.js)
          if (saida && saida.confirmador) { const te = await travarConfirmacaoEquipe((sql, params) => c.query(sql, params), guardado, novo, chaves, saida.confirmador);
            if (te.recusadas.length) { console.warn("[confirmar pela equipe] gravação de " + por + " recusada em: " + te.recusadas.map((x) => x.chave + " (" + x.motivo + ")").join("; ")); te.recusadas.forEach((x) => { (saida.devolver = saida.devolver || {})[x.chave] = novo[x.chave]; }); saida.avisos = (saida.avisos || []).concat([...new Set(te.recusadas.map((x) => x.motivo))]); }
            if (te.carimbadas.length) { te.carimbadas.forEach((x) => { (saida.devolver = saida.devolver || {})[x.chave] = novo[x.chave]; }); } }
          const conf = protegerConfirmados(guardado, novo, chaves, { por }), velhas = conf.filter((x) => x.velha);
          if (velhas.length) console.warn("[confirmado não volta] gravação de " + por + " vinha de cópia velha: " + velhas.map((x) => x.chave + " (" + x.motivo + ")").join("; "));
          if (saida) conf.forEach((x) => { (saida.devolver = saida.devolver || {})[x.chave] = novo[x.chave]; });
        }
        if (modulo === "pag") { const sc = travarConfirmacaoSemComprovante(guardado, novo, chaves); if (sc.length) { console.warn("[confirmar exige comprovante] gravação de " + por + " confirmava Pix, cartão ou link sem comprovante: " + sc.map((x) => x.chave).join("; ") + "; devolvido"); if (saida) sc.forEach((x) => { (saida.devolver = saida.devolver || {})[x.chave] = novo[x.chave]; }); } }   // 20/12/2026 (Marcus, caso Bruna): vale para tela, robô, script e lote
        if (modulo === "pag") { const sa = await travarConfirmacaoAnexoInexistente((t, p) => c.query(t, p), guardado, novo, chaves); if (sa.length) { console.warn("[confirmar exige o arquivo] gravação de " + por + " confirmava pagamento com arquivo que não existe: " + sa.map((x) => x.chave).join("; ") + "; devolvido"); if (saida) sa.forEach((x) => { (saida.devolver = saida.devolver || {})[x.chave] = novo[x.chave]; }); } }   // 20/12/2026 (rodada do Direcionar, defeito C): o arquivo apontado tem de existir; se a consulta falhar, a confirmação passa e o registro avisa (trava-confirmar-anexo.js)
        const rep = modulo === "pag" ? tirarPartesRepetidas(guardado, novo, chaves) : modulo === "ff" ? protegerAbatimentoUnico(guardado, novo, ORIGEM_FF) : protegerAbatimentoUnico(guardado, novo);
        if (rep.length) {
          console.warn("[pagamento único] gravação de " + por + " repetia " + (modulo === "pag" ? "parte de pagamento" : modulo === "ff" ? "Pix do Direcionar na Família" : "abatimento do Direcionar") + ": " + rep.map((x) => x.chave + (x.origem ? " " + x.origem : "")).join("; "));
          if (saida) rep.forEach((x) => { (saida.devolver = saida.devolver || {})[x.chave] = novo[x.chave]; });
        }
      } catch (e) { console.warn("[pagamento único] conferência não rodou: " + ((e && e.message) || e)); }
    }
    if (ajustar) novo = ajustar(guardado, novo);
    if (modulo === "pag") { const cv = await comprovantePorValor((t, p) => c.query(t, p), guardado, novo, chaves); if (cv.length && saida) cv.forEach((k) => { (saida.devolver = saida.devolver || {})[k] = novo[k]; }); }   // 22/12/2026 (Lucas, acerto 1294): pagamento dividido: cada comprovante no Pix do seu valor
    // 07/12/2026 (auditoria financeira, src/server/brinde-a-parte.js): a marca do brinde pago ou isento à parte no acerto interno é do SERVIDOR e vem do lançamento gravado em pag.
    // Dentro de um ponto de retorno: se a leitura falhar, a transação continua valendo e a marca fica como estava guardada.
    if (modulo === "aci" && chaves.some((k) => /^a_/.test(k))) {
      let ponto = false;
      const lerSalvo = async (sql, params) => { if (!ponto) { await c.query("savepoint brinde_a_parte"); ponto = true; } return c.query(sql, params); };   // o ponto de retorno só existe quando há leitura a fazer
      try {
        const mk = await carimbarBrindeAParte(lerSalvo, guardado, novo, chaves, !!(saida && saida.soMarcaBrinde), chegou);
        if (ponto) { await c.query("release savepoint brinde_a_parte"); ponto = false; }
        if (saida && !saida.soMarcaBrinde) mk.forEach((k) => { (saida.devolver = saida.devolver || {})[k] = novo[k]; });
      } catch (e) {
        if (ponto) await c.query("rollback to savepoint brinde_a_parte").catch(() => {});
        manterMarcaGuardada(guardado, novo, chaves);
        console.warn("[brinde à parte] conferência não rodou em " + por + ": " + ((e && e.message) || e));
      }
    }
    const achados = new Map();
    if (MODULOS_ARQUIVO_FORA.includes(modulo)) chaves.forEach((k) => {
      const antes = novo[k], depois = extrairArquivos(antes, achados);
      if (depois !== antes) { novo[k] = depois; if (saida) (saida.devolver = saida.devolver || {})[k] = depois; }
    });
    await gravarArquivos(c, modulo, achados, por);
    const mudou = {};
    Object.keys(novo).forEach((k) => { if (novo[k] !== undefined && (!(k in guardado) || !mesmoValor(guardado[k], novo[k]))) mudou[k] = novo[k]; });
    const resultado = seg && Object.keys(seg.rel).some((k) => seg.rel[k].recusados.some((x) => !x.auto)) ? "parcial" : "gravada";
    if (!Object.keys(mudou).length) { if (resultado === "parcial") await registrarAuditoria(c, modulo, por, tela, seg.rel, versaoAntes, versaoAntes, "recusada"); if (saida) saida.semGravar = true; await c.query("commit"); return at.rows[0] ? at.rows[0].versao : 0; }
    if (modulo === "pag" && saida) { try { saida.arqsNovos = arqsNovosDe(guardado, mudou); } catch (x) { /* o gancho nunca derruba a gravação */ } }
    if (modulo === "pag" && saida) { try { const bm = internosComBrindeMudado(guardado, mudou); if (bm.length) saida.brindeMudou = (saida.brindeMudou || []).concat(bm); } catch (e) { console.warn("[brinde à parte] " + ((e && e.message) || e)); } }
    if (decisoesAtivo(modulo)) registrarDecisao(modulo, mudou, guardado, por, seg && seg.rel.lancamentos && chegou.lancamentos.$a ? { ...chegou, lancamentos: { $a: { ...chegou.lancamentos.$a, u: chegou.lancamentos.$a.u.concat(seg.rel.lancamentos.novos.map((id) => ({ id }))) } } } : chegou, oficialCru);   // 3110: guarda a decisão no registro local (o banco volta atrás)
    if (cadCru) { try { registrarCadastro(modulo, mudou, cadCru, por); } catch (e) { console.warn("[cadastro 3110] ajuste não guardado: " + ((e && e.message) || e)); } }   // 3110: ajuste de cadastro fica no arquivo local e volta nas leituras
    const r = await c.query("update sorelly.estado_modulo set conteudo = conteudo || $2::jsonb, versao = versao + 1, atualizado_por = $3, atualizado_em = now() where modulo = $1 returning versao", [modulo, JSON.stringify(mudou), por]);
    const versao = r.rows[0].versao;
    const registro = {}; Object.keys(mudou).forEach((k) => { registro[k] = semArquivos(k in chegou ? chegou[k] : mudou[k]); });
    await c.query("insert into sorelly.estado_modulo_log (modulo, versao, tipo, dados, por) values ($1, $2, $3, $4::jsonb, $5)", [modulo, versao, modo, JSON.stringify(registro), por]);
    if (seg) await registrarAuditoria(c, modulo, por, tela, seg.rel, versaoAntes, versao, resultado);
    await c.query("commit");
    return versao;
  } catch (e) {
    await c.query("rollback").catch(() => {});
    throw e;
  }
}

// LEITURA POR DIFERENÇA (30/11/2026): a tela que já tem a versão `desde` recebe só as chaves que mudaram depois dela (antes recebia o módulo inteiro, até 21 MB).
// As chaves mudadas saem do histórico (estado_modulo_log). Se faltar alguma versão no histórico (robô que grava direto, limpeza, salto grande),
// devolve null e quem chamou manda o módulo inteiro, como antes. `versao` é a versão atual do módulo, lida antes.
export async function diferencaModulo(modulo, desde, versao) {
  if (!(desde > 0) || !(versao > desde) || versao - desde > 500) return null;
  const h = await consulta(
    `select count(distinct l.versao)::int as n, coalesce(array_agg(distinct k) filter (where k is not null), '{}') as chaves
       from sorelly.estado_modulo_log l
       left join lateral jsonb_object_keys(case when jsonb_typeof(l.dados) = 'object' then l.dados else '{}'::jsonb end) k on true
      where l.modulo = $1 and l.versao > $2 and l.versao <= $3`, [modulo, desde, versao]);
  const x = h.rows[0];
  if (!x || x.n !== versao - desde) return null;
  if (!x.chaves.length) return { versao, conteudo: {}, parcial: true };
  const r = await consulta("select (select coalesce(jsonb_object_agg(e.key, e.value), '{}'::jsonb) from jsonb_each(conteudo) e where e.key = any($2::text[])) as parte from sorelly.estado_modulo where modulo = $1", [modulo, x.chaves]);
  if (!r.rows[0]) return null;
  // devolve a versão das chaves calculadas (não a do momento da leitura): se alguém gravou no meio, a próxima leitura traz o resto
  return { versao, conteudo: r.rows[0].parte || {}, parcial: true };
}

// cópia diária dos módulos (idempotente: uma por dia). Chamada pela rotina diária (automatico-dia.js).
// 30/11/2026: copia só o módulo que mudou desde a última cópia e nunca as cópias de segurança guardadas como módulo (*_bkp*, *_antes*): antes eram ~50 MB por dia, 30 dias.
export async function copiaDiaria(dia) {
  await garantirTabelas();
  const r = await consulta(
    `insert into sorelly.estado_modulo_copia (dia, modulo, versao, conteudo)
     select $1::date, m.modulo, m.versao, m.conteudo from sorelly.estado_modulo m
      where m.modulo not like '%\\_bkp%' and m.modulo not like '%\\_antes%'
        and m.versao is distinct from (select c.versao from sorelly.estado_modulo_copia c where c.modulo = m.modulo order by c.dia desc limit 1)
     on conflict do nothing`, [dia]);
  await consulta("delete from sorelly.estado_modulo_copia where dia < $1::date - 30", [dia]);
  return { modulos: r.rowCount ?? r.affectedRows ?? 0 };
}

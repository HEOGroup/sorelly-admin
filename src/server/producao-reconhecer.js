// Sorelly Admin — src/server/producao-reconhecer.js (29/12/2026)
// PRODUÇÃO CASA NO SERVIDOR: a entrega gravada no módulo da Produção (pr) vira obrigação em Negociações (pf) SEM depender de tela aberta.
// Até aqui o reconhecimento só rodava no navegador de alguém da Diretoria (AutoProducao em App.js): entrega lançada pela Produção ficava sem obrigação até um diretor abrir o sistema.
// A conta é a MESMA do navegador (domain/producao-reconciliar.js, peça pura) e a gravação usa o reducer oficial (pfReduz).
//
// SEGURANÇA
//   idempotente   nada a reconhecer = nada gravado (versão igual, nenhuma linha no histórico). Repetir depois de uma queda não tem efeito colateral.
//   versão        a gravação confere, DENTRO da transação e com a linha do módulo travada, que a versão do pf ainda é a que foi lida. Mudou: relê, recalcula e tenta de novo (até 3 vezes).
//   só o que mudou só as chaves do pf que a operação alterou são enviadas (pedidos, seq e o que o reducer recalcular); o resto do módulo não é tocado.
//   falha         qualquer erro devolve {ok:false, erro}; nunca derruba quem chamou. A próxima gravação da Produção (ou a tela da Diretoria) refaz a conta.
//
// LIGAÇÃO (uma linha, em app/api/estado/[modulo]/route.js, depois de gravar com sucesso; arquivo compartilhado, por isso NÃO foi ligada por esta frente):
//   if (modulo === "pr") reconhecerProducaoCasaNoServidor({ por: "Produção Casa (automático)" }).catch(() => {});
import { pfReduz } from "@/apps/montagem/domain/pf";
import { PRODUCAO_CASA_AUTO_DESDE, aplicarReconciliacao, reconciliarProducaoCasa } from "@/apps/montagem/domain/producao-reconciliar";

// CHAVE (29/12/2026): a rota de gravação do módulo pr já chama esta peça, mas a gravação automática do pf só acontece com PRODUCAO_CASA_AUTO_SERVIDOR=1 no ambiente do servidor.
// Sem a chave, a chamada roda em MODO OBSERVAÇÃO: lê, calcula e registra no log do servidor o que gravaria, sem gravar. Motivo: a gravação real (gravarModulo do pf pelo servidor)
// ainda não foi exercitada num banco isolado; os testes usam leitura e gravação simuladas. Ligar = pôr a variável e reiniciar; desligar = tirar.
// UM AUTOR SÓ: ligar junto NEXT_PUBLIC_PRODUCAO_CASA_AUTO_SERVIDOR=1 (desliga o reconhecimento do navegador em pages/producao/ProdPagamentos.js). Os dois ligados ao mesmo tempo podem criar o mesmo pedido duas vezes
// (a lista de pedidos do pf é protegida item a item: dois itens novos com a mesma origem não se fundem).
export const producaoCasaServidorLigado = () => String(process.env.PRODUCAO_CASA_AUTO_SERVIDOR || "").trim() === "1";

const TENTATIVAS = 3;
const hojeSP = () => new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10);   // dia em Brasília
const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// leitura e gravação reais (carregadas só quando ninguém entrega as de teste: o teste roda sem banco)
async function dependenciasReais() {
  const { consulta } = await import("@/server/db");
  const { gravarModulo } = await import("@/server/estado-modulo");
  return {
    ler: async (modulo) => { const r = await consulta("select conteudo, versao from sorelly.estado_modulo where modulo = $1", [modulo]); return r.rows[0] ? { versao: Number(r.rows[0].versao), conteudo: r.rows[0].conteudo || {} } : { versao: 0, conteudo: {} }; },
    gravar: (modulo, chaves, versaoLida, por) => gravarModulo(modulo, chaves, "chaves", por, undefined, { correcaoServidor: true }, async (q) => {
      const r = await q("select versao from sorelly.estado_modulo where modulo = $1", [modulo]);
      if (Number(r.rows[0] && r.rows[0].versao) !== versaoLida) throw Object.assign(new Error("a versão de " + modulo + " mudou durante o reconhecimento"), { conflito: true });
    }),
  };
}

/**
 * reconhecerProducaoCasaNoServidor({por, hoje}, dependencias?)
 * dependencias = {ler(modulo) → {versao, conteudo}, gravar(modulo, chaves, versaoLida, por) → versão nova; lança erro com .conflito = true se a versão mudou}
 * → {ok, mudou, aplicadas, tentativas, versao?, total:{reconhecer, ajustar}, pendencias, semVinculo, erro?}
 */
export async function reconhecerProducaoCasaNoServidor(opc, dependencias) {
  const o = opc || {}, por = o.por || "Produção Casa (automático)", hoje = o.hoje || hojeSP(), desde = o.desde === undefined ? PRODUCAO_CASA_AUTO_DESDE : o.desde, soObservar = o.gravar === undefined ? !producaoCasaServidorLigado() : !o.gravar;
  let tentativas = 0;
  try {
    const dep = dependencias || (await dependenciasReais());
    for (;;) {
      tentativas++;
      const [pr, pf] = await Promise.all([dep.ler("pr"), dep.ler("pf")]);
      const rec = reconciliarProducaoCasa(pr.conteudo, pf.conteudo, { hoje, por, desde });
      const base = { ok: true, tentativas, total: rec.total, pendencias: rec.pendencias.length, semVinculo: rec.semVinculo.length, antesDoCorte: (rec.antesDoCorte || []).length, operacoes: rec.ops.length };
      if (rec.naoCarregado || !rec.ops.length) return { ...base, mudou: false, aplicadas: 0 };
      const ap = aplicarReconciliacao(pf.conteudo, rec.ops, pfReduz);
      const chaves = {}; Object.keys(ap.pf).forEach((k) => { if (!igual(ap.pf[k], pf.conteudo[k])) chaves[k] = ap.pf[k]; });
      if (!ap.aplicadas || !Object.keys(chaves).length) return { ...base, mudou: false, aplicadas: 0, semEfeito: ap.semEfeito };
      if (soObservar) { console.warn("[produção casa] modo observação (PRODUCAO_CASA_AUTO_SERVIDOR desligada): " + ap.aplicadas + " operação(ões) NÃO gravada(s), reconhecer R$ " + rec.total.reconhecer.toFixed(2) + ", ajustar R$ " + rec.total.ajustar.toFixed(2)); return { ...base, mudou: false, aplicadas: 0, observacao: true, gravaria: ap.aplicadas, chaves: Object.keys(chaves) }; }
      try {
        const versao = await dep.gravar("pf", chaves, pf.versao, por);
        return { ...base, mudou: true, aplicadas: ap.aplicadas, versao, chaves: Object.keys(chaves) };
      } catch (e) {
        if (!(e && e.conflito) || tentativas >= TENTATIVAS) throw e;   // outra gravação entrou no meio: relê e recalcula (a conta é idempotente)
      }
    }
  } catch (e) {
    console.warn("[produção casa] reconhecimento automático não rodou: " + ((e && e.message) || e));
    return { ok: false, mudou: false, aplicadas: 0, tentativas, erro: String((e && e.message) || e) };
  }
}

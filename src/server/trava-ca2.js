// TRAVA DAS CONTAS AUTOMÁTICAS 2.0 (07/12/2026, direção): a gravação do módulo dpc pelo servidor confere cada faixa que MUDOU de destino ou foi ATIVADA,
// com a mesma função do motor e da tela (ca2DestinoValido). Faixa inválida volta ao que estava guardado. Faixa que não mudou fica como está (nada muda em silêncio).
import { consulta } from "@/server/db";
import { sobrepor } from "@/server/decisoes-3110";
import { ca2DestinoValido, diaSP } from "@/apps/montagem/domain/contas-automaticas";

const igual = (a, b) => JSON.stringify(a || null) === JSON.stringify(b || null);
const ler = async (m) => { const r = await consulta("select conteudo from sorelly.estado_modulo where modulo = $1", [m]); return (r.rows[0] && r.rows[0].conteudo) || {}; };

// dados que a conferência usa, lidos ANTES da transação (só leitura)
export async function dadosCa2() {
  const [cp, sc, px, pf, pag] = await Promise.all(["cp", "sc", "px", "pf", "pag"].map(ler));
  return { cp, saldosContas: sc && sc.saldosContas, px, pf: sobrepor("pf", pf), ca2r: (pag && pag.ca2r) || {} };
}

// devolve a lista do que foi recusado; muda `novo.ca2` no lugar
export function protegerCa2(guardado, novo, base, agoraMs) {
  const nc = novo && novo.ca2, gc = (guardado && guardado.ca2) || {}, recusas = [];
  if (!nc || typeof nc !== "object" || !nc.reps || typeof nc.reps !== "object") return recusas;
  const s = Object.assign({}, base, { dp: novo }), hoje = diaSP(agoraMs || Date.now());
  Object.keys(nc.reps).forEach((rep) => {
    const nr = nc.reps[rep] || {}, gr = (gc.reps || {})[rep] || {};
    ["f1", "f2"].forEach((f) => {
      const fx = nr[f], old = gr[f];
      if (!fx || igual(fx, old)) return;
      const mudouDestino = !igual(fx.destino, old && old.destino), ativou = fx.ativa === true && !(old && old.ativa === true);
      if (!mudouDestino && !ativou) return;
      const motivo = ca2DestinoValido(s, fx.destino, hoje, f);
      if (!motivo) return;
      nc.reps[rep] = Object.assign({}, nc.reps[rep]);
      if (old) nc.reps[rep][f] = old; else delete nc.reps[rep][f];
      recusas.push(rep + ":" + f + " (" + motivo + ")");
    });
  });
  return recusas;
}

// KIT NOVO: CONDICIONAL CONFERIDA = KIT ENTREGUE (09/12/2026, Michele via Leonardo).
// Kit novo é sempre e só a condicional. Quando o agendamento confere a entrega de um kit novo no Consolidado das representantes
// (condicional assinada recebida, ou conferência terminada), o kit muda sozinho para Entregue no quadro da Michele (Kits novos),
// com a data de entrega que a representante informou no Entreguei. A Michele não precisa mais avançar à mão.
// Chamado DEPOIS da gravação das chaves da equipe (ax_) no rpf (app/api/estado/[modulo]/route.js). Nunca desfaz a gravação: erro aqui só vai para o log.
import { lerChaves } from "./estado-itens.js";
import { kitNovoConferido } from "./app-rep/sincronizar.js";
import { vivo } from "../apps/montagem/domain/app-rep.js";

// recebimento do agendamento (ax_.recebimento): condicional assinada recebida (prom.ok) ou conferência terminada (ok)
export function condicionalConferida(ax) {
  const rec = ax && typeof ax === "object" ? ax.recebimento : null;
  return !!(rec && (rec.ok === true || (rec.prom && rec.prom.ok === true)));
}
// registro do kit novo entregue pelo Entreguei (tem knId) e ainda valendo
export function ehEntregaDeKitNovo(reg) {
  return !!(vivo(reg) && !reg.cancelado && reg.tipo === "kit_novo_entrega" && reg.knId && /^\d{4}-\d{2}-\d{2}$/.test(String(reg.data || "")));
}

export async function conferenciaDeKitNovo(chaves, quem) {
  const ids = Object.keys(chaves || {}).filter((k) => k.startsWith("ax_") && condicionalConferida(chaves[k])).map((k) => k.slice(3));
  if (!ids.length) return 0;
  const regs = await lerChaves("rpf", ids.map((id) => "a_" + id));
  let n = 0;
  for (const id of ids) {
    const reg = regs["a_" + id];
    if (!ehEntregaDeKitNovo(reg)) continue;
    try { if (await kitNovoConferido(reg.knId, reg.data, quem)) n++; } catch (e) { console.error("[kn-condicional] " + id + ": " + (e && e.message)); }
  }
  return n;
}

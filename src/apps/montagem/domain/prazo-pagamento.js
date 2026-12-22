// Sorelly Admin · montagem — domain/prazo-pagamento.js
// OBSERVAÇÃO DAS CONTAS PAGAS (Lucas, 18/12/2026): pago no dia do vencimento, adiantado ou atrasado (com os dias).
// 22/12/2026 (Lucas): vencimento em sábado, domingo ou feriado vale até o PRÓXIMO DIA ÚTIL. Pago até esse dia = "No dia"; depois dele o atraso conta a partir desse dia útil.
// Adiantado conta do vencimento escrito na conta. Dia útil = o mesmo do resto do sistema (domain/feriados.js: nacionais, Paraná e Curitiba).
import { ehDiaUtil, proximoDiaUtil } from "@/apps/montagem/domain/validade-conta";

var dia = function(v){ var t = String(v || "").slice(0, 10); return /^\d{4}-\d{2}-\d{2}$/.test(t) && !isNaN(Date.parse(t+"T12:00:00Z")) ? t : ""; };
var entre = function(de, ate){ return Math.round((Date.parse(ate+"T12:00:00Z")-Date.parse(de+"T12:00:00Z"))/864e5); };
/** Último dia para pagar sem atraso: o próprio vencimento ou, se ele não é dia útil, o próximo dia útil. */
function vencimentoUtil(venc){ var v = dia(venc); return !v || ehDiaUtil(v) ? v : proximoDiaUtil(v); }
function prazoPag(venc, em){
  var v = dia(venc), p = dia(em); if(!v || !p) return "—";
  var cedo = entre(p, v), tarde = entre(vencimentoUtil(v), p), n = cedo>0 ? cedo : tarde;
  return n<=0 ? "No dia" : (cedo>0 ? "Adiantado · " : "Atrasado · ")+n+(n===1 ? " dia" : " dias");
}
export { vencimentoUtil, prazoPag };

// Trava do STATUS COMPRADOR no servidor (30/11/2026, Nickolas).
// Por quê: às 16:41 de 30/11 um computador com a página desatualizada gravou a lista de status VAZIA e apagou os 4 status cadastrados
// (os materiais continuaram com o código do status). A tela só exclui status SEM uso (stc_del); aqui vale mesmo com a página antiga.
// Regra: numa gravação do módulo "ce", status que algum material ainda usa NÃO some da lista — volta como estava guardado.
const lista = (v) => (Array.isArray(v) ? v : []);

/** Devolve em `novo.statusComprador` os status em uso que a gravação tirava. Devolve quantos foram devolvidos. */
export function protegerStatusComprador(guardado, novo) {
  if (!novo || typeof novo !== "object") return 0;
  const antes = lista(guardado && guardado.statusComprador);
  if (!antes.length) return 0;
  const depois = lista(novo.statusComprador), ficam = new Set(depois.map((x) => String(x && x.id)));
  const usados = new Set(lista(novo.materiais).map((m) => (m && m.statusCompradorId != null ? String(m.statusCompradorId) : null)).filter(Boolean));
  const voltam = antes.filter((x) => x && !ficam.has(String(x.id)) && usados.has(String(x.id)));
  if (!voltam.length) return 0;
  novo.statusComprador = depois.concat(voltam);
  return voltam.length;
}

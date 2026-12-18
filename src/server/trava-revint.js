// TRAVA DA FICHA REPETIDA NA AGENDA INTERNA (18/12/2026, suporte: Ingridy e Mayara apareciam duas vezes no mesmo horário).
// Causa: um navegador com a lista antiga (sem a ficha incluída à mão por outra pessoa, id RA...) atualiza a DevMaster e cria a ficha RD<código>
// da mesma revendedora. O REVINT_ADD_LOTE só confere a lista da própria tela; a gravação por diferença ($a.u) aceitava a ficha nova.
// Regra: ficha NOVA (id que o servidor ainda não tem) com o mesmo código DevMaster de uma ficha que já existe e continua na lista não entra.
// Se a ficha recusada trazia agendamento e a que ficou não tem, o agendamento passa para a que ficou (nada se perde).
// Trocar uma ficha por outra na mesma gravação (tirar a RA e criar a RD) continua valendo: a que sai não conta como dona do código.
// Muda `novo` no lugar e devolve a lista do que foi recusado.
const cod = (r) => String((r && r.devmaster) || "").replace(/\D/g, "").replace(/^0+/, "");
const temAgend = (r) => !!(r && r.agend && r.agend.data);

export function protegerFichasRepetidas(guardado, novo) {
  const antes = guardado && Array.isArray(guardado.revInternas) ? guardado.revInternas : null;
  const lista = novo && Array.isArray(novo.revInternas) ? novo.revInternas : null;
  if (!antes || !lista) return [];
  const existia = new Set(antes.map((r) => r && r.id));
  const dono = new Map();
  lista.forEach((r) => { if (r && existia.has(r.id)) { const c = cod(r); if (c && !dono.has(c)) dono.set(c, r.id); } });
  const recusadas = [], herda = new Map(), ficam = [];
  lista.forEach((r) => {
    if (!r || existia.has(r.id)) { ficam.push(r); return; }
    const c = cod(r), ja = c ? dono.get(c) : undefined;
    if (!c || ja === undefined) { if (c) dono.set(c, r.id); ficam.push(r); return; }
    recusadas.push({ id: r.id, ficou: ja, nome: r.nome || "", avulsa: !!r.avulsa || /^RA/.test(String(r.id)) });
    if (temAgend(r) && !herda.has(ja)) herda.set(ja, { agend: r.agend, internoId: r.internoId || null, situacao: r.situacao || "agendada" });
  });
  if (!recusadas.length) return [];
  novo.revInternas = ficam.map((r) => {
    const h = r && herda.get(r.id);
    return h && !temAgend(r) ? { ...r, agend: h.agend, internoId: h.internoId || r.internoId || null, situacao: h.situacao } : r;
  });
  return recusadas;
}

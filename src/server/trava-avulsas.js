// TRAVA DAS MONTAGENS AVULSAS (10/12/2026). Rastreabilidade: nenhuma montagem some, e quem não é supervisão só cria e altera as DELA.
// Uma chave por montagem (a_<id>). Muda `novo` no lugar e devolve as chaves corrigidas (voltam para a tela).
const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);

export function protegerAvulsas(guardado, novo, { supervisao = false, pessoaId = null } = {}) {
  const corrigidas = [];
  Object.keys(guardado || {}).forEach((k) => {
    const antes = guardado[k];
    if (!k.startsWith("a_") || !antes) return;
    const sumiu = !novo[k], deOutra = !supervisao && String(antes.montId) !== String(pessoaId) && !igual(antes, novo[k]);
    if (sumiu || deOutra) { novo[k] = antes; corrigidas.push(k); }
  });
  if (!supervisao) Object.keys(novo).forEach((k) => {
    if (k.startsWith("a_") && !(guardado || {})[k] && novo[k] && String(novo[k].montId) !== String(pessoaId)) { delete novo[k]; corrigidas.push(k); }
  });
  return corrigidas;
}

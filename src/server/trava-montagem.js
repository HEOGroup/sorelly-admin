// Trava da MONTAGEM no servidor (04/12/2026, Marcus: "proteção no servidor contra duas pessoas assumirem o mesmo kit").
// Por quê: o início e a conclusão da montagem (INICIAR_M e CONCLUIR_M, state/reducer.js) só eram conferidos no navegador. Duas telas abertas ao mesmo tempo,
// uma tela com cópia velha ou um clique repetido podiam gravar por cima: duas montadoras no mesmo kit, início trocado, conclusão duplicada.
// Roda dentro da gravação do módulo "lst" (src/server/estado-modulo.js, gravação com a linha travada: duas gravações juntas esperam uma pela outra),
// então quem grava depois já enxerga o que a primeira gravou.
// Regras (kit = item de `kits`, comparado com o que já está guardado):
//   1. INÍCIO: kit que já está "montando" com outra montadora não troca de dona. Mesma montadora repetindo o início mantém o horário do primeiro (iniM).
//   2. UM KIT POR MONTADORA: quem já tem um kit "montando" guardado não começa outro.
//   3. CONCLUSÃO: só vale de um kit guardado como "montando" e com início (iniM). Concluir de novo (fim diferente do guardado) devolve a conclusão guardada.
//      Exceção: a Diretoria (perfil ADMIN) pode corrigir kit sem passar pelo início. A aprovação da supervisão (supervisao -> montado) mantém o fim e passa.
//   4. Kit que já passou da montagem não volta para "montando" por gravação de tela antiga.
// O que for recusado volta como estava guardado (o kit inteiro) e o chamador recebe quantos foram devolvidos. Nunca lança erro: o resto da gravação segue.
const lista = (v) => (Array.isArray(v) ? v : []);
const INICIAVEL = ["pendente", "ajuste"];
const CONCLUIDO = ["montado", "supervisao", "bipando", "bipado", "retirado", "acertado"];

/** Ajusta `novo.kits` em relação a `guardado.kits`. Devolve {devolvidos, motivos}. */
export function protegerMontagem(guardado, novo, { diretoria = false } = {}) {
  const res = { devolvidos: 0, motivos: [] };
  if (!novo || !Array.isArray(novo.kits)) return res;
  const antes = new Map(lista(guardado && guardado.kits).map((k) => [String(k && k.id), k]));
  const montando = new Map();   // montadora -> id do kit que ela já tem "montando" no que está guardado
  antes.forEach((k, id) => { if (k && k.status === "montando" && k.montId != null) montando.set(String(k.montId), id); });
  const emNovo = new Map(novo.kits.map((k) => [String(k && k.id), k]));   // concluir um kit e começar outro na mesma gravação é permitido
  const volta = (k0, motivo) => { res.devolvidos++; res.motivos.push(motivo + " (" + k0.id + ")"); return k0; };
  novo.kits = novo.kits.map((k1) => {
    const k0 = k1 && antes.get(String(k1.id));
    if (!k0 || k0 === k1) return k1;
    // 1 e 4: início
    if (k1.status === "montando" && k0.status !== "montando") {
      if (!INICIAVEL.includes(k0.status)) return volta(k0, "kit já passou da montagem, não volta a montando");
      const dona = k1.montId != null ? montando.get(String(k1.montId)) : undefined;
      const kDona = dona !== undefined ? emNovo.get(dona) : null;
      if (dona !== undefined && dona !== String(k1.id) && kDona && kDona.status === "montando") return volta(k0, "a montadora já tem outro kit em montagem");
    }
    if (k1.status === "montando" && k0.status === "montando") {
      if (String(k1.montId) !== String(k0.montId)) return volta(k0, "kit já iniciado por outra montadora");
      if (k0.iniM && k1.iniM !== k0.iniM) return { ...k1, iniM: k0.iniM };   // repetição do início: vale o primeiro horário
    }
    // 3: conclusão
    if (k1.status === "montado" || k1.status === "supervisao") {
      if (INICIAVEL.includes(k0.status)) { if (!diretoria) return volta(k0, "conclusão sem início"); }
      else if (k0.status === "montando") { if (!k0.iniM && !diretoria) return volta(k0, "conclusão sem início válido"); }
      else if (CONCLUIDO.includes(k0.status) && k1.fimM !== k0.fimM) return volta(k0, "conclusão duplicada");
    }
    return k1;
  });
  return res;
}

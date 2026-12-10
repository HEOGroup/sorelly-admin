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
//   5. DEVOLUÇÃO (07/12/2026): kit guardado como "montando" só volta para a fila com a tentativa desta montagem no histórico (tentativas). Sem isso, fica com quem está montando.
//   6. VALOR AUTORIZADO (07/12/2026, Marcus: "o valor autorizado em Listagens é a fonte oficial da montagem"): gravação que traz valor diferente do guardado com definição
//      (defEm) igual ou mais antiga é de tela atrasada: o valor guardado fica (res.valorMantido). No início, valorM passa a ser o valor guardado.
//   7. KIT EMITIDO NA DEVMASTER (07/12/2026, regra da direção): kit com a marca `emitidoDm` (src/server/kits-emitidos.js) está feito. Não prende a montadora (regra 2),
//      não volta a "montando" e a marca não some por gravação de tela que ainda não a tinha.
//   8. SOMENTE LEITURA PARA AS OUTRAS (07/12/2026, Marcus: "um kit pode ter somente uma montadora responsável pela edição em cada momento"): kit guardado como
//      "montando" com a montadora X só muda por gravação da própria X, da supervisão da montagem ou da Diretoria. Qualquer outra pessoa (outra montadora que abriu
//      em "Ver", tela antiga com cópia velha, chamada direta à API) recebe o kit de volta como está guardado: não soma, não tira, não conclui, não registra falta e não devolve.
//   9. PRIMEIRO CICLO ABAIXO DO MÍNIMO (08/12/2026, direção, caso Daiane): kit com pendência da representante (primeiroCiclo "aguardando" ou "recusado") não recebe valor nem sai de "semvalor";
//      a pendência guardada não some nem volta atrás. Libera só com "confirmado" e as duas respostas "sim".
// O que for recusado volta como estava guardado (o kit inteiro) e o chamador recebe quantos foram devolvidos. Nunca lança erro: o resto da gravação segue.
const lista = (v) => (Array.isArray(v) ? v : []);
const INICIAVEL = ["pendente", "ajuste"];
const CONCLUIDO = ["montado", "supervisao", "bipando", "bipado", "retirado", "acertado"];

/** Ajusta `novo.kits` em relação a `guardado.kits`. Devolve {devolvidos, motivos}. */
export function protegerMontagem(guardado, novo, { diretoria = false, supervisao = false, editor = null } = {}) {
  const res = { devolvidos: 0, valorMantido: 0, motivos: [] };
  if (!novo || !Array.isArray(novo.kits)) return res;
  const antes = new Map(lista(guardado && guardado.kits).map((k) => [String(k && k.id), k]));
  const montando = new Map();   // montadora -> id do kit que ela já tem "montando" no que está guardado
  antes.forEach((k, id) => { if (k && k.status === "montando" && k.montId != null && !k.emitidoDm) montando.set(String(k.montId), id); });   // 7: kit emitido na DevMaster não prende a montadora
  const emNovo = new Map(novo.kits.map((k) => [String(k && k.id), k]));   // concluir um kit e começar outro na mesma gravação é permitido
  const volta = (k0, motivo) => { res.devolvidos++; res.motivos.push(motivo + " (" + k0.id + ")"); return k0; };
  // 6: VALOR AUTORIZADO. A tela grava o kit inteiro; uma tela atrasada mandava o valor velho junto com o início ou a separação e apagava o valor novo das Listagens.
  // Só vale valor diferente do guardado quando a definição dele (defEm) é MAIS NOVA que a guardada. Senão ficam o valor e a definição guardados, e o resto da gravação segue.
  const valorOficial = (k0, k1) => {
    if (!(Number(k0.valor) > 0) || !(Number(k1.valor) > 0) || Number(k1.valor) === Number(k0.valor)) return k1;
    if (Number(k1.defEm || 0) > Number(k0.defEm || 0)) return k1;
    res.valorMantido++; res.motivos.push("valor atrasado: fica o valor autorizado guardado (" + k0.id + ")");
    return { ...k1, valor: k0.valor, manual: k0.manual, defPor: k0.defPor, defEm: k0.defEm, defAuto: k0.defAuto };
  };
  novo.kits = novo.kits.map((kNovo) => {
    const k0 = kNovo && antes.get(String(kNovo.id));
    if (!k0 || k0 === kNovo) return kNovo;
    // 8: kit de outra montadora em montagem: só leitura para quem não é a dona (nem supervisão, nem Diretoria)
    if (k0.status === "montando" && k0.montId != null && editor != null && !diretoria && !supervisao && String(editor) !== String(k0.montId)
      && JSON.stringify(kNovo) !== JSON.stringify(k0)) return volta(k0, "kit em montagem com outra montadora: somente leitura");
    let k1 = valorOficial(k0, kNovo);
    // início: a ordem de separação passa a valer para o valor autorizado guardado (valorM), mesmo que a tela tenha calculado com outro
    if (k1.status === "montando" && k0.status !== "montando" && Number(k1.valor) > 0 && Number(k1.valorM) !== Number(k1.valor)) k1 = { ...k1, valorM: k1.valor };
    // 7: a marca de emitido na DevMaster nunca é tirada por gravação de tela (a tela que ainda não tinha a marca manda o kit sem ela)
    if (k0.emitidoDm && !k1.emitidoDm) k1 = { ...k1, emitidoDm: k0.emitidoDm };
    // 9: PRIMEIRO CICLO ABAIXO DO MÍNIMO (08/12/2026, direção). A pendência guardada não some nem volta atrás por tela antiga; enquanto "aguardando"/"recusado" o kit não sai de "semvalor".
    // Só libera com "confirmado" e as duas respostas "sim" registradas (querKit e compromisso), com resposta mais nova que a guardada.
    const pc0 = k0.primeiroCiclo;
    if (pc0) {
      const pc1 = k1.primeiroCiclo, em0 = Number((pc0.resposta && pc0.resposta.em) || 0), em1 = Number((pc1 && pc1.resposta && pc1.resposta.em) || 0);
      const valida = (pc) => pc && pc.status === "confirmado" && pc.resposta && pc.resposta.querKit === true && pc.resposta.compromisso === true;
      if (!pc1 || em1 < em0 || (pc1.status === "confirmado" && !valida(pc1)) || (pc0.status !== "aguardando" && pc1.status === "aguardando")) k1 = { ...k1, primeiroCiclo: pc0 };
      else if (pc1.criadoEm !== pc0.criadoEm) k1 = { ...k1, primeiroCiclo: { ...pc1, criadoEm: pc0.criadoEm } };   // uma pendência só por kit: vale a primeira criada
      const bloq = k1.primeiroCiclo.status === "aguardando" || k1.primeiroCiclo.status === "recusado";
      if (bloq && k1.status !== "semvalor" && k1.status !== k0.status) return volta(k0, "primeira venda abaixo do mínimo: aguardando confirmação da representante");
      if (bloq && k0.status === "semvalor" && Number(k1.valor) > 0 && !(Number(k0.valor) > 0)) k1 = { ...k1, valor: k0.valor, manual: k0.manual, defPor: k0.defPor, defEm: k0.defEm, defAuto: k0.defAuto };
    }
    // 1 e 4: início
    if (k1.status === "montando" && k0.status !== "montando") {
      if (k0.emitidoDm) return volta(k0, "kit já emitido na DevMaster (condicional " + k0.emitidoDm.numero + "), não se monta de novo");
      if (!INICIAVEL.includes(k0.status)) return volta(k0, "kit já passou da montagem, não volta a montando");
      const dona = k1.montId != null ? montando.get(String(k1.montId)) : undefined;
      const kDona = dona !== undefined ? emNovo.get(dona) : null;
      if (dona !== undefined && dona !== String(k1.id) && kDona && kDona.status === "montando") return volta(k0, "a montadora já tem outro kit em montagem");
    }
    if (k1.status === "montando" && k0.status === "montando") {
      if (String(k1.montId) !== String(k0.montId)) return volta(k0, "kit já iniciado por outra montadora");
      if (k0.iniM && k1.iniM !== k0.iniM) return { ...k1, iniM: k0.iniM };   // repetição do início: vale o primeiro horário
    }
    // 5: devolução para a fila (07/12/2026). Kit guardado como "montando" só volta para a fila se a gravação traz a tentativa DESTA montagem (mesma montadora e mesmo início) no histórico.
    // Tela antiga que ainda vê o kit na fila, ou devolução repetida depois que outra pessoa assumiu, não tira o kit de quem está montando. A Diretoria pode corrigir.
    if (INICIAVEL.includes(k1.status) && k0.status === "montando" && !diretoria) {
      const t = lista(k1.tentativas), u = t[t.length - 1];
      if (!u || String(u.montId) !== String(k0.montId) || u.iniM !== k0.iniM) return volta(k0, "devolução sem a tentativa atual: o kit está em montagem");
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

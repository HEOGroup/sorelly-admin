// TRAVA "UM DESTINO SÓ" (Contas Automáticas 2.0, 07/12/2026). Funcionário e motor podem direcionar o mesmo pedido no mesmo instante: vale a PRIMEIRA transição gravada.
// O motor grava o pedido com a marca ca2 {rodada, em}. Uma gravação da tela que chega depois e que ainda partia do pedido NA FILA (a tela não tinha visto o direcionamento do motor)
// não entra: fica valendo o que está guardado e a tela recebe de volta o pedido atual. Quem já viu o pedido direcionado (reabriu, corrigiu a conta, anexou comprovante) grava normalmente.
// O caminho contrário (funcionário gravou primeiro) é barrado no motor, que só grava se o pedido estiver igual ao que ele leu. Função pura: chamada dentro da transação do módulo pag.
//   modo "patch": a tela manda a diferença entre a cópia que ela tinha e a de agora; {status: fila → direcionado} prova que a cópia dela ainda estava na fila.
//   modo "chaves": a tela manda o pedido inteiro; sem a mesma marca ca2, a cópia dela é anterior ao motor.
export function protegerDirecionamentoAuto(guardado, novo, chegou, modo) {
  const devolvidos = [];
  Object.keys(chegou || {}).forEach((k) => {
    if (!k.startsWith("dp_")) return;
    const g = guardado[k], op = chegou[k];
    if (!g || !op || !g.ca2 || !g.ca2.em || g.status !== "direcionado") return;
    const mesma = (x) => !!(x && x.ca2 && x.ca2.em === g.ca2.em);
    const antiga = modo === "patch"
      ? ("$set" in op ? !mesma(op.$set) : !!(op.$o && op.$o.status && op.$o.status.$set === "direcionado"))
      : !mesma(op);
    if (antiga) { novo[k] = g; devolvidos.push(k); }
  });
  return devolvidos;
}

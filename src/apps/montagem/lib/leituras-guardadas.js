// Sorelly Admin · montagem — lib/leituras-guardadas.js
// Leituras do robô de comprovantes que a tela já carregou (GET /comprovantes/leitura?todas=1), guardadas para a confirmação usar (29/12/2026).
// Servem só de PROVA a mais: o identificador do Pix (E2E) segue com a confirmação para o pagamento manual já lançado ser reaproveitado.
// Sem leitura guardada nada muda: a confirmação segue pelo caminho de antes (dúvida vira revisão, nunca segunda baixa).
var guardadas = null;

export function guardarLeituras(l){ guardadas = l && typeof l==="object" ? l : null; }
export function leiturasGuardadas(){ return guardadas; }

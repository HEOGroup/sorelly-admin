// Robô de conferência de comprovantes: executor FORA do Next e fora de qualquer conversa (Marcus, 19/12/2026).
// Uso (PowerShell, na pasta do projeto):
//   node --import ./scripts/lib/alias-src.mjs --env-file-if-exists=.env.local scripts/robo-comprovantes.mjs [--tick | --agora | --seco | --estado | --config '{"ligado":true}']
//   --tick    : o que a tarefa agendada chama de 10 em 10 minutos. Só roda se o robô estiver ligado E houver horário vencido (duas vezes por dia).
//   --agora   : roda já, ignorando horário e o interruptor "ligado".
//   --seco    : relatório do que faria, sem gravar nada e sem chamar a IA.
//   --estado  : mostra configuração, última e próxima execução, pendentes.
//   --config  : muda a configuração (JSON parcial). Ex.: '{"ligado":true,"horarios":["09:00","15:00"]}'.
// Nunca imprime chave, senha nem CPF. Sem SIMULACAO_ACERTOS=1, só grava lançamentos se rc_cfg.gravarOficial for ligado (não está).
import fs from "node:fs";

const args = process.argv.slice(2), tem = (a) => args.includes(a);
const pasta = process.cwd();
const LOG = pasta + "/logs/robo-comprovantes.log";
const log = (t) => { try { fs.mkdirSync(pasta + "/logs", { recursive: true }); fs.appendFileSync(LOG, new Date().toISOString() + " " + t + "\n"); } catch { /* sem log */ } };
// o servidor do Next lê window/localStorage em alguns módulos: apoio só durante este processo
const mem = { getItem() { return null; }, setItem() {}, removeItem() {} };
globalThis.localStorage = mem; globalThis.window = { localStorage: mem, addEventListener() {}, removeEventListener() {}, location: { search: "" } };

const { estadoDoRoboComprovantes, rodarRoboComprovantes, salvarConfig } = await import("@/server/robo-comprovantes");
const { pool } = await import("@/server/db");
const saida = (o) => console.log(JSON.stringify(o, null, 1));
let codigo = 0;
try {
  if (tem("--config")) { const i = args.indexOf("--config"); saida(await salvarConfig(JSON.parse(args[i + 1] || "{}"), "Marcus (configuração do robô)")); }
  else if (tem("--estado")) saida(await estadoDoRoboComprovantes());
  else {
    const r = await rodarRoboComprovantes({ forcar: tem("--agora") || tem("--seco"), seco: tem("--seco"), por: tem("--tick") ? "Robô de comprovantes (agendado)" : "Robô de comprovantes (manual)" });
    if (r.rodou) { log("rodou " + (r.seco ? "seco" : "gravando") + " contas=" + r.contas.length + " avisos=" + r.avisos.length + " valores=" + r.valores.length + " lidos=" + r.lidos + (r.erro ? " ERRO " + r.erro : "")); }
    else if (!tem("--tick")) log("não rodou: " + r.motivo);
    if (!tem("--tick") || r.rodou) saida(r);
  }
} catch (e) { codigo = 1; log("FALHA " + String((e && e.message) || e).slice(0, 300)); console.error("Falha: " + String((e && e.message) || e).slice(0, 300)); }
try { await pool.end(); } catch { /* ok */ }
process.exit(codigo);

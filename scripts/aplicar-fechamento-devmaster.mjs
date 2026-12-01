// REGULARIZAÇÃO DO FECHAMENTO COM O DEVMASTER (01/12/2026). Grava o carimbo recebimento.encDm nos atendimentos "regularizáveis" do mês. Só com a ordem do Marcus.
// Uso (o modo simulação do servidor de teste NÃO vale aqui; este script grava de verdade, uma vez, e só com a trava de quantidade):
//   $env:SIMULACAO_ACERTOS="0"; node --env-file=.env.local scripts/aplicar-fechamento-devmaster.mjs 2026-11 98 caminho-do-backup.json
// Se hoje o número de regularizáveis for outro, NADA é gravado. Imprime só contagens (nunca chave, senha nem dado de cliente).
import { createJiti } from "jiti"; import path from "node:path"; import fs from "node:fs";
const [mes, confirmo, backup] = process.argv.slice(2);
if (!/^\d{4}-\d{2}$/.test(mes || "") || !/^\d{1,4}$/.test(confirmo || "") || !backup) { console.error("Uso: node --env-file=.env.local scripts/aplicar-fechamento-devmaster.mjs AAAA-MM N caminho-do-backup.json"); process.exit(2); }
const jiti = createJiti(path.join(process.cwd(), "x.js"), { alias: { "@": path.join(process.cwd(), "src") }, interopDefault: true });
const { aplicarFechamento } = await jiti.import("@/server/conciliacao-devmaster");
const r = await aplicarFechamento(mes, Number(confirmo));
if (r.antes) fs.writeFileSync(backup, JSON.stringify({ mes, em: new Date().toISOString(), antes: r.antes }, null, 1));
console.log(JSON.stringify({ aplicado: r.aplicado, gravados: r.gravados || 0, jaFeitos: r.jaFeitos, regularizaveis: r.regularizaveis, motivo: r.motivo || "", backup: r.antes ? path.basename(backup) : "" }));
process.exit(r.aplicado ? 0 : 1);

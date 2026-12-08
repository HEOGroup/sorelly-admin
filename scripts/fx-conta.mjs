// Conta do fornecedor na Conferência de pagamentos externa (08/12/2026). A senha chega SÓ pela variável FX_SENHA (nunca no código nem no log); grava só o hash.
// Uso: $env:FX_SENHA="..."; node --no-warnings --import ./scripts/lib/alias-src.mjs --env-file-if-exists=.env.local scripts/fx-conta.mjs <usuário> <id do fornecedor>
// Na 3110 (SIMULACAO_ACERTOS=1) fica só no arquivo local de decisões; sem a simulação grava no banco.
import { criarConta } from "@/server/negociacao-externa";
const [usuario, forn] = process.argv.slice(2), senha = process.env.FX_SENHA || "";
try { await criarConta(usuario, senha, forn, "script"); console.log("Conta " + usuario + " pronta (fornecedor " + forn + ")."); }
catch (e) { console.log("Erro: " + ((e && e.message) || e)); process.exitCode = 1; }
process.exit();

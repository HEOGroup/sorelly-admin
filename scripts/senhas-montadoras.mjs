// Acesso das 9 montadoras (07/12/2026, ordem da direção): login simples e senha escolhida pela direção, com mínimo de 6 caracteres SÓ nestas contas.
// O Marcus roda no PowerShell dele, dentro da pasta do projeto, e DIGITA cada senha (a tela não mostra o que é digitado).
// Nenhuma senha fica no código, no Git nem na saída: o script só diz "OK" ou o erro de cada conta.
//   Conferir sem gravar:  node --env-file-if-exists=.env.local scripts/senhas-montadoras.mjs --conferir
//   Gravar:               node --env-file-if-exists=.env.local scripts/senhas-montadoras.mjs
// O que faz: (1) confere que cada login é da pessoa certa (número da equipe) e que a conta é de montadora (MEMBER, grupo básico, sem setores);
// (2) troca o usuário "eduardahelena" por "eduarda"; (3) cria a conta da Milenna (pessoa 65) se ainda não existir; (4) grava a senha pelo mesmo
// caminho do RH (criarHash + senha_provisoria, para o botão "Copiar acesso"); (5) entra com o login e a senha digitada pelo mesmo código do /api/auth/login
// (contaPorIdentificador + conferirSenha) e confere a pessoa, o perfil e o status. A troca de senha no primeiro acesso NÃO é exigida.
import readline from "node:readline";
import { consulta, pool } from "../src/server/db.js";
import { criarHash, conferirSenha } from "../src/server/senha.js";
import { contaPorIdentificador } from "../src/server/contas.js";

// login, número da pessoa (domain/equipe.js), nome da conta, login antigo (se muda)
const MONTADORAS = [
  ["pamela", 1, "Pamela"], ["ivanete", 2, "Ivanete"], ["paulamelissa", 3, "Paula Melissa"], ["leticia", 4, "Leticia Laastsch Carvalho"],
  ["jenifer", 5, "Jenifer Mariah Linhares Martins"], ["eduarda", 6, "Eduarda Helena", "eduardahelena"], ["mariavitoria", 7, "Maria Vitória"],
  ["larissa", 19, "Larissa Vitoria Cordeiro Skirzinski"], ["milenna", 65, "Milenna Rafaela de França Chaves"],
];
const SO_CONFERIR = process.argv.includes("--conferir");
const MIN = 6;   // só nestas 9 contas; o resto do sistema continua com 8 (src/server/contas.js)

function oculta(pergunta) {
  return new Promise((ok) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    let mudo = false;
    rl._writeToOutput = (s) => { if (!mudo) rl.output.write(s); };
    rl.question(pergunta, (r) => { rl.close(); process.stdout.write("\n"); ok(r); });
    mudo = true;
  });
}
const porPessoa = async (p) => (await consulta("select id, login, pessoa_id, perfil, status, grupo, setores from sorelly.conta where pessoa_id = $1", [p])).rows;
const porLogin = async (l) => (await consulta("select id, login, pessoa_id from sorelly.conta where login = $1", [l])).rows;
const deMontadora = (c) => c.perfil === "MEMBER" && c.grupo === "basico" && !(c.setores || []).length;

let falhas = 0;
const erro = (l, t) => { falhas++; console.log("ERRO  " + l + ": " + t); };

// 1) conferência (sem gravar nada)
const plano = [];
for (const [login, pessoa, nome, antigo] of MONTADORAS) {
  const daPessoa = await porPessoa(pessoa), doLogin = await porLogin(login);
  if (daPessoa.length > 1) { erro(login, "a pessoa " + pessoa + " tem " + daPessoa.length + " contas; nada feito"); continue; }
  if (doLogin.some((c) => c.pessoa_id !== pessoa)) { erro(login, "o login já é de outra pessoa (" + doLogin.map((c) => c.pessoa_id).join(", ") + "); nada feito"); continue; }
  const c = daPessoa[0];
  if (!c) {
    if (pessoa !== 65) { erro(login, "a pessoa " + pessoa + " não tem conta; nada feito"); continue; }
    if ((await consulta("select 1 from sorelly.conta where lower(email) = lower($1)", [login])).rows.length) { erro(login, "já existe conta com o e-mail " + login + "; nada feito"); continue; }
    plano.push({ login, pessoa, nome, criar: true });
    console.log("ok    " + login + ": conta nova da pessoa " + pessoa + " (" + nome + ")");
    continue;
  }
  if (!deMontadora(c)) { erro(login, "a conta não é só de montadora (perfil " + c.perfil + ", grupo " + c.grupo + "); nada feito"); continue; }
  if (c.login !== login && c.login !== antigo) { erro(login, "a conta da pessoa " + pessoa + " usa o login " + c.login + "; nada feito"); continue; }
  plano.push({ login, pessoa, nome, id: c.id, renomear: c.login !== login });
  console.log("ok    " + login + ": conta da pessoa " + pessoa + (c.login !== login ? " (usuário " + c.login + " vira " + login + ")" : "") + (c.status !== "ativo" ? " · status " + c.status + " vira ativo" : ""));
}
if (SO_CONFERIR || falhas) {
  console.log(falhas ? "\n" + falhas + " conta(s) com erro: nada foi gravado." : "\nConferência ok (" + plano.length + " contas). Nada foi gravado. Rode sem --conferir para digitar as senhas.");
  await pool().end(); process.exit(falhas ? 1 : 0);
}

// 2) senhas (digitadas pelo Marcus, duas vezes cada) e gravação
console.log("\nDigite a senha de cada uma (a tela não mostra). Mínimo " + MIN + " caracteres.\n");
for (const p of plano) {
  const s1 = await oculta("Senha de " + p.login + ": "), s2 = await oculta("Repita a senha de " + p.login + ": ");
  if (s1 !== s2) { erro(p.login, "as duas senhas não são iguais; nada gravado nesta conta"); continue; }
  if (s1.length < MIN || s1.length > 100) { erro(p.login, "a senha precisa ter de " + MIN + " a 100 caracteres; nada gravado nesta conta"); continue; }
  const hash = await criarHash(s1);
  try {
  if (p.criar) {
    await consulta(
      `insert into sorelly.conta (nome, email, login, senha_hash, senha_provisoria, status, perfil, pessoa_id, setores, grupo, aprovado_por)
       values ($1, $2, $2, $3, $4, 'ativo', 'MEMBER', $5, '{}', 'basico', 'senhas-montadoras')`, [p.nome, p.login, hash, s1, p.pessoa]);
  } else {
    await consulta(`update sorelly.conta set senha_hash = $2, senha_provisoria = $3, login = $4, status = 'ativo', atualizado_em = now() where id = $1 and pessoa_id = $5`,
      [p.id, hash, s1, p.login, p.pessoa]);
  }
  } catch (x) { erro(p.login, x && x.code === "23505" ? "o login ou o e-mail já está em uso por outra conta; nada gravado" : "não gravou (" + (x && x.code || "erro") + ")"); continue; }
  // 3) entra como no /api/auth/login: acha pelo login, confere a senha, a pessoa e o perfil
  const c = await contaPorIdentificador(p.login);
  const entrou = c && (await conferirSenha(s1, c.senha_hash));
  if (!entrou) { erro(p.login, "gravou, mas o login não entrou com a senha digitada"); continue; }
  if (c.pessoa_id !== p.pessoa || c.status !== "ativo" || !deMontadora(c)) { erro(p.login, "entrou, mas a conta não ficou como montadora da pessoa " + p.pessoa); continue; }
  console.log("OK    " + p.login + ": senha gravada, login testado, pessoa " + p.pessoa + ", montadora");
}
console.log(falhas ? "\n" + falhas + " conta(s) com erro. Rode de novo: as que deram OK podem ser regravadas sem problema." : "\nAs " + plano.length + " contas estão prontas.");
await pool().end();
process.exit(falhas ? 1 : 0);

// Sorelly Admin · tests/fotos/telas.spec.mjs
// As telas de referência do padrão visual (docs/design/PADRAO-VISUAL.md). Para proteger outra tela: acrescente uma linha em TELAS
// (endereço antigo da rota, em router/rotas.js; o novo /setor/tela abre por redirecionamento) e rode `npm run fotos:aprovar` depois que o Marcus aprovar.
// A data é fixa (15/10/2026) para a foto não mudar com o dia; os números que "correm" terminam antes da foto.
import { expect, test } from "@playwright/test";

var TELAS = [
  ["visao-geral", "Visão geral (modelo do padrão)"],
  ["previsao-de-faturamento", "Faturamento (referência do Financeiro)"],
  // 02/12/2026: o quarto item escolhe filtros antes da foto. No CI, "Empresa + A pagar" deixava a tabela vazia ("Nenhuma conta neste filtro"), e foto vazia não protege nada.
  // "Todas" mostra as contas de exemplo do próprio CI (sem servidor de dados: nada real e nada gravado), em aberto e pagas, com a data fixa abaixo.
  // 22/12/2026 (v0.21.654): o seletor Contas (Empresa / Família / Junto) saiu; esta tela mostra só a empresa e a foto foi refeita.
  ["contas-a-pagar", "Contas a pagar (segunda referência do Financeiro)", null, { "Situação": "todas" }],
  // Só a aba "Padrão visual" (as peças ao vivo). A outra aba mostra o texto inteiro dos documentos (PADRAO-VISUAL.md e PROMPT-MESTRE.md):
  // a foto mudaria a cada frase editada e o CI ficaria vermelho sem tela errada. O terceiro item é o botão a clicar antes da foto.
];
var DATA_FIXA = new Date("2026-10-15T10:00:00-03:00");

// Entra no sistema quando o servidor tem login (PC do Marcus). No CI não há servidor de dados: abre direto.
async function entrar(page, request, baseURL){
  var email = process.env.FOTOS_EMAIL, senha = process.env.FOTOS_SENHA;
  if(!email || !senha) return;
  var r = await request.post(baseURL + "/api/auth/login", { data: { email: email, senha: senha } });
  if(!r.ok()) throw new Error("Login das fotos falhou (" + r.status() + "): confira FOTOS_EMAIL e FOTOS_SENHA no .env.local");
  var j = await r.json(), u = j.usuario || {};
  var conta = { perfil: u.perfil, pessoa: u.pessoaId == null ? "" : String(u.pessoaId), abas: u.abas || null, ocultar: u.ocultar || null, grupo: u.grupo || null, cid: u.cid || null, nome: u.nome || "" };
  await page.addInitScript(function(d){ localStorage.setItem("sorelly_token", d.token); localStorage.setItem("sorelly_conta", JSON.stringify(d.conta)); }, { token: j.token, conta: conta });
}

test.describe("Fotos de referência do padrão visual", function(){
  test.beforeEach(async function({ page, request, baseURL }){
    await page.clock.setFixedTime(DATA_FIXA);
    await page.addInitScript(function(){ try{ localStorage.setItem("sorelly_blocos_fechados", "[]"); }catch(x){} });
    await entrar(page, request, baseURL);
  });

  TELAS.forEach(function(t){
    test(t[1], async function({ page }){
      await page.goto("/" + t[0], { waitUntil: "networkidle" });
      // servidor com login e sem conta das fotos: não tira foto da tela de entrada (seria uma referência errada)
      if(await page.getByText("Entre com o seu usuário").count()) test.skip(true, "Servidor com login: informe FOTOS_EMAIL e FOTOS_SENHA no .env.local para tirar as fotos no PC.");
      if(t[2]) await page.locator("main button", { hasText: t[2] }).click();   // abre a aba certa da tela
      for(var rot of Object.keys(t[3] || {})){ var campo = page.locator("main select[aria-label='" + rot + "']").first(); if(await campo.count()) await campo.selectOption(t[3][rot]); }   // filtros da foto (só os que existem na tela)
      if(t[0] === "contas-a-pagar") await expect(page.getByText("Nenhuma conta neste filtro")).toHaveCount(0);   // referência vazia não vale: falha com a causa escrita
      await page.waitForTimeout(3000);   // os números correm de zero até o valor (lib/contagem-tela.js); espera terminar
      // avisos do SorellyChat (cartões no canto) cobrem a tela: fecha todos antes da foto
      for(var i = 0; i < 5 && await page.getByText("Fechar todas").count(); i++){ await page.getByText("Fechar todas").first().click(); await page.waitForTimeout(300); }
      // Só a área da tela (sem menu lateral nem barra do alto, que mudam com os setores) e sem o bloco "Pessoas da Sorelly" (números vêm do código e mudam com o RH).
      var pessoas = page.getByText("Pessoas da Sorelly").locator("xpath=ancestor::*[2]");
      await expect(page.locator("main").first()).toHaveScreenshot(t[0] + ".png", { mask: [pessoas] });
    });
  });
});

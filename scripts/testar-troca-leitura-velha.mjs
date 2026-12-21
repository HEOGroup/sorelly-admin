// TESTE: trocar o comprovante de uma parte tira a leitura do arquivo ANTIGO só daquela parte e guarda o histórico (20/12/2026, rodada DIRECIONAR, pedido P9).
// Antes, a conta que o robô leu do arquivo antigo (iaConta, ia, iaAviso com o nome do arquivo antigo) continuava na parte depois da troca, como se fosse a leitura do arquivo novo.
// Peça pura: domain/comprovantes-rep.js (trocarPrincipal e repComprovante). Dado FICTÍCIO. Não toca em banco nem em servidor.
// Uso: node --import ./scripts/lib/alias-src.mjs scripts/testar-troca-leitura-velha.mjs   (saída 1 = alguma conferência falhou)
import { createJiti } from "jiti";
import path from "node:path";
const raiz = process.cwd();
const jiti = createJiti(path.join(raiz, "x.js"), { alias: { "@": path.join(raiz, "src") }, interopDefault: true });
const { trocarPrincipal, repComprovante } = await jiti.import("@/apps/montagem/domain/comprovantes-rep");

let ok = 0, falhou = 0;
const t = (n, c, x) => { if(c){ ok++; console.log("  ok      "+n); } else { falhou++; console.log("  FALHOU  "+n+(x!==undefined ? " -> "+(typeof x==="string" ? x : JSON.stringify(x)) : "")); } };
const copia = (v) => JSON.parse(JSON.stringify(v)), J = (v) => JSON.stringify(v);
const arq = (n) => ({nome:n+".jpg", url:"/api/arquivo/ar_"+n+".jpg"});
const leitura = (n) => ({iaConta:{em:1, por:"Robô", n:1, arq:"ar_"+n+".jpg"}, ia:{em:1, por:"Robô", origem:"ia", tipo:"conta", arq:"ar_"+n+".jpg", conta:"CNPJ 34 · Loja Teste · Banco Teste"}, iaAviso:{em:1, por:"Robô", origem:"ia", texto:"Valor do comprovante diferente", arq:"ar_"+n+".jpg"}});
const linha = () => ({pid:"p9", tipo:"pagamento", forma:"pix", valor:500, enviada:true, partes:[
  Object.assign({descricao:"CNPJ 34 · Loja Teste · Banco Teste", valor:300, ok:false, comprovante:arq("v1"), iaHist:[{em:1, por:"Robô", tipo:"conta", arq:"ar_v1.jpg"}]}, leitura("v1")),
  Object.assign({descricao:"CNPJ 59 · Outra Loja", valor:200, ok:false, comprovante:arq("fixo")}, leitura("fixo"))]});
const novoV2 = () => Object.assign(arq("v2"), {trocaDe:["/api/arquivo/ar_v1.jpg"]});
const serv = (ts) => ({dp:{status:"direcionado"}, servidor:true, ts:ts || 77, por:"rep:teste"});

console.log("\n1) Servidor: a troca tira a leitura do arquivo antigo só da parte trocada");
{
  const l = linha(), r = trocarPrincipal(l, novoV2(), serv()), p0 = r.l.partes[0];
  t("a parte recebe o arquivo novo e o histórico da troca", p0.comprovante.url==="/api/arquivo/ar_v2.jpg" && p0.compTrocas.length===1 && p0.compTrocas[0].de.url==="/api/arquivo/ar_v1.jpg" && r.de.url==="/api/arquivo/ar_v1.jpg", p0);
  t("a leitura do arquivo antigo sai da parte (iaConta, ia e iaAviso)", !p0.iaConta && !p0.ia && !p0.iaAviso, {iaConta:p0.iaConta, ia:p0.ia, iaAviso:p0.iaAviso});
  t("a leitura antiga fica guardada no histórico da parte (leituraVelha), com a hora e o motivo", Array.isArray(p0.leituraVelha) && p0.leituraVelha.length===1 && p0.leituraVelha[0].ts===77 && p0.leituraVelha[0].motivo==="comprovante trocado" && p0.leituraVelha[0].campos.iaConta.arq==="ar_v1.jpg" && p0.leituraVelha[0].campos.ia.arq==="ar_v1.jpg" && p0.leituraVelha[0].campos.iaAviso.arq==="ar_v1.jpg", p0.leituraVelha);
  t("o histórico que já existia (iaHist) não é mexido", J(p0.iaHist)===J(l.partes[0].iaHist));
  t("conta, valor e confirmação da parte não mudam", p0.descricao===l.partes[0].descricao && p0.valor===300 && p0.ok===false);
  t("a outra parte (outro arquivo) fica igual: arquivo e leitura dela", J(r.l.partes[1])===J(l.partes[1]));
  t("a linha de entrada não é alterada (peça pura)", J(l)===J(linha()));
  const r2 = trocarPrincipal(r.l, novoV2(), serv(78));
  t("repetir a mesma troca não muda nada (não repete o histórico)", J(r2.l)===J(r.l) && r2.de===null, r2.l.partes[0].leituraVelha);
}

console.log("\n2) O que NÃO muda");
{
  const comOk = linha(); comOk.partes[0].ok = true; comOk.partes[0].confPor = "Financeiro";
  const rOk = trocarPrincipal(comOk, novoV2(), serv());
  t("parte já confirmada: nada muda (arquivo e leitura ficam)", J(rOk.l)===J(comOk) && rOk.de===null);
  const tardio = trocarPrincipal(linha(), arq("v0"), serv());
  t("troca recusada (tela atrasada, sem dizer o que substitui): nada muda, a leitura fica", J(tardio.l)===J(linha()) && tardio.de===null);
  const atual = linha(); atual.partes[0].ia = {em:2, por:"Robô", tipo:"valor", arq:"ar_v2.jpg"}; delete atual.partes[0].iaConta; delete atual.partes[0].iaAviso;
  const rAt = trocarPrincipal(atual, novoV2(), serv()).l.partes[0];
  t("leitura que já é do arquivo novo continua na parte", !!rAt.ia && rAt.ia.arq==="ar_v2.jpg" && !rAt.leituraVelha, rAt);
  const semArq = linha(); semArq.partes[0].ia = {em:2, por:"Robô", tipo:"confirmacao"}; delete semArq.partes[0].iaConta; delete semArq.partes[0].iaAviso;
  const rSa = trocarPrincipal(semArq, novoV2(), serv()).l.partes[0];
  t("marca sem nome de arquivo não é retirada (não dá para saber de qual arquivo é)", !!rSa.ia && !rSa.leituraVelha, rSa);
}

console.log("\n3) Parte sem arquivo que recebe um arquivo");
{
  const l = linha(); l.partes[1].comprovante = null;
  const r = trocarPrincipal(l, arq("v1"), serv()), p1 = r.l.partes[1];
  t("a parte sem arquivo recebe o arquivo (não é troca)", p1.comprovante.url==="/api/arquivo/ar_v1.jpg" && r.de===null);
  t("a leitura que era de outro arquivo sai dessa parte e fica no histórico", !p1.iaConta && !p1.ia && !p1.iaAviso && p1.leituraVelha.length===1 && p1.leituraVelha[0].campos.iaConta.arq==="ar_fixo.jpg", p1);
  t("a parte que já tinha esse mesmo arquivo não muda", J(r.l.partes[0])===J(l.partes[0]));
  const limpa = {pid:"p8", tipo:"pagamento", forma:"pix", valor:100, enviada:true, partes:[{descricao:"CNPJ 34 · Loja Teste", valor:100, ok:false, comprovante:null}]};
  const rl = trocarPrincipal(limpa, arq("n1"), serv()).l.partes[0];
  t("parte sem leitura nenhuma: só recebe o arquivo, sem histórico vazio", rl.comprovante.url==="/api/arquivo/ar_n1.jpg" && !("leituraVelha" in rl), rl);
}

console.log("\n4) Tela da representante (sem servidor)");
{
  const l = linha(), r = trocarPrincipal(l, arq("v2"), {dp:{status:"direcionado"}, ts:90}), p0 = r.l.partes[0];
  t("a troca na tela também tira a leitura do arquivo antigo", p0.comprovante.url==="/api/arquivo/ar_v2.jpg" && !p0.iaConta && !p0.ia && !p0.iaAviso && p0.leituraVelha.length===1 && p0.leituraVelha[0].ts===90, p0);
  t("na tela, a lista do que o arquivo novo substitui continua indo para o servidor (trocaDe)", Array.isArray(p0.comprovante.trocaDe) && p0.comprovante.trocaDe.some((z) => /ar_v1/.test(z)), p0.comprovante);
  const lf = [{id:"LFR_PK1", origem:"rep", linhas:[Object.assign(linha(), {pid:"p1"}), Object.assign(linha(), {pid:"p2"})]}];
  const rc = repComprovante(copia(lf), "K1", "p1", {nome:"foto.jpg", dados:"data:image/jpeg;base64,AAAA"}, {status:"direcionado"});
  const a = rc.lancFin[0].linhas[0].partes[0], outroPag = rc.lancFin[0].linhas[1];
  t("arquivo ainda não enviado (foto da tela): a leitura do arquivo antigo sai da parte trocada", rc.ok===true && a.comprovante.nome==="foto.jpg" && !a.iaConta && !a.ia && a.leituraVelha.length===1, a);
  t("o outro pagamento do mesmo acerto não é tocado", J(outroPag)===J(lf[0].linhas[1]));
}

console.log("\n4b) Tela da representante, pagamento ainda sem conta");
{
  const semConta = () => [{id:"LFR_PK1", origem:"rep", linhas:[{pid:"p1", tipo:"pagamento", forma:"pix", valor:300, enviada:false, partes:[{descricao:"", valor:300, ok:false, comprovante:arq("v1"), iaAviso:{em:1, por:"Robô", origem:"ia", texto:"Valor do comprovante diferente", arq:"ar_v1.jpg"}}]}]}];
  const troca = repComprovante(semConta(), "K1", "p1", {nome:"v2.jpg", dados:"/api/arquivo/ar_v2.jpg"}, {status:"fila"}).lancFin[0].linhas[0].partes[0];
  t("trocar o arquivo antes da conta: o aviso da leitura do arquivo antigo sai e fica no histórico", troca.comprovante.url==="/api/arquivo/ar_v2.jpg" && !troca.iaAviso && troca.leituraVelha.length===1 && troca.leituraVelha[0].campos.iaAviso.arq==="ar_v1.jpg", troca);
  const tira = repComprovante(semConta(), "K1", "p1", null, {status:"fila"}).lancFin[0].linhas[0].partes[0];
  t("tirar o arquivo antes da conta: o aviso da leitura dele sai e fica no histórico", tira.comprovante===null && !tira.iaAviso && tira.leituraVelha.length===1, tira);
  const mesmo = repComprovante(semConta(), "K1", "p1", {nome:"v1.jpg", dados:"/api/arquivo/ar_v1.jpg"}, {status:"fila"}).lancFin[0].linhas[0].partes[0];
  t("reenviar o mesmo arquivo: a leitura dele continua", !!mesmo.iaAviso && !mesmo.leituraVelha, mesmo);
}

console.log("\n5) O histórico não cresce sem limite");
{
  let l = linha();
  for(let i = 2; i<16; i++){ const n = Object.assign(arq("v"+i), {trocaDe:[l.partes[0].comprovante.url]}); l = trocarPrincipal(l, n, serv(100+i)).l; l.partes[0] = Object.assign({}, l.partes[0], {iaConta:{em:i, por:"Robô", n:1, arq:"ar_v"+i+".jpg"}}); }
  t("14 trocas com leitura: o histórico guarda as 10 últimas", l.partes[0].leituraVelha.length===10 && l.partes[0].leituraVelha[9].campos.iaConta.arq==="ar_v14.jpg", l.partes[0].leituraVelha.length);
}

console.log("\nTROCA E LEITURA VELHA: "+ok+" ok, "+falhou+" FALHOU");
process.exit(falhou ? 1 : 0);

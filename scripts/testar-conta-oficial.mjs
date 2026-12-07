// Teste da identidade oficial da conta (domain/conta-oficial.js, 06/12/2026). Só lê texto; não grava no banco e não chama rede.
// Uso: node --import ./scripts/lib/alias-src.mjs scripts/testar-conta-oficial.mjs [arquivo-de-rotulos.txt] [--mapa saida.json]
//   arquivo-de-rotulos.txt = auditoria das grafias, uma por linha: "N onde TEXTO => exibição | unica:X | destino:ID". Sem arquivo (ou se não existir), vale a lista embutida.
//   --mapa saida.json      = grava o mapa grafia → conta oficial e a lista das não identificáveis.
import fs from "node:fs";
import { contaUnica } from "@/apps/montagem/lib/nome-conta";
import { CONTAS_OFICIAIS, contaOficial, motivoNaoIdentificada, mesmaContaOficial, contaOficialPorId } from "@/apps/montagem/domain/conta-oficial";

let ok = 0, falha = 0;
const falhas = [];
const t = (nome, cond, extra) => { if(cond){ ok++; } else { falha++; falhas.push(nome+(extra ? " -> "+extra : "")); } };
const idDe = (texto, forma) => { const c = contaOficial(texto, forma); return c ? c.id : null; };

// ── grafias: do arquivo da auditoria ou da lista embutida (as principais)
const EMBUTIDAS = [
  [69, "Itaú Marco PJ"], [67, "CNPJ 34 · Sorelly Atacadista · Sicredi Sorelly 34"], [63, "DINHEIRO"], [58, "LINK - SICREDI - SERENITY - 59"], [58, "CRÉDITO - GETNET - P"],
  [58, "Itaú Marco PJ · Itaú Marco PJ"], [58, "Sicredi Sorelly 34"], [43, "CNPJ 46 · Mayz Comércio de Moda · Sicredi Shopping 46"], [42, "Pontual"], [42, "CNPJ 59 · Serenity · Sicredi Serenity"],
  [38, "CNPJ 59 · Serenity · Link · Link 59"], [37, "Sicredi Serenity"], [33, "Sicredi Shopping 46"], [26, "Link · Link 59"], [20, "Point"], [17, "CNPJ 67 · Axis · Sicredi Axis 67"],
  [16, "Conta não informada (confirmado pelo Marcus)"], [12, "PIX - ITAÚ PJ - MARCO"], [11, "Mega Sul"], [9, "CNPJ 34 · Sorelly Atacadista · Safra 34"], [9, "Madalosso"], [8, "DÉBITO - GETNET - P"],
  [8, "PIX - Itaú Marco PJ"], [7, "PIX - MARCUS HESS - PF"], [6, "Pontual · Maquininha · Getnet"], [6, "Marcus · Conta Marcus — Caixa"], [5, "PIX - POINT"], [4, "CRÉDITO - CIELO - P"],
  [4, "LINK"], [4, "PIX REPRESENTANTES"], [2, "DÉBITO - ITAÚ - SERENITY"], [2, "PIX - BANHO"], [2, "Marcus · Conta Marcus — Nubank"], [1, "PIX - ITAÚ - 59"],
  [1, "PIX - ITAÚ PF - MARCO ANTÔNIO"], [1, "PIX - CAIXA ECONÔMICA - ANAMARIA"], [1, "PIX - SANTANDER - ANAMARIA"], [1, "CNPJ 59 · Serenity"], [1, "Jessica Tobias + Mayara"]
].map(([usos, grafia]) => ({usos, onde:"", grafia, unica:"-"}));

const args = process.argv.slice(2), iMapa = args.indexOf("--mapa");
const saida = iMapa>=0 ? args[iMapa+1] : "";
const arquivo = args.filter((a, i) => a!=="--mapa" && (iMapa<0 || i!==iMapa+1))[0] || "";
let grafias = EMBUTIDAS, fonte = "lista embutida";
if(arquivo && fs.existsSync(arquivo)){
  grafias = fs.readFileSync(arquivo, "utf8").split(/\r?\n/).map((l) => /^(\d+)\s+(\S+)\s+(.*?)\s+=>.*\|\s*unica:(\S+)\s*\|\s*destino:/.exec(l)).filter(Boolean)
    .map((m) => ({usos:Number(m[1]), onde:m[2], grafia:m[3], unica:m[4]}));
  fonte = arquivo;
} else if(arquivo){ console.log("Arquivo não encontrado ("+arquivo+"): usando a lista embutida."); }

// ── (a) toda grafia resolve para uma conta oficial OU está na lista explícita de não identificáveis
const NAO_IDENTIFICAVEIS = [
  "Conta não informada (confirmado pelo Marcus)", "Pix confirmado pela direção (conta não informada)", "Acerto na loja · confirmado pela direção",
  "LINK", "PIX REPRESENTANTES", "PIX PRESTADORES DE SERVIÇOS", "PIX - MARCUS HESS - PF", "PIX - LUCAS - PF", "LUCAS",
  "CNPJ 34 · Sorelly Atacadista", "CNPJ 59 · Serenity", "Jessica Tobias + Mayara"];
const mapa = grafias.map((g) => { const c = contaOficial(g.grafia); return {grafia:g.grafia, usos:g.usos, onde:g.onde, id:c ? c.id : null, nomeOficial:c ? c.nome : null, tipo:c ? c.tipo : null, motivo:c ? "" : motivoNaoIdentificada(g.grafia)}; });
mapa.forEach((m) => {
  const naLista = NAO_IDENTIFICAVEIS.includes(m.grafia);
  if(m.id) t("(a) identificada e fora da lista de não identificáveis: "+m.grafia, !naLista, "resolveu para "+m.id+", mas está na lista de não identificáveis");
  else t("(a) não identificada só se estiver na lista, com motivo: "+m.grafia, naLista && !!m.motivo, naLista ? "sem motivo" : "não resolveu ("+m.motivo+")");
});
t("(a) grafia repetida no arquivo", new Set(grafias.map((g) => g.grafia)).size===grafias.length);

// ── (b) grafias da mesma conta dão o MESMO id
const GRUPOS = {
  ITM: ["Itaú Marco PJ", "Itaú Marco PJ · Itaú Marco PJ", "PIX - ITAÚ PJ - MARCO", "PIX - Itaú Marco PJ", "MARCO PJ - ITAU"],
  ITMPF: ["PIX - ITAÚ PF - MARCO ANTÔNIO", "Itaú PF Marco Antônio"],
  NUBMPF: ["Marcus · Conta Marcus — Nubank", "Conta Marcus — Nubank"],
  SICREDI_34: ["CNPJ 34 · Sorelly Atacadista · Sicredi Sorelly 34", "Sicredi Sorelly 34", "PIX - SICREDI - SORELLY - 34"],
  SAFRA_34: ["CNPJ 34 · Sorelly Atacadista · Safra 34", "Safra 34", "CRÉDITO - SAFRA - SORELLY - 34", "PIX SAFRA 34"],
  SICREDI_46: ["CNPJ 46 · Mayz Comércio de Moda · Sicredi Shopping 46", "Sicredi Shopping 46", "LINK - SICREDI - SORELLY - 46", "PIX - SICREDI - SHOPPING 46", "PIX - SICREDI - SHOPPING - 46"],
  SAFRA_46: ["CRÉDITO - SAFRA - 46", "CNPJ 46 · Mayz Comércio de Moda · Safra 46", "Safra 46"],
  SICREDI_59: ["LINK - SICREDI - SERENITY - 59", "CNPJ 59 · Serenity · Sicredi Serenity", "CNPJ 59 · Serenity · Link · Link 59", "Sicredi Serenity", "Link · Link 59", "Link 59", "PIX - SICREDI - SERENITY - 59",
    "DÉBITO - SICREDI - SERENITY - 59", "Sicredi Serenity 59", "Maquininha · Sicredi 59 · Vanessa", "Maquininha · Sicredi 59 · Mayara", "CNPJ 59 · Serenity · Maquininha · Sicredi 59 · Vanessa", "CNPJ 59 · Serenity · Maquininha · Sicredi 59 · Mayara"],
  IT59: ["PIX - ITAÚ - 59", "DÉBITO - ITAÚ - SERENITY"],
  SAFRA_59: ["CNPJ 59 · Serenity · Maquininha · Safra · Ana Claudia", "Maquininha · Safra · Ana Claudia"],
  SICREDI_67: ["CNPJ 67 · Axis · Sicredi Axis 67", "Sicredi Axis 67", "PIX - SICREDI - AXIS"],
  SICREDI_HO: ["PIX H&O", "PIX SICREDI H&O"],
  GETNET_PONTUAL: ["CRÉDITO - GETNET - P", "DÉBITO - GETNET - P", "DÉBITO - GETNET- P", "Pontual · Maquininha · Getnet", "Maquininha · Getnet", "Pontual · Link · Getnet"],
  CIELO_PONTUAL: ["CRÉDITO - CIELO - P", "DÉBITO - CIELO - P"],
  DINHEIRO: ["DINHEIRO", "Dinheiro"],
  FORN_PONTUAL: ["Pontual", "PIX - BANHO", "Pontual · Nisis Joias", "Pontual ← NISIS JOIAS LTDA"],
  FORN_POINT: ["Point", "PIX - POINT", "Point ← PRIME BRUTOS LTDA"],
  FORN_MEGA_SUL: ["Mega Sul", "Mega Sul ← FULL ACESSORIOS DA MODA", "PIX MEGA SUL"],
  FORN_OFFICE_GRAF: ["Office Graf", "Mercado Pago · Office Graf (Edson Ribeiro Batista)", "PIX - OFFICE GRAF LTDA"],
  FORN_LINDA: ["Linda", "Linda ← STAND ACESSORIOS DE AVIAMENTOS"],
  FORN_XANGAI: ["Xangai", "Xangai ← LT SERVICOS E SOLUCOES"],
  PREST_MADALOSSO: ["Madalosso", "Madalosso ← IRMAOS MADALOSSO LTDA"],
  PREST_DAVILA: ["Dávila (produção externa)", "Dávila Aline"],
  PREST_LUCAS_ROCHA: ["Lucas · Lucas Olvieira", "Lucas Olvieira", "Lucas Oliveira da Rocha"],
  FAM_REBEL_MODE: ["Marcus · Conta Rebel Mode", "Conta Rebel Mode"],
  FAM_68_GANG: ["Conta G8 Gang Performace", "Marcus · Conta G8 Gang Performace", "Conta G8 Gang Performace ← 68 GANG PERFORMACE LTDA"],
  FAM_GREICY_ANAMARIA: ["Anamaria · Conta Greicy Anamaria", "Conta Greicy Anamaria"],
  PF_MARCUS_CAIXA: ["Marcus · Conta Marcus — Caixa", "Conta Marcus — Caixa"],
  PF_ANAMARIA_CAIXA: ["PIX - CAIXA ECONÔMICA - ANAMARIA", "Anamaria · Conta Anamaria - Caixa", "Conta Anamaria - Caixa"],
  PF_ANAMARIA_SANTANDER: ["PIX - SANTANDER - ANAMARIA"],
  PF_ANA_BEATRIZ_SICREDI: ["Ana Beatriz · Conta Ana Beatriz - Sicredi", "Conta Ana Beatriz - Sicredi"]};
Object.keys(GRUPOS).forEach((id) => {
  t("(b) o id "+id+" existe na tabela", !!contaOficialPorId(id));
  GRUPOS[id].forEach((g) => { t("(b) "+g+" = "+id, idDe(g)===id, "deu "+idDe(g)); t("(b) mesmaContaOficial: "+g, mesmaContaOficial(g, GRUPOS[id][0])); });
});
// a diferença de texto (maiúscula, acento, espaço sobrando) nunca muda a conta
const semAcento = (x) => x.normalize("NFD").replace(/[̀-ͯ]/g, "");
mapa.filter((m) => m.id).forEach((m) => {
  t("(b) maiúsculas: "+m.grafia, idDe(m.grafia.toUpperCase())===m.id, "deu "+idDe(m.grafia.toUpperCase()));
  t("(b) minúsculas sem acento: "+m.grafia, idDe(semAcento(m.grafia).toLowerCase())===m.id, "deu "+idDe(semAcento(m.grafia).toLowerCase()));
  t("(b) espaços sobrando: "+m.grafia, idDe("  "+m.grafia.replace(/ /g, "  ")+" ")===m.id);
  // a forma do pagamento muda o numerário, nunca a conta
  ["pix", "link", "credito", "debito", "pix_representante"].forEach((f) => t("(b) forma "+f+" não muda a conta: "+m.grafia, idDe(m.grafia, f)===m.id, "deu "+idDe(m.grafia, f)));
});
// concorda com a identidade única que já existe em nome-conta.js (contaUnica) e com a coluna "unica:" da auditoria
grafias.forEach((g) => {
  const u = contaUnica(g.grafia);
  if(u) t("(b) igual à contaUnica: "+g.grafia, idDe(g.grafia)===u.id, "contaUnica "+u.id+" x contaOficial "+idDe(g.grafia));
  if(g.unica && g.unica!=="-") t("(b) igual à coluna unica da auditoria: "+g.grafia, idDe(g.grafia)===g.unica, "auditoria "+g.unica+" x "+idDe(g.grafia));
});

// ── (c) contas parecidas que são DIFERENTES dão ids diferentes
const DISTINTAS = [
  ["Sicredi Serenity 59", "PIX - ITAÚ - 59"], ["Sicredi Serenity 59", "DÉBITO - ITAÚ - SERENITY"], ["PIX - SICREDI - SERENITY - 59", "PIX - ITAÚ - 59"],
  ["Itaú Marco PJ", "PIX - ITAÚ PF - MARCO ANTÔNIO"], ["PIX - ITAÚ PJ - MARCO", "PIX - ITAÚ - 59"],
  ["Pontual", "Pontual · Maquininha · Getnet"], ["PIX - BANHO", "CRÉDITO - GETNET - P"], ["Pontual", "CRÉDITO - CIELO - P"], ["CRÉDITO - GETNET - P", "CRÉDITO - CIELO - P"],
  ["Sicredi Sorelly 34", "Safra 34"], ["Sicredi Sorelly 34", "Sicredi Shopping 46"], ["Safra 34", "Safra 46"], ["Sicredi Serenity", "Maquininha · Safra · Ana Claudia"], ["Sicredi Serenity", "Sicredi Axis 67"],
  ["PIX - CAIXA ECONÔMICA - ANAMARIA", "PIX - SANTANDER - ANAMARIA"], ["Marcus · Conta Marcus — Caixa", "Marcus · Conta Marcus — Nubank"], ["Conta Anamaria - Caixa", "Conta Marcus — Caixa"],
  ["Conta Anamaria - Caixa", "Conta Greicy Anamaria"], ["Conta Ana Beatriz - Sicredi", "Sicredi Serenity"], ["Ello Print", "Ellos Galvânica"], ["Mayara", "Maquininha · Sicredi 59 · Mayara"],
  ["Conta Rebel Mode", "Conta G8 Gang Performace"], ["Point", "Pontual"], ["Dávila Aline", "Leci Nunes da Rosa"]];
DISTINTAS.forEach(([a, b]) => { const x = idDe(a), y = idDe(b); t("(c) "+a+" ≠ "+b, !!x && !!y && x!==y, x+" x "+y); t("(c) mesmaContaOficial nega: "+a+" x "+b, !mesmaContaOficial(a, b)); });
// crédito e débito da mesma maquininha: MESMA conta, muda só a forma (numerário)
const gc = contaOficial("CRÉDITO - GETNET - P", "credito"), gd = contaOficial("DÉBITO - GETNET - P", "debito");
t("(c) Getnet crédito e débito: mesma conta", !!gc && !!gd && gc.id===gd.id);
t("(c) Getnet crédito e débito: numerário diferente (CCP x CDP)", !!gc && !!gd && gc.numerario==="CCP" && gd.numerario==="CDP", (gc && gc.numerario)+" x "+(gd && gd.numerario));
const sc = contaOficial("Maquininha · Sicredi 59 · Vanessa", "credito"), sd = contaOficial("Maquininha · Sicredi 59 · Vanessa", "debito");
t("(c) Maquininha Sicredi 59 crédito e débito: mesma conta, numerário SCC x SCD", !!sc && !!sd && sc.id===sd.id && sc.numerario==="SCC" && sd.numerario==="SCD", (sc && sc.numerario)+" x "+(sd && sd.numerario));
// numerário pela forma, nas contas da empresa e nas de terceiros
[["CNPJ 34 · Sorelly Atacadista · Sicredi Sorelly 34", "pix", "PIX"], ["CNPJ 59 · Serenity · Sicredi Serenity", "pix", "PSS"], ["CNPJ 59 · Serenity · Link · Link 59", "link", "L59"], ["LINK - SICREDI - SERENITY - 59", "link", "L59"],
  ["CNPJ 46 · Mayz Comércio de Moda · Sicredi Shopping 46", "pix", "PXS"], ["CNPJ 34 · Sorelly Atacadista · Safra 34", "pix", "PBS"], ["CNPJ 67 · Axis · Sicredi Axis 67", "pix", "PSA"], ["PIX - ITAÚ - 59", "pix", "PIS"],
  ["Itaú Marco PJ", "pix", "DBI"], ["PIX - ITAÚ PF - MARCO ANTÔNIO", "pix", "PM"], ["Pontual", "pix", "PXB"], ["Point", "pix", "PA"], ["PIX - SANTANDER - ANAMARIA", "pix", "PXA"], ["PIX - CAIXA ECONÔMICA - ANAMARIA", "pix", "PAC"],
  ["Veridiana da Rosa", "pix_representante", "RP"], ["DINHEIRO", "dinheiro", "DIN"]
].forEach(([g, f, n]) => { const c = contaOficial(g, f); t("numerário "+n+": "+g+" ("+f+")", !!c && c.numerario===n, c ? c.numerario : "null"); });
t("texto vazio com forma dinheiro = Dinheiro", idDe("", "dinheiro")==="DINHEIRO");
t("texto vazio sem forma = não identificada", idDe("")===null && idDe(null)===null && !!motivoNaoIdentificada(""));
t("favorecido depois de ← fica guardado, sem criar conta", (contaOficial("Point ← PRIME BRUTOS LTDA") || {}).favorecido==="PRIME BRUTOS LTDA");

// ── tabela: ids e nomes únicos; o nome oficial resolve para a própria conta; cada numerário mora numa conta só (os genéricos RP, PS e PPP são compartilhados de propósito)
const ids = CONTAS_OFICIAIS.map((c) => c.id), nomes = CONTAS_OFICIAIS.map((c) => c.nome);
t("tabela: ids únicos", new Set(ids).size===ids.length);
t("tabela: nomes únicos", new Set(nomes).size===nomes.length);
const TIPOS = ["empresa", "fornecedor", "prestador", "representante", "sócio", "maquininha", "dinheiro"];
CONTAS_OFICIAIS.forEach((c) => {
  t("tabela: tipo válido em "+c.id, TIPOS.includes(c.tipo), c.tipo);
  t("tabela: o nome oficial \""+c.nome+"\" resolve para "+c.id, idDe(c.nome)===c.id, "deu "+idDe(c.nome)+" ("+motivoNaoIdentificada(c.nome)+")");
});
const dono = {};
CONTAS_OFICIAIS.forEach((c) => c.numerarios.forEach((n) => { if(!["RP", "PS", "PPP"].includes(n.cod)) (dono[n.cod] = dono[n.cod] || []).push(c.id); }));
Object.keys(dono).forEach((cod) => t("tabela: numerário "+cod+" em uma conta só", dono[cod].length===1, dono[cod].join(", ")));

// ── saída
const identificadas = mapa.filter((m) => m.id), naoId = mapa.filter((m) => !m.id);
const porConta = {};
identificadas.forEach((m) => { const p = porConta[m.id] = porConta[m.id] || {id:m.id, nome:m.nomeOficial, tipo:m.tipo, usos:0, grafias:0}; p.usos += m.usos; p.grafias++; });
const contasUsadas = Object.values(porConta).sort((a, b) => b.usos-a.usos);
console.log("Fonte das grafias: "+fonte);
console.log("\nContas oficiais usadas (usos · grafias · id · nome · tipo):");
contasUsadas.forEach((c) => console.log("  "+String(c.usos).padStart(4)+" · "+String(c.grafias).padStart(2)+" · "+c.id.padEnd(24)+" · "+c.nome+" · "+c.tipo));
console.log("\nNão identificáveis (usos · grafia · motivo):");
naoId.forEach((m) => console.log("  "+String(m.usos).padStart(4)+" · "+m.grafia+" · "+m.motivo));
if(falhas.length){ console.log("\nFALHAS:"); falhas.forEach((f) => console.log("  FALHA "+f)); }
console.log("\n"+grafias.length+" grafias → "+contasUsadas.length+" contas oficiais; "+naoId.length+" não identificáveis ("+naoId.reduce((s, m) => s+m.usos, 0)+" usos de "+mapa.reduce((s, m) => s+m.usos, 0)+"). Tabela oficial: "+CONTAS_OFICIAIS.length+" contas.");
console.log("Verificações: "+ok+" ok, "+falha+" falhou.");

if(saida){
  const json = {geradoEm:new Date().toISOString(), fonte:fonte, resumo:{grafias:grafias.length, contasOficiais:contasUsadas.length, naoIdentificaveis:naoId.length},
    mapa:mapa.map((m) => ({grafia:m.grafia, usos:m.usos, id:m.id, nomeOficial:m.nomeOficial})),
    naoIdentificaveis:naoId.map((m) => ({grafia:m.grafia, usos:m.usos, motivo:m.motivo})),
    contas:contasUsadas};
  fs.writeFileSync(saida, JSON.stringify(json, null, 2)+"\n", "utf8");
  console.log("Mapa gravado em "+saida);
}
process.exit(falha ? 1 : 0);

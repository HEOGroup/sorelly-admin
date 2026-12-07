// Teste da regra de vínculos dos numerários (domain/numerarios-vinculos.js). Dados sintéticos: não lê banco, não grava nada.
import { propostas, propostaMadeira, propostaPXH, propostasRefs, catalogoPor, vinculos, duplicados, provaRepresentante } from "../src/apps/montagem/domain/numerarios-vinculos.js";
let falhas = 0; const ok = (c, t) => { if (!c) { falhas++; console.log("FALHOU: " + t); } else console.log("ok: " + t); };

const cat = [
  {cod:"RP", nome:"Pix Representantes", tipo:"Pix", situacao:"Ativo", n90:488, banco:"Caixa Pix Representantes"},
  {cod:"PS", nome:"Pix Prestadores de Serviços", tipo:"Pix", situacao:"Ativo", n90:32, banco:"Caixa Pix Prestadores de Serviço"},
  {cod:"PI3", nome:"Pix Itaú 34", tipo:"Pix", situacao:"Ativo", n90:0, banco:"Itaú Empresas Sorelly Atacadista 34"},
  {cod:"PU3", nome:"Pix Unicred 34", tipo:"Pix", situacao:"Ativo", n90:0, banco:"Unicred 34"},
  {cod:"PCS", nome:"Pix Caixa Serenity", tipo:"Pix", situacao:"Ativo", n90:0, banco:"Caixa Econ Serenity"},
  {cod:"DEB", nome:"Débito Sicredi 34", tipo:"Débito em conta", situacao:"Ativo", n90:312, banco:"Sicredi 34"},
  {cod:"VELHO", nome:"Antigo", tipo:"Pix", situacao:"Inativo", n90:0, banco:""},
  {cod:"INT", nome:"Acerto", tipo:"Acerto loja", situacao:"Ativo", n90:0, banco:""},
  {cod:"SEM", nome:"Parado", tipo:"Pix", situacao:"Ativo", n90:0, banco:""}];
const dest = (id, nome, tipo, numerario, ativo) => ({id, nome, tipo, numerario, ativo: ativo !== false});
const cp = {
  destinos: [dest("a1", "Veridiana da Rosa", "PRESTADOR", ""), dest("a2", "Mayara", "PRESTADOR", ""), dest("a3", "Thalita Torazzi", "PRESTADOR", ""), dest("a4", "Nagela Hess", "PRESTADOR", ""),
    dest("a5", "Marciane", "PRESTADOR", ""), dest("a6", "Marciane", "REPRESENTANTE", "RP"), dest("a7", "Jessica Tobias", "PRESTADOR", ""),
    dest("a8", "Compufix - Franciele", "PRESTADOR", ""), dest("a9", "Telma - Fotografia Confraternização", "PRESTADOR", ""), dest("b1", "Thiago - Totem de fotos", "PRESTADOR", "SEM"),
    dest("x1", "Amanda de Oliveira Silva", "PRESTADOR", "PS"), dest("x1", "Amanda de Oliveira Silva", "PRESTADOR", "PS"), dest("z9", "Fantasma", "FORNECEDOR", "NAOEXISTE"), dest("z8", "Velho", "FORNECEDOR", "VELHO")],
  chaves: {"rep|Veridiana da Rosa Lemke Fausto": {nome:"Veridiana da Rosa Lemke Fausto", grupo:"rep"}, "rep|Thalita Torazzi Arndt": {nome:"Thalita Torazzi Arndt", grupo:"rep"},
    "rep|Nagela Eliney Hess": {nome:"Nagela Eliney Hess", grupo:"rep", chave:"chave-teste-nagela@exemplo.com"},
    "forn|Madeira Cor": {nome:"Madeira Cor", grupo:"forn", chave:"x"}, "prest|Higor": {nome:"Higor", grupo:"prest", chave:"x"}, "forn|Pontual": {nome:"Pontual", grupo:"forn", chave:"x"}, "forn|Pontual 2": {nome:"Pontual", grupo:"forn", chave:"y"}, "rep|Jessica Tobias da Silva": {nome:"Jessica Tobias da Silva", grupo:"rep"},
    "rep|Mayara Heloise Cruz de Almeida": {nome:"Mayara Heloise Cruz de Almeida", grupo:"rep"}, "rep|Marciane Silva de Castro": {nome:"Marciane Silva de Castro", grupo:"rep"}}};
const s = {cp, saldosContas: {contas: [{id:"itau_emp_34", nome:"Itaú Empresas 34", bloco:"34"}, {id:"unicred_34", nome:"Unicred 34", bloco:"34"}, {id:"caixa_59", nome:"Caixa 59", bloco:"59"}, {id:"safra", nome:"Safra", bloco:"59", numerario:"DEB"}]}};

const p = propostas(s, cat), por = (n) => p.find((x) => x.nome === n || x.id === n);
ok(por("Veridiana da Rosa").estado === "pronta", "Veridiana: 2 palavras provam, ficha única");
ok(por("Thalita Torazzi").estado === "pronta" && por("Jessica Tobias").estado === "pronta", "Thalita e Jessica: prova pela ficha de representante");
ok(por("Nagela Hess").estado === "retida" && /chave de teste/.test(por("Nagela Hess").motivo), "Nagela: identidade provada, mas RETIDA por chave de teste na ficha");
ok(por("Mayara").estado === "pendente" && /uma palavra/.test(por("Mayara").motivo), "Mayara: uma palavra só = pendente");
ok(por("Marciane").estado === "pendente", "Marciane: pendente (uma palavra e já existe como representante)");
ok(por("Compufix - Franciele").estado === "pronta" && por("Compufix - Franciele").cod === "PS", "Compufix: PS pronta");
ok(por("Telma - Fotografia Confraternização").estado === "pronta", "Telma: PS pronta");
ok(por("Thiago - Totem de fotos").estado === "pendente" && /outro numerário/.test(por("Thiago - Totem de fotos").motivo), "Thiago: já tem outro numerário, não troca sozinho");
ok(por("itau_emp_34").estado === "pronta" && por("unicred_34").estado === "pronta" && por("caixa_59").estado === "pronta", "Contas PI3, PU3, PCS prontas pelo banco ligado");
const catErrado = cat.map((l) => l.cod === "PU3" ? Object.assign({}, l, {banco: "Unicred 46"}) : l);
ok(propostas(s, catErrado).find((x) => x.id === "unicred_34").estado === "pendente", "Conta: banco do numerário não confere = pendente");
ok(propostas(s, cat.filter((l) => l.cod !== "RP")).filter((x) => x.cod === "RP").every((x) => x.estado === "pendente"), "RP fora do catálogo: tudo pendente");
const nomes = new Set(p.map((x) => x.nome)); ok(nomes.size === p.length, "sem proposta repetida");

const d = duplicados(cp);
ok(d.idsRepetidos.length === 1 && d.idsRepetidos[0].id === "x1", "Id repetido da Amanda detectado");
ok(d.nomes.some((x) => x.nome === "Marciane" && x.qtd === 2 && !x.mesmoId), "Marciane com dois destinos (ids diferentes)");
ok(d.nomes.some((x) => x.nome.startsWith("Amanda") && x.mesmoId), "Amanda: mesmo nome e MESMO id");
const sx = {cp: {destinos: [dest("x1", "Fulano", "PRESTADOR", ""), dest("x1", "Fulano", "PRESTADOR", "")], chaves: {}}, saldosContas: {contas: []}};
ok(propostas(sx, cat).every((x) => x.estado !== "pronta"), "nada fica pronto com id repetido");

const v = vinculos(s, cat);
ok(v.linhas.RP.vinculo === "Ligado" && v.linhas.RP.nBenef === 1, "RP: 1 vínculo ativo = Ligado");
ok(v.linhas.PS.vinculo === "Compartilhado", "PS: 2 vínculos = Compartilhado");
ok(v.linhas.DEB.vinculo === "Ligado" && v.linhas.DEB.nContas === 1, "DEB: ligado a 1 conta");
ok(v.linhas.PI3.vinculo === "Sem vínculo, parado", "PI3 sem vínculo e parado (não é erro)");
ok(v.linhas.INT.vinculo === "Interno" && v.linhas.SEM.vinculo === "Ligado", "interno separado; SEM ligado ao destino b1");
ok(v.linhas.VELHO.vinculo.startsWith("Inválido"), "numerário inativo com vínculo = inválido");
ok(v.invalidos.length === 1 && v.invalidos[0].cod === "NAOEXISTE", "código que não existe no catálogo é listado como inválido");
ok(!JSON.stringify(v).includes("chave\":"), "o espelho não carrega chave Pix");
ok(provaRepresentante(cp, "Ana").ok === false, "prova com nome curto falha");

// Madeira Cor, PXH e referências estáveis
const cat2 = cat.concat([{cod:"PMC", nome:"Pix - Madeira Cor", tipo:"Pix", situacao:"Ativo", n90:2, banco:"Caixa Pix Madeira Cor"}, {cod:"PXH", nome:"Caixa Econômica Habitação", tipo:"Pix", situacao:"Ativo", n90:1, banco:"Caixa Econômica Habitação"}]);
const s2 = Object.assign({}, s, {pf: {fornecedores: [{id:22, nome:"Madeira Cor", tipo:"prestador", tipoNeg:"Prestador"}]},
  ff: {contasBanc: [{id:"cxm", nome:"Conta Marcus — Caixa", banco:"Caixa", personaId:"marcus", ativo:true}, {id:"fhc", nome:"Conta FHC Tenda", banco:"Caixa", personaId:"marcus", ativo:true}],
       contas: [{id:"c37", descricao:"Caixa Habitação - Novo Prado 1005B", categoria:"IMOVEL", contaBancId:"cxm"}, {id:"c38", descricao:"Caixa Habitação - Novo Prado 1105B", categoria:"IMOVEL", contaBancId:"cxm"}]}});
const mad = propostaMadeira(s2, catalogoPor(cat2));
ok(mad.estado === "pronta" && mad.fornId === 22 && mad.chaveRef === "forn|Madeira Cor" && mad.cod === "PMC", "Madeira Cor: pronta, ligada ao fornecedor 22 de Negociações e à ficha forn|Madeira Cor");
ok(propostaMadeira(Object.assign({}, s2, {pf: {fornecedores: []}}), catalogoPor(cat2)).estado === "pendente", "Madeira Cor: sem cadastro único em Negociações = pendente");
const cpMad = {destinos: cp.destinos.concat([dest("m1", "Madeira Cor", "PRESTADOR", "PMC")]), chaves: cp.chaves};
ok(propostaMadeira(Object.assign({}, s2, {cp: cpMad}), catalogoPor(cat2)).estado === "feito", "Madeira Cor: se o destino já existe, não cria outro");
const px = propostaPXH(s2, catalogoPor(cat2));
ok(px.estado === "proposta" && px.id === "cxm" && /2 contas/.test(px.motivo), "PXH: proposta ligada à Conta Marcus — Caixa pelas 2 contas de habitação, NÃO à conta FHC Tenda");
ok(propostaPXH(Object.assign({}, s2, {ff: {contasBanc: s2.ff.contasBanc, contas: []}}), catalogoPor(cat2)).estado === "pendente", "PXH: sem contas de habitação pagas pela conta = pendente");
const s3 = Object.assign({}, s2, {ff: {contasBanc: s2.ff.contasBanc.map((c) => c.id === "cxm" ? Object.assign({}, c, {numerario: "PXH"}) : c), contas: s2.ff.contas}});
ok(vinculos(s3, cat2).linhas.PXH.nContas === 1 && /Familiar|Conta Marcus/.test(vinculos(s3, cat2).linhas.PXH.contas), "espelho: PXH aparece ligado à conta do Admin Familiar");
const refs = propostasRefs({cp: {destinos: [dest("p1", "Pontual", "FORNECEDOR", ""), dest("h1", "Higor", "PRESTADOR", ""), dest("q1", "Quem", "PRESTADOR", ""), dest("r1", "Pontual", "FORNECEDOR", "", false)], chaves: cp.chaves}});
ok(refs.find((x) => x.id === "h1").estado === "pronta" && refs.find((x) => x.id === "h1").chaveRef === "prest|Higor", "referência: nome idêntico e ficha única = pronta");
ok(refs.find((x) => x.id === "p1").estado === "pendente" && /2 fichas/.test(refs.find((x) => x.id === "p1").motivo), "referência: duas fichas com o mesmo nome = pendente");
ok(refs.find((x) => x.id === "q1").estado === "pendente" && !refs.find((x) => x.id === "r1"), "referência: sem ficha = pendente; destino inativo fora");
console.log(falhas ? "\n" + falhas + " FALHA(S)" : "\nTODOS OS TESTES PASSARAM");
process.exit(falhas ? 1 : 0);

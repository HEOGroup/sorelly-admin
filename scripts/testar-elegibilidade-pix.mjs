// Rodada 9 (18/12/2026): elegibilidade do Pix novo, nomes padrão, contexto e numerário. Dados INVENTADOS. Uso: node --import ./scripts/lib/alias-src.mjs scripts/testar-elegibilidade-pix.mjs
const E = await import("../src/apps/montagem/domain/elegibilidade-pix.js");
const { pixNovosInelegiveis } = await import("../src/server/trava-elegibilidade-pix.js");
const { dadosDaConta } = await import("../src/apps/montagem/lib/chave-da-parte.js");
let ok = 0, falha = 0; const t = (n, c, x) => { if (c) ok++; else { falha++; console.log("  FALHA " + n, x === undefined ? "" : JSON.stringify(x)); } };
const AL = "9b9b9b9b-1111-4222-8333-abcdefabcd";
const s = {
  saldosContas: { contas: [
    { id: "it34", nome: "Itaú Empresas 34", tipo: "PJ", bloco: "34", numerario: "PI3" }, { id: "cx34", nome: "Caixa Econômica 34", tipo: "PJ", bloco: "34", numerario: "PCX" },
    { id: "rot34", nome: "Sicredi Rotativo 34", tipo: "PJ", bloco: "34" }, { id: "ap34", nome: "Aplicação Sicredi", tipo: "CAIXA", bloco: "34" },
    { id: "sf59", nome: "Safra Serenity", tipo: "PJ", bloco: "59", numerario: "SPS" }, { id: "sf59g", nome: "Safra Serenity Conta Garantida", tipo: "PJ", bloco: "59" },
    { id: "itax", nome: "Itaú Empresas Axis 67", tipo: "PJ", bloco: "67" }, { id: "ho", nome: "Sicredi H&O App", tipo: "PJ", bloco: "HO", numerario: "PSH" },
    { id: "itm", nome: "Itaú Marco PJ", tipo: "PJ", bloco: "ITM", numerario: "DBI" }, { id: "ret", nome: "Retido Safra 34", tipo: "PJ", bloco: "BLOQ", bloqueada: true },
    { id: "semch", nome: "Stone 46", tipo: "PJ", bloco: "46", numerario: "PSM" } ] },
  px: { contas: ["it34", "cx34", "rot34", "sf59", "sf59g", "itax", "ho", "itm"].map((id, i) => ({ id: "PIX " + id, caixaId: id, chave: AL + String(10 + i), ativa: true })) },
  ff: {
    contasBanc: [
      { id: "cb1", nome: "Conta Fulano — Nubank", banco: "Nubank", personaId: "fulano", ativo: true, chavePix: "41999990001" },
      { id: "cb1r", nome: "Pix rev. Fulano", banco: "Nubank", personaId: "fulano", ativo: true, chavePix: "41999990001" },
      { id: "cb2", nome: "Conta Fulano — Sicredi", banco: "Sicredi", personaId: "fulano", ativo: true },
      { id: "cbm2", nome: "Itaú Black M2", banco: "Itaú", personaId: "fulano", ativo: true, semPix: true, chavePix: "41999990009" },
      { id: "cb3", nome: "Conta Beltrana - Santander", banco: "Santander", personaId: "beltrana", ativo: true, chavePix: "41999990002" },
      { id: "cb4", nome: "Conta Beltrana - Itaú", banco: "Itaú", personaId: "beltrana", ativo: true, chavePix: AL + "77" },
      { id: "cb5", nome: "Conta Beltrana - Caixa", banco: "Caixa", personaId: "beltrana", ativo: true, chavePix: "41999990003", numerario: "PAC", numerarioNome: "Pix - Caixa Econômica - Beltrana" },
      { id: "cbp", nome: "Conta G8 Oficina", banco: "Bradesco", personaId: "fulano", prestadorId: "pr1", ativo: true },
      { id: "cbg", nome: "Conta Zelia Beltrana", banco: "Bradesco", personaId: "beltrana", prestadorId: "pr2", ativo: true },
      { id: "cbe", nome: "Conta Encerrado", banco: "Inter", personaId: "fulano", prestadorId: "pr3", ativo: true },
      { id: "cbs", nome: "Conta Sem Chave", banco: "Inter", personaId: "fulano", prestadorId: "pr4", ativo: true },
      { id: "cbmp", nome: "Pix rev. Marco", banco: "Itaú", personaId: "marco", ativo: true, chavePix: "41999990005" } ],
    prest: [{ id: "pr1", nome: "68 Oficina", responsavelId: "fulano", ativo: true, chavePix: "33.333.333/0001-33" }, { id: "pr2", nome: "Zelia Beltrana", responsavelId: "beltrana", ativo: true, chavePix: "41999990004", favorecido: "Maicon" },
      { id: "pr3", nome: "Encerrado", responsavelId: "fulano", ativo: false, chavePix: "41999990006" }, { id: "pr4", nome: "Sem Chave", responsavelId: "fulano", ativo: true }],
    personas: [] },
  pr: { pessoasCasa: [{ id: "c1", nome: "Produtora Um", destinoId: "dprod" }] },
  cp: { chaves: {}, func: {}, destinos: [
    { id: "d34", nome: "CNPJ 34 · Sorelly Atacadista", tipo: "CNPJ", ativo: true, cnpjId: "34" }, { id: "d59", nome: "CNPJ 59 · Serenity", tipo: "CNPJ", ativo: true, cnpjId: "59" },
    { id: "dfu", nome: "Fulano", tipo: "FAMILIA", ativo: true, personaId: "fulano", numerario: "PXM", numerarioNome: "Pix - Fulano - PF" },
    { id: "dbe", nome: "Beltrana", tipo: "FAMILIA", ativo: true, personaId: "beltrana", numerario: "PXA", numerarioNome: "Pix - Santander - Beltrana" },
    { id: "dma", nome: "Marco Antonio", tipo: "FAMILIA", ativo: true, personaId: "marco", numerario: "PM", numerarioNome: "Pix - Itaú PF - Marco" },
    { id: "dprod", nome: "Produtora Um", tipo: "PRESTADOR", ativo: true, numerario: "PS", chavePix: "41999990010" },
    { id: "dprest", nome: "Prestador Comum", tipo: "PRESTADOR", ativo: true, chavePix: "41999990011" },
    { id: "dmad", nome: "Marcenaria", tipo: "PRESTADOR", ativo: true, numerario: "PMC", numerarioNome: "Pix Marcenaria", chavePix: "41999990012" },
    { id: "drep", nome: "Representante Prestadora", tipo: "PRESTADOR", ativo: true, numerario: "RP", chavePix: "41999990013" },
    { id: "drep2", nome: "Representante Dois", tipo: "REPRESENTANTE", ativo: true },
    { id: "dfam", nome: "68 Oficina", tipo: "PRESTADOR", ativo: true, personaId: "fulano", numerario: "PXD", chavePix: "33.333.333/0001-33" },
    { id: "dforn", nome: "Fornecedor X", tipo: "FORNECEDOR", ativo: true, numerario: "PFX", numerarioNome: "Pix Fornecedor X", chavePix: "41999990014" },
    { id: "dexc", nome: "Exceção", tipo: "PRESTADOR", ativo: true, numerario: "PZZ", numerarioNome: "Pix Exceção", numerarioFixo: true, personaId: "fulano" },
    { id: "denc", nome: "Encerrado", tipo: "PRESTADOR", ativo: false, chavePix: "41999990015" } ] },
};
const nums = E.mapaNumerarios({ linhas: ["PI3", "SPS", "PSH", "DBI", "PSM", "PXM", "PXA", "PM", "PAC", "PS", "PPP", "RP", "PMC", "PFX"].map((c) => ({ cod: c, pdv: "Sim", situacao: "Ativo" })).concat([{ cod: "PCX", pdv: "Não", situacao: "Ativo" }]) });
const sc = (id) => s.saldosContas.contas.find((c) => c.id === id), cb = (id) => s.ff.contasBanc.find((c) => c.id === id), d = (id) => s.cp.destinos.find((x) => x.id === id);

console.log("1) Nomes das contas da empresa");
t("Itaú • 34 • Sorelly", E.nomeContaEmpresaPix(sc("it34")) === "Itaú • 34 • Sorelly", E.nomeContaEmpresaPix(sc("it34")));
t("Safra • 59 • Serenity", E.nomeContaEmpresaPix(sc("sf59")) === "Safra • 59 • Serenity");
t("Sicredi • H&O", E.nomeContaEmpresaPix(sc("ho")) === "Sicredi • H&O", E.nomeContaEmpresaPix(sc("ho")));
t("Itaú • Marco PJ", E.nomeContaEmpresaPix(sc("itm")) === "Itaú • Marco PJ");
console.log("2) Elegibilidade das contas da empresa");
t("conta comum entra", E.contaEmpresaPix(s, sc("it34"), nums).ok);
t("H&O entra com PSH", E.contaEmpresaPix(s, sc("ho"), nums).ok && E.contaEmpresaPix(s, sc("ho"), nums).numerario === "PSH");
t("Marco PJ entra", E.contaEmpresaPix(s, sc("itm"), nums).ok);
t("numerário invisível no PDV fica fora", /invisível no PDV/.test(E.contaEmpresaPix(s, sc("cx34"), nums).motivo));
t("sem a cópia dos numerários a tela não barra pelo PDV", E.contaEmpresaPix(s, sc("cx34"), null).ok);
t("Rotativo fora", !E.contaEmpresaPix(s, sc("rot34"), nums).ok);
t("Conta Garantida fora", !E.contaEmpresaPix(s, sc("sf59g"), nums).ok);
t("caixa interno fora", !E.contaEmpresaPix(s, sc("ap34"), nums).ok);
t("sem numerário fora", /Sem numerário/.test(E.contaEmpresaPix(s, sc("itax"), nums).motivo));
t("sem chave ligada fora", /Sem chave/.test(E.contaEmpresaPix(s, sc("semch"), nums).motivo));
t("bloqueada fora, sem mexer no bloqueio", !E.contaEmpresaPix(s, sc("ret"), nums).ok && sc("ret").bloqueada === true);
console.log("3) Sócios e família");
t("Nubank • Fulano", E.nomeContaFamiliaPix(s, d("dfu"), cb("cb1")) === "Nubank • Fulano");
t("Itaú • Marco PF (nunca Marco PJ nem Marcus)", E.nomeContaFamiliaPix(s, d("dma"), cb("cbmp")) === "Itaú • Marco PF");
t("conta sem chave fora", !E.contaFamiliaPix(s, d("dfu"), cb("cb2"), nums).ok);
t("M2 (não recebe Pix) fora", !E.contaFamiliaPix(s, d("dfu"), cb("cbm2"), nums).ok);
t("conta pessoal sem numerário próprio fora (Itaú com numerário do Santander)", /numerário próprio/.test(E.contaFamiliaPix(s, d("dbe"), cb("cb4"), nums).motivo));
t("conta pessoal com numerário próprio entra", E.contaFamiliaPix(s, d("dbe"), cb("cb5"), nums).numerario === "PAC");
let sel = E.contasPessoaisDoSocio(s, d("dfu"), nums);
t("duas contas com a mesma instrução = uma opção", sel.length === 1 && sel[0].cb.id === "cb1" && sel[0].iguais[0] === "Pix rev. Fulano", sel.map((x) => x.nome));
sel = E.contasPessoaisDoSocio(s, d("dbe"), nums);
t("contas diferentes do mesmo sócio não se juntam", sel.length === 2, sel.map((x) => x.nome));
console.log("4) Prestadores da família");
t("Fulano • 68 Oficina (nome do cadastro do prestador, não o da conta)", E.nomeContaFamiliaPix(s, d("dfu"), cb("cbp")) === "Fulano • 68 Oficina", E.nomeContaFamiliaPix(s, d("dfu"), cb("cbp")));
t("Beltrana • Zelia (sem repetir o nome do sócio)", E.nomeContaFamiliaPix(s, d("dbe"), cb("cbg")) === "Beltrana • Zelia", E.nomeContaFamiliaPix(s, d("dbe"), cb("cbg")));
t("numerário herdado do sócio, com banco diferente", E.contaFamiliaPix(s, d("dbe"), cb("cbg"), nums).ok && E.contaFamiliaPix(s, d("dbe"), cb("cbg"), nums).numerario === "PXA");
t("prestador encerrado fora", /encerrado/.test(E.contaFamiliaPix(s, d("dfu"), cb("cbe"), nums).motivo));
t("prestador sem chave: chave pendente", E.contaFamiliaPix(s, d("dfu"), cb("cbs"), nums).motivo === "Chave Pix pendente");
t("destino de prestador = o mesmo vínculo do prestador da família", (E.prestFamDoDestinoPix(s, d("dfam")) || {}).id === "pr1");
let dc = dadosDaConta(s, "Beltrana · Conta Zelia Beltrana", { destinoId: "dbe", contaId: "cbg", contaOrigem: "ff.cb" });
t("beneficiário = titular da conta quando cadastrado", dc && dc.empresa === "Maicon", dc);
console.log("5) Contexto e numerário");
const nc = (id) => E.numerarioDoContexto(s, d(id)).cod, cx = (id) => E.contextoDoDestino(s, d(id));
t("Produção Casa → PPP (cadastro dizia PS)", cx("dprod") === "producao" && nc("dprod") === "PPP");
t("prestador da Sorelly sem numerário → PS", cx("dprest") === "prestador" && nc("dprest") === "PS");
t("prestador com numerário específico fica", nc("dmad") === "PMC");
t("representante paga por cadastro de prestador → grupo e RP", cx("drep") === "representante" && nc("drep") === "RP");
t("representante sem numerário → RP", nc("drep2") === "RP");
t("prestador da família → numerário do sócio", cx("dfam") === "prestador-familia" && nc("dfam") === "PXM");
t("fornecedor → o individual", nc("dforn") === "PFX");
t("exceção da Diretoria vale", nc("dexc") === "PZZ");
t("a mensagem guarda o numerário do contexto", (dadosDaConta(s, "Sorelly · Produtora Um", { destinoId: "dprod" }) || {}).numerario === "Pix Produção de Peças", dadosDaConta(s, "Sorelly · Produtora Um", { destinoId: "dprod" }));
t("representante sem chave: aviso, não some", E.destinoPix(s, d("drep2"), nums).semChave === true);
t("cadastro encerrado fora", !E.destinoPix(s, d("denc"), nums).ok);
console.log("6) Janela das dívidas");
t("atrasada de um ano entra", E.dividaNaJanela("2025-11-10", "2026-12-18"));
t("mês atual entra", E.dividaNaJanela("2026-12-30", "2026-12-18"));
t("próximo mês fora no dia 18", !E.dividaNaJanela("2027-01-05", "2026-12-18"));
t("próximo mês entra faltando 10 dias", E.dividaNaJanela("2027-01-05", "2026-12-21"));
t("dois meses à frente nunca", !E.dividaNaJanela("2027-02-05", "2026-12-30"));
console.log("7) Gravação no servidor");
const g = { dp_1: { status: "fila", divisoes: [] }, dp_2: { status: "direcionado", divisoes: [{ destinoId: "d34", conta: "Caixa Econômica 34", via: "pix" }] }, dp_3: { status: "fila", divisoes: [] }, dp_4: { status: "fila", divisoes: [] } };
const n = { dp_1: { status: "direcionado", divisoes: [{ destinoId: "d59", conta: "Safra Serenity Conta Garantida", via: "pix" }] }, dp_2: { status: "direcionado", divisoes: [{ destinoId: "d34", conta: "Caixa Econômica 34", via: "pix" }], obs: "mudou outra coisa" },
  dp_3: { status: "direcionado", divisoes: [{ destinoId: "d34", conta: "Itaú Empresas 34", via: "pix" }, { destinoId: "dfu", conta: "Itaú Black M2", via: "pix" }] }, dp_4: { status: "direcionado", divisoes: [{ destinoId: "d59", conta: "Link · Safra", via: "link" }, { destinoId: "d34", conta: "Itaú Empresas 34", via: "pix" }] } };
const fora = pixNovosInelegiveis(s, g, n, Object.keys(n), nums);
t("Garantida recusada e pedido volta à fila", fora.some((x) => x.k === "dp_1") && n.dp_1.status === "fila");
t("Pix já gravado em conta hoje indisponível continua (histórico)", !fora.some((x) => x.k === "dp_2") && n.dp_2.obs === "mudou outra coisa");
t("M2 recusado mesmo com outra divisão boa", fora.some((x) => x.k === "dp_3") && /não recebe Pix/.test(fora.find((x) => x.k === "dp_3").motivo));
t("link e conta elegível passam", !fora.some((x) => x.k === "dp_4") && n.dp_4.status === "direcionado");
console.log(ok + " certos, " + falha + " falhas"); process.exit(falha ? 1 : 0);

// ACERTO LANÇADO À MÃO × DEVMASTER (29/12/2026, Marcus). SÓ LEITURA (API 2: dmaam clientes, dmafi condicionais, dmach notas).
//   buscarRevendedoras  → a lista da janela: por nome (parte, sem acento, fora de ordem), código da cliente ou número da condicional
//   dadosDaRevendedora  → todas as condicionais dela, com tipo, situação, vendido e representante, e as notas perto do atendimento
//   conferirNaDevmaster → a conferência que a janela pede antes de salvar e que o servidor repete na gravação (trava-manual.js). A importação em lote usa esta mesma função.
// Ativas saem da cópia do banco (sorelly.dm_cond, atualizada a cada 2 minutos em horário comercial): resposta na hora. Encerradas e a conferência leem a DevMaster ao vivo.
import { consulta } from "@/server/db";
import { todasAsPaginas } from "@/server/devmaster2";
import { clientesPorNome } from "@/server/kits-novos-devmaster";
import { nomeNormal, tiposDasCondicionais, vendedores } from "@/server/revendedoras";
import { cod6, conferirManual, ehDeKit, limpaNome, mesmaRep, numero, numerosDe } from "@/apps/montagem/domain/acerto-condicionais";

const CAMPOS = ["afi_codigo", "afi_cliente", "afi_vendedor", "afi_status", "afi_data", "afi_prevdevol", "afi_dtfechamento", "afi_qtditens", "afi_valorvendido", "afi_xreposicao"];
const s = (v) => String(v == null ? "" : v).trim(), d10 = (v) => s(v).slice(0, 10), n2 = (v) => Math.round((Number(v) || 0) * 100) / 100;

async function representantes() {
  const [r, v] = await Promise.all([consulta("select conteudo->'config'->'representantes' as reps from sorelly.estado_modulo where modulo = 'agend'", []), vendedores()]);
  const reps = ((r.rows[0] && r.rows[0].reps) || []).filter((x) => x && x.codigo).map((x) => ({ codigo: s(x.codigo), nome: s(x.nome), grupo: x.grupo || "" }));
  const nome = (c) => { const x = reps.find((y) => y.codigo === s(c)); return x ? nomeNormal(x.nome) : v.get(s(c)) || s(c); };
  return { reps, nome };
}
// O tipo sai da mesma regra da ficha (tiposDasCondicionais). Ela compara as condicionais que correram juntas: as abertas entre si e as que fecharam no mesmo dia entre si.
function montar(linhas, nomeRep) {
  const grupos = new Map(), tipos = new Map();
  linhas.map((x) => ({ ...x, afi_codigo: s(x.afi_codigo), afi_vendedor: s(x.afi_vendedor) })).forEach((x) => { const k = s(x.afi_cliente) + "|" + (s(x.afi_status) === "A" ? "A" : d10(x.afi_dtfechamento) || "x" + x.afi_codigo); (grupos.get(k) || grupos.set(k, []).get(k)).push(x); });
  grupos.forEach((l) => tiposDasCondicionais(l).forEach((t, c) => tipos.set(c, t)));
  return linhas.map((x) => { const n = s(x.afi_codigo); return { n, cliente: s(x.afi_cliente), tipo: tipos.get(n) || "", st: s(x.afi_status), emissao: d10(x.afi_data), fech: d10(x.afi_dtfechamento), rep: s(x.afi_vendedor), repNome: nomeRep(x.afi_vendedor), pecas: Number(x.afi_qtditens) || 0, vendido: n2(x.afi_valorvendido) }; })
    .sort((a, b) => b.emissao.localeCompare(a.emissao) || b.n.localeCompare(a.n));
}

const SEM_AC = "translate(upper(nome), 'ÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇÑ', 'AAAAAEEEEIIIIOOOOOUUUUCN')";
export async function buscarRevendedoras({ q, encerradas = false, rep = "" }) {
  const texto = s(q).slice(0, 80), dg = texto.replace(/\D/g, ""), soNum = !!dg && !/[^\d\s.-]/.test(texto);
  if (soNum ? numero(dg).length > 6 : texto.length < 3) return { itens: [], aviso: soNum ? "Este número não é de condicional nem de cliente da DevMaster" : "" };
  const termos = limpaNome(texto).split(" ").filter(Boolean), R = await representantes();
  let linhas = [], nomes = new Map(), soEsta = "";
  if (!encerradas) {
    const col = "codigo as afi_codigo, cliente as afi_cliente, vendedor as afi_vendedor, status as afi_status, data as afi_data, prevdevol as afi_prevdevol, dtfechamento as afi_dtfechamento, qtditens as afi_qtditens, xreposicao as afi_xreposicao";
    const alvo = soNum ? "select codigo from sorelly.dm_cliente where codigo = $1 union select cliente from sorelly.dm_cond where status = 'A' and (codigo = $1 or (length($2::text) >= 4 and codigo like '%' || $2::text || '%'))"
      : "select codigo from sorelly.dm_cliente where " + SEM_AC + " like all($1::text[])";
    const p = soNum ? [cod6(dg), numero(dg)] : [termos.map((t) => "%" + t.toUpperCase().replace(/[%_\\]/g, "") + "%")];
    linhas = (await consulta("select " + col + " from sorelly.dm_cond where status = 'A' and cliente in (" + alvo + ") limit 1500", p)).rows;
    const cl = [...new Set(linhas.map((x) => s(x.afi_cliente)))]; if (cl.length) (await consulta("select codigo, nome from sorelly.dm_cliente where codigo = any($1::text[])", [cl])).rows.forEach((x) => nomes.set(s(x.codigo), nomeNormal(x.nome)));
  } else {
    let cods = [];
    if (soNum) { const [a, c] = await Promise.all([todasAsPaginas("dmafi", { filtro: { afi_codigo: cod6(dg) }, campos: ["afi_codigo", "afi_cliente"] }), todasAsPaginas("dmaam", { filtro: { aam_codigo: cod6(dg) }, campos: ["aam_codigo"] })]); cods = [...new Set(a.map((x) => s(x.afi_cliente)).concat(c.map((x) => s(x.aam_codigo))))]; }
    else { const todos = await clientesPorNome(); for (const [nm, l] of todos) if (termos.every((t) => nm.includes(t))) l.forEach((x) => cods.push([nm.startsWith(termos.join(" ")) ? 0 : 1, nm, s(x.aam_codigo)])); cods = cods.sort((a, b) => a[0] - b[0] || a[1].localeCompare(b[1])).slice(0, 25).map((x) => x[2]); }
    if (cods.length) { const desde = new Date(Date.now() - 400 * 864e5).toISOString().slice(0, 10); const filtro = { afi_cliente: { in: cods }, afi_status: { ne: "A" } }; if (!soNum) filtro.afi_data = { gte: desde };
      const [l, c] = await Promise.all([todasAsPaginas("dmafi", { filtro, campos: CAMPOS }), todasAsPaginas("dmaam", { filtro: { aam_codigo: { in: cods } }, campos: ["aam_codigo", "aam_nome"] })]); linhas = l; c.forEach((x) => nomes.set(s(x.aam_codigo), nomeNormal(x.aam_nome))); }
  }
  let itens = montar(linhas, R.nome).filter(ehDeKit);
  if (soNum) { soEsta = numero(dg); const exata = itens.filter((x) => numero(x.n) === soEsta || numero(x.cliente) === soEsta); itens = exata.length ? exata : itens.filter((x) => x.n.includes(soEsta)); }
  const comeca = termos.join(" "), minha = (x) => (rep && mesmaRep(R.reps, x.rep, rep) ? 0 : 1), nm = (x) => limpaNome(nomes.get(x.cliente));
  const grupoMinha = new Map(); itens.forEach((x) => grupoMinha.set(x.cliente, Math.min(grupoMinha.get(x.cliente) ?? 1, minha(x))));
  itens.sort((a, b) => grupoMinha.get(a.cliente) - grupoMinha.get(b.cliente) || (nm(a).startsWith(comeca) ? 0 : 1) - (nm(b).startsWith(comeca) ? 0 : 1) || nm(a).localeCompare(nm(b)) || a.cliente.localeCompare(b.cliente) || (encerradas ? b.fech.localeCompare(a.fech) : 0) || b.emissao.localeCompare(a.emissao));
  const conta = {}; if (encerradas && !soNum) itens = itens.filter((x) => (conta[x.cliente] = (conta[x.cliente] || 0) + 1) <= 4);   // as 4 últimas de cada; todas aparecem depois de escolher a revendedora
  return { itens: itens.slice(0, 40).map((x) => ({ cod: x.cliente, nome: nomes.get(x.cliente) || "", n: x.n, tipo: x.tipo, st: x.st, emissao: x.emissao, fech: x.fech, rep: x.rep, repNome: x.repNome, minha: !!rep && mesmaRep(R.reps, x.rep, rep) })), mais: itens.length > 40 };
}

export async function dadosDaRevendedora(cod, atendimento) {
  const c = cod6(cod), dt = /^\d{4}-\d{2}-\d{2}$/.test(atendimento || "") ? atendimento : "", mais = (k) => new Date(Date.parse(dt + "T12:00:00Z") + k * 864e5).toISOString().slice(0, 10);
  const [cli, l, R, notas] = await Promise.all([todasAsPaginas("dmaam", { filtro: { aam_codigo: c }, campos: ["aam_codigo", "aam_nome"] }), todasAsPaginas("dmafi", { filtro: { afi_cliente: c }, campos: CAMPOS }), representantes(),
    dt ? todasAsPaginas("dmach", { filtro: { ach_cliente: c, ach_datafat: { between: [mais(-1) + "T00:00:00", mais(10) + "T23:59:59"] } }, campos: ["ach_codigo", "ach_datafat", "ach_valormerc", "ach_valortotal"] }) : []]);
  return { cliente: cli[0] ? { cod: s(cli[0].aam_codigo), nome: nomeNormal(cli[0].aam_nome) } : null, lista: montar(l, R.nome), reps: R.reps, notas: notas.map((x) => ({ n: s(x.ach_codigo), data: d10(x.ach_datafat), venda: n2(x.ach_valormerc), acerto: n2(x.ach_valortotal) })) };
}
// Lança erro 503 se a DevMaster não responder: sem ela, nada é gravado.
export async function conferirNaDevmaster(f) {
  if (!numero(f.codRev)) return conferirManual(f, { cliente: null });
  const usa = numerosDe(f.conds).concat(numerosDe(f.novas)), D = await dadosDaRevendedora(f.codRev, "");
  const faltam = usa.filter((n) => numero(n).length <= 6 && !D.lista.some((x) => x.n === n)), outras = {};
  if (faltam.length) {
    const l = await todasAsPaginas("dmafi", { filtro: { afi_codigo: { in: faltam } }, campos: ["afi_codigo", "afi_cliente", "afi_data"] }), cs = [...new Set(l.map((x) => s(x.afi_cliente)).filter(Boolean))];
    const nm = new Map((cs.length ? await todasAsPaginas("dmaam", { filtro: { aam_codigo: { in: cs } }, campos: ["aam_codigo", "aam_nome"] }) : []).map((x) => [s(x.aam_codigo), nomeNormal(x.aam_nome)]));
    l.forEach((x) => { outras[s(x.afi_codigo)] = { cliente: s(x.afi_cliente), nome: nm.get(s(x.afi_cliente)) || "outra cliente", emissao: d10(x.afi_data) }; });
  }
  return conferirManual(f, { cliente: D.cliente, lista: D.lista, reps: D.reps, outras });
}
// IMPORTAÇÃO EM LOTE (29/12/2026): os mesmos dados de dadosDaRevendedora para muitas clientes de uma vez (só leitura). → {bases:{cod:{cliente, lista, reps}}, donos:{numero: cod}, outras, reps}
export async function basesEmLote(numeros, codigos, desde = "2026-01-01") {
  const partes = (l, n) => { const o = []; for (let i = 0; i < l.length; i += n) o.push(l.slice(i, i + n)); return o; }, par = async (ls, f) => { const o = []; for (const g of partes(ls, 4)) o.push(...(await Promise.all(g.map(f))).flat()); return o; };
  const R = await representantes(), donos = {}, emis = {}; (await par(partes([...new Set(numeros)], 150), (l) => todasAsPaginas("dmafi", { filtro: { afi_codigo: { in: l } }, campos: ["afi_codigo", "afi_cliente", "afi_data"] }))).forEach((x) => { donos[s(x.afi_codigo)] = s(x.afi_cliente); emis[s(x.afi_codigo)] = d10(x.afi_data); });
  const cods = [...new Set(codigos.map(cod6).concat(Object.values(donos)))].filter(Boolean), nomes = {}, bases = {};
  const [cl, cd] = await Promise.all([par(partes(cods, 150), (l) => todasAsPaginas("dmaam", { filtro: { aam_codigo: { in: l } }, campos: ["aam_codigo", "aam_nome"] })), par(partes(cods, 60), (l) => todasAsPaginas("dmafi", { filtro: { afi_cliente: { in: l }, afi_data: { gte: desde } }, campos: CAMPOS }))]);
  cl.forEach((x) => { nomes[s(x.aam_codigo)] = nomeNormal(x.aam_nome); }); const porCli = {}; montar(cd, R.nome).forEach((x) => { (porCli[x.cliente] = porCli[x.cliente] || []).push(x); });
  cods.forEach((c) => { bases[c] = { cliente: nomes[c] ? { cod: c, nome: nomes[c] } : null, lista: porCli[c] || [], reps: R.reps }; });
  const outras = {}; Object.keys(donos).forEach((n) => { outras[n] = { cliente: donos[n], nome: nomes[donos[n]] || "outra cliente", emissao: emis[n] }; });
  return { bases, donos, outras, reps: R.reps };
}

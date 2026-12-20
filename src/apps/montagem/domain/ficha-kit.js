// Sorelly Admin · montagem — domain/ficha-kit.js
// FICHA DE IMPRESSÃO DA MONTAGEM (19/12/2026, Marcus). Conta pura: recebe o resultado de simular() (o MESMO que a tela mostra) e devolve o texto HTML da folha. Não lê banco, não chama DevMaster e não grava nada.
// Uma só fórmula para tela, Montadora e PDF: as quantidades (Mandar) e as classes (Pouco, Normal, Muito) vêm de recomendarKit; aqui só se organiza o que já foi calculado.
// Ordem da folha: 1 Anéis por tamanho · 2 Detalhe · 3 Tipos · 4 Pedidos · 5 O que ela vende / quer · 6 Rodapé (identificação, preços e valor do kit).
// Cores: verde = Muito (bom giro), vermelho = Pouco (baixo giro), 🔥 = os dois melhores. Anéis por tamanho não têm classe: verde com mais de 20% vendido e 10 peças enviadas.
// Formato: "P" = A4 em pé, 1 ficha por página · "L" = A4 paisagem, 2 fichas por página.

export const FICHAS_POR_PAGINA = { P: 1, L: 2 };
const ORDEM = ["brincos", "colares", "aneis", "select", "pulseiras", "conjuntos", "trios", "infantil", "masculino", "tornozeleiras"];
const NOME = { brincos: "Brincos", colares: "Colares e chokers", aneis: "Anéis", select: "Brincos BB", pulseiras: "Pulseiras", conjuntos: "Conjuntos", trios: "Trios de argolas", infantil: "Infantil", masculino: "Masculino", tornozeleiras: "Tornozeleiras" };
const CURTO = { brincos: "brincos", colares: "colares", aneis: "anéis", select: "BB", pulseiras: "pulseiras", conjuntos: "conjuntos", trios: "trios", infantil: "infantil", masculino: "masculino", tornozeleiras: "tornozeleiras" };
const MIN_VENDA_METAL = 3;   // dividir ouro/prata pelo vendido só com 3 ou mais peças vendidas nesses dois metais (hipótese)
const MIN_ENV_BAIXO = 5;   // categorias de baixo volume (trios, conjuntos, tornozeleiras, braceletes): 5 enviadas já dá leitura inicial (21/12/2026, hipótese)
const MIN_ENV = 10;   // menos de 10 enviadas = "Pouco relatório": vai no fim e não ganha cor

export const esc = (s) => String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const reais = (v) => "R$ " + Number(v || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const pc = (v, e) => (e > 0 ? Math.round((100 * v) / e) : null), pct = (v, e) => (e > 0 ? pc(v, e) + "%" : "-");
const maiuscula = (s) => String(s || "").charAt(0).toUpperCase() + String(s || "").slice(1);

// ---------- O QUE ELA QUER (respostas do app) ----------
/** resp = respostas do app (objeto) · em = data da resposta. Devolve {quer:[[rótulo, texto]], pedidos:[texto], naoQuer:[ids]}. */
export function lerPreferencias(resp, em, agora = Date.now()) {
  const r = resp && typeof resp === "object" ? resp : {};
  if (!Object.keys(r).length) return { quer: [["Resposta", "Ainda não respondeu as preferências no app"]], pedidos: [], naoQuer: [], respondeu: false };
  const dt = em ? new Date(em) : null, ds = dt ? String(dt.getDate()).padStart(2, "0") + "/" + String(dt.getMonth() + 1).padStart(2, "0") : "", velha = dt && agora - dt.getTime() > 21 * 864e5;
  const gp = [["anéis", r.aneis], ["colares", r.colares], ["pulseiras", r.pulseira], ["brincos", r.brincos], ["BB", r["brincos-select"]]].filter(([, v]) => v && typeof v.goldPercent === "number");
  const todos = gp.length && gp.every(([, v]) => v.goldPercent === gp[0][1].goldPercent);
  const metal = !gp.length ? null : todos ? (gp[0][1].goldPercent === 50 ? "Metade ouro" : gp[0][1].goldPercent + "% ouro") : "Ouro: " + gp.map(([n, v]) => n + " " + v.goldPercent + "%").join(", ");
  const sel = (k, nome) => { const v = r[k]; if (!v || !v.selling) return null; const m = v.metal && v.metal !== "Ouro + Prata" ? " " + String(v.metal).toLowerCase() : "", mo = (v["modelos-preferidos"] || []).map((x) => String(x).toLowerCase()); return nome + m + (mo.length ? " (" + mo.join(", ") + ")" : ""); };
  const tam = [sel("conjunto", "conjunto"), sel("infantil", "infantil"), sel("masculino", "masculino"), sel("tornozeleira", "tornozeleira"), sel("bracelete", "bracelete"), sel("kit-apoio", "apoio"), sel("flanela", "flanela"), sel("pingentes-avulsos", "pingente avulso")].filter(Boolean);
  const cf = r["colar-filhos"] || {}, cfl = Object.keys(cf).filter((k) => k !== "images").map((k) => k + (cf[k] && cf[k] !== "Ouro + Prata" ? " " + String(cf[k]).toLowerCase() : ""));
  const cl = r["colar-de-letras"] || {}, L = Object.keys(cl).filter((k) => k !== "images"), lt = (m) => L.filter((k) => cl[k] === m).join(", ");
  const letras = L.length ? [lt("Ouro + Prata") && lt("Ouro + Prata") + (L.some((k) => cl[k] !== "Ouro + Prata") ? " ouro e prata" : " (ouro e prata)"), lt("Ouro") && lt("Ouro") + " ouro", lt("Prata") && lt("Prata") + " prata"].filter(Boolean).join("; ") : null;
  const NAO = [["conjunto", "conjunto", "conjuntos"], ["infantil", "infantil", "infantil"], ["masculino", "masculino", "masculino"], ["tornozeleira", "tornozeleira", "tornozeleiras"], ["bracelete", "bracelete", null], ["kit-apoio", "apoio", null], ["flanela", "flanela", null], ["pingentes-avulsos", "pingente avulso", null]].filter(([k]) => r[k] && r[k].selling === false);
  const quer = [];
  if (velha) quer.push(["Resposta", "Resposta de " + ds]);
  if (metal) quer.push(["Metal", metal]); if (tam.length) quer.push(["Também vende", tam.join(", ")]); if (letras) quer.push(["Letras", letras]); if (cfl.length) quer.push(["Filhos", cfl.join(" · ")]);
  const pedidos = r.observacoes ? [String(r.observacoes).replace(/\s+/g, " ").trim()].filter(Boolean) : [];
  return { quer, pedidos, naoQuerLista: NAO, velha, respondeu: true };
}

/** Tudo o que ela respondeu no app, por assunto, para a ficha de preferências (revendedora sem histórico de vendas). */
export function lerPrefDetalhe(resp, em, agora = Date.now()) {
  const r = resp && typeof resp === "object" ? resp : {};
  if (!Object.keys(r).length) return { respondeu: false };
  const dt = em ? new Date(em) : null, ds = dt ? String(dt.getDate()).padStart(2, "0") + "/" + String(dt.getMonth() + 1).padStart(2, "0") : "", velha = !!(dt && agora - dt.getTime() > 21 * 864e5);
  const lista = (a) => (Array.isArray(a) && a.length ? a.join(", ") : "");
  const metais = [["Anéis", r.aneis], ["Colares", r.colares], ["Pulseiras", r.pulseira], ["Brincos", r.brincos], ["Brincos BB", r["brincos-select"]]].filter(([, v]) => v && typeof v.goldPercent === "number").map(([n, v]) => [n, v.goldPercent, 100 - v.goldPercent]);
  const b = r.brincos || {}, bb = r["brincos-select"] || {};
  const campos = [["Tamanhos de anel que mais vende", lista(r.aneis && r.aneis["tamanhos-que-voce-mais-vende-selecione-3-opcoes"])], ["Brincos · características", lista(b.caracteristicas)], ["Brincos · estilos preferidos", lista(b["estilos-preferidos"])], ["Brincos · tamanhos", lista(b["tamanhos-que-mais-vende"])], ["Brincos BB · modelos", lista(bb["modelos-select"])], ["Brincos BB · características", lista(bb.caracteristicas)], ["Brincos BB · tamanhos", lista(bb["tamanhos-que-mais-vende"])]].filter((x) => x[1]);
  const V = [["Conjunto", "conjunto"], ["Infantil", "infantil"], ["Masculino", "masculino"], ["Tornozeleira", "tornozeleira"], ["Bracelete", "bracelete"], ["Kit de apoio", "kit-apoio"], ["Flanela", "flanela"], ["Pingente avulso", "pingentes-avulsos"]];
  const vende = V.filter(([, k]) => r[k] && typeof r[k].selling === "boolean").map(([n, k]) => { const v = r[k]; return [n, v.selling ? "Sim" : "Não", v.selling ? [v.metal, lista(v["modelos-preferidos"])].filter(Boolean).join(" · ") : ""]; });
  const mapa = (o) => Object.keys(o || {}).filter((k) => k !== "images").map((k) => [k, o[k]]);
  const letras = mapa(r["colar-de-letras"]), filhos = mapa(r["colar-filhos"]);
  const extra = [];
  if (letras.length) extra.push(["Colar de letras", letras.map(([k, m]) => k + " " + String(m).toLowerCase()).join(" · ")]);
  if (filhos.length) extra.push(["Colar de filhos", filhos.map(([k, m]) => k + " " + String(m).toLowerCase()).join(" · ")]);
  return { respondeu: true, ds, velha, metais, campos, vende, extra, obs: r.observacoes ? String(r.observacoes).replace(/\s+/g, " ").trim() : "" };
}

// ---------- ANÉIS POR TAMANHO E METAL (21/12/2026) ----------
/**
 * Reparte o total de anéis do motor entre os tamanhos e os dois metais. Escreve em cada linha: mandar, ouroM, prataM, bloqueado.
 * Regras (hipóteses): peso do tamanho = vendidas nele (+0,5 se ela declarou o tamanho) · tamanho bloqueado = 0 (aprovado pelo Marcus; só volta com pedido novo) · mínimo aprovado por tamanho fica fixo e o resto sai dos demais · metal do tamanho = vendido nele, suavizado pelo metal da categoria (3 peças de peso) · soma por tamanho = Total e soma dos tamanhos = total da categoria, em peças e em cada metal.
 */
export function distribuirAneis(linhas, { alvo, ouro, prata, declarados = [], bloquear = [], minimo = {} }) {
  const blq = new Set((bloquear || []).map((x) => String(x).padStart(2, "0"))), mn = {}; Object.keys(minimo || {}).forEach((k) => { mn[String(k).padStart(2, "0")] = Number(minimo[k]) || 0; });
  const peso = (l) => (blq.has(l.tam) ? 0 : l.ven + (declarados.includes(+l.tam) ? 0.5 : 0));
  const fixo = {}; let livre = linhas.filter((l) => peso(l) > 0 && !(l.tam in mn)), resto = alvo - Object.keys(mn).filter((k) => linhas.some((l) => l.tam === k) && !blq.has(k)).reduce((x, k) => x + mn[k], 0);
  linhas.forEach((l) => { if (l.tam in mn && !blq.has(l.tam)) fixo[l.tam] = mn[l.tam]; });
  const reparte = (grupo, total) => { const w = grupo.map(peso), sw = w.reduce((a, b) => a + b, 0), r = {}; if (!(sw > 0) || total <= 0) { grupo.forEach((l) => { r[l.tam] = 0; }); return r; } const q = w.map((x) => (total * x) / sw), b = q.map(Math.floor); let falta = total - b.reduce((a, c) => a + c, 0); q.map((v, i) => [v - b[i], i]).sort((x, y) => y[0] - x[0]).forEach(([, i]) => { if (falta > 0) { b[i]++; falta--; } }); grupo.forEach((l, i) => { r[l.tam] = b[i]; }); return r; };
  // um tamanho com peso natural acima do mínimo aprovado mantém o natural
  let nat = reparte(linhas.filter((l) => peso(l) > 0), alvo);
  Object.keys(fixo).forEach((k) => { if ((nat[k] || 0) >= fixo[k]) { delete fixo[k]; delete mn[k]; } });
  resto = alvo - Object.values(fixo).reduce((a, b) => a + b, 0); livre = linhas.filter((l) => peso(l) > 0 && !(l.tam in fixo));
  const rl = reparte(livre, Math.max(0, resto));
  linhas.forEach((l) => { l.bloqueado = blq.has(l.tam); l.mandar = l.tam in fixo ? fixo[l.tam] : rl[l.tam] || 0; });
  // metal por tamanho
  if (ouro == null || prata == null) { linhas.forEach((l) => { l.ouroM = null; l.prataM = null; }); return linhas; }
  const pCat = ouro + prata > 0 ? ouro / (ouro + prata) : 0.5, K = 3, ativos = linhas.filter((l) => l.mandar > 0);
  const p = ativos.map((l) => { const v = l.ouroV + l.prataV; return (l.ouroV + K * pCat) / (v + K); });
  let o = ativos.map((l, i) => Math.min(l.mandar, Math.max(0, Math.round(l.mandar * p[i])))), dif = ouro - o.reduce((a, b) => a + b, 0);
  for (let n = 0; n < 200 && dif !== 0; n++) { const passo = dif > 0 ? 1 : -1; let melhor = -1, custo = Infinity; ativos.forEach((l, i) => { const novo = o[i] + passo; if (novo < 0 || novo > l.mandar) return; const c = Math.abs(novo - l.mandar * p[i]) - Math.abs(o[i] - l.mandar * p[i]); if (c < custo) { custo = c; melhor = i; } }); if (melhor < 0) break; o[melhor] += passo; dif -= passo; }
  linhas.forEach((l) => { l.ouroM = 0; l.prataM = 0; }); ativos.forEach((l, i) => { l.ouroM = o[i]; l.prataM = l.mandar - o[i]; });
  return linhas;
}

// ---------- MODELO DA FICHA ----------
/**
 * sim = resultado de simular() (rec, ficha, tamanhos, revendedora) · meta = {rep, atendimentos, quando, valor, pedidos?, encomendasMonta?}
 * Devolve o modelo pronto para htmlDaFicha. Nenhuma conta nova de quantidade: usa o que o motor entregou.
 */
export function modeloDaFicha(sim, meta = {}) {
  const T = (sim.rec && sim.rec.tipos) || [], F = sim.ficha || {}, mt = F.mt || {}, an = F.an || {}, pref = lerPreferencias(F.resp, F.respEm);
  const valor = meta.valor > 0 ? meta.valor : sim.rec.valor;
  const linhas = ORDEM.map((id) => T.find((t) => t.id === id)).filter(Boolean).map((t) => {
    const m = mt[t.id] || [[0, 0], [0, 0], [0, 0]];
    return { id: t.id, nome: NOME[t.id], env: t.enviadas || 0, ven: t.vendidas || 0, classe: t.classe || null, mandar: t.robo || 0, ouroV: m[0][0], prataV: m[1][0], ouroE: m[0][1], prataE: m[1][1], sub: t.sub || null, restricao: t.situacao === "restricao", ref: t.giroComparavel > 0 ? t.giroComparavel : null, razao: t.razao == null ? null : t.razao };
  });
  // quem disse que não vende e já vendeu: asterisco
  const querNao = (pref.naoQuerLista || []).filter((x) => x[2]);
  linhas.forEach((l) => { l.aviso = querNao.some((x) => x[2] === l.id) && l.ven > 0; });
  const ordena = (l) => l.slice().sort((a, b) => (a.env < MIN_ENV) - (b.env < MIN_ENV) || (pc(b.ven, b.env) ?? -1) - (pc(a.ven, a.env) ?? -1) || b.env - a.env);
  // Tipos: a ordem segue a cor (quanto ela vende comparada às parecidas), não o % bruto
  const tipos = linhas.slice().sort((a, b) => (a.env < MIN_ENV) - (b.env < MIN_ENV) || (b.razao ?? -1) - (a.razao ?? -1) || b.env - a.env);
  tipos.forEach((l) => { l.cor = l.env >= MIN_ENV && l.classe === "muito" ? "ok" : l.env >= MIN_ENV && l.classe === "pouco" ? "bad" : ""; });
  tipos.filter((l) => l.cor === "ok").slice(0, 2).forEach((l) => { l.fogo = true; });
  const soma = (k) => linhas.reduce((s, l) => s + l[k], 0);
  const total = { env: soma("env"), ven: soma("ven"), ouroV: soma("ouroV"), prataV: soma("prataV") };

  // anéis por tamanho: os que ela declarou + os que mais saíram (+ os mais comuns quando faltam dados)
  const dec = (sim.tamanhos || []).map(Number).filter((z) => z >= 10 && z <= 30), set = new Set(dec);
  Object.entries(an).forEach(([z, v]) => { if (+z >= 10 && +z <= 30 && v[0] >= (dec.length ? 2 : 1)) set.add(+z); });
  if (!dec.length && set.size < 6) Object.keys(an).forEach((z) => { if (+z >= 10 && +z <= 30) set.add(+z); });
  if (!set.size) Object.entries(an).forEach(([z, v]) => { if (+z >= 10 && +z <= 30 && v[1] > 0) set.add(+z); });
  if (set.size < 4) [14, 16, 18, 20, 22].forEach((z) => set.add(z));
  const aneis = ordena([...set].sort((a, b) => a - b).map((z) => { const v = an[String(z).padStart(2, "0")] || [0, 0, 0, 0, 0]; return { tam: String(z).padStart(2, "0"), ven: v[0], env: v[1], ouroV: v[2], prataV: v[3], semV: v[4] || 0 }; }));
  aneis.forEach((l) => { l.cor = l.env >= MIN_ENV && pc(l.ven, l.env) > 20 ? "ok" : l.env >= MIN_ENV && pc(l.ven, l.env) < 10 ? "bad" : ""; });
  aneis.filter((l) => l.cor === "ok").slice(0, 2).forEach((l) => { l.fogo = true; });
  const linhasEnvio = linhasSimples(sim);
  { const la = linhasEnvio.find((l) => l.id === "aneis") || {}, aj = (sim.ajuste && sim.ajuste.aneis) || {}; distribuirAneis(aneis, { alvo: la.mandar || 0, ouro: la.ouro, prata: la.prata, declarados: dec, bloquear: aj.bloquear || [], minimo: aj.minimo || {} }); }
  const totalAneis = { ouroV: aneis.reduce((s, l) => s + l.ouroV, 0), prataV: aneis.reduce((s, l) => s + l.prataV, 0) };

  // detalhe: quanto mandar de cada tipo, o metal que mais vende e a divisão (colares e chokers, argolas...)
  // Quanto mandar (20/12/2026): regras do Marcus aplicadas em todo kit (brincos+BB juntos, colar com mínimo, choker e bracelete separados)
  const detalhe = linhasEnvio.slice().sort((a, b) => (a.env < MIN_ENV) - (b.env < MIN_ENV)).map((l) => ({ nome: l.nome, mandar: l.mandar, ouro: l.ouro, prata: l.prata, vo: l.vo, vp: l.vp, env: l.env, ven: l.ven, mais: "", divisao: "", few: l.env < MIN_ENV }));

  // o que ela vende (vendas) e o que ela quer (app)
  const top = linhas.filter((l) => l.ven > 0).sort((a, b) => b.ven - a.ven).slice(0, 3), muito = linhas.filter((l) => l.classe === "muito" && l.env >= MIN_ENV).sort((a, b) => (pc(b.ven, b.env) ?? 0) - (pc(a.ven, a.env) ?? 0)).slice(0, 3), pouco = linhas.filter((l) => l.classe === "pouco" && l.env >= MIN_ENV).sort((a, b) => (pc(a.ven, a.env) ?? 0) - (pc(b.ven, b.env) ?? 0)).slice(0, 3);
  const mo = linhas.reduce((s, l) => [s[0] + l.ouroV, s[1] + l.ouroE], [0, 0]), mp = linhas.reduce((s, l) => [s[0] + l.prataV, s[1] + l.prataE], [0, 0]), ro = mo[1] ? mo[0] / mo[1] : 0, rp = mp[1] ? mp[0] / mp[1] : 0;
  const topAn = Object.entries(an).filter(([z, v]) => v[0] > 0 && +z >= 10 && +z <= 30).sort((a, b) => b[1][0] - a[1][0]).slice(0, 3).map(([z]) => z);
  const semHistorico = total.env === 0;
  const vende = semHistorico ? [["Até agora", "Sem venda registrada ainda"]] : [
    ["Volume", "🔥 " + top.map((l) => CURTO[l.id] + " (" + l.ven + ")").join(", ")],
    ["Sai bem", muito.length ? muito.map((l) => CURTO[l.id] + " " + pct(l.ven, l.env)).join(", ") : "Nenhum acima das comparáveis"],
    ["Sai pouco", pouco.length ? pouco.map((l) => CURTO[l.id] + " " + l.ven + " de " + l.env).join(", ") : "Nenhum abaixo das comparáveis"],
    ["Metal", !mo[1] || !mp[1] ? "Sem dados" : Math.abs(ro - rp) < 0.02 ? "Ouro e prata saem igual" : rp > ro ? "Prata sai mais que ouro" : "Ouro sai mais que prata"],
    ["Anéis", topAn.length ? "Tamanhos " + topAn.join(", ") : "Nenhum anel vendido ainda"],
  ];
  const quer = pref.quer.slice(); if (pref.respondeu) quer.splice(quer[0] && quer[0][0] === "Resposta" ? 1 : 0, 0, ["Anéis", dec.length ? "Tamanhos " + dec.join(", ") : "Não informou tamanhos"]);
  const naoQuer = pref.naoQuerLista || [];
  if (naoQuer.length) quer.push(["Não quer", naoQuer.map((x, i) => { const aviso = x[2] && linhas.some((l) => l.id === x[2] && l.ven > 0); return (i ? x[1] : maiuscula(x[1])) + (aviso ? "*" : ""); }).join(", ")]);

  return {
    cod: sim.revendedora.cod, nome: sim.revendedora.nome, rep: meta.rep || sim.revendedora.representante || "", atendimentos: meta.atendimentos || "", quando: meta.quando || "", valor,
    tipos, total, aneis, totalAneis, detalhe, vende, quer, pedidos: [...(meta.pedidos || []), ...pref.pedidos], preco: F.preco || null, encomendasMonta: !!meta.encomendasMonta,
    avisos: [].concat(sim.rec.limite && valor > sim.rec.limite.teto && !meta.listagem ? ["Valor acima do limite da faixa de venda"] : []),
    // Sem histórico de vendas (menos de 2 meses de relatório): a folha vira A4 paisagem, só com o que ela declarou no app (20/12/2026)
    nc: F.nc || 0, colarMin: dataIso(meta.agora || Date.now()) <= REGRA_SIMPLES.colarMinimoAte, tabela: linhasEnvio, lux: (sim.ficha && sim.ficha.lux) || [],
    vendaApp: sim.oficial && sim.oficial.app && sim.oficial.app.venda > 0 ? sim.oficial.app.venda : null, vendaFolha: Number(meta.folha) > 0 ? Number(meta.folha) : null,
    natal: dataIso(meta.agora || Date.now()) <= REGRA_SIMPLES.natalAte,
    prefDet: semHistorico && meta.fichaPreferencias ? lerPrefDetalhe(F.resp, F.respEm) : null,
  };
}

// ---------- HTML ----------
const tit = (emoji, texto, n, peq) => '<tr class="ttl"><th colspan="' + n + '">' + emoji + " " + esc(texto) + (peq ? " <small>" + peq + "</small>" : "") + "</th></tr>";
const cols = (l) => "<colgroup>" + l.map((c) => '<col style="width:' + c + '%">').join("") + "</colgroup>";
const faixa = (n, txt) => '<tr class="sp2"><td colspan="' + n + '">' + txt + "</td></tr>";
const nome1 = (l, nm) => "<td>" + (l.fogo ? "<b>" + esc(nm) + '</b><span class="fg">🔥</span>' : esc(nm)) + (l.aviso ? "*" : "") + "</td>";

function tabelaGrande(emoji, titulo, peq, linhas, total, cab, nomeDe, extra) {
  const temM = linhas.some((l) => l.mandar != null), N = temM ? 6 : 5;
  let corpo = "", pouco = false;
  linhas.forEach((l) => {
    const few = l.env < MIN_ENV; if (few && !pouco) { pouco = true; corpo += faixa(N, "Pouco relatório · menos de " + MIN_ENV + " enviadas"); }
    corpo += '<tr class="' + [l.cor, few ? "few" : ""].filter(Boolean).join(" ") + '">' + nome1(l, nomeDe(l)) + (temM ? "<td><b>" + l.mandar + "</b></td>" : "") + "<td>" + (l.env ? l.ven + " de " + l.env : (extra || "nunca foi")) + "</td><td>" + pct(l.ven, l.env) + '</td><td class="o"><b>' + l.ouroV + '</b></td><td class="p"><b>' + l.prataV + "</b></td></tr>";
  });
  const tm = linhas.reduce((x, l) => x + (l.mandar || 0), 0);
  return '<table class="g tw cor">' + cols(temM ? [16, 14, 20, 12, 19, 19] : [22, 20, 18, 20, 20]) + tit(emoji, titulo, N, peq) + "<tr><th>" + cab + "</th>" + (temM ? "<th>Mandar</th>" : "") + '<th>Vendeu / enviado</th><th>%</th><th class="o">Ouro vendido</th><th class="p">Prata vendido</th></tr>' + corpo + '<tr class="tot"><td><b>Total</b></td>' + (temM ? "<td><b>" + tm + "</b></td>" : "") + "<td>" + (total.env != null ? "<b>" + total.ven + " de " + total.env + "</b>" : "") + "</td><td>" + (total.env != null ? "<b>" + pct(total.ven, total.env) + "</b>" : "") + '</td><td class="o"><b>' + total.ouroV + '</b></td><td class="p"><b>' + total.prataV + "</b></td></tr></table>";
}

/** Tipos (20/12/2026): Enviou | Vendeu | % dela | % das parecidas | Situação | Ouro | Prata. Ordem e cor seguem a comparação com as parecidas. */
function tabelaTipos(linhas, total) {
  const sit = (l) => (l.env < MIN_ENV ? "Poucos dados" : l.classe === "muito" ? "Vende bem" : l.classe === "pouco" ? "Vende pouco" : l.razao != null && (l.razao <= 0.65 || l.razao >= 1.15) ? "Poucos dados" : "Normal");
  let corpo = "", pouco = false;
  linhas.forEach((l) => {
    const few = l.env < MIN_ENV; if (few && !pouco) { pouco = true; corpo += faixa(8, "Poucos dados · menos de " + MIN_ENV + " enviadas · sem comparação"); }
    corpo += '<tr class="' + [l.cor, few ? "few" : ""].filter(Boolean).join(" ") + '">' + nome1(l, l.nome) + "<td>" + l.env + "</td><td>" + l.ven + "</td><td><b>" + pct(l.ven, l.env) + "</b></td><td>" + (l.ref != null && !few ? Math.round(l.ref * 100) + "%" : "-") + "</td><td><b>" + sit(l) + '</b></td><td class="o"><b>' + l.ouroV + '</b></td><td class="p"><b>' + l.prataV + "</b></td></tr>";
  });
  return '<table class="g tw tp">' + cols([21, 9, 9, 11, 14, 14, 11, 11]) + tit("📊", "Tipos · quanto ela vende, comparada com revendedoras parecidas", 8, "· verde = vende bem · vermelho = vende pouco · 🔥 = destaque") + '<tr><th>Tipo</th><th>Enviou</th><th>Vendeu</th><th>Ela vende</th><th>Parecidas vendem</th><th>Situação</th><th class="o">Ouro vendido</th><th class="p">Prata vendido</th></tr>' + corpo + '<tr class="tot"><td><b>Total</b></td><td><b>' + total.env + "</b></td><td><b>" + total.ven + "</b></td><td><b>" + pct(total.ven, total.env) + '</b></td><td></td><td></td><td class="o"><b>' + total.ouroV + '</b></td><td class="p"><b>' + total.prataV + "</b></td></tr></table>";
}

/** O que ela quer (app): largura inteira, dois itens por linha; texto longo (Também, Filhos, Letras) ocupa a linha toda. */
function tabelaQuer(quer) {
  const longo = (x) => x[0] === "Também vende" || x[0] === "Filhos" || x[0] === "Letras" || x[0] === "Resposta" || String(x[1]).length > 55;
  const cur = quer.filter((x) => !longo(x)), lon = quer.filter(longo), rows = [];
  for (let i = 0; i < cur.length; i += 2) { const a = cur[i], b = cur[i + 1]; rows.push("<tr>" + '<td class="lb">' + esc(a[0]) + '</td><td class="tx">' + a[1] + "</td>" + (b ? '<td class="lb">' + esc(b[0]) + '</td><td class="tx">' + b[1] + "</td>" : "<td></td><td></td>") + "</tr>"); }
  lon.forEach((x) => rows.push('<tr><td class="lb">' + esc(x[0]) + '</td><td class="tx" colspan="3">' + x[1] + "</td></tr>"));
  return '<table class="g qr"><colgroup><col style="width:11%"><col style="width:39%"><col style="width:11%"><col style="width:39%"></colgroup><tr class="ttl"><th colspan="4">O que ela quer · declarado no app</th></tr>' + rows.join("") + "</table>";
}

/** O que ela quer, ficha compacta: 2 colunas (campo | conteúdo), ordem sempre igual; campo sem dado some, sem mudar a ordem dos outros. */
const ORDEM_QUER = ["Resposta", "Metal", "Anéis", "Não quer", "Também vende", "Letras", "Filhos", "Pedido dela"];
function filhosHtml(txt) {
  return String(txt).split(" · ").map((g) => { const m = g.match(/^(.*?) (ouro|prata)$/); return '<span class="fg"><b>' + esc(m ? m[1] : g) + "</b> " + (m ? m[2] : "ouro e prata") + "</span>"; }).join("");
}
function tabelaQuerFixa(quer, pedidos) {
  const mapa = new Map(quer.map(([a, b]) => [a, b]));
  if (pedidos && pedidos.length) mapa.set("Pedido dela", pedidos.join("\n"));
  const nomes = ORDEM_QUER.filter((k) => mapa.has(k) && String(mapa.get(k) || "").trim()).concat(quer.map((x) => x[0]).filter((k) => !ORDEM_QUER.includes(k)));
  const cel = (k) => (k === "Filhos" ? filhosHtml(mapa.get(k)) : esc(mapa.get(k)).replace(/\n/g, "<br>"));
  return '<table class="g qr"><colgroup><col style="width:15%"><col style="width:85%"></colgroup><tr class="ttl"><th colspan="2">Pedidos da revendedora</th></tr>' + nomes.map((k) => "<tr" + (k === "Filhos" ? ' class="fi"' : k === "Pedido dela" ? ' class="pd"' : "") + '><td class="lb">' + esc(k) + '</td><td class="tx">' + cel(k) + "</td></tr>").join("") + "</table>";
}

/** Pares lado a lado (vende | quer), com o lado mais curto esticado até o fim. Mesma ordem aprovada: primeiro par, Metal, Anéis, resto, Também. */
function tabelaVendeQuer(vende, quer) {
  const L = vende.map(([l, h]) => ({ l, h })), R = quer.map(([l, h]) => ({ l, h })), take = (a, k) => { const i = a.findIndex((x) => x.l === k); return i < 0 ? null : a.splice(i, 1)[0]; };
  const tR = take(R, "Também vende"), pm = take(L, "Metal"), pq = take(R, "Metal"), al = take(L, "Anéis"), aq = take(R, "Anéis"), pares = [];
  if (L.length && R.length) pares.push([L.shift(), R.shift()]);
  if (pm && pq) pares.push([pm, pq]); else { if (pm) L.push(pm); if (pq) R.push(pq); }
  if (al && aq) pares.push([al, aq]); else { if (al) L.push(al); if (aq) R.push(aq); }
  while (L.length && R.length) pares.push([L.shift(), R.shift()]);
  const Rr = [...R]; if (tR) Rr.push(tR);
  const rows = pares.map((p) => ({ a: p[0], b: p[1] })), nx = Math.max(L.length, Rr.length); for (let k = 0; k < nx; k++) rows.push({ a: L[k] || null, b: Rr[k] || null });
  const N = rows.length;
  ["a", "b"].forEach((s) => { let last = -1; rows.forEach((r, i) => { if (r[s]) last = i; }); if (last >= 0) { rows[last]["s" + s] = N - last; for (let j = last + 1; j < N; j++) rows[j][s + "x"] = 1; } });
  const celula = (x, span, ix) => { const rs = span > 1 ? ' rowspan="' + span + '"' : "", bb = ix + (span || 1) === N ? " bb" : ""; return '<td class="lb bl' + bb + '"' + rs + ">" + esc(x.l) + '</td><td class="tx br' + bb + '"' + rs + ">" + x.h + "</td>"; };
  const corpo = rows.map((r, ix) => "<tr>" + (r.a && !r.ax ? celula(r.a, r.sa, ix) : "") + (r.b && !r.bx ? celula(r.b, r.sb, ix) : "") + "</tr>").join("");
  // os dois lados já chegam com escape (esc) aplicado
  return '<table class="g vq"><colgroup><col style="width:10%"><col style="width:28%"><col style="width:2%"><col style="width:10%"><col style="width:50%"></colgroup><tr class="ttl"><th colspan="2" class="bt bl br">O que ela vende · vendas</th><th class="sp" rowspan="' + (N + 1) + '"></th><th colspan="2" class="bt bl br">O que ela quer · declarado no app</th></tr>' + corpo + "</table>";
}

/** HTML de UMA ficha (um bloco .h). Texto vindo de pessoas (nome, observação) passa por esc(). */
// Atendimento "só condicional — vai sair" (20/12/2026): sem montagem de kit, a ficha só identifica a revendedora e a situação.
export const modeloSoCondicional = ({ cod, nome, rep, atendimentos, quando }) => ({ semKit: true, cod, nome, rep, atendimentos, quando });
/** Ficha de preferências · 1 por página A4 paisagem · para quem ainda não tem relatório de vendas. */
export function htmlDaFichaPref(m) {
  const p = m.prefDet || { respondeu: false };
  const kv = (t, linhas, n) => '<table class="g"><colgroup><col style="width:34%"><col style="width:66%"></colgroup><tr class="ttl"><th colspan="2">' + t + "</th></tr>" + linhas.map(([a, b]) => '<tr><td class="lb">' + esc(a) + '</td><td class="tx">' + esc(b) + "</td></tr>").join("") + "</table>";
  const aviso = !p.respondeu ? '<div class="avp">Ainda não respondeu as preferências no app. Montar pelo padrão e conferir com ela.</div>' : p.velha ? '<div class="avp">Resposta antiga, de ' + esc(p.ds) + ": conferir antes de montar.</div>" : "";
  const metal = p.respondeu && p.metais.length ? '<table class="g"><colgroup><col style="width:40%"><col style="width:30%"><col style="width:30%"></colgroup><tr class="ttl"><th colspan="3">🥇 Metal · % do que ela quer</th></tr><tr><th class="lb">Peça</th><th class="lb">Ouro</th><th class="lb">Prata</th></tr>' + p.metais.map(([n, o, pr]) => "<tr><td>" + esc(n) + "</td><td><b>" + o + "%</b></td><td><b>" + pr + "%</b></td></tr>").join("") + "</table>" : "";
  const campos = p.respondeu && p.campos.length ? kv("💍 Anéis e brincos", p.campos) : "";
  const extra = p.respondeu && p.extra.length ? kv("🔤 Letras e filhos", p.extra) : "";
  const vende = p.respondeu && p.vende.length ? '<table class="g"><colgroup><col style="width:30%"><col style="width:14%"><col style="width:56%"></colgroup><tr class="ttl"><th colspan="3">🛍️ Outras peças · ela vende?</th></tr><tr><th class="lb">Peça</th><th class="lb">Vende</th><th class="lb">Metal · modelos</th></tr>' + p.vende.map(([n, s, d]) => '<tr class="' + (s === "Não" ? "bad" : "") + '"><td>' + esc(n) + "</td><td><b>" + s + "</b></td><td>" + esc(d || "-") + "</td></tr>").join("") + "</table>" : "";
  const mandar = m.detalhe.length ? '<table class="g"><colgroup><col style="width:34%"><col style="width:16%"><col style="width:50%"></colgroup><tr class="ttl"><th colspan="3">📦 Quanto mandar · kit de ' + reais(m.valor) + '</th></tr><tr><th class="lb">Tipo</th><th class="lb">Mandar</th><th class="lb">Divisão</th></tr>' + m.detalhe.map((d) => "<tr><td>" + esc(d.nome) + "</td><td><b>" + d.mandar + "</b></td><td>" + (d.divisao || "<small>-</small>") + "</td></tr>").join("") + "</table>" : "";
  const ped = p.obs ? '<table class="g ped"><colgroup><col style="width:100%"></colgroup><tr class="ttl"><th>📌 Pedido dela · separar</th></tr><tr><td class="pn"><span class="bx">Feito<i></i></span>' + esc(p.obs) + "</td></tr></table>" : "";
  const topo = '<div class="hpt"><table class="g"><tr class="ttl"><th>Revendedora · listagem</th></tr><tr><td class="l"><div class="q">' + esc(String(m.rep).toUpperCase()) + '</div><div class="n">' + esc(m.cod) + " · " + esc(m.nome) + '</div><div class="at">' + esc(m.atendimentos) + '</div><div class="dt">' + esc(m.quando) + "</div></td></tr></table><span></span>"
    + '<table class="g"><tr class="ttl"><th>Ficha de preferências</th></tr><tr><td class="pp2"><b>Sem histórico de vendas</b><br>Menos de 2 meses de relatório. Montar pelo que ela declarou no app' + (p.respondeu ? " em " + esc(p.ds) : "") + ".</td></tr></table><span></span>"
    + '<table class="g"><tr class="ttl"><th>💰 Valor do kit</th></tr><tr><td class="v"><b>' + reais(m.valor) + "</b></td></tr></table></div>";
  return '<div class="h hp" data-cod="' + esc(m.cod) + '">' + topo + aviso + '<div class="hpg"><div>' + metal + campos + extra + "</div><div>" + vende + mandar + ped + "</div></div></div>";
}

export function htmlDaFicha(m) {
  if (m.prefDet) return htmlDaFichaPref(m);
  if (m.semKit) return '<div class="h" data-cod="' + esc(m.cod) + '"><table class="g"><tr class="ttl"><th>Só condicional · vai sair</th></tr><tr><td class="l"><div class="q">' + esc(String(m.rep).toUpperCase()) + '</div><div class="n">' + esc(m.nome) + '</div><div class="at">' + esc(m.atendimentos) + '</div><div class="dt">' + esc(m.quando) + '</div></td></tr><tr><td style="padding:4mm;font-size:12pt"><b>Retirar a condicional. Não montar kit novo.</b></td></tr></table></div>';
  const aneis = tabelaGrande("💍", "Anéis por tamanho · ordem pelo % vendido", "", m.aneis, { ...m.totalAneis, env: null }, "Tamanho", (l) => l.tam);
  const det = '<table class="g dt">' + cols([30, 12, 11, 11, 18, 18]) + tit("📦", "Quanto mandar", 6) + '<tr><th>Tipo</th><th>Mandar</th><th class="o">Ouro</th><th class="p">Prata</th><th class="o">Vendeu ouro</th><th class="p">Vendeu prata</th></tr>' + (() => { let s = "", p = false; m.detalhe.forEach((d) => { if (d.few && !p) { p = true; s += faixa(6, "Pouco relatório · menos de " + MIN_ENV + " enviadas"); } s += '<tr class="' + (d.few ? "few" : "") + '"><td>' + esc(d.nome) + "</td><td><b>" + d.mandar + '</b></td><td class="o">' + (d.ouro != null ? d.ouro : "-") + '</td><td class="p">' + (d.prata != null ? d.prata : "-") + '</td><td class="o">' + (d.vo != null ? d.vo : "-") + '</td><td class="p">' + (d.vp != null ? d.vp : "-") + "</td></tr>"; }); return s; })() + "</table>";
  const tipos = tabelaTipos(m.tipos, m.total);
  const ped = m.pedidos.length ? '<table class="g ped"><colgroup><col style="width:100%"></colgroup><tr class="ttl"><th>📌 Pedidos dela · separar</th></tr>' + m.pedidos.map((p, i) => '<tr><td class="pn"><span class="bx">Feito<i></i></span>' + (i + 1) + ". " + esc(p) + "</td></tr>").join("") + "</table>" : "";
  const vq = tabelaQuer(m.quer.map(([a, b]) => [a, esc(b)]));
  const preco = m.preco ? [["Médio", m.preco.media], ["90% das vendas até", m.preco.p90]].map(([s, b]) => '<div class="pr"><small>' + s + "</small><b>" + reais(b) + "</b></div>").join("") : "";
  const rod = '<div class="ftg"><table class="g"><tr class="ttl"><th>Revendedora · listagem</th></tr><tr><td class="l"><div class="q">' + esc(String(m.rep).toUpperCase()) + '</div><div class="n">' + esc(m.nome) + '</div><div class="at">' + esc(m.atendimentos) + '</div><div class="dt">' + esc(m.quando) + "</div></td></tr></table><span></span>"
    + '<table class="g"><tr class="ttl"><th>Preço das peças que ela vende</th></tr><tr><td class="pp">' + preco + "</td></tr></table><span></span>"
    + '<table class="g"><tr class="ttl"><th>💰 Valor do kit</th></tr><tr><td class="v"><b>' + reais(m.valor) + "</b></td></tr></table></div>";
  return '<div class="h" data-cod="' + esc(m.cod) + '">' + aneis + det + tipos + ped + vq + rod + (avisoRodape(m) ? '<div class="nat">' + avisoRodape(m) + "</div>" : "") + (m.encomendasMonta ? '<div class="encband">SETOR ENCOMENDAS MONTA</div>' : "") + "</div>";
}

const CSS = `@page{size:A4 FORMATO;margin:MARGEMmm}*{box-sizing:border-box;margin:0;padding:0;-webkit-print-color-adjust:exact;print-color-adjust:exact}
body{font:8pt 'Segoe UI',Arial,sans-serif;color:#1a1a1a;background:#fff}
.pg{break-after:page;overflow:hidden}.pg:last-child{break-after:auto}
.pgL{display:grid;grid-template-columns:1fr 1fr;gap:7mm;height:199mm;width:287mm;align-items:start}.pgL .h+.h{border-left:1px dashed #999;padding-left:3.5mm;margin-left:-3.5mm}
.pgP{display:block;width:198mm;height:285mm}
.capa{font-size:14pt;padding:20mm}.capa h1{font-size:22pt;color:#8B1111;margin-bottom:6mm}.capa li{margin:2mm 0 0 8mm}
table{width:100%;border-collapse:collapse}
.h table.g{width:100%;border-collapse:collapse;table-layout:fixed;margin:0 0 1mm;border:1.5px solid #52617D}
.h table.g td,.h table.g th{border:1px solid #C9D0DD;padding:.45mm 1mm;vertical-align:middle;text-align:center;line-height:1.2;overflow-wrap:anywhere}
.h table.g tr.ttl th{background:#6C7894;color:#fff;font-size:9pt;font-weight:700;padding:.7mm 1mm;border-color:#6C7894}
.h table.g tr.ttl th small{font-weight:600;font-size:7.4pt}
.h table.g.ped tr.ttl th{background:#CDAE62;color:#3B3010;border-color:#CDAE62}
.h table.g.tw,.h table.g.dt{border:2px solid #52617D;box-shadow:0 0 0 .3px #52617D}
.h table.g.tw tr.ttl th,.h table.g.dt tr.ttl th{background:#DCE4F3;color:#1F3358;border-color:#B9C4DC;border-bottom:1px solid #8F9BB0}
.h table.g.tw tr.ttl th small{color:#3a4560}
.h table.g.tw tr:nth-child(2) th,.h table.g.dt tr:nth-child(2) th{background:#DCE4F3;color:#1F3358;font-weight:800;font-size:7.8pt;border-color:#B9C4DC}
.h table.g.tw tr.tot td{background:#F4F1E7}
.h table.g.tp td.o{background:#F7E08F}.h table.g.tp td.p{background:#D9DFE9}.h table.g.tp tr:nth-child(2) th.o{background:#F7E08F}.h table.g.tp tr:nth-child(2) th.p{background:#D9DFE9}.h table.g.tp tr.tot td{background:#F4F1E7}.h table.g.tp tr.tot td.o{background:#F7E08F}.h table.g.tp tr.tot td.p{background:#D9DFE9}.h table.g.tp tr.ok td:not(.o):not(.p){background:#C2E5C7;color:#14532D;font-weight:800}.h table.g.tp tr.bad td:not(.o):not(.p){background:#F4B1B1;color:#8B1111;font-weight:800}.h table.g tr.ok td:nth-child(-n+3){background:#C2E5C7;color:#14532D;font-weight:800}.h table.g tr.ok td:first-child{border-left:4px solid #1F7A3A}
.h table.g tr.bad td:nth-child(-n+3){background:#F4B1B1;color:#8B1111;font-weight:800}.h table.g tr.bad td:first-child{border-left:4px solid #C0392B}
.h table.g tr.few td{color:#5B6270}.h table.g tr.few td:first-child{border-left:4px solid #B3B9C3}
.h table.g tr.sp2 td{background:#A6ACB7;color:#fff;font-weight:800;text-align:center;border-color:#A6ACB7}
.h .fg{font-size:.8em;margin-left:.4em}
.h table.g.dt td{font-size:7.4pt}.h table.g.dt td.bt{font-weight:800;color:#1B6E3C;background:#EEF8F0}.h table.g.dt small{font-size:6.6pt;color:#555}
.h table.g td.lb{background:#D2D9E8;color:#1F3358;font-weight:700;font-size:8pt;overflow-wrap:normal;padding-left:.4mm;padding-right:.4mm}
.h table.g td.tx{text-align:left;font-size:8.4pt}
.h table.g td.pn{text-align:left;font-size:10.5pt;font-weight:600;line-height:1.25}
.h table.g td.pn .bx{float:right;margin-left:2mm;text-align:center;font-size:8pt;font-weight:700}.h table.g td.pn .bx i{display:block;width:4mm;height:4mm;border:1px solid #444;margin:0 auto}
.h table.vq{border:0;margin-bottom:1mm}
.h table.vq td.sp,.h table.vq th.sp{border:0;background:none;padding:0}
.h table.vq .bt{border-top:1.5px solid #52617D}.h table.vq .bb{border-bottom:1.5px solid #52617D}.h table.vq .bl{border-left:1.5px solid #52617D}.h table.vq .br{border-right:1.5px solid #52617D}
.h table.g.vq td.lb{white-space:nowrap}.h table.g.vq td.tx{padding:.7mm 1.4mm .7mm 1.6mm}.h table.g.vq td.lb{padding-top:.7mm;padding-bottom:.7mm}
.ftg{display:grid;grid-template-columns:40% 1% 39% 1% 19%;align-items:stretch}.ftg table.g{height:100%;margin:0}
.ftg .q{font-size:10.5pt;font-weight:800;color:#0F6E56;line-height:1.25}.ftg .n{font-size:10.5pt;font-weight:800;color:#534AB7;line-height:1.25}
.ftg .at{font-size:8.6pt;color:#444;margin-top:1.2mm}.ftg .dt{font-size:17pt;font-weight:800;color:#1F3358;line-height:1.1}
.ftg td.l{background:#DDE3F0;padding:1.6mm 1.5mm}
.ftg .pr{display:flex;justify-content:space-between;align-items:baseline;padding:1mm 2mm;border-bottom:1px solid #C9D0DD}.ftg .pr:last-child{border-bottom:0}
.ftg .pr small{font-size:8pt;font-weight:700;color:#444}.ftg .pr b{font-size:13pt;color:#1F3358;white-space:nowrap}
.ftg td.pp{padding:0}.ftg td.v{background:#fff}.ftg td.v b{font-size:12pt;color:#412402;white-space:nowrap}
.pgL .ftg .q,.pgL .ftg .n{font-size:9.4pt}.pgL .ftg .dt{font-size:14pt}.pgL .ftg .pr b{font-size:10.5pt}.pgL .ftg .pr small{font-size:7pt}.pgL .ftg td.v b{font-size:11pt}
.h table.g.qr td.tx{padding:.9mm 1.6mm;font-size:8.6pt}.h table.g.qr td.lb{font-size:8pt}.h .nat{margin-top:1mm;border:1px solid #B8860B;color:#3B3010;text-align:center;font-weight:500;font-size:9pt;padding:1mm}.h .nat b{font-weight:800;color:#8A5A00}
.h table.g.cor td.o,.h table.g.tp td.o,.h table.g.dt td.o{background:transparent!important;color:#9A6B00!important;font-weight:700}.h table.g.cor td.p,.h table.g.tp td.p,.h table.g.dt td.p{background:transparent!important;color:#4F6080!important;font-weight:700}
.h table.g.tw tr:nth-child(2) th.o,.h table.g.tp tr:nth-child(2) th.o,.h table.g.dt tr:nth-child(2) th.o{background:#DCE4F3!important;color:#9A6B00!important}.h table.g.tw tr:nth-child(2) th.p,.h table.g.tp tr:nth-child(2) th.p,.h table.g.dt tr:nth-child(2) th.p{background:#DCE4F3!important;color:#4F6080!important}.h .encband{margin-top:1mm;background:#1F3358;color:#fff;text-align:center;font-weight:800;font-size:12pt;letter-spacing:.5px;padding:1.6mm 0;border:2px solid #1F3358}
.pgH{width:287mm;height:199mm;page:pref}.h.hp{width:287mm}.hp .hpt{display:grid;grid-template-columns:34% 1% 45% 1% 19%;align-items:stretch;margin-bottom:1.5mm}.hp .hpt table.g{height:100%;margin:0}.hp .hpg{display:grid;grid-template-columns:1fr 1fr;gap:4mm;align-items:start}.hp table.g{margin-bottom:2mm}.hp table.g td,.hp table.g th{font-size:9.5pt;padding:.9mm 1.4mm}.hp table.g td.lb,.hp table.g th.lb{background:#D2D9E8;color:#1F3358;font-weight:700}.hp table.g td.tx{text-align:left}.hp table.g tr.bad td{background:#F4B1B1;color:#8B1111;font-weight:700}.hp .avp{background:#FFE9A8;border:1.5px solid #CDAE62;font-weight:800;text-align:center;padding:1.2mm;margin-bottom:1.5mm;font-size:10pt}.hp td.pp2{font-size:10pt;line-height:1.35;padding:1.6mm}.hp .hpt .q{font-size:10.5pt;font-weight:800;color:#0F6E56}.hp .hpt .n{font-size:10.5pt;font-weight:800;color:#534AB7}.hp .hpt .at{font-size:8.6pt;color:#444;margin-top:1mm}.hp .hpt .dt{font-size:15pt;font-weight:800;color:#1F3358}.hp .hpt td.l{background:#DDE3F0;padding:1.6mm 1.5mm}.hp .hpt td.v{background:#FFE9A8}.hp .hpt td.v b{font-size:15pt;color:#412402;white-space:nowrap}.hp table.g td.pn{font-size:10.5pt}
@page pref{size:A4 landscape;margin:5mm}
@media screen{body{background:#9AA3B2}.pg{background:#fff;margin:0 auto 6mm;box-shadow:0 1px 6px rgba(0,0,0,.4)}.pgL{width:287mm}}`;

// Ajusta cada ficha ao espaço útil da folha (ela cresce ou encolhe até caber, sem passar da largura da coluna).
const FIT = `<script>(function(){try{var per=PER,mm=3.7795,L=per===2,colW=(L?(287-7)/2:198)*mm,limH=(L?199:285)*mm,hs=[].slice.call(document.querySelectorAll('.h:not(.hp)')),est=[];
hs.forEach(function(w){w.style.boxSizing='border-box';var lo=.5,hi=2.6,pg=w.closest('.pg');
function ok(z){w.style.zoom=z;w.style.width=(colW/z)+'px';var ov=w.getBoundingClientRect().bottom-pg.getBoundingClientRect().top-limH;return ov<=-3&&w.scrollWidth<=w.clientWidth+1}
for(var i=0;i<14;i++){var mid=(lo+hi)/2;if(ok(mid))lo=mid;else hi=mid}
var fit=ok(lo);w.dataset.z=lo.toFixed(3);w.dataset.over=Math.round(w.getBoundingClientRect().bottom-pg.getBoundingClientRect().top-limH);w.dataset.wid=w.scrollWidth-w.clientWidth;if(!fit)est.push(w.dataset.cod)});
[].slice.call(document.querySelectorAll('.hp')).forEach(function(w){var z=1;w.style.zoom=z;for(var i=0;i<30&&z>.45&&w.getBoundingClientRect().height>196*3.7795;i++){z-=.03;w.style.zoom=z}w.dataset.z=z.toFixed(2)});document.body.dataset.estouros=est.join(',');document.body.dataset.pronto='1'}catch(e){document.body.insertAdjacentHTML('beforeend','<pre id="err">'+e.stack+'</pre>');document.body.dataset.pronto='erro'}})()</script>`;

/**
 * Documento completo, pronto para a prévia e para o PDF.
 * fichas = lista de modelos (modeloDaFicha) na ordem da listagem · formato = "P" (A4 em pé) ou "L" (A4 paisagem) · falhas = [{nome, erro}] das que não saíram.
 * Com falhas, a primeira página diz que o PDF está INCOMPLETO e quais revendedoras faltam.
 */
export function documentoDeFichas(fichas, { formato = "P", titulo = "Fichas de montagem", falhas = [] } = {}) {
  const F = formato === "L" ? "L" : "P", per = FICHAS_POR_PAGINA[F], cls = F === "L" ? "pgL" : "pgP";
  let corpo = falhas.length ? '<div class="pg capa"><h1>PDF INCOMPLETO</h1><p>' + falhas.length + (falhas.length === 1 ? " ficha não foi gerada" : " fichas não foram geradas") + ". Gere de novo antes de imprimir:</p><ul>" + falhas.map((x) => "<li>" + esc(x.nome) + " · " + esc(x.erro) + "</li>").join("") + "</ul></div>" : "";
  let fila = []; const solta = () => { for (let i = 0; i < fila.length; i += per) corpo += '<div class="pg ' + cls + '">' + fila.slice(i, i + per).map(htmlDaFicha).join("") + "</div>"; fila = []; };
  fichas.forEach((f) => { if (f.prefDet) { solta(); corpo += '<div class="pg pgH">' + htmlDaFicha(f) + "</div>"; } else fila.push(f); }); solta();
  return "<!doctype html><html lang=\"pt-BR\"><head><meta charset=\"utf-8\"><title>" + esc(titulo) + (falhas.length ? " (INCOMPLETO)" : "") + "</title><style>" + CSS.replace("FORMATO", F === "L" ? "landscape" : "portrait").replace("MARGEM", F === "L" ? "5" : "6") + "</style></head><body>" + corpo + FIT.replace("PER", String(per)) + "</body></html>";
}

/**
 * Folha só de preferências (20/12/2026): uma A4 em pé com as respostas do app de quem respondeu. Quem não respondeu fica de fora.
 * modelos = modeloDaFicha(..., {fichaPreferencias:true}). Devolve o documento HTML; a folha encolhe para caber em 1 página por grupo de 2.
 */
export function documentoPreferencias(modelos, { titulo = "Preferências do app", porPagina = 2 } = {}) {
  const com = modelos.filter((m) => m.prefDet && m.prefDet.respondeu);
  const kv = (t, linhas) => '<table class="g"><colgroup><col style="width:36%"><col style="width:64%"></colgroup><tr class="ttl"><th colspan="2">' + t + "</th></tr>" + linhas.map(([a, b]) => '<tr><td class="lb">' + esc(a) + '</td><td class="tx">' + esc(b) + "</td></tr>").join("") + "</table>";
  const bloco = (m) => {
    const p = m.prefDet;
    const metal = p.metais.length ? '<table class="g"><colgroup><col style="width:40%"><col style="width:30%"><col style="width:30%"></colgroup><tr class="ttl"><th colspan="3">Metal · % do que ela quer</th></tr><tr><th class="lb">Peça</th><th class="lb">Ouro</th><th class="lb">Prata</th></tr>' + p.metais.map(([n, o, pr]) => "<tr><td>" + esc(n) + "</td><td><b>" + o + "%</b></td><td><b>" + pr + "%</b></td></tr>").join("") + "</table>" : "";
    const vende = p.vende.length ? '<table class="g"><colgroup><col style="width:30%"><col style="width:14%"><col style="width:56%"></colgroup><tr class="ttl"><th colspan="3">Outras peças · ela vende?</th></tr>' + p.vende.map(([n, s, d]) => '<tr class="' + (s === "Não" ? "bad" : "") + '"><td>' + esc(n) + "</td><td><b>" + s + "</b></td><td>" + esc(d || "-") + "</td></tr>").join("") + "</table>" : "";
    const ped = p.obs ? '<table class="g ped"><tr class="ttl"><th>Pedido dela · separar</th></tr><tr><td class="pn">' + esc(p.obs) + "</td></tr></table>" : "";
    return '<div class="bq"><div class="cq"><span class="q">' + esc(String(m.rep).toUpperCase()) + '</span> · <span class="n">' + esc(m.cod) + " · " + esc(m.nome) + "</span> · Kit " + reais(m.valor) + " · respondeu em " + esc(p.ds) + (p.velha ? " (antiga, conferir)" : "") + '</div><div class="gq"><div>' + metal + (p.campos.length ? kv("Anéis e brincos", p.campos) : "") + (p.extra.length ? kv("Letras e filhos", p.extra) : "") + "</div><div>" + vende + ped + "</div></div></div>";
  };
  let corpo = "";
  for (let i = 0; i < com.length; i += porPagina) corpo += '<div class="pq">' + com.slice(i, i + porPagina).map(bloco).join("") + "</div>";
  if (!com.length) corpo = '<div class="pq"><p>Nenhuma das revendedoras respondeu as preferências no app.</p></div>';
  const css = "@page{size:A4 portrait;margin:6mm}*{box-sizing:border-box;margin:0;padding:0;-webkit-print-color-adjust:exact;print-color-adjust:exact}body{font:8pt 'Segoe UI',Arial,sans-serif;color:#1a1a1a;background:#fff}.pq{width:198mm;height:285mm;break-after:page;overflow:hidden}.pq:last-child{break-after:auto}.bq{margin-bottom:5mm;padding-bottom:3mm;border-bottom:1px dashed #999}.cq{font-size:10pt;font-weight:700;background:#DDE3F0;border:1.5px solid #52617D;padding:1.4mm 2mm;margin-bottom:1.5mm;text-align:center}.cq .q{color:#0F6E56;font-weight:800}.cq .n{color:#534AB7;font-weight:800}.gq{display:grid;grid-template-columns:1fr 1fr;gap:3mm;align-items:start}table{width:100%;border-collapse:collapse;table-layout:fixed;margin:0 0 1.5mm;border:1.5px solid #52617D}td,th{border:1px solid #C9D0DD;padding:.7mm 1.2mm;text-align:center;vertical-align:middle;line-height:1.2;overflow-wrap:anywhere;font-size:8.6pt}tr.ttl th{background:#6C7894;color:#fff;font-size:9pt;border-color:#6C7894}table.ped tr.ttl th{background:#CDAE62;color:#3B3010;border-color:#CDAE62}td.lb,th.lb{background:#D2D9E8;color:#1F3358;font-weight:700}td.tx{text-align:left}tr.bad td{background:#F4B1B1;color:#8B1111;font-weight:700}td.pn{text-align:left;font-size:9.5pt;font-weight:600}@media screen{body{background:#9AA3B2}.pq{background:#fff;margin:0 auto 6mm;padding:0}}";
  const fit = "<script>[].slice.call(document.querySelectorAll('.pq')).forEach(function(pg){var z=1;pg.style.zoom=z;for(var i=0;i<30&&z>.5;i++){var h=0;[].slice.call(pg.children).forEach(function(c){h+=c.getBoundingClientRect().height});if(h<=283*3.7795)break;z-=.03;pg.style.zoom=z}});</script>";
  return '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>' + esc(titulo) + "</title><style>" + css + "</style></head><body>" + corpo + fit + "</body></html>";
}

// ---------- FICHA SIMPLES · POUCAS VENDAS / PRIMEIRO KIT (20/12/2026, Marcus) ----------
// A4 paisagem, a ficha ocupa a metade ESQUERDA (duas fichas simples dividem a folha). Embaixo: revendedora, data, horário e valor do kit.
// Regras desta folha (o motor geral ainda não muda): brincos e BB viram UMA linha (soma x FATOR_BRINCOS); colar comum com mínimo de ouro e prata até 31/12/2026;
// choker separado do colar; bracelete separado da pulseira; sem preço máximo (confunde); em dezembro, aviso de Natal com peças mais caras.
export const REGRA_SIMPLES = { fatorBrincos: 0.7, colarOuroMin: 8, colarPrataMin: 6, colarMinimoAte: "2026-12-31", braceleteMin: 3, natalAte: "2026-12-25", natalPecas: [188, 212, 282] };

/** Aviso de rodapé: Natal (peças mais caras) e colares (estoque de ouro). */
export function avisoPartes(m) {
  const p = [];
  if (m.natal) p.push("<b>Natal:</b> enviar 1 ou 2 peças de maior valor.");
  if (m.colarMin) p.push("<b>Colares:</b> enviar no mínimo " + REGRA_SIMPLES.colarOuroMin + " de ouro e " + REGRA_SIMPLES.colarPrataMin + " de prata.");
  return p;
}
export function avisoRodape(m, sep = " ") { return avisoPartes(m).join(sep); }

const dataIso = (agora) => new Date(agora).toISOString().slice(0, 10);

/** Linhas do "Quanto mandar" da ficha simples. sim = resultado de simular(). Devolve [{nome, mandar, ouro, prata, env, ven}] já com as regras acima. */
export function linhasSimples(sim, agora = Date.now(), R = REGRA_SIMPLES) {
  const T = (sim.rec && sim.rec.tipos) || [], g = (id) => T.find((t) => t.id === id) || { robo: 0, sub: null, metal: null, enviadas: 0, vendidas: 0 };
  const sb = (t, nome) => ((t.sub || []).find((x) => x.nome === nome)) || null;
  const mt = (t, n) => { const x = (t.metal || []).find((y) => y.nome === n); return x ? x.q : 0; };
  const dividir = (q, vo, vp) => { const o = vo || 0, p = vp || 0; return q > 0 && o + p >= MIN_VENDA_METAL ? partir(q, o, p) : [null, null]; };
  const partir = (q, o, p) => { const tot = o + p; const ouro = tot > 0 ? Math.round((q * o) / tot) : Math.round(q / 2); return [ouro, q - ouro]; };
  const MS = (sim.ficha && sim.ficha.ms) || {}, vs = (id, k, alt) => (MS[id] ? MS[id][k][0] : alt),
  sitDe = (classe, env, ven, ref, razao, baixo = false) => { if (env < (baixo ? MIN_ENV_BAIXO : MIN_ENV)) return "Poucos dados"; if (classe === "muito") return "Vende bem"; if (classe === "pouco") return "Vende pouco"; const r = razao != null ? razao : ref > 0 ? ven / env / ref : null, p = env ? ven / env : 0; if (r == null) return p < 0.1 ? "Vende pouco" : (p >= 0.25 && ven >= 5) || (baixo && ven >= 3 && p >= 0.6) ? "Vende bem" : "Normal"; if (env >= 30 && r <= 0.8) return "Vende pouco"; if (env >= 30 && ven >= 15 && r >= 1.2) return "Vende bem"; return r <= 0.65 || r >= 1.15 ? "Poucos dados" : "Normal"; };
  const MT = (sim.ficha && sim.ficha.mt) || {}, vm = (id, k) => (MT[id] ? MT[id][k][0] : null), soma2 = (a, b) => (a == null && b == null ? null : (a || 0) + (b || 0));
  const L = [];
  // brincos + BB = uma linha só
  const br = g("brincos"), bb = g("select"), somaB = (br.robo || 0) + (bb.robo || 0), qB = Math.round(somaB * R.fatorBrincos);
  const [bo, bp] = partir(qB, mt(br, "ouro") + mt(bb, "ouro"), mt(br, "prata") + mt(bb, "prata"));
  const eB = (br.enviadas || 0) + (bb.enviadas || 0), vB = (br.vendidas || 0) + (bb.vendidas || 0), refB = eB ? (((br.giroComparavel || 0) * (br.enviadas || 0)) + ((bb.giroComparavel || 0) * (bb.enviadas || 0))) / eB : 0, rzB = refB > 0 && eB ? vB / eB / refB : null;
  L.push({ id: "brincos", sit: eB < MIN_ENV ? "Poucos dados" : rzB == null ? "-" : rzB <= 0.8 && eB >= 30 ? "Vende pouco" : rzB <= 0.65 ? "Poucos dados" : rzB >= 1.2 && eB >= 30 && vB >= 15 ? "Vende bem" : rzB >= 1.15 ? "Poucos dados" : "Normal", nome: "Brincos e BB", mandar: qB, ouro: bo, prata: bp, vo: soma2(vm("brincos", 0), vm("select", 0)), vp: soma2(vm("brincos", 1), vm("select", 1)), env: (br.enviadas || 0) + (bb.enviadas || 0), ven: (br.vendidas || 0) + (bb.vendidas || 0) });
  // colares comuns: mínimo de ouro e prata até o fim de dezembro; chokers à parte
  const co = g("colares"), colS = sb(co, "Colares"), chS = sb(co, "Chokers"), minimo = dataIso(agora) <= R.colarMinimoAte;
  const qCol0 = colS ? colS.q : Math.max(0, (co.robo || 0) - (chS ? chS.q : 0));
  let [co1, cp1] = partir(qCol0, mt(co, "ouro"), mt(co, "prata"));
  if (minimo) { co1 = Math.max(co1, R.colarOuroMin); cp1 = Math.max(cp1, R.colarPrataMin); }
  L.push({ id: "colares", nome: "Colares", mandar: co1 + cp1, ouro: co1, prata: cp1, vo: vs("colaresC", 0, vm("colares", 0)), vp: vs("colaresC", 1, vm("colares", 1)), sit: sitDe(co.classe, colS ? colS.enviadas : co.enviadas || 0, colS ? colS.vendidas : co.vendidas || 0, co.giroComparavel, co.razao), env: colS ? colS.enviadas : co.enviadas || 0, ven: colS ? colS.vendidas : co.vendidas || 0 });
  if (chS) L.push({ id: null, nome: "Chokers", mandar: chS.q, ouro: dividir(chS.q, vs("chokers", 0, null), vs("chokers", 1, null))[0], prata: dividir(chS.q, vs("chokers", 0, null), vs("chokers", 1, null))[1], vo: vs("chokers", 0, null), vp: vs("chokers", 1, null), sit: sitDe(null, chS.enviadas, chS.vendidas, 0, null), env: chS.enviadas, ven: chS.vendidas });
  const an = g("aneis"), anQ = an.robo || 0, anV = (vm("aneis", 0) || 0) + (vm("aneis", 1) || 0), anM = mt(an, "ouro") + mt(an, "prata");
  // metal dos anéis (21/12/2026, hipótese): com 3 ou mais vendidas por metal, a divisão segue o vendido, com piso de 25% para cada metal (favorece o que vende, mas preserva o outro); sem isso, a divisão do motor, ajustada ao total
  const anOuro = anQ <= 0 ? null : anV >= MIN_VENDA_METAL ? Math.round(anQ * Math.min(0.75, Math.max(0.25, (vm("aneis", 0) || 0) / anV))) : anM > 0 ? Math.round((anQ * mt(an, "ouro")) / anM) : null;
  L.push({ id: "aneis", nome: "Anéis", mandar: anQ, ouro: anOuro, prata: anOuro == null ? null : anQ - anOuro, vo: vm("aneis", 0), vp: vm("aneis", 1), sit: sitDe(an.classe, an.enviadas || 0, an.vendidas || 0, an.giroComparavel, an.razao), env: an.enviadas || 0, ven: an.vendidas || 0 });
  // pulseiras e braceletes separados
  const pu = g("pulseiras"), puS = sb(pu, "Pulseiras"), brS = sb(pu, "Braceletes"), qP = puS ? puS.q + (brS && !(brS.vendidas > 0) ? brS.q : 0) : pu.robo || 0,   // sem venda de bracelete no histórico, a linha Pulseiras fica com a categoria inteira e Braceletes tem o mínimo à parte (21/12/2026)
   qBr = Math.max(R.braceleteMin, brS ? brS.q : 0);
  const [po, pp] = partir(qP, mt(pu, "ouro"), mt(pu, "prata"));
  L.push({ id: "pulseiras", nome: "Pulseiras", mandar: qP, ouro: po, prata: pp, vo: vs("pulseirasC", 0, vm("pulseiras", 0)), vp: vs("pulseirasC", 1, vm("pulseiras", 1)), sit: sitDe(pu.classe, puS ? puS.enviadas : pu.enviadas || 0, puS ? puS.vendidas : pu.vendidas || 0, pu.giroComparavel, pu.razao), env: puS ? puS.enviadas : pu.enviadas || 0, ven: puS ? puS.vendidas : pu.vendidas || 0 });
  L.push({ id: null, nome: "Braceletes", mandar: qBr, ouro: dividir(qBr, vs("braceletes", 0, null), vs("braceletes", 1, null))[0], prata: dividir(qBr, vs("braceletes", 0, null), vs("braceletes", 1, null))[1], vo: vs("braceletes", 0, null), vp: vs("braceletes", 1, null), sit: sitDe(null, brS ? brS.enviadas : 0, brS ? brS.vendidas : 0, 0, null, true), env: brS ? brS.enviadas : 0, ven: brS ? brS.vendidas : 0 });
  [["conjuntos", "Conjuntos"], ["trios", "Trios de argolas"], ["infantil", "Infantil"], ["masculino", "Masculino"], ["tornozeleiras", "Tornozeleiras"]].forEach(([id, nome]) => { const t = g(id); if ((t.robo || 0) > 0) L.push({ id, nome, mandar: t.robo, ouro: dividir(t.robo, vm(id, 0), vm(id, 1))[0], prata: dividir(t.robo, vm(id, 0), vm(id, 1))[1], vo: vm(id, 0), vp: vm(id, 1), sit: sitDe(t.classe, t.enviadas || 0, t.vendidas || 0, t.giroComparavel, t.razao, ["conjuntos", "trios", "tornozeleiras"].includes(id)), env: t.enviadas || 0, ven: t.vendidas || 0 }); });
  return L.filter((l) => l.mandar > 0);
}

/** Modelo da ficha simples: o modelo normal (identificação, preferências, pedidos) + as linhas já ajustadas. */
export function modeloSimples(sim, meta = {}, agora = Date.now()) {
  const base = modeloDaFicha(sim, meta), linhas = linhasSimples(sim, agora);
  return { ...base, linhasSimples: linhas, totalSimples: linhas.reduce((s, l) => s + l.mandar, 0), natal: dataIso(agora) <= REGRA_SIMPLES.natalAte };
}

export function documentoSimples(modelos, { titulo = "Fichas simples" } = {}) {
  const fs1 = (m) => {
    const rows = m.linhasSimples.map((l) => "<tr><td>" + esc(l.nome) + "</td><td><b>" + l.mandar + '</b></td><td class="o">' + (l.ouro != null ? l.ouro : "-") + '</td><td class="p">' + (l.prata != null ? l.prata : "-") + '</td><td class="o">' + (l.vo != null ? l.vo : "-") + '</td><td class="p">' + (l.vp != null ? l.vp : "-") + "</td></tr>").join("");
    const mandar = '<table class="g"><colgroup><col style="width:28%"><col style="width:12%"><col style="width:12%"><col style="width:12%"><col style="width:18%"><col style="width:18%"></colgroup><tr class="ttl"><th colspan="6">Quanto mandar · kit de ' + reais(m.valor) + '</th></tr><tr><th class="lb">Tipo</th><th class="lb">Mandar</th><th class="lb o">Ouro</th><th class="lb p">Prata</th><th class="lb o">Vendeu ouro</th><th class="lb p">Vendeu prata</th></tr>' + rows + '<tr class="tot"><td><b>Total</b></td><td><b>' + m.totalSimples + "</b></td><td></td><td></td><td></td><td></td></tr></table>";
    const quer = '<table class="g"><colgroup><col style="width:22%"><col style="width:78%"></colgroup><tr class="ttl"><th colspan="2">O que ela quer · app</th></tr>' + m.quer.map(([a, b]) => '<tr><td class="lb">' + esc(a) + '</td><td class="tx">' + esc(b) + "</td></tr>").join("") + "</table>";
    const ped = m.pedidos.length ? '<table class="g ped"><tr class="ttl"><th>Pedido dela · separar</th></tr>' + m.pedidos.map((p) => '<tr><td class="pn">' + esc(p) + "</td></tr>").join("") + "</table>" : "";
    const natal = avisoRodape(m) ? '<div class="nat">' + avisoRodape(m) + "</div>" : "";
    const rod = '<div class="rod"><table class="g"><tr class="ttl"><th>Revendedora · listagem</th></tr><tr><td class="l"><div class="q">' + esc(String(m.rep).toUpperCase()) + '</div><div class="n">' + esc(m.nome) + '</div><div class="at">' + esc(m.atendimentos) + '</div><div class="dt">' + esc(m.quando) + '</div></td></tr></table><table class="g"><tr class="ttl"><th>💰 Valor do kit</th></tr><tr><td class="v"><b>' + reais(m.valor) + "</b></td></tr></table></div>";
    return '<div class="fs"><div class="cor">' + mandar + quer + ped + natal + "</div>" + rod + "</div>";
  };
  let corpo = "";
  for (let i = 0; i < modelos.length; i += 2) corpo += '<div class="pp">' + modelos.slice(i, i + 2).map(fs1).join("") + "</div>";
  const css = "@page{size:A4 landscape;margin:5mm}*{box-sizing:border-box;margin:0;padding:0;-webkit-print-color-adjust:exact;print-color-adjust:exact}body{font:8.5pt 'Segoe UI',Arial,sans-serif;color:#1a1a1a;background:#fff}.pp{display:grid;grid-template-columns:1fr 1fr;gap:7mm;width:287mm;height:199mm;break-after:page;overflow:hidden}.pp:last-child{break-after:auto}.fs{display:flex;flex-direction:column;justify-content:space-between;height:199mm;overflow:hidden}.fs+.fs{border-left:1px dashed #999;padding-left:3.5mm;margin-left:-3.5mm}table{width:100%;border-collapse:collapse;table-layout:fixed;margin:0 0 1.5mm;border:1.5px solid #52617D}td,th{border:1px solid #C9D0DD;padding:.75mm 1.2mm;text-align:center;vertical-align:middle;line-height:1.2;overflow-wrap:anywhere;font-size:9pt}tr.ttl th{background:#6C7894;color:#fff;font-size:9.5pt;border-color:#6C7894}table.ped tr.ttl th{background:#CDAE62;color:#3B3010;border-color:#CDAE62}td.lb,th.lb{background:#D2D9E8;color:#1F3358;font-weight:700}th.o,td.o{color:#9A6B00;font-weight:700}th.p,td.p{color:#4F6080;font-weight:700}td.tx{text-align:left}tr.tot td{background:#F4F1E7}td.pn{text-align:left;font-weight:600;font-size:10pt}.nat{border:1px solid #B8860B;text-align:center;font-weight:500;font-size:9.5pt;padding:1.5mm;line-height:1.35;color:#3B3010}.nat b{font-weight:800;color:#8A5A00}.rod{display:grid;grid-template-columns:62% 38%;gap:2mm;align-items:stretch}.rod table{height:100%;margin:0}.rod .q{font-size:10.5pt;font-weight:800;color:#0F6E56}.rod .n{font-size:10.5pt;font-weight:800;color:#534AB7}.rod .at{font-size:8.6pt;color:#444;margin-top:1mm}.rod .dt{font-size:15pt;font-weight:800;color:#1F3358}.rod td.l{background:#DDE3F0;padding:1.6mm}.rod td.v{background:#fff}.rod td.v b{font-size:14pt;color:#412402;white-space:nowrap}@media screen{body{background:#9AA3B2}.pp{background:#fff;margin:0 auto 6mm}}";
  const fit = "<script>[].slice.call(document.querySelectorAll('.fs')).forEach(function(b){var c=b.querySelector('.cor'),r=b.querySelector('.rod'),z=1;c.style.zoom=z;for(var i=0;i<30&&z>.5&&(c.getBoundingClientRect().height+r.getBoundingClientRect().height+4)>b.clientHeight;i++){z-=.03;c.style.zoom=z}});</script>";
  return '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>' + esc(titulo) + "</title><style>" + css + "</style></head><body>" + corpo + fit + "</body></html>";
}


/** Destaque de categoria: as 2 melhores entre as que vendem bem, só com volume (>= 30 enviadas) e força >= 0,12. */
const T0 = (tabela, forca) => tabela.filter((l) => l.sit === "Vende bem" && l.env >= 30).map((l) => [l.nome, forca(l.ven, l.env, 30)]).filter((x) => x[1] >= 0.12).sort((a, b) => b[1] - a[1]).slice(0, 2).map((x) => x[0]);

/** Ordem da tabela de Tipos (inclui as linhas de luxo): Vende bem, Normal, Poucos dados, Vende pouco; dentro do grupo, força ponderada (taxa × min(1, enviado/30)) do maior para o menor; empate = ordem original. Ordena os DADOS, antes de renderizar. */
export const RANK_SIT = { "Vende bem": 0, Normal: 1, "Poucos dados": 2, "Vende pouco": 3 };
export function ordenarTipos(linhas) {
  const forca = (l) => (l.env > 0 ? (l.ven / l.env) * Math.min(1, l.env / 30) : 0);
  return linhas.map((l, i) => ({ l: Object.assign({}, l, { f: forca(l) }), i })).sort((a, b) => (RANK_SIT[a.l.sit] ?? 1) - (RANK_SIT[b.l.sit] ?? 1) || b.l.f - a.l.f || a.i - b.i).map((x) => x.l);
}

// ---------- FICHA COMPACTA · HISTÓRICO BOM (20/12/2026, Marcus) ----------
// A4 paisagem, 2 fichas por folha, blocos colados e o conjunto cresce até ocupar a metade da folha.
// Palavras: MANDAR = o que vai no kit agora · Enviou/Vendeu = histórico dos últimos 12 meses.
export function documentoCompacto(modelos, { titulo = "Fichas compactas", luxo: comLuxo = false } = {}) {
  const n0 = (v) => (v == null ? "-" : v), corSit = (t) => (t === "Vende bem" ? "ok" : t === "Vende pouco" ? "bad" : t === "Normal" ? "nor" : t === "Poucos dados" ? "pdd" : "");
  const luxoMandar = (m, i, x) => (!m.natal ? "-" : i === 0 ? (x.ven > 0 ? 2 : 1) : x.ven > 0 ? 1 : 0);
  const bloco = (m) => {
    // força = taxa × confiança (confiança = min(1, enviado / 12)): amostra pequena não domina o ranking (21/12/2026)
    const forca = (v, e, k) => (e > 0 ? (v / e) * Math.min(1, e / k) : 0);
    // ANÉIS (21/12/2026): mesmas 4 situações e mesma ordem da tabela de Tipos. Situação = regra das linhas de luxo (poucos dados < MIN_ENV enviadas; vende pouco < 10%; vende bem >= 25% e 5 vendidas). Ordem dentro do grupo = força (taxa × confiança, confiança = min(1, enviado/12)).
    const sitAn = (l) => (l.env < MIN_ENV ? "Poucos dados" : l.ven / l.env < 0.1 ? "Vende pouco" : l.ven / l.env >= 0.25 && l.ven >= 5 ? "Vende bem" : "Normal");
    // linhas = tamanhos com envio (ou bloqueados que já venderam). Mais de 8 linhas: as 7 primeiras + "Outros" com a soma do resto, para nenhuma peça ficar sem tamanho (21/12/2026)
    const todas = m.aneis.filter((l) => l.mandar > 0 || (l.bloqueado && l.env > 0)).map((l) => Object.assign({}, l, { f: forca(l.ven, l.env, 12), sit: sitAn(l) }));
    const ordem = todas.sort((x, y) => RANK_SIT[x.sit] - RANK_SIT[y.sit] || y.f - x.f || y.env - x.env || Number(x.tam) - Number(y.tam));
    const soma0 = (g, k) => g.reduce((x, l) => x + (l[k] || 0), 0);
    let ar = ordem;
    if (ordem.length > 8) { const resto = ordem.slice(7); ar = ordem.slice(0, 7).concat([{ tam: "Outros (" + resto.length + " tam.)", outros: true, sit: "", mandar: soma0(resto, "mandar"), ouroM: m.aneis.some((l) => l.ouroM == null) ? null : soma0(resto, "ouroM"), prataM: m.aneis.some((l) => l.prataM == null) ? null : soma0(resto, "prataM"), env: soma0(resto, "env"), ven: soma0(resto, "ven"), ouroV: soma0(resto, "ouroV"), prataV: soma0(resto, "prataV") }]); }
    const fogoAn = new Set(ar.filter((l) => l.sit === "Vende bem" && l.f >= 0.25).slice(0, 3).map((l) => l.tam));
    const sa = (k) => ar.reduce((x, l) => x + (l[k] || 0), 0);
    const nTam = ordem.filter((l) => l.mandar > 0).length;
    const aneis = '<table class="g nw"><colgroup><col style="width:21%"><col style="width:14%"><col style="width:8%"><col style="width:7%"><col style="width:7%"><col style="width:10%"><col style="width:10%"><col style="width:8%"><col style="width:7%"><col style="width:8%"></colgroup><tr class="ttl"><th rowspan="2">Tamanho</th><th rowspan="2">Situação</th><th colspan="3" class="gh se">O que enviar</th><th colspan="5" class="sep gh">Análise · ' + (m.nc && m.nc < 6 ? "últimas " + m.nc + (m.nc === 1 ? " venda" : " vendas") : "últimas 6 vendas") + '</th></tr><tr><th>Total</th><th class="o">Ouro</th><th class="p se">Prata</th><th class="sep">Enviados</th><th>Vendidos</th><th>%</th><th class="o">Ouro</th><th class="p">Prata</th></tr>' + ar.map((l) => '<tr><td class="' + corSit(l.sit) + '"><div class="tmw">' + l.tam + (fogoAn.has(l.tam) ? '<span class="fr">🔥</span>' : "") + '</div></td><td class="' + corSit(l.sit) + '">' + l.sit + '</td><td class="mt"><b>' + l.mandar + '</b></td><td class="o">' + n0(l.ouroM) + '</td><td class="p se">' + n0(l.prataM) + '</td><td class="sep">' + l.env + "</td><td>" + l.ven + "</td><td>" + pct(l.ven, l.env) + '</td><td class="o">' + l.ouroV + '</td><td class="p">' + l.prataV + "</td></tr>").join("") + '<tr class="tot"><td><b>Total (' + nTam + ' tamanhos)</b></td><td></td><td class="mt"><b>' + sa("mandar") + '</b></td><td class="o"><b>' + (ar.some((l) => l.ouroM == null) ? "-" : sa("ouroM")) + '</b></td><td class="p se"><b>' + (ar.some((l) => l.prataM == null) ? "-" : sa("prataM")) + '</b></td><td class="sep"><b>' + sa("env") + "</b></td><td><b>" + sa("ven") + "</b></td><td><b>" + pct(sa("ven"), sa("env")) + '</b></td><td class="o"><b>' + sa("ouroV") + '</b></td><td class="p"><b>' + sa("prataV") + "</b></td></tr></table>";
    const T = m.tabela, fogoT = new Set(T0(m.tabela, forca)), tot = (k) => T.reduce((x, l) => x + (l[k] || 0), 0);
    const luxo = (comLuxo ? (m.lux || []) : []).map((x, i) => ({ nome: i ? "Luxo R$ 300 a 700" : "Luxo R$ 200 a 300", env: x.env, ven: x.ven, vo: x.vo, vp: x.vp, lux: true, mandar: luxoMandar(m, i, x), sit: x.env < MIN_ENV ? "Poucos dados" : x.ven / x.env < 0.1 ? "Vende pouco" : x.ven / x.env >= 0.25 && x.ven >= 5 ? "Vende bem" : "Normal" }));
    const celT = (l) => '<td class="' + corSit(l.sit) + '"><div class="tmw">' + esc(l.nome) + (fogoT.has(l.nome) ? '<span class="fr">🔥</span>' : "") + "</div></td>";
    const linha = (l) => "<tr>" + celT(l) + '<td class="' + corSit(l.sit) + '">' + esc(l.sit) + '</td><td class="mt"><b>' + l.mandar + '</b></td><td class="o">' + n0(l.ouro) + '</td><td class="p se">' + n0(l.prata) + '</td><td class="sep">' + l.env + "</td><td>" + l.ven + "</td><td>" + pct(l.ven, l.env) + '</td><td class="o">' + n0(l.vo) + '</td><td class="p">' + n0(l.vp) + "</td></tr>";
    const lx = (l) => "<tr>" + celT(l) + '<td class="' + corSit(l.sit) + '">' + esc(l.sit) + '</td><td class="mt"><b>' + l.mandar + '</b></td><td class="o"></td><td class="p se"></td><td class="sep">' + l.env + "</td><td>" + l.ven + "</td><td>" + pct(l.ven, l.env) + '</td><td class="o">' + n0(l.vo) + '</td><td class="p">' + n0(l.vp) + "</td></tr>";
    const tipos = '<table class="g nw"><colgroup><col style="width:21%"><col style="width:14%"><col style="width:8%"><col style="width:7%"><col style="width:7%"><col style="width:10%"><col style="width:10%"><col style="width:8%"><col style="width:7%"><col style="width:8%"></colgroup><tr class="ttl"><th rowspan="2">Tipo</th><th rowspan="2">Situação</th><th colspan="3" class="gh se">O que enviar</th><th colspan="5" class="sep gh">Análise · ' + (m.nc && m.nc < 6 ? "últimas " + m.nc + (m.nc === 1 ? " venda" : " vendas") : "últimas 6 vendas") + '</th></tr><tr><th>Total</th><th class="o">Ouro</th><th class="p se">Prata</th><th class="sep">Enviados</th><th>Vendidos</th><th>%</th><th class="o">Ouro</th><th class="p">Prata</th></tr>' + ordenarTipos(T.concat(luxo)).map((l) => (l.lux ? lx(l) : linha(l))).join("") + '<tr class="tot"><td><b>Total</b></td><td></td><td class="mt"><b>' + tot("mandar") + '</b></td><td class="o"><b>' + tot("ouro") + '</b></td><td class="p se"><b>' + tot("prata") + '</b></td><td class="sep"><b>' + tot("env") + "</b></td><td><b>" + tot("ven") + "</b></td><td><b>" + pct(tot("ven"), tot("env")) + '</b></td><td class="o"><b>' + tot("vo") + '</b></td><td class="p"><b>' + tot("vp") + "</b></td></tr></table>";
    const quer = tabelaQuerFixa(m.quer, m.pedidos);
    const av = avisoPartes(comLuxo ? m : Object.assign({}, m, { natal: false })), natal = av.length ? '<div class="nat">' + av.map((p) => '<div class="np"><span>' + p + "</span></div>").join("") + "</div>" : "";
    const vl = (r, v) => '<div class="vl"><b>' + r + ":</b> " + (v != null && v > 0 ? reais(v) : "Sem dado") + "</div>";
    const rod = '<div class="rod"><div class="id"><div class="t">Revendedora · listagem</div><div class="b"><div class="a"><span class="q">' + esc(String(m.rep).toUpperCase()) + '</span><span class="n">' + esc(m.nome) + '</span></div><div class="d"><span class="at">' + esc(m.atendimentos) + '</span><span class="dt">' + esc(m.quando) + '</span></div></div></div><div class="vv"><div class="t">Valor de venda</div><div class="b">' + vl("App", m.vendaApp) + vl("Folha", m.vendaFolha) + '</div></div><div class="vk"><div class="t">Valor do kit</div><div class="b"><b>' + reais(m.valor) + "</b></div></div></div>";
    return '<div class="fc"><div class="mo"><div class="in">' + aneis + tipos + quer + natal + rod + "</div></div></div>";
  };
  let corpo = "";
  for (let i = 0; i < modelos.length; i += 2) corpo += '<div class="pp">' + modelos.slice(i, i + 2).map(bloco).join("") + "</div>";
  const css = "@page{size:A4 landscape;margin:4mm}*{box-sizing:border-box;margin:0;padding:0;-webkit-print-color-adjust:exact;print-color-adjust:exact}body{font:8pt 'Segoe UI',Arial,sans-serif;color:#1a1a1a;background:#fff}.pp{display:grid;grid-template-columns:1fr 1fr;gap:0;width:289mm;height:202mm;break-after:page;overflow:hidden}.pp:last-child{break-after:auto}.fc{height:202mm;overflow:hidden;padding:2mm 2.6mm;display:flex}.fc+.fc{border-left:1px dashed #777}.mo{flex:1;border:1.4px solid #52617D;border-radius:1.4mm;padding:1.8mm;overflow:hidden}.in>*+*{margin-top:1.3mm}.in{transform-origin:top left}table{width:100%;border-collapse:collapse;table-layout:fixed;margin:0;border:1.5px solid #52617D}td,th{border:1px solid #B7C0D2;padding:.75mm 1.2mm;text-align:center;vertical-align:middle;line-height:1.2;overflow-wrap:anywhere;font-size:7.6pt}tr.ttl th{background:#6C7894;color:#fff;font-size:8.6pt;border-color:#6C7894}th{background:#DCE4F3;color:#1F3358;font-weight:700}table.ped tr.ttl th{background:#CDAE62;color:#3B3010;border-color:#CDAE62}th.o,td.o{color:#9A6B00}th.p,td.p{color:#4F6080}th.o,th.p{font-weight:700}td.ok{background:#CFE9D2;color:#14532D}td.bad{background:#F6C4C4;color:#8B1111}td.nor{background:#FFF5CC;color:#5C4A0A}td.pdd{background:#DCEBFA;color:#1F4E79}tr.tot td{background:#F4F1E7}tr.lx td{background:#FAFAF7}td.lb{background:#D2D9E8;color:#1F3358;font-weight:700}td.tx{text-align:left}td.pn{text-align:left;font-weight:600;font-size:8pt}table.qr td.tx{padding:.9mm 1.8mm;font-size:7.8pt;line-height:1.25}table.qr td.lb{font-size:7.6pt;padding:.9mm 1.2mm}table.qr tr.fi td.lb{background:#E6D3A0;color:#3B3010}.fg{display:inline-block;padding:0 2.2mm;border-left:1px solid #B9C2D4}.fg:first-child{border-left:0;padding-left:0}table.qr tr.pd td.lb{background:#F0D88A;color:#3B3010}table.qr tr.pd td.tx{background:#FFF6D6}table.qr tr.ch th{font-size:7.2pt;padding:.4mm}.tmw{position:relative}.fr{position:absolute;right:.4mm;top:50%;transform:translateY(-50%);font-size:7pt;line-height:1}table.nw td,table.nw th{white-space:nowrap}tr.ttl th{border:1px solid #9AA6BE}table.g tr th{border:1px solid #9AA6BE}table.g tr.ttl th{border-top:1.5px solid #52617D}table.g tr th.sep,table.g tr th.se{border-top:1.5px solid #52617D}table.g tr th.sep,table.g tr td.sep{border-left:1.25pt solid #4B5563}table.g tr th.se,table.g tr td.se{border-right:1.25pt solid #4B5563}table.g tr th{height:5mm;padding:.6mm 1.2mm;vertical-align:middle;text-align:center}.nat{display:flex;align-items:stretch;border:1.2px solid #B8860B;color:#3B3010}.np{flex:1 1 auto;display:flex;align-items:center;text-align:left;font-size:8.5pt;font-weight:400;padding:1.1mm 1.8mm;line-height:1.3}.np+.np{border-left:1px solid #B8860B}.np b{font-weight:700;color:#3B3010}.rod{display:grid;grid-template-columns:minmax(0,2.1fr) minmax(0,1fr) minmax(0,.85fr);align-items:stretch;border:1.5px solid #52617D}.rod>div{display:flex;flex-direction:column}.rod .t{background:#6C7894;color:#fff;font-weight:700;font-size:8.6pt;text-align:center;padding:.75mm 1.2mm;border-left:1px solid #fff}.rod .id .t{border-left:0}.rod .b{flex:1;display:flex;align-items:center;justify-content:center;text-align:center;padding:1.4mm 1.2mm}.rod .id .b{background:#DDE3F0;padding:0;align-items:stretch;justify-content:stretch}.rod .a,.rod .d{display:flex;flex-direction:column;justify-content:center;align-items:center;gap:.5mm;padding:1.4mm 1.2mm}.rod .a{flex:1.55}.rod .d{flex:1;border-left:1px solid #fff}.rod .vk,.rod .vv{border-left:1.5px solid #52617D}.rod .vv .b{flex-direction:column;gap:.7mm;font-size:8pt;white-space:nowrap;background:#fff}.rod .vl b{color:#1F3358}.rod .q{font-weight:800;color:#0F6E56;font-size:9pt}.rod .n{font-weight:800;color:#534AB7;font-size:8pt}.rod .at{color:#444;font-size:8pt}.rod .dt{font-weight:800;color:#1F3358;font-size:9.6pt;white-space:nowrap}.rod .vk .b{background:#fff}.rod .vk b{font-size:11.5pt;color:#412402;white-space:nowrap}@media screen{body{background:#9AA3B2}.pp{background:#fff;margin:0 auto 6mm}}";
  const fit = "<script>[].slice.call(document.querySelectorAll('.mo')).forEach(function(b){var c=b.querySelector('.in'),cs=getComputedStyle(b),W=b.clientWidth-parseFloat(cs.paddingLeft)-parseFloat(cs.paddingRight),H=b.clientHeight-parseFloat(cs.paddingTop)-parseFloat(cs.paddingBottom),lo=.5,hi=1;function ok(z){c.style.zoom=z;c.style.width=(W/z)+'px';return c.getBoundingClientRect().height<=H-1}for(var i=0;i<14;i++){var mid=(lo+hi)/2;if(ok(mid))lo=mid;else hi=mid}ok(lo);b.dataset.z=lo.toFixed(2)});</script>";
  return '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>' + esc(titulo) + "</title><style>" + css + "</style></head><body>" + corpo + fit + "</body></html>";
}

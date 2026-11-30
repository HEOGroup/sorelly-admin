export const dynamic = "force-dynamic";
export const runtime = "nodejs";
// Busca de CLIENTES cadastradas na DevMaster (tabela dmaam), por nome ou por código. Leitura somente.
// Usada pelo botão "Incluir cliente" do Atendimento interno (Tamara, 09/11/2026): o nome da cliente tem que vir do cadastro, não de texto livre.
//   GET /api/clientes-busca?q=bruna leticia   (mínimo 3 letras)   ou   ?q=9472 (só números = código)
// Quem pode: a Diretoria e o setor Agendamento. Devolve no máximo 15 clientes (ativas primeiro), com código, nome, cidade, celular e situação.
// Kits novos (30/11/2026, Leonardo: "colocar um buscar" no Nova revendedora): o setor Kits novos também pode buscar; 10 ou 11 números = telefone ou CPF;
//   GET /api/clientes-busca?ficha=006659  -> ficha para preencher o kit: endereço, bairro, CEP, cidade, telefone, cadastro e o último kit (data e representante).
import { erro, json, rota } from "@/server/http";
import { consultarTabela } from "@/server/devmaster2";
import { municipios, nomeNormal, vendedores } from "@/server/revendedoras";
import { podeModulo } from "@/server/permissoes";

const CAMPOS = ["aam_codigo", "aam_nome", "aam_municipio", "aam_estado", "aam_celular", "aam_whatsapp", "aam_situacao", "aam_bairro"];
const CAMPOS_FICHA = CAMPOS.concat(["aam_telefone1", "aam_endereco", "aam_numero", "aam_complemento", "aam_cep", "aam_datacadastro"]);
const semAcento = (t) => String(t || "").normalize("NFD").replace(/[̀-ͯ]/g, "");
const situacao = (s) => (s === "A" ? "Ativa" : s === "B" ? "Bloqueada" : "Inativa");
const cepBR = (c) => { const d = String(c || "").replace(/\D/g, ""); return d.length === 8 ? d.slice(0, 5) + "-" + d.slice(5) : d; };

async function ficha(cod) {
  const r = await consultarTabela("dmaam", { registros: 1, campos: CAMPOS_FICHA, filtro: { aam_codigo: cod } });
  const p = r.itens[0];
  if (!p) return null;
  const [mun, conds, vend] = await Promise.all([
    municipios([String(p.aam_municipio || "")]),
    consultarTabela("dmafi", { registros: 100, campos: ["afi_data", "afi_vendedor"], ordem: "afi_data desc", filtro: { afi_cliente: cod } }),
    vendedores().catch(() => new Map()),
  ]);
  const m = mun.get(String(p.aam_municipio || "")) || {}, ult = conds.itens[0];
  const rua = [String(p.aam_endereco || "").trim(), String(p.aam_numero || "").trim()].filter(Boolean).join(", ");
  return {
    cod: p.aam_codigo, nome: nomeNormal(p.aam_nome), situacao: situacao(p.aam_situacao),
    tel: String(p.aam_celular || p.aam_whatsapp || p.aam_telefone1 || "").replace(/\D/g, ""),
    rua: nomeNormal(rua), compl: nomeNormal(p.aam_complemento), bai: nomeNormal(p.aam_bairro), cep: cepBR(p.aam_cep),
    cidade: m.nome || "", uf: m.uf || String(p.aam_estado || "").toUpperCase(), cadastro: String(p.aam_datacadastro || "").slice(0, 10),
    kits: conds.itens.length, ultimoKit: ult ? { data: String(ult.afi_data || "").slice(0, 10), rep: vend.get(String(ult.afi_vendedor || "").trim()) || String(ult.afi_vendedor || "").trim() } : null,
  };
}

export const GET = rota(async (req, { eu, url }) => {
  if (eu.perfil !== "ADMIN" && !podeModulo(eu, "kndados") && !(eu.setores || []).some((x) => x === "agendamento" || x === "montagem")) return erro("Só a Diretoria, o Agendamento, a Montagem e os Kits novos podem fazer isso.", 403);   // a Montagem inclui as meninas do atendimento (11/11/2026)
  const cf = String(url.searchParams.get("ficha") || "").replace(/\D/g, "");
  if (cf) { const f = await ficha(cf.padStart(6, "0")); return f ? json({ ficha: f }) : erro("Cliente não encontrada na DevMaster.", 404); }
  const q = String(url.searchParams.get("q") || "").trim().slice(0, 80);
  if (!q) return json({ itens: [] });
  const soNumeros = /^\d+$/.test(q.replace(/[\s().-]/g, ""));
  if (!soNumeros && q.length < 3) return json({ itens: [] });
  const dg = q.replace(/\D/g, "");
  let r;
  if (soNumeros && dg.length >= 10) {   // telefone (celular) ou CPF: as duas buscas, sem repetir
    const [a, b] = await Promise.all([
      consultarTabela("dmaam", { registros: 30, campos: CAMPOS, filtro: { aam_celular: dg } }),
      dg.length === 11 ? consultarTabela("dmaam", { registros: 30, campos: CAMPOS, filtro: { aam_cpfcnpj: dg } }) : Promise.resolve({ itens: [] }),
    ]);
    const vistos = new Set();
    r = { itens: a.itens.concat(b.itens).filter((x) => !vistos.has(x.aam_codigo) && vistos.add(x.aam_codigo)) };
  } else {
    // A DevMaster guarda o nome em MAIÚSCULAS e o "like" diferencia maiúscula de minúscula
    const filtro = soNumeros ? { aam_codigo: dg.padStart(6, "0") } : { aam_nome: { like: "%" + semAcento(q).toUpperCase().replace(/[%_]/g, "") + "%" } };
    r = await consultarTabela("dmaam", { registros: 30, campos: CAMPOS, ordem: "aam_nome", filtro });
  }
  // Quem está ativa vem primeiro; inativa e bloqueada também aparecem (a cliente pode voltar depois de um tempo), com a situação escrita
  const ordem = { A: 0, B: 1, I: 2 };
  const lista = r.itens.slice().sort((a, b) => (ordem[a.aam_situacao] ?? 3) - (ordem[b.aam_situacao] ?? 3)).slice(0, 15);
  const mun = await municipios(lista.map((p) => String(p.aam_municipio || "")));
  return json({
    itens: lista.map((p) => {
      const m = mun.get(String(p.aam_municipio || "")) || {};
      return { cod: p.aam_codigo, nome: nomeNormal(p.aam_nome), cidade: m.nome || "", uf: m.uf || String(p.aam_estado || "").toUpperCase(), bairro: nomeNormal(p.aam_bairro), celular: p.aam_celular || p.aam_whatsapp || "", situacao: situacao(p.aam_situacao) };
    }),
  });
});

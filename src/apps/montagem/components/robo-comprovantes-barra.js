// Sorelly Admin · montagem — components/robo-comprovantes-barra.js
// Indicação DISCRETA do robô de conferência de comprovantes no topo do Direcionar (Marcus, 20/12/2026): situação, última execução, pendentes e o botão "Executar agora".
// O robô lê e classifica; nunca confirma pagamento nem corrige valor. Regras: domain/robo-comprovantes.js. Servidor: server/robo-comprovantes.js (rota /api/automatico/comprovantes).
import { useEffect, useRef, useState } from "react";
import { e } from "@/shared/react";
import { chamar } from "@/apps/montagem/lib/api";
import { useAoAbrirEVoltar } from "@/apps/montagem/lib/aba-visivel";
import { Botao } from "@/apps/montagem/components/padrao-fin";

const SP = "America/Sao_Paulo";
const hhmm = (ms) => new Intl.DateTimeFormat("pt-BR", { timeZone: SP, hour: "2-digit", minute: "2-digit" }).format(new Date(ms));
const dia = (ms) => new Intl.DateTimeFormat("en-CA", { timeZone: SP }).format(new Date(ms));
export function quando(ms, agora) { if (!ms) return ""; return dia(ms) === dia(agora || Date.now()) ? "hoje " + hhmm(ms) : new Intl.DateTimeFormat("pt-BR", { timeZone: SP, day: "2-digit", month: "2-digit" }).format(new Date(ms)) + " " + hhmm(ms); }

/** texto curto da situação a partir do estado que a rota devolve */
export function resumoRobo(est, agora) {
  if (!est || !est.cfg) return null;
  const u = est.ultima, pend = u ? (Number(u.itensTotal) || 0) + (Number(u.restamSemLeitura) || 0) : null;
  const sit = !est.cfg.ligado ? "desligado" : est.emAndamento ? "executando" : !est.iaDisponivel ? "sem leitura por IA" : u && u.erro ? "com erro" : "ativo";
  const ult = u && u.ts ? "última execução " + quando(u.ts, agora) : "ainda não executou";
  const pt = (pend === null ? "" : pend === 1 ? " · 1 pendente" : " · " + pend + " pendentes") + (est.orcamento && est.orcamento.estourou ? " · orçamento do mês acabou" : "");
  return { sit, texto: "Robô de comprovantes " + sit + " · " + ult + pt, erro: u && u.erro ? u.erro : "" };
}

export function RoboComprovantesBarra() {
  const sEst = useState(null), est = sEst[0], setEst = sEst[1], sRod = useState(false), rodando = sRod[0], setRodando = sRod[1], sMsg = useState(""), msg = sMsg[0], setMsg = sMsg[1];
  const vivo = useRef(true);
  const ler = () => chamar("GET", "/automatico/comprovantes").then((r) => { if (vivo.current && r && r.cfg) setEst(r); }).catch(() => {});
  useEffect(() => { vivo.current = true; return () => { vivo.current = false; }; }, []);
  useAoAbrirEVoltar(() => { ler(); }, [], 60000);   // busca ao abrir a tela e ao voltar para a aba; sem relógio no navegador
  const executar = () => {
    if (rodando) return; setRodando(true); setMsg("");
    chamar("POST", "/automatico/comprovantes?agora=1", {}).then((r) => { if (!vivo.current) return; setMsg(r && r.erro ? "Erro: " + r.erro : r && r.rodou === false ? (r.motivo || "Não rodou") : "Pronto: " + (r.lidos || 0) + " lidos"); return ler(); })
      .catch((x) => { if (vivo.current) setMsg("Erro: " + String((x && x.message) || x).slice(0, 80)); }).finally(() => { if (vivo.current) setRodando(false); });
  };
  const r = resumoRobo(est);
  if (!r) return null;
  return e("span", { className: "flex items-center gap-2 whitespace-nowrap text-[11px] font-normal", title: (est.orcamento ? "Gasto estimado do mês: R$ " + est.orcamento.reais.toFixed(2).replace(".", ",") + " de R$ " + est.orcamento.orcamento.toFixed(2).replace(".", ",") + ". " : "") + r.erro || "Lê os comprovantes novos na hora e revisa os pendentes às 12h e às 17h. Não confirma pagamento nem corrige valor." },
    e("span", null, msg || r.texto),
    e(Botao, { onClick: executar, desabilitado: rodando || !est.cfg.ligado, title: "Lê e classifica os comprovantes agora" }, rodando ? "Executando" : "Executar agora"));
}

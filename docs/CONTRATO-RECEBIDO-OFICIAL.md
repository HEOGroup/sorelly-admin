# Contrato: recebido oficial por acerto (versão 1)

Leitura única do que foi efetivamente recebido. O Direcionar é a fonte. A leitura não grava e não calcula comissão.

## Onde está

| Item | Valor |
|---|---|
| Arquivo | `src/apps/montagem/domain/recebido-oficial.js` |
| Funções | `recebidosOficiais(fontes, opc)`, `indiceRecebidos(resultado)`, `VERSAO_CONTRATO` |
| Teste | `scripts/testar-recebido-oficial.mjs` |

## Entrada

`fontes` é o próprio estado `s` da tela.

| Campo | Módulo gravado | Obrigatório |
|---|---|---|
| `lancFin` | `pag`, chaves `lf_` | sim |
| `acertosConsignado` | `aci`, chaves `a_` | para o devido do registro |
| `dp.pix` | `pag`, chaves `dp_` | para o Resumo de pagamentos |
| `pf`, `ff`, `cp` | `pf`, `ff`, `cp` | para o Resumo de pagamentos |

Sem `pf` e `ff`, `resumoIncluido` volta `false` e o confirmado fica menor. Não calcule comissão nesse caso.

`opc.desde` (`AAAA-MM-DD`) filtra pela data do acerto.

## Saída

`{versao, resumoIncluido, acertos:[...]}`. Cada acerto:

| Campo | Sentido |
|---|---|
| `chave` | id único do acerto: registro, senão `repAcertoId`, `internoId` ou id do lançamento |
| `ids` | `acertoId`, `lancamentos[]`, `numeroAcerto`, `kitId`, `internoId` |
| `origem` | `representante` ou `atendimento_interno` |
| `representante`, `revendedora`, `data` | identificação (`representante` é nulo no atendimento interno) |
| `devido` | valor original devido |
| `devidoFonte` | `registro`, `lancamento_a_pagar` ou `soma_das_linhas` |
| `composicaoDevido` | `acerto`, `brindeExcedente`, `multas` (nulo sem registro) |
| `confirmado` | dinheiro confirmado, sem repetição |
| `confirmadoNoAcerto` | parte que vale para este acerto, limitada ao devido |
| `pendente`, `excedente` | falta e sobra, separados |
| `quitouDividaAnterior`, `creditoUsado` | ajustes entre acertos |
| `componentes` | `pagamentos`, `brindes`, `porForma` |
| `foraDoDirecionar` | `loja`, `creditoCliente` |
| `isento`, `lancadoSemConfirmacao` | não são recebimento |
| `valorEmDuvida`, `emDuvida[]` | comprovante repetido: fora da base |
| `confirmacoes[]` | `parteId`, `pid`, `tipo`, `forma`, `valor`, `confirmadoEm`, `dataPagamento`, `por`, `origem`, `conta`, `comprovante` |
| `primeiraConfirmacao`, `ultimaConfirmacao` | datas |
| `correcoes[]`, `estornos[]`, `reaberturas[]` | histórico |
| `parcial`, `situacao` | `quitado`, `parcial`, `nada_recebido`, `com_excedente`, `cancelado` |
| `alertas[]` | ver abaixo |
| `assinatura` | muda quando o recebido ou o devido muda |

## Alertas

| Alerta | O que fazer |
|---|---|
| `devido_sem_registro_de_venda` | o devido é o que foi lançado, não a venda. Para base por venda, use outra fonte |
| `confirmado_so_no_resumo` | confirmado no Resumo de pagamentos; a parte ainda não tem `ok` |
| `confirmado_no_resumo_sem_linha` | não somado; conferir |
| `comprovante_em_mais_de_um_pagamento` | não somado; conferir |
| `pagamento_em_dois_lancamentos` | somado uma vez |

## Regras

1. Base de comissão sugerida: `confirmadoNoAcerto`. A regra é do Consolidado.
2. `multas` faz parte do devido. A leitura não diz qual real pagou multa ou joia.
3. O estorno zera a confirmação. Compare `assinatura` para refazer a conta.
4. Não somar `confirmado` com `foraDoDirecionar` sem decisão.

## Exemplo (dados fictícios)

```js
import { recebidosOficiais, indiceRecebidos } from "@/apps/montagem/domain/recebido-oficial";
const r = recebidosOficiais(s, { desde: "2026-12-01" });
const a = indiceRecebidos(r)["n:1234"];   // também por acertoId, internoId, "kit:<id>", id do lançamento
```

```json
{
  "chave": "AC1", "ids": {"acertoId": "AC1", "lancamentos": ["LFR_P1"], "numeroAcerto": 1234, "kitId": "K1", "internoId": null},
  "origem": "representante", "representante": "Rep Exemplo", "revendedora": "Cliente Exemplo", "data": "2026-12-10",
  "devido": 500, "devidoFonte": "soma_das_linhas", "composicaoDevido": null,
  "confirmado": 300, "confirmadoNoAcerto": 300, "pendente": 200, "excedente": 0,
  "componentes": {"pagamentos": 300, "brindes": 0, "porForma": {"pix": 300}},
  "lancadoSemConfirmacao": 200, "valorEmDuvida": 0,
  "confirmacoes": [{"parteId": "LFR_P1#0#0", "tipo": "pagamento", "forma": "pix", "valor": 300, "confirmadoEm": "2026-12-11T12:00:00.000Z", "origem": "robo"}],
  "situacao": "parcial", "parcial": true, "alertas": ["devido_sem_registro_de_venda"],
  "assinatura": "30000|50000|1|2026-12-11T12:00:00.000Z"
}
```

# Lote dos vínculos de numerário: resumo para a direção

Criado em 06/12/2026. Situação: **APLICADO na produção em 06/12/2026, por ordem do Marcus** ("Pode aplicar o lote na produção"). Este resumo serve para a direção conferir e para desfazer, se for preciso.

## 1. O que mudou (33 operações)

| Grupo | Quantas | O que mudou |
|---|---|---|
| Destinos com numerário | 6 | Veridiana da Rosa, Thalita Torazzi, Jessica Tobias → RP. Compufix, Telma, Thiago → PS |
| Contas da empresa | 3 | Itaú Empresas 34 → PI3, Unicred 34 → PU3, Caixa 59 → PCS |
| Conta pessoal (Admin Familiar) | 1 | Conta Marcus — Caixa → PXH (aprovado pelo Marcus) |
| Madeira Cor | 1 | Destino PRESTADOR novo, numerário PMC, ligado ao fornecedor das Negociações |
| Referência estável | 22 | Campo `chaveRef` em destinos de nome idêntico à ficha de Chaves Pix |

## 2. O que NÃO mudou

- Nagela Hess (retida: chave de teste), Mayara e Marciane (nome de uma palavra): fora do lote.
- Nenhum destino foi apagado. Nenhum id mudou. Nenhuma chave Pix foi alterada.
- A DevMaster não foi tocada. Pagamentos, mensagens e confirmações não foram feitos.
- A chave que o Direcionar usa em cada um dos 75 destinos é a mesma de antes (conferido).

## 3. Como desfazer

1. A cópia dos três módulos de ANTES está em `C:/Sorelly/lote-vinculos/copia-antes-2026-12-06-03-24-22.json` (fora do Git).
2. Para cada operação, devolver só o campo tocado ao valor da cópia: `numerario` e `numerarioNome` voltam a vazio; `chaveRef` volta a vazio.
3. Madeira Cor: DESATIVAR o destino (não excluir).
4. Não existe script de desfazer. Ele só nasce com ordem expressa da direção.

## 4. Onde está cada coisa

| Item | Caminho |
|---|---|
| Lote (as 33 operações, com evidência) | `C:/Sorelly/lote-vinculos/lote-vinculos-numerarios.json` |
| Script de aplicação (ensaio por padrão, `--aplicar` para valer) | `scripts/aplicar-lote-vinculos.mjs` |
| Conferência em memória | `scripts/validar-lote-vinculos.mjs` |
| Versões depois da aplicação | `cp` 81, `sc` 469, `ff` 594 |

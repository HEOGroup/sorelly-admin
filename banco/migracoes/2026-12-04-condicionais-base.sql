-- Base própria das condicionais (04/12/2026, Marcus). Cópia das condicionais ABERTAS da DevMaster e das peças delas, usada por src/server/condicionais-base.js.
-- APLICADO no banco de produção em 04/12/2026 (carga inicial: ~3.900 condicionais abertas, ~265 mil linhas de peças). Fica aqui para banco novo (regra P8: DDL fora do código do servidor).
-- Como aplicar: psql "$DATABASE_URL" -f banco/migracoes/2026-12-04-condicionais-base.sql

CREATE TABLE IF NOT EXISTS sorelly.dm_cond (
  codigo text PRIMARY KEY, dm_id bigint, cliente text, vendedor text, status text, data text, prevdevol text,
  qtditens numeric, valormerc numeric, qtdvendido numeric, qtdretitens numeric, valorsaldo numeric, dtfechamento text,
  assinatura text, itens_assinatura text, itens_em timestamptz, atualizado_em timestamptz NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS dm_cond_cliente ON sorelly.dm_cond (cliente);
CREATE INDEX IF NOT EXISTS dm_cond_status ON sorelly.dm_cond (status);

CREATE TABLE IF NOT EXISTS sorelly.dm_cond_item (
  dm_id bigint PRIMARY KEY, condicional text NOT NULL, item text, produto text, descricao text,
  quantidade numeric, valorun numeric, qtdretorno numeric, qtdvendido numeric);
CREATE INDEX IF NOT EXISTS dm_cond_item_cond ON sorelly.dm_cond_item (condicional);

CREATE TABLE IF NOT EXISTS sorelly.dm_produto (codigo text PRIMARY KEY, grupo text, codbarras text, atualizado_em timestamptz NOT NULL DEFAULT now());

-- chaves: 'trava' (uma sincronização por vez), 'ultima', 'ultima_ok' (resultado da última rodada), 'grupos' (nomes dos grupos da dmaad)
CREATE TABLE IF NOT EXISTS sorelly.dm_sync (chave text PRIMARY KEY, valor jsonb, em timestamptz NOT NULL DEFAULT now());

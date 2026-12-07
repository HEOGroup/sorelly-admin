-- Setor "Condicionais e estoque" (04/12/2026, Marcus): a base própria das condicionais ganha o tipo (reposição) e a observação de cada condicional,
-- o cadastro dos produtos, os nomes dos clientes e o ESTOQUE da DevMaster em todos os almoxarifados (dmabq). Lido por src/server/condicionais-base.js.
-- APLICADO no banco de produção em 04/12/2026. Fica aqui para banco novo (regra P8: DDL fora do código do servidor).
-- Como aplicar: psql "$DATABASE_URL" -f banco/migracoes/2026-12-04-condicionais-estoque.sql

ALTER TABLE sorelly.dm_cond ADD COLUMN IF NOT EXISTS xreposicao text;
ALTER TABLE sorelly.dm_cond ADD COLUMN IF NOT EXISTS obs text;

ALTER TABLE sorelly.dm_produto ADD COLUMN IF NOT EXISTS dm_id bigint;
ALTER TABLE sorelly.dm_produto ADD COLUMN IF NOT EXISTS descricao text;
ALTER TABLE sorelly.dm_produto ADD COLUMN IF NOT EXISTS subgrupo text;
ALTER TABLE sorelly.dm_produto ADD COLUMN IF NOT EXISTS precobase numeric;
ALTER TABLE sorelly.dm_produto ADD COLUMN IF NOT EXISTS precovenda numeric;
ALTER TABLE sorelly.dm_produto ADD COLUMN IF NOT EXISTS custopadrao numeric;
ALTER TABLE sorelly.dm_produto ADD COLUMN IF NOT EXISTS status text;
ALTER TABLE sorelly.dm_produto ADD COLUMN IF NOT EXISTS datacadastro text;
ALTER TABLE sorelly.dm_produto ADD COLUMN IF NOT EXISTS fornecedor text;
ALTER TABLE sorelly.dm_produto ADD COLUMN IF NOT EXISTS codrefforn text;

-- clientes das condicionais abertas (sem CPF): nome, celular, cidade e situação
CREATE TABLE IF NOT EXISTS sorelly.dm_cliente (codigo text PRIMARY KEY, nome text, celular text, cidade text, uf text, situacao text, atualizado_em timestamptz NOT NULL DEFAULT now());

-- estoque por produto e almoxarifado (só as linhas com saldo diferente de zero; a linha some quando o saldo zera)
CREATE TABLE IF NOT EXISTS sorelly.dm_estoque (
  dm_id bigint PRIMARY KEY, produto text NOT NULL, almox text NOT NULL, saldo numeric, customedio numeric, custo numeric,
  prevent numeric, prevsai numeric, qtdemp numeric, qtdped numeric, atualizado_em timestamptz NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS dm_estoque_produto ON sorelly.dm_estoque (produto);

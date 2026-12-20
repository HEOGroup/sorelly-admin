-- Listagens de kits: marca Impressa e Valor para montar (v0.21.628). A rota tambem cria sob demanda.
CREATE TABLE IF NOT EXISTS sorelly.listagem_impressa (listagem_id text PRIMARY KEY, impressa boolean NOT NULL DEFAULT true, por text, em timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS sorelly.listagem_valor (listagem_id text NOT NULL, cod text NOT NULL, valor numeric NOT NULL, por text, em timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (listagem_id, cod));

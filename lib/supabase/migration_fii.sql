-- Painel de FIIs: dados públicos do informe mensal da CVM (dados abertos), um registro por código.
-- Gravado pela rotina diária (às segundas ou com a tabela vazia). Sem esta migração, o painel
-- mostra só os dados que já existem na carteira (DY e peso).

BEGIN;

CREATE TABLE IF NOT EXISTS public.market_fii (
  ticker TEXT PRIMARY KEY,
  cnpj TEXT NOT NULL,
  name TEXT NOT NULL,
  segment TEXT,
  mandate TEXT,
  reference_month TEXT NOT NULL,
  vp_per_share NUMERIC(18, 6),
  net_worth NUMERIC(20, 2),
  shareholders INTEGER,
  -- { "2026-10": 158.32 }: valor patrimonial por cota em cada mês informado.
  vp_history JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS market_fii_cnpj_idx ON public.market_fii (cnpj);

-- Dado público da CVM: qualquer pessoa logada lê. Só o servidor grava.
ALTER TABLE public.market_fii ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Usuários leem dados de FIIs" ON public.market_fii;
CREATE POLICY "Usuários leem dados de FIIs" ON public.market_fii
  FOR SELECT TO authenticated USING (true);

REVOKE ALL ON public.market_fii FROM anon, authenticated;
GRANT SELECT ON public.market_fii TO authenticated;

COMMIT;

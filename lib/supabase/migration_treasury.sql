-- Taxas do Tesouro Prefixado e do Tesouro IPCA+ (sem juros semestrais) à venda no dia mais recente,
-- dos dados abertos do Tesouro Transparente. Gravado pela rotina diária. Sem esta migração, o
-- "Onde guardar" das metas compara só Tesouro Selic, CDB e LCI/LCA.

BEGIN;

CREATE TABLE IF NOT EXISTS public.market_treasury (
  kind TEXT NOT NULL CHECK (kind IN ('prefixado', 'ipca')),
  maturity DATE NOT NULL,
  -- % ao ano: prefixada no Prefixado, acima do IPCA no IPCA+.
  rate NUMERIC(8, 4) NOT NULL,
  base_date DATE NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (kind, maturity)
);

-- Dado público: qualquer pessoa logada lê. Só o servidor grava.
ALTER TABLE public.market_treasury ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Usuários leem taxas do Tesouro" ON public.market_treasury;
CREATE POLICY "Usuários leem taxas do Tesouro" ON public.market_treasury
  FOR SELECT TO authenticated USING (true);

REVOKE ALL ON public.market_treasury FROM anon, authenticated;
GRANT SELECT ON public.market_treasury TO authenticated;

COMMIT;

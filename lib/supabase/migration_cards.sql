-- Cartões de crédito e compras lançadas à mão. Pode rodar de novo sem problema: só cria o que ainda não existe.
-- O teto e a fatura prevista são calculados no app a partir destas duas tabelas.

BEGIN;

CREATE TABLE IF NOT EXISTS public.credit_cards (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 40),
  bank_limit NUMERIC(12, 2) CHECK (bank_limit IS NULL OR bank_limit > 0),
  closing_day SMALLINT NOT NULL CHECK (closing_day BETWEEN 1 AND 31),
  due_day SMALLINT NOT NULL CHECK (due_day BETWEEN 1 AND 31),
  -- Teto escolhido pela pessoa. Vazio: o app divide o limite ideal entre os cartões.
  ceiling NUMERIC(12, 2) CHECK (ceiling IS NULL OR ceiling >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_credit_cards_user ON public.credit_cards (user_id);

CREATE TABLE IF NOT EXISTS public.card_purchases (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  card_id UUID NOT NULL REFERENCES public.credit_cards(id) ON DELETE CASCADE,
  description TEXT NOT NULL CHECK (length(btrim(description)) BETWEEN 1 AND 80),
  -- Valor total da compra; as parcelas são divididas no app.
  amount NUMERIC(12, 2) NOT NULL CHECK (amount > 0),
  installments SMALLINT NOT NULL DEFAULT 1 CHECK (installments BETWEEN 1 AND 24),
  purchase_date DATE NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_card_purchases_user_date ON public.card_purchases (user_id, purchase_date);
CREATE INDEX IF NOT EXISTS idx_card_purchases_card ON public.card_purchases (card_id);

ALTER TABLE public.credit_cards ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.card_purchases ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Usuários gerenciam seus cartões" ON public.credit_cards;
CREATE POLICY "Usuários gerenciam seus cartões" ON public.credit_cards
  FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- A compra só pode apontar para um cartão da mesma pessoa.
DROP POLICY IF EXISTS "Usuários gerenciam suas compras no cartão" ON public.card_purchases;
CREATE POLICY "Usuários gerenciam suas compras no cartão" ON public.card_purchases
  FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (SELECT 1 FROM public.credit_cards c WHERE c.id = card_id AND c.user_id = auth.uid())
  );

REVOKE ALL ON public.credit_cards, public.card_purchases FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.credit_cards, public.card_purchases TO authenticated;

-- public.handle_updated_at vem de schema.sql.
DROP TRIGGER IF EXISTS set_credit_cards_updated_at ON public.credit_cards;
CREATE TRIGGER set_credit_cards_updated_at
  BEFORE UPDATE ON public.credit_cards
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

COMMIT;

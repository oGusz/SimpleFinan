-- Histórico das movimentações das metas (aportes e retiradas), para o fechamento do mês dizer
-- qual meta avançou. Pode rodar de novo sem problema. Sem esta tabela, o fechamento mostra a meta
-- mais perto do alvo.

BEGIN;

CREATE TABLE IF NOT EXISTS public.goal_movements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  goal_id UUID NOT NULL REFERENCES public.goals(id) ON DELETE CASCADE,
  -- Positivo é aporte, negativo é retirada.
  amount NUMERIC(12, 2) NOT NULL CHECK (amount <> 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_goal_movements_user_date ON public.goal_movements (user_id, created_at);

ALTER TABLE public.goal_movements ENABLE ROW LEVEL SECURITY;

-- Só registra movimentação de meta da própria pessoa; não há edição, só leitura e inclusão.
DROP POLICY IF EXISTS "Usuários leem suas movimentações de meta" ON public.goal_movements;
CREATE POLICY "Usuários leem suas movimentações de meta" ON public.goal_movements
  FOR SELECT TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Usuários registram movimentações das suas metas" ON public.goal_movements;
CREATE POLICY "Usuários registram movimentações das suas metas" ON public.goal_movements
  FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (SELECT 1 FROM public.goals g WHERE g.id = goal_id AND g.user_id = auth.uid())
  );

REVOKE ALL ON public.goal_movements FROM anon, authenticated;
GRANT SELECT, INSERT ON public.goal_movements TO authenticated;

COMMIT;

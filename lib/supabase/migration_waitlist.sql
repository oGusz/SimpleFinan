-- Lista de espera de recursos ainda desligados (hoje, a conexão automática com bancos).
-- Pode rodar de novo sem problema: só cria o que ainda não existe.
--
-- Para ver quantas pessoas pediram a conexão com bancos:
--   SELECT count(*) FROM public.feature_waitlist WHERE feature = 'open_finance';

BEGIN;

CREATE TABLE IF NOT EXISTS public.feature_waitlist (
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  feature TEXT NOT NULL CHECK (feature IN ('open_finance')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, feature)
);

ALTER TABLE public.feature_waitlist ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Usuários gerenciam sua lista de espera" ON public.feature_waitlist;
CREATE POLICY "Usuários gerenciam sua lista de espera" ON public.feature_waitlist
  FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

REVOKE ALL ON public.feature_waitlist FROM anon, authenticated;
GRANT SELECT, INSERT, DELETE ON public.feature_waitlist TO authenticated;

COMMIT;

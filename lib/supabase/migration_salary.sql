-- Planejamento de salário. Pode rodar de novo sem problema: só cria o que ainda não existe.
-- O salário e a renda extra ficam cifrados pelo servidor (AES-256-GCM, chave SALARY_ENCRYPTION_KEY):
-- a tabela guarda só texto cifrado, nunca o número.

BEGIN;

CREATE TABLE IF NOT EXISTS public.salary_profiles (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  salary_encrypted TEXT NOT NULL CHECK (length(salary_encrypted) BETWEEN 20 AND 500),
  extra_income_encrypted TEXT CHECK (extra_income_encrypted IS NULL OR length(extra_income_encrypted) BETWEEN 20 AND 500),
  payday SMALLINT CHECK (payday IS NULL OR payday BETWEEN 1 AND 31),
  strategy TEXT CHECK (strategy IS NULL OR strategy IN ('50-30-20', '70-20-10', 'pague-se-primeiro', 'seis-potes', 'base-zero')),
  pay_first_percent SMALLINT NOT NULL DEFAULT 15 CHECK (pay_first_percent BETWEEN 5 AND 50),
  -- Título normalizado da conta -> 'essential' ou 'lifestyle'. Vale para a série inteira de uma recorrente.
  bill_kinds JSONB NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(bill_kinds) = 'object'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.salary_profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Usuários gerenciam seu planejamento de salário" ON public.salary_profiles;
CREATE POLICY "Usuários gerenciam seu planejamento de salário" ON public.salary_profiles
  FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

REVOKE ALL ON public.salary_profiles FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.salary_profiles TO authenticated;

-- public.handle_updated_at vem de schema.sql.
DROP TRIGGER IF EXISTS set_salary_profiles_updated_at ON public.salary_profiles;
CREATE TRIGGER set_salary_profiles_updated_at
  BEFORE UPDATE ON public.salary_profiles
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

COMMIT;

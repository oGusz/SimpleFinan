-- Histórico de aceites: Termos de Uso, Política de Privacidade, declaração de maioridade e e-mails de novidades.
-- Serve de prova do consentimento (LGPD art. 8º, § 2º: quem precisa provar o aceite é o controlador).
-- Pode rodar de novo sem problema: só cria o que ainda não existe.
-- Sem esta tabela o app continua funcionando: o último aceite fica também em app_metadata da conta.

BEGIN;

CREATE TABLE IF NOT EXISTS public.consent_records (
  id BIGSERIAL PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('terms', 'privacy', 'adult', 'marketing')),
  granted BOOLEAN NOT NULL,
  -- Versão do documento aceito (TERMS_VERSION / PRIVACY_VERSION em lib/legal.ts).
  version TEXT CHECK (version IS NULL OR length(version) <= 40),
  -- Onde a escolha foi feita: cadastro, tela de aceite, Perfil ou link do e-mail.
  source TEXT NOT NULL CHECK (source IN ('signup', 'gate', 'profile', 'email')),
  -- Data e hora do servidor do banco: quem envia não escolhe.
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS consent_records_user_idx ON public.consent_records (user_id, created_at);

ALTER TABLE public.consent_records ENABLE ROW LEVEL SECURITY;

-- A pessoa lê o próprio histórico (entra no "Baixar meus dados"). Só o servidor grava, e nunca altera.
DROP POLICY IF EXISTS "Usuários leem os próprios aceites" ON public.consent_records;
CREATE POLICY "Usuários leem os próprios aceites" ON public.consent_records
  FOR SELECT TO authenticated USING (auth.uid() = user_id);

REVOKE ALL ON public.consent_records FROM anon, authenticated;
GRANT SELECT ON public.consent_records TO authenticated;

COMMIT;

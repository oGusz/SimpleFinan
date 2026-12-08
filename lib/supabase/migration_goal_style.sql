-- Ícone e cor escolhidos para cada meta. Pode rodar de novo sem problema.
-- Sem estas colunas o app continua funcionando: usa o ícone e a cor padrão da categoria.

BEGIN;

ALTER TABLE public.goals ADD COLUMN IF NOT EXISTS icon TEXT;
ALTER TABLE public.goals ADD COLUMN IF NOT EXISTS color TEXT;

ALTER TABLE public.goals DROP CONSTRAINT IF EXISTS goals_icon_length;
ALTER TABLE public.goals ADD CONSTRAINT goals_icon_length CHECK (icon IS NULL OR length(icon) <= 20);
ALTER TABLE public.goals DROP CONSTRAINT IF EXISTS goals_color_length;
ALTER TABLE public.goals ADD CONSTRAINT goals_color_length CHECK (color IS NULL OR length(color) <= 20);

COMMIT;

-- O PostgREST passa a enxergar as colunas novas na hora.
NOTIFY pgrst, 'reload schema';

// Chaves de recursos lidas na build: NEXT_PUBLIC_ chega igual ao cliente e ao servidor.

/**
 * Conexão de bancos via Open Finance (Pluggy). Desligada enquanto o custo fixo do provedor não se paga:
 * o Premium usa a importação de extrato por arquivo e a lista de espera mede a demanda.
 * Para religar, defina NEXT_PUBLIC_OPEN_FINANCE_ENABLED=true na Vercel e faça um novo deploy.
 */
export const OPEN_FINANCE_ENABLED = process.env.NEXT_PUBLIC_OPEN_FINANCE_ENABLED === 'true'

export const OPEN_FINANCE_OFF_MESSAGE =
  'A conexão automática com bancos ainda não está disponível. Entre na lista de espera na tela Bancos.'

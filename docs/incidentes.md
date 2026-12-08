# Roteiro para incidente de segurança com dados pessoais

Base: LGPD art. 48 e Resolução CD/ANPD nº 15/2024 (Regulamento de Comunicação de Incidente de Segurança).
**Não substitui a revisão de um advogado.** Revise este roteiro quando a empresa ou a equipe mudar.

## Quem faz o quê

| Papel | Quem | Contato |
| --- | --- | --- |
| Responsável pela decisão (controlador) | Gustavo Silva | (preencher) |
| Encarregado de dados (DPO) | `NEXT_PUBLIC_LEGAL_DPO_NAME` | `NEXT_PUBLIC_LEGAL_PRIVACY_EMAIL` |
| Advogado de apoio | (preencher) | (preencher) |

## Primeira hora: conter

1. Anote a data e a hora em que você ficou sabendo, e como. **O prazo começa a contar daí.**
2. Pare o vazamento: troque a chave exposta e faça novo deploy.
   - `SUPABASE_SERVICE_ROLE_KEY` e a chave anon: Supabase → Project Settings → API → gerar novas chaves.
   - `CRON_SECRET`, `REVENUECAT_WEBHOOK_AUTH`, `RESEND_API_KEY`, `PLUGGY_CLIENT_SECRET`, `POSTHOG_PERSONAL_API_KEY`:
     gere novas no painel de cada serviço e atualize na Vercel.
   - `SALARY_ENCRYPTION_KEY`: **não troque sem planejar**. Trocar torna os salários salvos ilegíveis.
     Se ela vazou junto com o banco, troque e avise as pessoas que precisarão informar o salário de novo.
   - Conta invadida: Supabase → Authentication → Users → encerrar as sessões e forçar nova senha.
3. Guarde as evidências antes de apagar qualquer coisa: logs da Vercel, do Supabase (Logs Explorer) e do Sentry.
   Exporte e salve fora do serviço.

## Até o 2º dia útil: avaliar o risco

Responda por escrito:

- Quais dados? (e-mail, nome, finanças, salário cifrado, token de push, hash de senha)
- Quantas pessoas? Há crianças ou adolescentes? (o app é só para maiores de 18)
- Os dados estavam cifrados ou ilegíveis para quem acessou?
- O incidente pode causar **risco ou dano relevante** (por exemplo, dados financeiros, dados que permitam fraude,
  grande volume de pessoas)? Se sim, a comunicação é obrigatória. Na dúvida, fale com o advogado.

## Até 3 dias úteis: comunicar (se houver risco ou dano relevante)

1. **ANPD:** formulário de comunicação de incidente no site da ANPD (gov.br/anpd → Comunicação de Incidente
   de Segurança). Pode enviar com o que já se sabe e completar depois: a resolução dá prazo para complementar.
   Confira com o advogado se a empresa se enquadra como agente de pequeno porte, que pode ter prazo diferente.
2. **Pessoas afetadas:** e-mail individual (pelo Resend), em linguagem simples, com:
   - o que aconteceu e quando;
   - quais dados dela foram afetados;
   - os riscos e o que ela pode fazer (trocar senha, desconfiar de e-mails pedindo dados);
   - o que o SimpleFinan já fez;
   - o contato do encarregado.
   Se não der para avisar cada pessoa, publique o aviso no app e em `/sobre`.

## Depois

- Mantenha o registro do incidente (mesmo dos que não precisaram ser comunicados) por pelo menos 5 anos:
  data, dados afetados, avaliação de risco, medidas tomadas e comunicações feitas.
- Corrija a causa e anote o que mudou.

## Registro de incidentes

| Data em que soube | O que aconteceu | Dados e pessoas afetadas | Risco relevante? | Comunicou ANPD / titulares em | Medidas |
| --- | --- | --- | --- | --- | --- |
| | | | | | |

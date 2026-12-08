# Fornecedores, SDKs e rastreadores

Lista de quem trata dados dos usuários do SimpleFinan em nome do app, o que cada um recebe e o que falta
fazer. A mesma lista aparece em `/privacidade` ("Com quem compartilhamos"): se um fornecedor entrar ou sair,
atualize os dois lugares e o formulário de segurança de dados das lojas (`docs/lojas.md`, seção 6).

Revisado em 08/12/2026. **Não substitui a revisão de um advogado.**

## Quem trata dados pessoais

Os links dos contratos mudam com frequência: confira o documento atual no site de cada fornecedor, assine (ou aceite
no painel) e guarde uma cópia em PDF com a data.

| Fornecedor | Para quê | O que recebe | Onde roda | Contrato de tratamento (DPA) |
| --- | --- | --- | --- | --- |
| Supabase | Login, banco de dados, fotos de perfil | Tudo o que a pessoa cadastra, e-mail, nome, foto, hash da senha, histórico de aceites | Região do projeto no Supabase (confira em Project Settings → General) | Procure "DPA" em supabase.com/legal |
| Vercel | Hospedagem do site e da API; Vercel Analytics só com permissão | Endereço IP e requisições (hospedagem); telas visitadas, sem cookie (Analytics) | EUA e outras regiões | Procure "DPA" em vercel.com/legal |
| PostHog | Métricas de uso e gravações de sessão, só com permissão | Id da conta, telas, cliques, gravação com textos e valores ocultos, IP (para localização aproximada) | EUA (us.i.posthog.com) | Procure "DPA" em posthog.com (o site gera o documento para assinar) |
| Sentry | Registro de erros, sempre ligado | Mensagem de erro, tela, navegador e aparelho, amostras de desempenho; sem cookies, cabeçalhos, corpo de requisição ou dados da conta (`lib/sentry-options.ts`) | EUA (ingest.us.sentry.io) | Procure "DPA" em sentry.io/legal |
| Resend | Envio de e-mails (lembretes, resumo, avisos de teste e de renovação, alertas) | E-mail, nome e valor das contas no corpo do e-mail | EUA | Procure "DPA" em resend.com/legal |
| Expo (EAS / Expo Push) | Notificações no celular | Token de notificação e texto do aviso (sem nome nem valor da conta) | EUA | Procure "DPA" em expo.dev/terms |
| RevenueCat | Assinaturas nas lojas | Id da conta (App User ID), compras, loja, datas, dados técnicos do aparelho | EUA | Procure "DPA" em revenuecat.com (página Legal) |
| Apple e Google (lojas) | Cobrança, renovação e reembolso | Dados de pagamento da pessoa (o app nunca vê), histórico de compras | Mundial | Termos de desenvolvedor de cada loja |
| Google, Apple e Facebook (login social) | Entrada com a conta da pessoa | E-mail, nome e foto vindos do provedor | Mundial | Termos de cada plataforma para desenvolvedores |
| Pluggy | Conexão com bancos (desligada hoje, `NEXT_PUBLIC_OPEN_FINANCE_ENABLED`) | Consentimento do Open Finance, contas, saldos, transações, faturas, investimentos | Brasil | Contrato comercial da Pluggy: inclua cláusula de tratamento de dados antes de religar |

## Quem não recebe dado pessoal

| Serviço | O que recebe |
| --- | --- |
| Brapi e Yahoo Finance | Só o código do ativo (PETR4), pelo nosso servidor |
| CVM e Tesouro Direto | Nada: o servidor baixa arquivos públicos |
| Logo.dev (ou ícones do Google, sem a chave) | Só o site da empresa da conta (netflix.com), pelo nosso servidor |
| Google Fonts | Nada: as fontes são embutidas no build pelo `next/font` |

## SDKs no app da loja (`mobile/`)

| SDK | Coleta |
| --- | --- |
| react-native-purchases (RevenueCat) | Compras e App User ID; só é iniciado na tela Planos |
| expo-notifications | Token de push, só depois de a pessoa permitir |
| expo-local-authentication | Nada sai do aparelho: a biometria é verificada pelo sistema |
| @react-native-community/netinfo | Nada sai do aparelho: só confere se há internet |
| expo-web-browser, expo-linking, expo-haptics e afins | Nada |

## Cookies e armazenamento no navegador

| Item | Tipo | Precisa de permissão? |
| --- | --- | --- |
| Cookies `sb-*` do Supabase | Sessão de login | Não: necessário |
| `@simplefinan:*` no armazenamento local | Preferências, cópia da carteira, escolha sobre métricas | Não: necessário ou escolha da própria pessoa |
| PostHog (`ph_*`) | Identificador de métricas | Sim. Sem permissão o PostHog fica desligado e não grava nada (`opt_out_persistence_by_default`) |
| Vercel Analytics | Sem cookie | Sim: só carrega depois da permissão (`components/analytics-gate.tsx`) |

O pedido de permissão (`components/consent-prompt.tsx`) tem "Permitir" e "Recusar" com o mesmo peso, e a
escolha muda a qualquer hora em Perfil → Métricas de uso.

## O que foi tirado ou não é usado

- Não há SDK de publicidade, pixel do Facebook, Google Analytics nem IA de terceiros.
- `@capacitor/*` está nas dependências só para as pastas `android/` e `ios/`, que ficam por decisão do dono;
  o código do app não importa o Capacitor e nada dele roda no app publicado pelo Expo.

## Prazos de guarda nos fornecedores (falta preencher)

A política ainda diz "prazo a definir, pendente de revisão" para Sentry e PostHog, e `scripts/check-release.mjs`
barra a publicação por isso. Confira no painel de cada um e troque o texto em `app/privacidade/page.tsx` e
`app/excluir-conta/page.tsx`:

- Sentry: prazo de retenção do seu plano (Settings da organização).
- PostHog: prazo de retenção de eventos e de gravações do seu plano (Project settings).
- Resend: prazo dos logs de envio do seu plano.

## Prazos de guarda no próprio app

| Dado | Prazo | Como é apagado |
| --- | --- | --- |
| Dados da conta e o que a pessoa cadastra | Enquanto a conta existir | Exclusão da conta (`deleteAccount`) ou do item |
| Histórico de aceites (`consent_records`) | Enquanto a conta existir | Cai junto com a conta |
| Registro de envios (`notification_log`) | 400 dias (conquistas ficam enquanto a conta existir) | Rotina diária (`app/api/cron/daily`) |
| Limite de tentativas (`rate_limits`) | 1 dia | Rotina diária |
| Dados importados de um banco | Até desconectar o banco | `disconnectBank` |

# Licenças de código aberto, fontes e imagens

Conferido em 08/12/2026 a partir de `package-lock.json` (dependências de produção do site) e
`mobile/package-lock.json`. **Não substitui a revisão de um advogado.**

## Resumo

Nenhuma dependência usa GPL ou AGPL. Não há obrigação de abrir o código do SimpleFinan.

| Licença | Pacotes | Condição |
| --- | --- | --- |
| MIT, ISC, Apache-2.0, BSD, 0BSD, BlueOak | Quase todos (cerca de 240) | Manter o aviso de copyright e a licença junto com o código distribuído |
| MPL-2.0 | `@vercel/analytics`, `lightningcss` (só no build), `dompurify` (MPL ou Apache, à escolha) | Se você alterar um arquivo desses pacotes, precisa publicar a alteração daquele arquivo. Usar sem alterar não obriga nada |
| LGPL-3.0 | `@img/sharp-libvips-*` (dependência opcional do Next para otimizar imagens; o app usa `images.unoptimized`) | Roda só no servidor e não é distribuída ao usuário. Se um dia for distribuída, é preciso permitir trocar a biblioteca |
| FSL-1.1 (vira Apache-2.0 em 2 anos) | `sentry` (CLI usada no build para enviar source maps) | Pode usar; não pode criar um produto concorrente do Sentry com ela |
| CC-BY-4.0 | `caniuse-lite` (só no build) | Atribuição, já feita pelo pacote |
| Sem licença declarada no pacote | `zoid`, `post-robot`, `zalgo-promise`, `cross-domain-utils`, `cross-domain-safe-weakmap`, `universal-serialize` (vêm do `react-pluggy-connect`) | Projetos da krakenjs (PayPal), publicados como Apache-2.0 no GitHub. Confirme antes de religar a conexão com bancos |
| BSD-3-Clause ou GPL-2.0, à escolha | `node-forge` (ferramenta do Expo no app móvel) | Use pela BSD-3-Clause |

Para refazer a conferência, rode `npx license-checker --production --summary` na raiz e em `mobile/`.

## Fontes

| Fonte | Licença |
| --- | --- |
| Geist, Geist Mono (Vercel) | SIL Open Font License 1.1: uso comercial livre |
| Sora | SIL Open Font License 1.1: uso comercial livre |

## Ícones e imagens

| Item | Origem | Situação |
| --- | --- | --- |
| Ícones da interface | `lucide-react` (ISC) | Livre |
| Logo e ícone do SimpleFinan (`public/`) | Criados para o projeto (proposta da marca, dez/2026) | Próprios. Vale registrar a marca no INPI antes de investir em divulgação |
| Logos das empresas nas contas | Logo.dev | O plano gratuito exige o link "Logos por Logo.dev" numa página pública: está em `/sobre`. Os logos são marcas das próprias empresas, usados só para identificar a conta da pessoa |
| Monogramas (ex.: Vivo) | Desenhados no código (`lib/bill-brands.ts`) | Só letras e cor; sem copiar o logotipo |
| Botões Google, Apple e Facebook | Logos oficiais, exigidos pelas diretrizes de cada plataforma | Uso permitido nos botões de login |
| Textos | Escritos para o app | Próprios |

/**
 * Empresas conhecidas: quando o nome da conta cita uma delas, a conta mostra o logo da empresa.
 * O logo vem de /api/logo/<domínio>, que só aceita os domínios desta lista.
 * Para incluir uma empresa, basta uma linha nova: [domínio, palavras que a identificam].
 * Um terceiro item, opcional, troca a busca no logo.dev quando o logo do domínio sai ruim
 * (por exemplo 'ticker/VIVT3' busca pelo código da ação).
 */
const BRANDS: [string, string[], string?][] = [
  // Streaming, música e jogos
  ['netflix.com', ['netflix']],
  ['primevideo.com', ['prime video', 'amazon prime', 'amazon prime video']],
  ['disneyplus.com', ['disney', 'disney plus', 'disney+']],
  ['max.com', ['hbo', 'hbo max']],
  ['globoplay.globo.com', ['globoplay', 'globo play']],
  ['paramountplus.com', ['paramount', 'paramount+']],
  ['youtube.com', ['youtube', 'youtube premium', 'youtube music']],
  ['crunchyroll.com', ['crunchyroll']],
  ['mubi.com', ['mubi']],
  ['sky.com.br', ['sky']],
  ['spotify.com', ['spotify']],
  ['deezer.com', ['deezer']],
  ['tidal.com', ['tidal']],
  ['apple.com', ['apple', 'apple tv', 'apple music', 'apple one', 'icloud']],
  ['playstation.com', ['playstation', 'psn', 'ps plus']],
  ['xbox.com', ['xbox', 'game pass']],
  ['steampowered.com', ['steam']],
  ['nintendo.com', ['nintendo']],
  // Assinaturas e serviços digitais
  ['google.com', ['google one', 'google']],
  ['microsoft.com', ['microsoft', 'microsoft 365', 'office 365']],
  ['dropbox.com', ['dropbox']],
  ['openai.com', ['chatgpt', 'openai']],
  ['claude.ai', ['claude']],
  ['canva.com', ['canva']],
  ['adobe.com', ['adobe']],
  ['notion.so', ['notion']],
  ['duolingo.com', ['duolingo']],
  ['alura.com.br', ['alura']],
  ['udemy.com', ['udemy']],
  ['linkedin.com', ['linkedin']],
  ['tinder.com', ['tinder']],
  // Comida e mercado
  ['ifood.com.br', ['ifood']],
  ['rappi.com.br', ['rappi']],
  ['ze.delivery', ['ze delivery']],
  ['mcdonalds.com.br', ['mcdonalds', 'mc donalds', 'mequi']],
  ['burgerking.com.br', ['burger king']],
  ['carrefour.com.br', ['carrefour']],
  ['paodeacucar.com', ['pao de acucar']],
  ['assai.com.br', ['assai']],
  ['atacadao.com.br', ['atacadao']],
  // Transporte e viagens
  ['uber.com', ['uber', 'uber eats']],
  ['99app.com', ['99', '99 pop', '99app']],
  ['semparar.com.br', ['sem parar']],
  ['conectcar.com', ['conectcar']],
  ['ipiranga.com.br', ['ipiranga']],
  ['shell.com.br', ['shell']],
  ['airbnb.com', ['airbnb']],
  ['booking.com', ['booking']],
  ['latamairlines.com', ['latam']],
  ['voegol.com.br', ['voegol', 'gol linhas aereas']],
  ['voeazul.com.br', ['voeazul', 'azul linhas aereas']],
  ['decolar.com', ['decolar']],
  // Compras
  ['amazon.com.br', ['amazon']],
  ['mercadolivre.com.br', ['mercado livre', 'meli']],
  ['mercadopago.com.br', ['mercado pago']],
  ['shopee.com.br', ['shopee']],
  ['magazineluiza.com.br', ['magalu', 'magazine luiza']],
  ['americanas.com.br', ['americanas']],
  ['aliexpress.com', ['aliexpress']],
  ['shein.com', ['shein']],
  // Telefone, internet e TV
  ['vivo.com.br', ['vivo', 'vivo fibra']],
  ['claro.com.br', ['claro', 'net', 'claro net']],
  ['tim.com.br', ['tim', 'tim live']],
  ['oi.com.br', ['oi', 'oi fibra']],
  // Água, luz e gás
  ['sabesp.com.br', ['sabesp']],
  ['copasa.com.br', ['copasa']],
  ['cedae.com.br', ['cedae']],
  ['sanepar.com.br', ['sanepar']],
  ['embasa.ba.gov.br', ['embasa']],
  ['enel.com.br', ['enel']],
  ['cemig.com.br', ['cemig']],
  ['copel.com', ['copel']],
  ['light.com.br', ['light']],
  ['cpfl.com.br', ['cpfl']],
  ['celesc.com.br', ['celesc']],
  ['neoenergia.com', ['neoenergia', 'coelba', 'cosern', 'celpe']],
  ['equatorialenergia.com.br', ['equatorial']],
  ['energisa.com.br', ['energisa']],
  ['comgas.com.br', ['comgas']],
  ['ultragaz.com.br', ['ultragaz']],
  ['liquigas.com.br', ['liquigas']],
  // Bancos e cartões
  ['nubank.com.br', ['nubank', 'nu']],
  ['bancointer.com.br', ['inter', 'banco inter']],
  ['c6bank.com.br', ['c6', 'c6 bank']],
  ['itau.com.br', ['itau', 'itaucard']],
  ['bradesco.com.br', ['bradesco', 'bradescard']],
  ['santander.com.br', ['santander']],
  ['bb.com.br', ['banco do brasil', 'bb', 'ourocard']],
  ['caixa.gov.br', ['caixa', 'caixa economica']],
  ['picpay.com', ['picpay']],
  ['pagbank.com.br', ['pagbank', 'pagseguro']],
  ['neon.com.br', ['neon']],
  ['xpi.com.br', ['xp', 'xp investimentos']],
  ['btgpactual.com', ['btg']],
  ['portoseguro.com.br', ['porto seguro']],
  // Seguros
  ['youse.com.br', ['youse']],
  ['mapfre.com.br', ['mapfre']],
  ['allianz.com.br', ['allianz']],
  ['tokiomarine.com.br', ['tokio marine']],
  ['hdiseguros.com.br', ['hdi', 'hdi seguros']],
  ['azulseguros.com.br', ['azul seguros']],
  // Saúde, farmácia e academia
  ['unimed.coop.br', ['unimed']],
  ['amil.com.br', ['amil']],
  ['sulamerica.com.br', ['sulamerica', 'sul america']],
  ['hapvida.com.br', ['hapvida']],
  ['gndi.com.br', ['notredame', 'notre dame']],
  ['drogasil.com.br', ['drogasil']],
  ['drogaraia.com.br', ['raia', 'droga raia']],
  ['drogariasaopaulo.com.br', ['drogaria sao paulo']],
  ['paguemenos.com.br', ['pague menos']],
  ['smartfit.com.br', ['smart fit', 'smartfit']],
  ['wellhub.com', ['wellhub', 'gympass']],
  ['bodytech.com.br', ['bodytech']],
]

const plain = (text: string | null | undefined) =>
  (text ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[’'`]/g, '')
    .replace(/\s+/g, ' ')
    .trim()

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

// Palavra inteira ('nu' não pega 'nuvem'); palavras mais longas primeiro ('mercado pago' antes de 'mercado').
const MATCHERS = BRANDS.flatMap(([domain, words]) => words.map((word) => [plain(word), domain] as const))
  .sort((a, b) => b[0].length - a[0].length)
  .map(([word, domain]) => [new RegExp(`(^|[^a-z0-9+])${escape(word)}(?=$|[^a-z0-9])`), domain] as const)

export const BRAND_DOMAINS: ReadonlySet<string> = new Set(BRANDS.map(([domain]) => domain))

const LOGO_SOURCES = new Map(BRANDS.filter(([, , source]) => source).map(([domain, , source]) => [domain, source as string]))

/** Caminho da busca no logo.dev: o domínio, ou a busca alternativa da empresa. */
export const logoDevPath = (domain: string) => LOGO_SOURCES.get(domain) ?? domain

/** Domínio da empresa citada no nome da conta, ou null quando não é uma empresa conhecida. */
export function billBrandDomain(title: string | null | undefined): string | null {
  const text = plain(title)
  if (!text) return null
  for (const [matcher, domain] of MATCHERS) if (matcher.test(text)) return domain
  return null
}

/**
 * Empresas cujo logo no logo.dev sai borrado (só há imagem pequena), mesmo buscando pela ação:
 * o app desenha um selo nítido com a cor e o nome da marca, sem baixar imagem.
 */
const MONOGRAMS: Record<string, { background: string; color: string; text: string }> = {
  'vivo.com.br': { background: '#660099', color: '#ffffff', text: 'vivo' },
}

export const brandMonogram = (domain: string) => MONOGRAMS[domain] ?? null

export const brandLogoUrl = (domain: string) => `/api/logo/${encodeURIComponent(domain)}`

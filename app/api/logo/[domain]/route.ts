import { BRAND_DOMAINS, logoDevPath } from '@/lib/bill-brands'

// Logos mudam pouco: o navegador guarda por uma semana e a CDN da Vercel por um mês.
const CACHE = 'public, max-age=604800, s-maxage=2592000, stale-while-revalidate=86400'
// Sem logo agora não quer dizer nunca: o logo.dev responde 202 enquanto busca um domínio novo.
const MISS_CACHE = 'public, max-age=3600, s-maxage=3600'
const MAX_BYTES = 200_000
const TIMEOUT_MS = 5000
// SVG fica de fora: aberto direto no navegador, poderia rodar script na origem do app.
const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/x-icon', 'image/vnd.microsoft.icon']

/**
 * Com LOGO_DEV_TOKEN (chave publicável do logo.dev), usa logos em alta; sem ela, o favicon do Google.
 * O pedido sai do servidor: o serviço de logos não fica sabendo quem tem qual conta.
 */
function upstreamUrl(domain: string) {
  const token = process.env.LOGO_DEV_TOKEN
  if (token) {
    return `https://img.logo.dev/${logoDevPath(domain)}?token=${encodeURIComponent(token)}&size=96&retina=true&format=png&trimpad=0&fallback=404`
  }
  return `https://www.google.com/s2/favicons?domain=${domain}&sz=128`
}

export async function GET(_request: Request, { params }: { params: Promise<{ domain: string }> }) {
  const { domain } = await params
  // Só empresas da lista: a rota não pode virar um proxy aberto para qualquer endereço.
  if (!BRAND_DOMAINS.has(domain)) return new Response(null, { status: 404 })
  const miss = () => new Response(null, { status: 404, headers: { 'Cache-Control': MISS_CACHE } })

  try {
    const upstream = await fetch(upstreamUrl(domain), { signal: AbortSignal.timeout(TIMEOUT_MS) })
    const type = (upstream.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase()
    // O Google responde 404 com um globo genérico quando não acha o ícone: aí o app usa o ícone próprio.
    if (upstream.status !== 200 || !IMAGE_TYPES.includes(type)) return miss()

    const body = await upstream.arrayBuffer()
    if (body.byteLength === 0 || body.byteLength > MAX_BYTES) return miss()

    return new Response(body, {
      headers: { 'Content-Type': type, 'Cache-Control': CACHE, 'X-Content-Type-Options': 'nosniff' },
    })
  } catch {
    return new Response(null, { status: 502 })
  }
}

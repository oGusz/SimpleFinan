import { afterEach, describe, expect, it, vi } from 'vitest'
import { GET } from '@/app/api/logo/[domain]/route'

const call = (domain: string) => GET(new Request(`http://localhost/api/logo/${domain}`), { params: Promise.resolve({ domain }) })

afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

describe('/api/logo/[domain]', () => {
  it('recusa domínio fora da lista sem buscar nada', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    expect((await call('example.com')).status).toBe(404)
    expect((await call('169.254.169.254')).status).toBe(404)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('devolve a imagem com cache longo', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(new Uint8Array([1, 2, 3]), { headers: { 'content-type': 'image/png' } }))
    vi.stubGlobal('fetch', fetchMock)
    const response = await call('ifood.com.br')
    expect(response.status).toBe(200)
    expect(response.headers.get('content-type')).toBe('image/png')
    expect(response.headers.get('cache-control')).toContain('s-maxage')
    expect(String(fetchMock.mock.calls[0][0])).toContain('google.com/s2/favicons?domain=ifood.com.br')
  })

  it('usa o logo.dev quando há chave', async () => {
    vi.stubEnv('LOGO_DEV_TOKEN', 'pk_test')
    const fetchMock = vi.fn().mockResolvedValue(new Response(new Uint8Array([1]), { headers: { 'content-type': 'image/png' } }))
    vi.stubGlobal('fetch', fetchMock)
    await call('netflix.com')
    expect(String(fetchMock.mock.calls[0][0])).toMatch(/^https:\/\/img\.logo\.dev\/netflix\.com\?token=pk_test.*retina=true.*fallback=404/)
  })

  it('não repassa SVG nem resposta de erro', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('<svg/>', { headers: { 'content-type': 'image/svg+xml' } })))
    expect((await call('uber.com')).status).toBe(404)
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('x', { status: 404, headers: { 'content-type': 'image/png' } })))
    expect((await call('uber.com')).status).toBe(404)
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')))
    expect((await call('uber.com')).status).toBe(502)
  })
})

describe('/api/logo/[domain] sem logo ainda', () => {
  it('202 do logo.dev vira 404 com cache curto', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(new Uint8Array([1]), { status: 202, headers: { 'content-type': 'image/png' } })))
    const response = await GET(new Request('http://localhost/api/logo/ifood.com.br'), { params: Promise.resolve({ domain: 'ifood.com.br' }) })
    expect(response.status).toBe(404)
    expect(response.headers.get('cache-control')).toBe('public, max-age=3600, s-maxage=3600')
    vi.unstubAllGlobals()
  })
})

describe('/api/logo/[domain] com busca alternativa', () => {
  it('a Vivo é buscada pela ação, não pelo domínio', async () => {
    vi.stubEnv('LOGO_DEV_TOKEN', 'pk_test')
    const fetchMock = vi.fn().mockResolvedValue(new Response(new Uint8Array([1]), { headers: { 'content-type': 'image/png' } }))
    vi.stubGlobal('fetch', fetchMock)
    await GET(new Request('http://localhost/api/logo/vivo.com.br'), { params: Promise.resolve({ domain: 'vivo.com.br' }) })
    expect(String(fetchMock.mock.calls[0][0])).toMatch(/^https:\/\/img\.logo\.dev\/ticker\/VIVT3\?token=/)
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
  })
})

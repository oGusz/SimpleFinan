/**
 * Tipo de ícone de cada conta, deduzido do nome que a pessoa deu e, sem pista no nome, da categoria.
 * Ícones genéricos (uma TV para streaming, um carro para a parcela do carro): logos de marcas
 * dependeriam de autorização de cada empresa para ir às lojas.
 */
export type BillIconKey =
  | 'music'
  | 'game'
  | 'streaming'
  | 'cloud'
  | 'fuel'
  | 'car'
  | 'transport'
  | 'water'
  | 'power'
  | 'gas'
  | 'internet'
  | 'phone'
  | 'home'
  | 'card'
  | 'education'
  | 'pharmacy'
  | 'health'
  | 'gym'
  | 'insurance'
  | 'food'
  | 'pet'
  | 'kids'
  | 'tax'
  | 'other'

// A ordem importa: vence a primeira regra que bate ('youtube music' é música, 'seguro do carro' é carro).
const RULES: [BillIconKey, string[]][] = [
  ['music', ['spotify', 'deezer', 'apple music', 'youtube music', 'tidal', 'musica']],
  ['game', ['playstation', 'psn', 'xbox', 'game pass', 'steam', 'nintendo', 'jogo', 'jogos']],
  [
    'streaming',
    [
      'netflix', 'prime video', 'amazon prime', 'disney', 'hbo', 'max', 'globoplay', 'star+', 'paramount',
      'apple tv', 'youtube', 'crunchyroll', 'mubi', 'telecine', 'streaming', 'tv a cabo', 'sky',
    ],
  ],
  ['cloud', ['icloud', 'google one', 'dropbox', 'onedrive', 'chatgpt', 'claude']],
  ['fuel', ['gasolina', 'combustivel', 'etanol', 'diesel', 'posto']],
  [
    'car',
    [
      'carro', 'veiculo', 'moto', 'ipva', 'licenciamento', 'seguro auto', 'estacionamento', 'multa', 'oficina',
      'revisao', 'pedagio', 'sem parar', 'detran',
    ],
  ],
  ['transport', ['onibus', 'metro', 'uber', 'bilhete unico', 'transporte', '99', 'trem']],
  ['water', ['agua', 'sabesp', 'saneamento', 'copasa', 'cedae', 'sanepar', 'embasa', 'compesa', 'caesb']],
  [
    'power',
    [
      'luz', 'energia', 'eletricidade', 'enel', 'cemig', 'copel', 'light', 'cpfl', 'celesc', 'coelba',
      'equatorial', 'neoenergia', 'energisa', 'elektro',
    ],
  ],
  ['gas', ['gas', 'comgas', 'botijao', 'ultragaz', 'liquigas']],
  ['internet', ['internet', 'wifi', 'wi-fi', 'fibra', 'banda larga', 'net']],
  ['phone', ['celular', 'telefone', 'plano movel', 'tim', 'claro', 'vivo', 'oi']],
  [
    'home',
    ['aluguel', 'condominio', 'iptu', 'imovel', 'casa', 'apartamento', 'apto', 'moradia', 'diarista', 'faxina'],
  ],
  ['card', ['cartao', 'fatura', 'nubank', 'credito', 'inter', 'c6', 'itaucard']],
  [
    'education',
    ['escola', 'faculdade', 'curso', 'colegio', 'universidade', 'ingles', 'mensalidade escolar', 'material escolar'],
  ],
  ['pharmacy', ['farmacia', 'remedio', 'remedios', 'drogaria']],
  [
    'health',
    [
      'plano de saude', 'saude', 'unimed', 'amil', 'sulamerica', 'hapvida', 'notredame', 'medico', 'dentista',
      'consulta', 'exame', 'terapia', 'psicologo', 'odonto',
    ],
  ],
  ['gym', ['academia', 'smart fit', 'smartfit', 'gym', 'crossfit', 'pilates', 'gympass', 'wellhub', 'natacao']],
  ['insurance', ['seguro', 'seguros']],
  ['food', ['mercado', 'supermercado', 'ifood', 'restaurante', 'alimentacao', 'feira', 'padaria', 'acougue']],
  ['pet', ['pet', 'racao', 'veterinario', 'petshop', 'cachorro', 'gato']],
  ['kids', ['creche', 'bebe', 'fralda', 'baba', 'mesada']],
  ['tax', ['imposto', 'das', 'mei', 'inss', 'irpf', 'emprestimo', 'consorcio', 'financiamento', 'parcela']],
]

const CATEGORY_FALLBACK: Record<string, BillIconKey> = {
  moradia: 'home',
  'cartao de credito': 'card',
  cartao: 'card',
  alimentacao: 'food',
}

const plain = (text: string | null | undefined) =>
  (text ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

// Palavra inteira: 'gas' não pode pegar 'gasolina', nem 'net' pegar 'netflix'.
const MATCHERS = RULES.map(
  ([key, words]) =>
    [key, new RegExp(`(^|[^a-z0-9])(${words.map((word) => escape(plain(word))).join('|')})(?=$|[^a-z0-9])`)] as const,
)

export function billIconKey(bill: { title?: string | null; category?: string | null }): BillIconKey {
  const title = plain(bill.title)
  if (title) {
    for (const [key, matcher] of MATCHERS) if (matcher.test(title)) return key
  }
  return CATEGORY_FALLBACK[plain(bill.category)] ?? 'other'
}

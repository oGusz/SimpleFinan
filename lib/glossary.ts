// Explicações curtas, em linguagem simples, dos termos de investimento que aparecem na Carteira.
// Só definem o termo: não dizem se um valor é bom ou ruim para comprar.

export const GLOSSARY = {
  dy: {
    term: 'DY (Dividend Yield)',
    text: 'Quanto o fundo pagou em proventos nos últimos 12 meses, em relação ao preço da cota hoje. DY de 10% quer dizer que, para cada R$ 100 na cota, ele pagou R$ 10 no ano. O valor passado não garante o futuro.',
  },
  pvp: {
    term: 'P/VP (Preço sobre Valor Patrimonial)',
    text: 'Compara o preço da cota na bolsa com o valor dos imóveis e outros bens do fundo, por cota. Abaixo de 1, a bolsa paga menos do que o fundo diz que vale; acima de 1, paga mais. Sozinho, não diz se o fundo é bom.',
  },
  pvpAverage: {
    term: 'Média do P/VP',
    text: 'O P/VP médio do próprio fundo nos últimos meses. Ajuda a ver se o preço de hoje está acima ou abaixo do que costuma estar.',
  },
  lastDividend: {
    term: 'Último provento',
    text: 'Quanto o último pagamento do fundo ficou acima ou abaixo da média dos últimos 12 meses. Uma queda ou alta forte pode ser pontual; vale ver os comunicados do fundo.',
  },
  weight: {
    term: 'Peso',
    text: 'Quanto cada fundo representa do total que você tem em FIIs. Se você tem R$ 1.000 em FIIs e R$ 250 em um deles, o peso dele é 25%.',
  },
  target: {
    term: 'Alvo',
    text: 'O peso que você quer que cada ativo tenha, definido no Plano de aporte. "Abaixo do alvo" quer dizer que hoje ele pesa menos do que você planejou.',
  },
  segment: {
    term: 'Segmento',
    text: 'Em que o fundo investe: lajes corporativas, galpões de logística, shoppings, títulos de crédito imobiliário (papel) e outros.',
  },
  provento: {
    term: 'Provento',
    text: 'Dinheiro que uma empresa ou fundo paga a quem tem as ações ou cotas, como dividendos, juros sobre capital próprio e rendimentos de FIIs.',
  },
  passiveIncome: {
    term: 'Renda passiva',
    text: 'O que seus investimentos pagam por mês em proventos, sem você vender nada. Aqui é a média dos últimos 12 meses.',
  },
  equity: {
    term: 'Patrimônio',
    text: 'A soma do valor atual de todos os seus investimentos.',
  },
  averagePrice: {
    term: 'Preço médio',
    text: 'Quanto você pagou, em média, por cada ação ou cota, somando todas as suas compras. Serve para calcular seu ganho ou perda.',
  },
  gain: {
    term: 'Ganho',
    text: 'Quanto o ativo subiu ou caiu desde o preço médio que você pagou, pela cotação de hoje. Não conta os proventos recebidos.',
  },
  quote: {
    term: 'Cotação',
    text: 'O preço de uma ação ou cota na bolsa no último pregão.',
  },
  cdi: {
    term: 'CDI',
    text: 'Taxa que os bancos usam para emprestar entre si, quase igual à Selic. É a referência da renda fixa: um CDB que paga "100% do CDI" rende igual a ela.',
  },
  ipca: {
    term: 'IPCA',
    text: 'A inflação oficial do Brasil. Mostra quanto os preços subiram. Render menos que o IPCA quer dizer que o dinheiro perdeu poder de compra.',
  },
  ifix: {
    term: 'IFIX',
    text: 'Índice que reúne os fundos imobiliários mais negociados da bolsa. Serve para comparar seus FIIs com a média do mercado.',
  },
  aporte: {
    term: 'Aporte',
    text: 'Dinheiro novo que você coloca nos investimentos.',
  },
  factRelevant: {
    term: 'Fato relevante',
    text: 'Comunicado obrigatório que a empresa publica quando acontece algo que pode mexer no preço das ações, como uma fusão, venda de ativo ou mudança de comando.',
  },
} as const

export type GlossaryKey = keyof typeof GLOSSARY

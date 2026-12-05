import { redirect } from 'next/navigation'

// As notícias passaram para a Carteira; links antigos de push, e-mail e versões do app continuam funcionando.
export default function NoticiasPage() {
  redirect('/carteira#comunicados')
}

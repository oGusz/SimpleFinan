import { formatBRL } from '@/lib/format'
import { isNativeApp } from '@/lib/native-bridge'
import type { MonthRecap } from '@/lib/month-recap'

const WIDTH = 1080
const HEIGHT = 1350
const whole = (value: number) => formatBRL(value).replace(/,00$/, '')

function fontFamily(variable: string, fallback: string) {
  const value = getComputedStyle(document.documentElement).getPropertyValue(variable).trim()
  return value ? `${value}, ${fallback}` : fallback
}

function loadImage(src: string) {
  return new Promise<HTMLImageElement | null>((resolve) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => resolve(null)
    image.src = src
  })
}

/** Quebra o texto em linhas que cabem na largura. */
function wrap(context: CanvasRenderingContext2D, text: string, maxWidth: number) {
  const lines: string[] = []
  let line = ''
  for (const word of text.split(' ')) {
    const next = line ? `${line} ${word}` : word
    if (context.measureText(next).width > maxWidth && line) {
      lines.push(line)
      line = word
    } else {
      line = next
    }
  }
  if (line) lines.push(line)
  return lines
}

/** Linhas da imagem. Sem valores, só porcentagens e conquistas: dá para postar sem expor a renda. */
export function recapShareLines(recap: MonthRecap, showValues: boolean) {
  const lines: { label: string; value: string }[] = []
  if (recap.bills.count > 0) {
    lines.push({
      label: 'Contas',
      value: recap.bills.allPaid ? `todas as ${recap.bills.count} pagas 🎉` : `${recap.bills.paidCount} de ${recap.bills.count} pagas`,
    })
  }
  if (showValues && recap.sobra !== null) {
    lines.push({ label: recap.sobra >= 0 ? 'Sobrou' : 'Faltou', value: whole(Math.abs(recap.sobra)) })
  }
  if (recap.biggest) {
    lines.push({
      label: 'Maior conta',
      value: showValues ? `${recap.biggest.title}, ${whole(recap.biggest.amount)}` : `${recap.biggest.title} (${Math.round(recap.biggest.share * 100)}%)`,
    })
  }
  if (recap.goal) {
    lines.push({ label: 'Meta', value: `${recap.goal.title}: ${recap.goal.stage.toLowerCase()}, ${Math.round(recap.goal.percent)}%` })
  }
  return lines
}

async function drawRecap(recap: MonthRecap, showValues: boolean) {
  const canvas = document.createElement('canvas')
  canvas.width = WIDTH
  canvas.height = HEIGHT
  const context = canvas.getContext('2d')
  if (!context) return null
  await document.fonts?.ready
  const display = fontFamily('--font-sora', 'sans-serif')
  const body = fontFamily('--font-geist-sans', 'sans-serif')

  const background = context.createLinearGradient(0, 0, 0, HEIGHT)
  background.addColorStop(0, '#26302B')
  background.addColorStop(1, '#141C18')
  context.fillStyle = background
  context.fillRect(0, 0, WIDTH, HEIGHT)

  // Brilho Hortelã atrás do broto.
  const glow = context.createRadialGradient(WIDTH / 2, 260, 10, WIDTH / 2, 260, 420)
  glow.addColorStop(0, 'rgba(61, 220, 151, 0.22)')
  glow.addColorStop(1, 'rgba(61, 220, 151, 0)')
  context.fillStyle = glow
  context.fillRect(0, 0, WIDTH, 700)

  const icon = await loadImage('/icon.svg')
  if (icon) {
    context.save()
    context.beginPath()
    context.roundRect(WIDTH / 2 - 110, 120, 220, 220, 52)
    context.clip()
    context.drawImage(icon, WIDTH / 2 - 110, 120, 220, 220)
    context.restore()
  }

  context.textAlign = 'center'
  context.fillStyle = '#C9D8D0'
  context.font = `500 40px ${body}`
  context.fillText(`Meu ${recap.monthName}`, WIDTH / 2, 420)

  context.fillStyle = '#F4F8F6'
  context.font = `700 72px ${display}`
  let y = 510
  for (const line of wrap(context, recap.headline, WIDTH - 160)) {
    context.fillText(line, WIDTH / 2, y)
    y += 86
  }

  context.textAlign = 'left'
  y += 40
  for (const line of recapShareLines(recap, showValues)) {
    context.fillStyle = 'rgba(255, 255, 255, 0.06)'
    context.beginPath()
    context.roundRect(90, y, WIDTH - 180, 120, 36)
    context.fill()
    context.fillStyle = '#9FB0A8'
    context.font = `500 32px ${body}`
    context.fillText(line.label, 130, y + 50)
    context.fillStyle = '#FFC857'
    context.font = `700 40px ${display}`
    const value = wrap(context, line.value, WIDTH - 260)[0] ?? ''
    context.fillText(value, 130, y + 98)
    y += 144
    if (y > HEIGHT - 220) break
  }

  context.textAlign = 'center'
  context.fillStyle = '#3DDC97'
  context.font = `700 40px ${display}`
  context.fillText('SimpleFinan', WIDTH / 2, HEIGHT - 110)
  context.fillStyle = '#9FB0A8'
  context.font = `500 30px ${body}`
  context.fillText('Sobra no fim do mês.', WIDTH / 2, HEIGHT - 64)

  return new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
}

/**
 * Gera a imagem do fechamento e abre o compartilhamento do aparelho. Sem ele, baixa o arquivo
 * no navegador; no app, onde não dá para baixar, pede para tirar um print.
 */
export async function shareRecapImage(
  recap: MonthRecap,
  { showValues }: { showValues: boolean },
): Promise<'shared' | 'downloaded' | 'cancelled' | 'unsupported'> {
  const blob = await drawRecap(recap, showValues)
  if (!blob) return 'unsupported'
  const file = new File([blob], `simplefinan-${recap.month}.png`, { type: 'image/png' })

  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: `Meu ${recap.monthName} no SimpleFinan` })
      return 'shared'
    } catch (error) {
      if ((error as Error)?.name === 'AbortError') return 'cancelled'
    }
  }

  if (isNativeApp()) return 'unsupported'

  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = file.name
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
  return 'downloaded'
}

/** Só para a prévia e os testes visuais: a imagem como URL, sem compartilhar. */
export async function recapImageUrl(recap: MonthRecap, showValues: boolean) {
  const blob = await drawRecap(recap, showValues)
  return blob ? URL.createObjectURL(blob) : null
}

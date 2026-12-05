import 'server-only'
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto'

// O salário fica cifrado no banco com AES-256-GCM. A chave mora só no servidor (SALARY_ENCRYPTION_KEY),
// então quem lê a tabela pelo painel, por um backup ou por um vazamento do banco vê só texto cifrado.
// Trocar a chave torna ilegíveis os salários já salvos: a pessoa precisa informar de novo.

const VERSION = 'v1'
const IV_BYTES = 12

export class SalaryKeyMissingError extends Error {
  constructor() {
    super('SALARY_ENCRYPTION_KEY não configurada.')
  }
}

/** Qualquer texto serve de chave: o SHA-256 dele vira os 32 bytes do AES. */
function getKey(secret = process.env.SALARY_ENCRYPTION_KEY) {
  if (!secret || secret.trim().length < 16) throw new SalaryKeyMissingError()
  return createHash('sha256').update(secret.trim()).digest()
}

export function hasSalaryKey() {
  try {
    getKey()
    return true
  } catch {
    return false
  }
}

/** O id da pessoa entra como dado autenticado: um valor copiado para outra conta não decifra. */
export function encryptAmount(amount: number, userId: string, secret?: string) {
  const key = getKey(secret)
  const iv = randomBytes(IV_BYTES)
  const cipher = createCipheriv('aes-256-gcm', key, iv)
  cipher.setAAD(Buffer.from(userId))
  const data = Buffer.concat([cipher.update(String(amount), 'utf8'), cipher.final()])
  const tag = cipher.getAuthTag()
  return [VERSION, iv.toString('base64'), tag.toString('base64'), data.toString('base64')].join(':')
}

/** Retorna null para texto adulterado, de outra conta ou cifrado com outra chave. */
export function decryptAmount(payload: string | null | undefined, userId: string, secret?: string): number | null {
  if (!payload) return null
  const key = getKey(secret)
  const [version, iv, tag, data] = payload.split(':')
  if (version !== VERSION || !iv || !tag || !data) return null
  try {
    const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(iv, 'base64'))
    decipher.setAAD(Buffer.from(userId))
    decipher.setAuthTag(Buffer.from(tag, 'base64'))
    const text = Buffer.concat([decipher.update(Buffer.from(data, 'base64')), decipher.final()]).toString('utf8')
    const amount = Number(text)
    return Number.isFinite(amount) ? amount : null
  } catch {
    return null
  }
}

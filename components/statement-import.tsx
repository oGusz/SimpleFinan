'use client'

import { useRef, useState } from 'react'
import useSWR from 'swr'
import { FileUp, Loader2, Trash2 } from 'lucide-react'

import { deleteImportedStatements, getImportedStatus, importStatement } from '@/app/actions/statement'
import { ConfirmDialog } from '@/components/ui/modal'
import { useToast } from '@/components/ui/toast'
import { formatBRL, formatDate } from '@/lib/format'

// Abaixo do limite do servidor (900 mil caracteres) e do corpo padrão de uma Server Action (1 MB).
const MAX_FILE_BYTES = 850_000

/** OFX costuma vir em Windows-1252; UTF-8 inválido cai para ele em vez de virar "�". */
function decodeFile(buffer: ArrayBuffer) {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buffer)
  } catch {
    return new TextDecoder('windows-1252').decode(buffer)
  }
}

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`

/** Importação de extrato por arquivo (OFX ou CSV), com desfazer e apagar tudo. */
export function StatementImport({ onChange }: { onChange: () => void }) {
  const inputRef = useRef<HTMLInputElement>(null)
  const { toast } = useToast()
  const { data: status, mutate: reloadStatus } = useSWR(['imported-status'], () => getImportedStatus())
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [summary, setSummary] = useState<string | null>(null)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)

  const refresh = () => {
    reloadStatus()
    onChange()
  }

  const undo = async (batchId: string) => {
    const result = await deleteImportedStatements(batchId)
    if (result.error) {
      toast({ kind: 'error', message: result.error })
      return
    }
    setSummary(null)
    toast({ kind: 'info', message: 'Importação desfeita.' })
    refresh()
  }

  const handleFile = async (file: File | undefined) => {
    if (!file) return
    setError(null)
    setSummary(null)
    if (file.size > MAX_FILE_BYTES) {
      setError('Arquivo grande demais. Exporte um período menor, de até 1 ano.')
      return
    }

    setBusy(true)
    try {
      const result = await importStatement(decodeFile(await file.arrayBuffer()))
      if (!result.success) {
        setError(result.error)
        return
      }
      const parts = [
        `${plural(result.imported, 'lançamento novo', 'lançamentos novos')} de ${formatDate(result.firstDate)} a ${formatDate(result.lastDate)}`,
        `Entradas ${formatBRL(result.income)}, saídas ${formatBRL(result.expense)}`,
      ]
      if (result.duplicates) parts.push(`${plural(result.duplicates, 'já estava', 'já estavam')} no extrato`)
      if (result.skippedRows) parts.push(`${plural(result.skippedRows, 'linha não pôde', 'linhas não puderam')} ser lida${result.skippedRows === 1 ? '' : 's'}`)
      setSummary(parts.join('. ') + '.')
      if (result.imported > 0) {
        toast({ kind: 'success', message: 'Extrato importado.', action: { label: 'Desfazer', onClick: () => undo(result.batchId) } })
      }
      refresh()
    } catch (err) {
      console.error('[Extrato] Falha ao ler arquivo:', err)
      setError('Não foi possível ler o arquivo. Tente novamente.')
    } finally {
      setBusy(false)
      if (inputRef.current) inputRef.current.value = ''
    }
  }

  const deleteAll = async () => {
    setDeleting(true)
    setDeleteError(null)
    const result = await deleteImportedStatements()
    setDeleting(false)
    if (result.error) {
      setDeleteError(result.error)
      return
    }
    setConfirmOpen(false)
    setSummary(null)
    toast({ kind: 'success', message: 'Extratos importados apagados.' })
    refresh()
  }

  const importedCount = status?.count ?? 0

  return (
    <section className="space-y-3 rounded-2xl border border-slate-800/80 bg-slate-900/40 p-4">
      <div>
        <h2 className="text-sm font-semibold text-white">Importar extrato</h2>
        <p className="mt-1 text-xs leading-relaxed text-slate-400">
          No app ou site do seu banco, exporte o extrato da conta ou a fatura do cartão em OFX (ou CSV) e escolha o
          arquivo aqui. Importar o mesmo período de novo não duplica nada.
        </p>
      </div>

      {/* O input fica dentro do rótulo: o foco do teclado aparece no botão visível. */}
      <label
        className={`flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-emerald-700 text-sm font-semibold text-white focus-within:ring-2 focus-within:ring-emerald-300 ${busy ? 'pointer-events-none opacity-60' : ''}`}
      >
        <input
          ref={inputRef}
          type="file"
          accept=".ofx,.csv,.txt,application/x-ofx,text/csv,text/plain"
          className="sr-only"
          onChange={(event) => handleFile(event.target.files?.[0])}
          disabled={busy}
        />
        {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <FileUp className="h-4 w-4" aria-hidden="true" />}
        {busy ? 'Importando...' : 'Escolher arquivo OFX ou CSV'}
      </label>

      {summary && <p role="status" className="text-xs leading-relaxed text-emerald-300">{summary}</p>}
      {error && <p role="alert" className="text-xs leading-relaxed text-rose-300">{error}</p>}

      {importedCount > 0 && (
        <button
          type="button"
          onClick={() => {
            setDeleteError(null)
            setConfirmOpen(true)
          }}
          className="flex min-h-11 cursor-pointer items-center gap-2 text-xs text-slate-400 hover:text-slate-200"
        >
          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
          Apagar extratos importados ({importedCount})
        </button>
      )}

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title="Apagar extratos importados?"
        description={`${plural(importedCount, 'lançamento importado por arquivo será apagado', 'lançamentos importados por arquivo serão apagados')}. Você pode importar os arquivos de novo depois.`}
        confirmLabel="Apagar"
        destructive
        loading={deleting}
        error={deleteError}
        onConfirm={deleteAll}
      />
    </section>
  )
}

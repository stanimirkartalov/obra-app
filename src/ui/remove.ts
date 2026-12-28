import { collectDeleted } from '../db'
import { createStore } from '../store'
import { demolish } from './demolish'

export const UNDO_MS = 20_000

/** Последното изтрито. Пази се само в паметта и за кратко. */
export const lastDeleted = createStore<{ name: string; restore: () => Promise<void> } | null>(null)
/** Сменя се след връщане, за да прочете отвореният екран данните наново. */
export const revision = createStore(0)

/**
 * Пита, като назовава какво се трие, и дава възможност за връщане.
 * Изтритите редове от базата се връщат сами; restore е за части от запис, например стая в обект.
 */
export function removeItem({ question, name, from, remove, restore }: {
  question: string; name: string; from: Element | null; remove: () => unknown; restore?: () => PromiseLike<unknown>
}) {
  if (!confirm(`${question}\n\n${name}`)) return
  demolish(from, async () => {
    const putBack = await collectDeleted(remove)
    lastDeleted.set({
      name,
      restore: async () => {
        document.querySelectorAll('.demolition').forEach((x) => x.remove())
        await putBack()
        await restore?.()
        lastDeleted.set(null)
        revision.set(revision.get() + 1)
      },
    })
  })
}

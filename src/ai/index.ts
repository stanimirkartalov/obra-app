import { openAi } from './openai'
import { AiError, type AiProvider } from './types'

export * from './types'

// Извън базата данни, за да не може ключът да попадне в резервното копие.
const KEY = 'obra-app-ai-key'
export const getKey = () => localStorage.getItem(KEY) ?? ''
export const saveKey = (key: string) => localStorage.setItem(KEY, key.trim())
export const deleteKey = () => localStorage.removeItem(KEY)

/** Единственото място, което знае кой е доставчикът. */
export function getAi(): AiProvider {
  const key = getKey()
  if (!key) throw new AiError('noKey')
  return openAi(key)
}

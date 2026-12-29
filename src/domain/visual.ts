/** Размер за картинката: формата на снимката, страни кратни на 16, най-много 1536 и не по-тясна от 1:3. */
export function visualSize(width: number, height: number): { width: number; height: number } {
  const ratio = Math.min(3, Math.max(1 / 3, width / height))
  const round = (n: number) => Math.round(n / 16) * 16
  return ratio >= 1 ? { width: 1536, height: round(1536 / ratio) } : { width: round(1536 * ratio), height: 1536 }
}

export const IMAGE_LABELS = {
  es: { before: 'Antes', after: 'Después', note: 'Imagen orientativa generada con IA. No es un proyecto técnico.' },
  ca: { before: 'Abans', after: 'Després', note: 'Imatge orientativa generada amb IA. No és un projecte tècnic.' },
}

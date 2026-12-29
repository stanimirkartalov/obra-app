async function draw(file: Blob, maxSide: number, background?: string): Promise<HTMLCanvasElement> {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(bitmap.width * scale))
  canvas.height = Math.max(1, Math.round(bitmap.height * scale))
  const ctx = canvas.getContext('2d')!
  if (background) {
    ctx.fillStyle = background
    ctx.fillRect(0, 0, canvas.width, canvas.height)
  }
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  return canvas
}

/** Смалява снимката до JPEG. Прерисуването маха и EXIF данните, включително GPS. */
export async function shrinkPhoto(file: Blob): Promise<Blob> {
  const canvas = await draw(file, 1600, '#fff')
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('toBlob'))), 'image/jpeg', 0.8))
}

/** Логото остава PNG, за да се запази прозрачният фон. */
export const readLogo = async (file: Blob): Promise<string> =>
  (await draw(file, 800)).toDataURL('image/png')

/** „Преди“ и „след“ в една картинка с надписи, за изпращане на клиента. */
export async function compareImage(before: Blob | undefined, after: Blob, labels: { before: string; after: string; note: string }): Promise<Blob> {
  const parts = [...(before ? [{ canvas: await draw(before, 1200), label: labels.before }] : []), { canvas: await draw(after, 1200), label: labels.after }]
  // Изправените снимки са една до друга, легналите една под друга.
  const { width, height } = parts.at(-1)!.canvas
  const beside = height > width
  const [gap, foot] = [12, 56]
  const canvas = document.createElement('canvas')
  canvas.width = beside ? parts.length * (width + gap) - gap : width
  canvas.height = (beside ? height : parts.length * (height + gap) - gap) + foot
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.textBaseline = 'middle'
  parts.forEach((p, i) => {
    const [x, y] = beside ? [i * (width + gap), 0] : [0, i * (height + gap)]
    ctx.drawImage(p.canvas, x, y, width, height)
    ctx.font = '600 34px sans-serif'
    const w = ctx.measureText(p.label).width + 36
    ctx.fillStyle = '#2c3e50'
    ctx.fillRect(x, y, w, 60)
    ctx.fillStyle = '#fff'
    ctx.fillText(p.label, x + 18, y + 31)
  })
  ctx.fillStyle = '#52606c'
  ctx.font = '24px sans-serif'
  ctx.fillText(labels.note, 14, canvas.height - foot / 2, canvas.width - 28)
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('toBlob'))), 'image/jpeg', 0.88))
}

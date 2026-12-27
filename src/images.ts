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

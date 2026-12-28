/** Международен номер само с цифри или празно, ако държавата не е ясна. */
export function whatsappNumber(phone: string): string {
  const p = phone.replace(/[^\d+]/g, '')
  if (/^(\+|00)[1-9]\d{7,14}$/.test(p)) return p.replace(/^(\+|00)/, '')
  if (/^[6-9]\d{8}$/.test(p)) return `34${p}`
  if (/^0[89]\d{8}$/.test(p)) return `359${p.slice(1)}`
  return ''
}

/** Без номер WhatsApp пита до кого да е съобщението. */
export const whatsappUrl = (phone: string, text: string) =>
  `https://wa.me/${whatsappNumber(phone)}?text=${encodeURIComponent(text)}`

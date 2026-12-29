import { useState } from 'react'
import { whatsappUrl } from '../domain/whatsapp'
import { useT } from '../i18n'

/** Браузърът вътре в Messenger, Facebook, Instagram или Viber: пази данните си отделно и често няма меню за споделяне. */
export const inAppBrowser = /FBAN|FBAV|FB_IAB|FBIOS|Messenger|Instagram|Viber/i.test(navigator.userAgent)

/** Готово съобщение: през менюто на телефона (Viber, Messenger и всичко друго), направо в WhatsApp или с копиране. */
export function Send({ text, phone, label, onSent }: { text: string; phone: string; label: string; onSent?: () => void }) {
  const t = useT()
  const [note, setNote] = useState<'' | 'copied' | 'manual'>('')
  const canShare = typeof navigator.share === 'function'
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text)
      setNote('copied')
    } catch {
      setNote('manual')
    }
  }
  const share = async () => {
    try {
      await navigator.share({ text })
    } catch (e) {
      // Затворено меню не е грешка; при всяка друга пречка остава копирането.
      if ((e as Error).name !== 'AbortError') await copy()
      return
    }
    onSent?.()
  }
  return (
    <div className="send" role="group" aria-label={label}>
      {!canShare && <strong>{label}</strong>}
      {canShare && <button className="primary" onClick={() => void share()}>{label}<small>Viber, Messenger, WhatsApp…</small></button>}
      <a className={`button ${canShare ? '' : 'primary'}`} href={whatsappUrl(phone, text)} target="_blank" rel="noopener noreferrer"
        aria-label={`${label}: WhatsApp`} onClick={onSent}>WhatsApp</a>
      <button onClick={() => void copy()}>{note === 'copied' ? `✓ ${t('copied')}` : t(canShare ? 'copy' : 'copyFor')}</button>
      {note === 'copied' && <small role="status">{t('pasteHint')}</small>}
      {note === 'manual' && <label className="field"><span>{t('copyManual')}</span><textarea readOnly rows={5} value={text} onFocus={(e) => e.target.select()} /></label>}
    </div>
  )
}

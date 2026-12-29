import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, newId } from '../db'
import { formatMoney } from '../domain/number'
import { byDate, paymentsMessage, percentOf, siteMoney } from '../domain/payments'
import { formatDate, todayIso } from '../domain/quote'
import { MESSAGE_LANGS, PAYMENT_KINDS, type MessageLang, type Payment, type Site } from '../domain/types'
import { whatsappUrl } from '../domain/whatsapp'
import { useT } from '../i18n'
import { buildOnce } from './build'
import { Decimal, Loading, Text } from './common'
import { Fold, More } from './layout'
import { removeItem } from './remove'

/** Преглежда се и се изпраща от майстора; приложението не праща нищо само. */
function ClientMessage({ site, onClose }: { site: Site; onClose: () => void }) {
  const t = useT()
  const [copied, setCopied] = useState(false)
  const [edited, setEdited] = useState<string | null>(null)
  const [picked, setPicked] = useState<MessageLang | null>(null)
  const data = useLiveQuery(async () => ({
    quotes: await db.quotes.where('siteId').equals(site.id).sortBy('createdAt'),
    payments: await db.payments.where('siteId').equals(site.id).toArray(),
    company: (await db.settings.get('main'))?.company.name ?? '',
  }), [site.id])
  if (!data) return null
  const lang = picked ?? data.quotes.findLast((q) => q.approved)?.lang ?? 'es'
  const text = edited ?? paymentsMessage({ ...data, lang, client: site.client.name, address: site.address })
  return (
    <div className="message">
      <fieldset className="segmented">
        <legend>{t('messageLang')}</legend>
        {MESSAGE_LANGS.map((l) => (
          <label key={l}>
            <input type="radio" name="paymentsLang" checked={lang === l} onChange={() => { setPicked(l); setEdited(null); setCopied(false) }} />
            <span lang={l}>{l === 'es' ? 'Español' : 'Català'}</span>
          </label>
        ))}
      </fieldset>
      <Text label={t('reviewMessage')} multiline className="long" value={text} onChange={(v) => { setEdited(v); setCopied(false) }} />
      <div className="actions">
        <a className="button" href={whatsappUrl(site.client.phone, text)} target="_blank" rel="noopener noreferrer">{t('sendWhatsapp')}</a>
        <button onClick={() => navigator.clipboard.writeText(text).then(() => setCopied(true))}>{copied ? t('copied') : t('copy')}</button>
        <button onClick={onClose}>{t('close')}</button>
      </div>
    </div>
  )
}

export function Payments({ site }: { site: Site }) {
  const t = useT()
  const siteId = site.id
  const payments = useLiveQuery(() => db.payments.where('siteId').equals(siteId).toArray(), [siteId])
  const quotes = useLiveQuery(() => db.quotes.where('siteId').equals(siteId).toArray(), [siteId])
  const [amount, setAmount] = useState<number | null>(null)
  const [date, setDate] = useState(todayIso())
  const [kind, setKind] = useState<Payment['kind'] | null>(null)
  const [note, setNote] = useState('')
  const [writing, setWriting] = useState(false)
  if (!payments || !quotes) return <Fold icon="money" title={t('payments')} open={false}>{null}</Fold>

  const { agreed, paid, remaining } = siteMoney(quotes, payments)
  const approved = quotes.filter((q) => q.approved).length
  // Първото плащане обикновено е капаро.
  const chosen = kind ?? (payments.length ? 'payment' : 'deposit')
  const add = () => buildOnce('.payments li', async () => {
    if (!amount || !date) return
    await db.payments.add({ id: newId(), siteId, date, amount, kind: chosen, note: note.trim(), createdAt: new Date().toISOString() })
    setAmount(null)
    setKind(null)
    setNote('')
  })
  return (
    <Fold icon="money" title={t('payments')} open={false}
      summary={remaining > 0 ? `${t('remaining')}: ${formatMoney(remaining)}` : agreed ? t('allPaid') : paid ? `${t('paid')}: ${formatMoney(paid)}` : ''}>
      <p className="muted">{t('paymentsHint')}</p>
      {approved === 0 && <p className="note">{t('noApproved')}</p>}
      <dl className="totals">
        {approved > 0 && <><dt>{t('agreedTotal')}{approved > 1 && ` (${t('quotes')}: ${approved})`}</dt><dd>{formatMoney(agreed)}</dd></>}
        <dt>{t('paid')}</dt><dd>{formatMoney(paid)}</dd>
        {approved > 0 && <><dt className="grand">{t(remaining < 0 ? 'overpaid' : 'remaining')}</dt><dd className="grand">{formatMoney(Math.abs(remaining))}</dd></>}
      </dl>
      <ul className="list payments">
        {byDate(payments).map((p) => (
          <li key={p.id} className="static">
            <div className="title-row">
              <span><strong>{formatMoney(p.amount)}</strong><small>{formatDate(p.date)} · {t(p.kind)}{p.note && ` · ${p.note}`}</small></span>
              <button className="link danger" onClick={(e) => removeItem({
                question: t('confirmDelete'), name: `${t(p.kind)} ${formatMoney(p.amount)}, ${formatDate(p.date)}`,
                from: e.currentTarget, remove: () => db.payments.delete(p.id),
              })}>{t('delete')}</button>
            </div>
          </li>
        ))}
      </ul>
      <More title={`+ ${t('newPayment')}`}>
      {remaining > 0 && (
        <div className="chips">
          {!payments.length && [30, 50].map((n) => (
            <button key={n} onClick={() => setAmount(percentOf(agreed, n))}>{n}% · {formatMoney(percentOf(agreed, n))}</button>
          ))}
          <button onClick={() => { setAmount(remaining); setKind('payment') }}>{t(payments.length ? 'theRest' : 'theWhole')} · {formatMoney(remaining)}</button>
        </div>
      )}
      <fieldset className="segmented">
        <legend>{t('paymentKind')}</legend>
        {PAYMENT_KINDS.map((k) => (
          <label key={k}>
            <input type="radio" name="paymentKind" checked={chosen === k} onChange={() => setKind(k)} />
            <span>{t(k)}</span>
          </label>
        ))}
      </fieldset>
      <div className="grid">
        <Decimal label={t('amount')} value={amount} onChange={setAmount} />
        <Text label={t('paymentDate')} type="date" value={date} onChange={setDate} />
        <Text label={t('paymentNote')} value={note} onChange={setNote} />
      </div>
      <button className="primary" disabled={!amount || !date} onClick={() => void add()}>{t('addPayment')}</button>
      </More>
      {approved > 0 && (writing
        ? <ClientMessage site={site} onClose={() => setWriting(false)} />
        : <p><button onClick={() => setWriting(true)}>{t('paymentsMessage')}</button></p>)}
    </Fold>
  )
}

/** Обектите с одобрена оферта или плащане и колко остава по всеки. */
export async function moneyBySite() {
  const quotes = await db.quotes.filter((q) => !!q.approved).toArray()
  const payments = await db.payments.toArray()
  const sites = await db.sites.toArray()
  return sites.flatMap((site) => {
    const own = [quotes.filter((q) => q.siteId === site.id), payments.filter((p) => p.siteId === site.id)] as const
    return own[0].length ? [{ site, ...siteMoney(...own) }] : []
  }).sort((a, b) => b.remaining - a.remaining)
}

export function MoneyScreen() {
  const t = useT()
  const rows = useLiveQuery(moneyBySite)
  if (!rows) return <Loading value={undefined} />
  const open = rows.filter((r) => r.remaining > 0)
  const groups = [
    { title: t('owedDone'), rows: open.filter((r) => r.site.done), late: true },
    { title: t('owedActive'), rows: open.filter((r) => !r.site.done), late: false },
    { title: t('settled'), rows: rows.filter((r) => r.remaining <= 0), late: false },
  ]
  return (
    <>
      <a className="back" href="#/">‹ {t('sites')}</a>
      <h1>{t('payments')}</h1>
      <p className="muted">{t('paymentsHint')}</p>
      {rows.length === 0 && <p className="empty">{t('noApproved')}</p>}
      {groups.map((g, i) => g.rows.length > 0 && (
        <Fold key={i} icon="money" title={g.title} open={i < 2}
          summary={i < 2 ? formatMoney(g.rows.reduce((sum, r) => sum + r.remaining, 0)) : g.rows.length}>
          <ul className="list">
            {g.rows.map(({ site, agreed, paid, remaining }) => (
              <li key={site.id}>
                <a href={`#/site/${site.id}`}>
                  <strong>{site.client.name || t('unnamed')}</strong>
                  <span>{site.address || t('noAddress')}</span>
                  {remaining > 0
                    ? <span className={g.late ? 'due-late' : 'due-ok'}><span className="due">{t('remaining')}: {formatMoney(remaining)}</span></span>
                    : <span className="due-done"><span className="due">{remaining < 0 ? `${t('overpaid')}: ${formatMoney(-remaining)}` : t('allPaid')}</span></span>}
                  <small>{t('paid')}: {formatMoney(paid)} / {formatMoney(agreed)}</small>
                </a>
              </li>
            ))}
          </ul>
        </Fold>
      ))}
    </>
  )
}

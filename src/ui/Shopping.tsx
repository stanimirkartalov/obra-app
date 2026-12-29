import { useContext } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, setBought } from '../db'
import { byUrgency } from '../domain/jobs'
import { formatMoney, formatQty } from '../domain/number'
import type { NeedRequest } from '../domain/types'
import { shoppingList, type ShoppingItem, type ShoppingList } from '../domain/shopping'
import { LangContext, useT } from '../i18n'
import { Loading } from './common'
import { NeedWhen } from './Jobs'
import { Fold } from './layout'

/** Незавършените обекти, за които има какво да се купува или да се допълни. */
export async function shoppingBySite() {
  const quotes = await db.quotes.filter((q) => !!q.approved).toArray()
  const bought = await db.bought.toArray()
  const requests = await db.requests.orderBy('siteId').toArray()
  const sites = (await db.sites.orderBy('createdAt').reverse().toArray()).filter((s) => !s.done)
  return sites
    .map((site) => ({ site, list: shoppingList(quotes.filter((q) => q.siteId === site.id), bought), asked: requests.filter((r) => r.siteId === site.id).sort(byUrgency) }))
    .filter(({ list, asked }) => asked.length || list.items.length || list.unlisted.length)
    .sort((a, b) => Number(!!b.site.priority) - Number(!!a.site.priority))
}

const open = (list: ShoppingList) => list.items.filter((i) => i.left > 0)

const stillAsked = (asked: NeedRequest[]) => asked.filter((r) => !r.bought).length

export const urgentLeft = (rows: Awaited<ReturnType<typeof shoppingBySite>>) =>
  rows.reduce((sum, { asked }) => sum + asked.filter((r) => r.urgent && !r.bought).length, 0)

export const leftToBuy = (rows: Awaited<ReturnType<typeof shoppingBySite>>) =>
  rows.reduce((sum, { list, asked }) => sum + open(list).length + stillAsked(asked), 0)

function Item({ siteId, item }: { siteId: string; item: ShoppingItem }) {
  const t = useT()
  const spanish = useContext(LangContext) === 'es'
  const { material: m, need, left, cost } = item
  const names = (spanish ? [m.nameEs, m.nameBg] : [m.nameBg, m.nameEs]).map((n) => n.trim()).filter(Boolean)
  const unit = t(`mu_${m.unit}`)
  return (
    <label className={`check buy ${left ? '' : 'bought'}`}>
      <input type="checkbox" checked={left === 0} onChange={(e) => setBought(siteId, item.parts, e.target.checked)} />
      <span>
        <strong>{names[0]}</strong>
        {/* В магазина помага и испанското име. */}
        {!spanish && names[1] && <small lang="es">{names[1]}</small>}
        <span>
          {formatQty(left || need)} {unit}{m.size ? ` × ${formatQty(m.size)} ${t(`mu_${m.sizeUnit}`)}` : ''}
          {left > 0 && left < need && ` (${t('alreadyBought')}: ${formatQty(need - left)})`}
        </span>
      </span>
      {cost !== null && <span className="muted">{formatMoney(cost)}</span>}
    </label>
  )
}

export function ShoppingScreen() {
  const t = useT()
  const spanish = useContext(LangContext) === 'es'
  const rows = useLiveQuery(shoppingBySite)
  if (!rows) return <Loading value={undefined} />
  return (
    <>
      <a className="back" href="#/">‹ {t('sites')}</a>
      <h1>{t('shopping')}</h1>
      <p className="muted">{t('shoppingHint')}</p>
      {rows.length === 0 && <p className="empty">{t('noShopping')}</p>}
      {rows.map(({ site, list, asked }) => {
        const rest = open(list).length + stillAsked(asked)
        return (
          <Fold key={site.id} icon="shopping" title={site.client.name || t('unnamed')}
            summary={[site.address, list.items.length + asked.length > 0 && (rest ? `${t('leftToBuy')}: ${rest}` : t('allBought'))].filter(Boolean).join(' · ')}>
            {asked.map((r) => (
              <label key={r.id} className={`check buy ${r.bought ? 'bought' : ''}`}>
                <input type="checkbox" checked={r.bought} onChange={(e) => db.requests.update(r.id, { bought: e.target.checked })} />
                <span><strong>{r.text}</strong><small className="need-line"><NeedWhen need={r} /><span>{t('askedBy')} {r.worker || t('unnamed')}</span></small></span>
              </label>
            ))}
            {/* Редът не се мести при отмятане, за да не избяга под пръста. */}
            {list.items.map((item) => <Item key={item.parts[0].id} siteId={site.id} item={item} />)}
            {list.unlisted.length > 0 && (
              <p className="note">{t('unlisted')} {list.unlisted.map((l) => (spanish ? l.nameEs || l.nameBg : l.nameBg || l.nameEs)).join(', ')}.</p>
            )}
            <p><a href={`#/site/${site.id}`}>{t('goSite')}</a></p>
          </Fold>
        )
      })}
    </>
  )
}

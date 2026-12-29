import { useState, type ReactNode } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { createSite, db, deleteClient, updateClient } from '../db'
import { isBlank, matchesClient } from '../domain/clients'
import { formatMoney } from '../domain/number'
import { formatDate, quoteTotals, todayIso } from '../domain/quote'
import type { Client, ClientRecord, Quote, Site } from '../domain/types'
import { useT } from '../i18n'
import { Loading, Text, useRecord } from './common'
import { buildOnce } from './build'
import { removeItem } from './remove'
import { Fold, Folds, Hero, Icon, More } from './layout'

export const initials = (name: string) => name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || '?'

/** Списък с търсене. Ползва се и за избор на клиент за обект. */
export function ClientPicker({ onPick, except }: { onPick: (c: ClientRecord) => void; except?: string }) {
  const t = useT()
  const [query, setQuery] = useState('')
  const rows = useLiveQuery(async () => {
    const clients = await db.clients.orderBy('name').toArray()
    const sites = await db.sites.toArray()
    return clients.filter((c) => !isBlank(c)).map((c) => {
      const own = sites.filter((s) => s.clientId === c.id)
      return { client: c, sites: own.length, done: own.filter((s) => s.done).length }
    })
  })
  if (!rows) return <Loading value={rows} />
  const found = rows.filter(({ client }) => client.id !== except && matchesClient(client, query))
  return (
    <>
      {rows.length > 0 && <Text label={t('searchClient')} type="search" value={query} onChange={setQuery} />}
      {found.length === 0 && <p className="empty">{t(rows.length ? 'nothingFound' : 'noClients')}</p>}
      <ul className="list people">
        {found.map(({ client: c, sites, done }) => (
          <li key={c.id}>
            <button onClick={() => onPick(c)}>
              <span className="avatar" aria-hidden="true">{initials(c.name)}</span>
              <span>
                <strong>{c.name || t('unnamed')}</strong>
                {c.phone && <span>{c.phone}</span>}
                <small>{t('sites')}: {sites} · {t('finishedN')}: {done}</small>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </>
  )
}

export function ClientList() {
  const t = useT()
  return (
    <>
      <h1>{t('clients')}</h1>
      <ClientPicker onPick={(c) => { location.hash = `#/client/${c.id}` }} />
    </>
  )
}

export function NewSite() {
  const t = useT()
  const [busy, setBusy] = useState(false)
  const create = (clientId?: string) => buildOnce('.hero', async () => {
    setBusy(true)
    try { location.replace(`#/site/${await createSite(clientId)}`) } finally { setBusy(false) }
  })
  return (
    <>
      <a className="back" href="#/">‹ {t('sites')}</a>
      <h1>{t('whoIsClient')}</h1>
      <button className="primary wide new-client" onClick={() => create()}>{busy ? t('preparing') : `+ ${t('newClient')}`}</button>
      <h2>{t('existingClient')}</h2>
      <ClientPicker onPick={(c) => create(c.id)} />
    </>
  )
}

export function ClientFields({ client, onChange, address, notes }: {
  client: Client; onChange: (p: Partial<Client>) => void; address?: ReactNode; notes?: ReactNode
}) {
  const t = useT()
  return (
    <>
      <div className="grid">
        <Text label={t('name')} value={client.name} onChange={(name) => onChange({ name })} />
        <Text label={t('phone')} type="tel" value={client.phone} onChange={(phone) => onChange({ phone })} />
      </div>
      {address}
      <More title={t(notes ? 'moreClientSite' : 'moreClient')}>
        <div className="grid">
          <Text label={t('email')} type="email" value={client.email} onChange={(email) => onChange({ email })} />
          <Text label={t('taxId')} value={client.taxId} onChange={(taxId) => onChange({ taxId })} />
        </div>
        {notes}
      </More>
    </>
  )
}

export function CallButton({ phone }: { phone: string }) {
  const t = useT()
  return phone.trim() ? <a className="button" href={`tel:${phone.replace(/[^\d+]/g, '')}`}><Icon name="phone" /> {t('call')}</a> : null
}

function Jobs({ jobs, empty }: { jobs: { quote: Quote; site: Site }[]; empty: string }) {
  const t = useT()
  if (!jobs.length) return <p className="muted">{empty}</p>
  return (
    <ul className="list">
      {jobs.map(({ quote, site }) => (
        <li key={quote.id}>
          <a href={`#/quote/${quote.id}`}>
            <strong>{quote.number} · {formatMoney(quoteTotals(quote.lines, quote.vatRate).total)}</strong>
            <span>{quote.approved?.address || site.address || t('noAddress')}</span>
            <small>{t('approved')} {formatDate(todayIso(new Date(quote.approved!.at)))}</small>
          </a>
        </li>
      ))}
    </ul>
  )
}

export function ClientScreen({ id }: { id: string }) {
  const t = useT()
  const [client, update] = useRecord(db.clients, id)
  const history = useLiveQuery(async () => {
    const sites = (await db.sites.where('clientId').equals(id).sortBy('createdAt')).reverse()
    const quotes = await db.quotes.where('siteId').anyOf(sites.map((s) => s.id)).toArray()
    const jobs = quotes.filter((q) => q.approved)
      .sort((a, b) => b.approved!.at.localeCompare(a.approved!.at))
      .map((quote) => ({ quote, site: sites.find((s) => s.id === quote.siteId)! }))
    return { sites, done: jobs.filter((j) => j.site.done), active: jobs.filter((j) => !j.site.done) }
  }, [id])
  if (!client || !history) return <Loading value={client === null ? null : undefined} />
  const { sites, done, active } = history
  const total = done.reduce((sum, { quote }) => sum + quoteTotals(quote.lines, quote.vatRate).total, 0)
  return (
    <>
      <a className="back" href="#/clients">‹ {t('clients')}</a>
      <Hero eyebrow={t('client')} title={client.name || t('unnamed')} subtitle={client.phone || client.email}>
        <CallButton phone={client.phone} />
        <button className="primary" onClick={() => buildOnce('.hero', async () => { location.hash = `#/site/${await createSite(id)}` })}>+ {t('newSite')}</button>
      </Hero>
      <Folds>
      <Fold icon="sites" title={t('allSites')} open={false} summary={sites.length}>
        <ul className="list">
          {sites.map((s) => (
            <li key={s.id}>
              <a href={`#/site/${s.id}`}>
                <strong>{s.address || t('noAddress')}</strong>
                <small>{formatDate(todayIso(new Date(s.createdAt)))}{s.done && ` · ${s.doneDate ? `${t('finishedOn')} ${formatDate(s.doneDate)}` : t('finished')}`}</small>
              </a>
            </li>
          ))}
        </ul>
      </Fold>
      <Fold icon="money" open={false} title={t('jobsDone')} summary={`${done.length}${done.length ? ` · ${formatMoney(total)}` : ''}`}>
        <Jobs jobs={done} empty={t('noJobsDone')} />
      </Fold>
      <Fold icon="quotes" open={false} title={t('jobsActive')} summary={active.length}>
        <Jobs jobs={active} empty={t('noJobsActive')} />
      </Fold>
      <Fold icon="clients" title={t('clientData')} open={false}>
        <ClientFields client={client} onChange={(patch) => { update(patch); void updateClient(id, patch) }} />
        <p className="muted">{t('clientDataHint')}</p>
      </Fold>
      </Folds>
      {sites.length === 0 && (
        <button className="link danger" onClick={() => removeItem({
          question: t('confirmDelete'), name: `${t('client')}: ${client.name || t('unnamed')}`, from: null,
          remove: async () => { await deleteClient(id); location.hash = '#/clients' },
        })}>{t('deleteClient')}</button>
      )}
    </>
  )
}

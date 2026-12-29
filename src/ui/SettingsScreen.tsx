import { useRef, useState, type PointerEvent } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { AiError, deleteKey, getAi, getKey, saveKey, type AiErrorCode } from '../ai'
import { db, readAll, replaceAll } from '../db'
import { createBackup, createSettingsFile, readBackup, readSettingsFile } from '../domain/backup'
import { formatDate, todayIso } from '../domain/quote'
import type { Company, Settings } from '../domain/types'
import { useT, type Lang } from '../i18n'
import { readLogo } from '../images'
import { AutoBackup } from './AutoBackup'
import { Diagnostics } from './Health'
import { AiErrorNote } from './Visit'
import { Fold, Folds } from './layout'
import { FileActions, FileButton, Loading, Text, useRecord } from './common'

function SignaturePad({ onSave }: { onSave: (dataUrl: string) => void }) {
  const t = useT()
  const canvas = useRef<HTMLCanvasElement>(null)
  const [drawn, setDrawn] = useState(false)
  const point = (e: PointerEvent) => {
    const c = canvas.current!
    const r = c.getBoundingClientRect()
    return [((e.clientX - r.left) * c.width) / r.width, ((e.clientY - r.top) * c.height) / r.height] as const
  }
  return (
    <>
      <p className="muted">{t('signHint')}</p>
      <canvas ref={canvas} className="signature" width={900} height={300} aria-label={t('signature')}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId)
          const ctx = canvas.current!.getContext('2d')!
          Object.assign(ctx, { lineWidth: 6, lineCap: 'round', lineJoin: 'round', strokeStyle: '#12233f' })
          ctx.beginPath()
          ctx.moveTo(...point(e))
        }}
        onPointerMove={(e) => {
          if (!e.currentTarget.hasPointerCapture(e.pointerId)) return
          const ctx = canvas.current!.getContext('2d')!
          ctx.lineTo(...point(e))
          ctx.stroke()
          setDrawn(true)
        }} />
      <div className="actions">
        <button className="primary" disabled={!drawn} onClick={() => onSave(canvas.current!.toDataURL('image/png'))}>{t('save')}</button>
        <button onClick={() => {
          canvas.current!.getContext('2d')!.clearRect(0, 0, 900, 300)
          setDrawn(false)
        }}>{t('clear')}</button>
      </div>
    </>
  )
}

function Logo({ logo, onChange }: { logo: string; onChange: (dataUrl: string) => void }) {
  const t = useT()
  const [bad, setBad] = useState(false)
  const read = async ([file]: File[]) => {
    const url = await readLogo(file).catch(() => '')
    setBad(!url)
    if (url) onChange(url)
  }
  return (
    <Fold icon="logo" title={t('logo')} open={false} state={logo ? 'done' : undefined}>
      <p className="muted">{t('logoHint')}</p>
      {logo && <div className="logo"><img src={logo} alt={t('logo')} /></div>}
      {bad && <p className="error" role="alert">{t('photoError')}</p>}
      <div className="actions">
        <FileButton label={t(logo ? 'changeLogo' : 'addLogo')} accept="image/*" onFiles={read} />
        {logo && <button className="danger" onClick={() => onChange('')}>{t('removeLogo')}</button>}
      </div>
    </Fold>
  )
}

function AiKey() {
  const t = useT()
  const [saved, setSaved] = useState(!!getKey())
  const [draft, setDraft] = useState('')
  const [state, setState] = useState<'' | 'busy' | 'ok' | AiErrorCode>('')
  const check = async () => {
    setState('busy')
    try {
      await getAi().checkKey()
      setState('ok')
    } catch (e) {
      setState(e instanceof AiError ? e.code : 'service')
    }
  }
  return (
    <Fold icon="ai" title={t('ai')} open={false} state={saved ? 'done' : undefined}>
      <p>{t('aiKeyHelp')}</p>
      {saved ? (
        <>
          <p>{t('aiKeySaved')}</p>
          <div className="actions">
            <button disabled={state === 'busy'} onClick={check}>{state === 'busy' ? t('preparing') : t('checkKey')}</button>
            <button className="danger" onClick={() => {
              if (!confirm(t('confirmDeleteKey'))) return
              deleteKey()
              setSaved(false)
              setState('')
            }}>{t('deleteKey')}</button>
          </div>
        </>
      ) : (
        <form autoComplete="off" onSubmit={(e) => {
          e.preventDefault()
          saveKey(draft)
          setDraft('')
          setSaved(true)
          void check()
        }}>
          <Text label={t('aiKey')} type="password" value={draft} onChange={setDraft} />
          <button className="primary" disabled={!draft.trim()}>{t('save')}</button>
        </form>
      )}
      {state === 'ok' && <p className="note" role="status">{t('keyOk')}</p>}
      {state && state !== 'ok' && state !== 'busy' && <AiErrorNote code={state} />}
    </Fold>
  )
}

/** Пренася фирмата, логото и подписа на друго устройство, без да пипа обектите и офертите там. */
function Transfer({ settings }: { settings: Settings }) {
  const t = useT()
  const [bad, setBad] = useState(false)
  const file = new File([createSettingsFile(settings)], 'obra-app-nastroiki.json', { type: 'application/json' })
  const load = async ([f]: File[]) => {
    setBad(false)
    let next: Settings
    try { next = readSettingsFile(await f.text(), (await db.settings.get('main'))!) } catch { setBad(true); return }
    if (!confirm(`${t('confirmTransfer')} ${next.company.name || t('unnamed')}`)) return
    await db.settings.put(next)
    location.reload()
  }
  return (
    <Fold icon="transfer" title={t('transfer')} open={false}>
      <p>{t('transferHelp')}</p>
      <FileActions file={file} label={t('exportSettings')} />
      <div className="actions"><FileButton label={t('importSettings')} onFiles={load} /></div>
      {bad && <p className="error" role="alert">{t('badSettings')}</p>}
    </Fold>
  )
}

function Backup() {
  const t = useT()
  const last = useLiveQuery(async () => (await db.settings.get('main'))?.lastBackupAt)
  const [file, setFile] = useState<File | null>(null)
  const [busy, setBusy] = useState(false)
  const [bad, setBad] = useState(false)

  const make = async () => {
    setBusy(true)
    try {
      const blob = await createBackup(await readAll())
      setFile(new File([blob], `obra-app-${todayIso()}.obra.json`, { type: 'application/json' }))
    } finally {
      setBusy(false)
    }
  }
  const restore = async ([f]: File[]) => {
    setBad(false)
    let data
    try { data = readBackup(await f.text()) } catch { setBad(true); return }
    if (!confirm(`${t('confirmRestore')} ${data.sites.length}`)) return
    await replaceAll(data)
    location.reload()
  }
  return (
    <Fold icon="backup" title={t('backup')} open={false} summary={last ? `${t('lastBackup')}: ${formatDate(todayIso(new Date(last)))}` : ''}>
      <p>{t('backupHelp')}</p>
      <AutoBackup />
      <h3>{t('manualBackup')}</h3>
      <p className="muted">{t('lastBackup')}: {last ? formatDate(todayIso(new Date(last))) : t('never')}</p>
      {file && <FileActions file={file} label={t('saveBackup')} onDone={() => {
        void db.settings.update('main', { lastBackupAt: new Date().toISOString() })
        setFile(null)
      }} />}
      <div className="actions">
        {!file && <button className="primary" disabled={busy} onClick={make}>{busy ? t('preparing') : t('makeBackup')}</button>}
        <FileButton label={t('restore')} onFiles={restore} />
      </div>
      {bad && <p className="error" role="alert">{t('badBackup')}</p>}
    </Fold>
  )
}

/** part идва от връзките „Към настройките“ и отваря направо нужната част. */
export function SettingsScreen({ part }: { part: string }) {
  const t = useT()
  const [settings, update] = useRecord(db.settings, 'main')
  if (!settings) return <Loading value={settings} />
  const { company } = settings
  const set = (patch: Partial<Company>) => update({ company: { ...company, ...patch } })
  return (
    <>
      <h1>{t('settings')}</h1>
      <section>
        <fieldset className="segmented">
          <legend>{t('language')}</legend>
          {([['bg', 'Български'], ['es', 'Español']] as [Lang, string][]).map(([lang, label]) => (
            <label key={lang}>
              <input type="radio" name="lang" checked={settings.lang === lang} onChange={() => update({ lang })} />
              <span lang={lang}>{label}</span>
            </label>
          ))}
        </fieldset>
      </section>
      <Folds start={part}>
      <h2 className="group">{t('company')}</h2>
      <Fold icon="company" title={t('companyData')} open={false} summary={company.name}
        state={company.name.trim() && company.taxId.trim() && company.address.trim() ? 'done' : 'next'}>
        <div className="grid">
          <Text label={t('companyName')} value={company.name} onChange={(name) => set({ name })} />
          <Text label={t('companyTaxId')} value={company.taxId} onChange={(taxId) => set({ taxId })} />
          <Text label={t('companyAddress')} value={company.address} onChange={(address) => set({ address })} />
          <Text label={t('phone')} type="tel" value={company.phone} onChange={(phone) => set({ phone })} />
          <Text label={t('email')} type="email" value={company.email} onChange={(email) => set({ email })} />
        </div>
      </Fold>
      <Logo logo={company.logo ?? ''} onChange={(logo) => set({ logo })} />
      <Fold icon="sign" title={t('signature')} open={false} state={company.signature ? 'done' : 'next'}>
        {company.signature ? (
          <>
            <img className="signature" src={company.signature} alt={t('signature')} />
            <button onClick={() => set({ signature: '' })}>{t('changeSignature')}</button>
          </>
        ) : <SignaturePad onSave={(signature) => set({ signature })} />}
      </Fold>
      <h2 className="group">{t('appGroup')}</h2>
      <AiKey />
      <Transfer settings={settings} />
      <Backup />
      <Diagnostics />
      <Fold icon="install" title={t('install')} open={false}>
        <p>{t('installHelp')}</p>
      </Fold>
      </Folds>
    </>
  )
}

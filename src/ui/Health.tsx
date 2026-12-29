import { useEffect, useState } from 'react'
import { animationsOff, dbStuck, openWindows, readStalls, setAnimationsOff, version } from '../health'
import { Fold } from './layout'
import { useT } from '../i18n'
import { useStore } from '../store'

const time = (iso: string) => {
  const d = new Date(iso)
  return `${d.getDate()}/${d.getMonth() + 1} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

function Report() {
  const t = useT()
  const [windows, setWindows] = useState(1)
  useEffect(() => { void openWindows().then(setWindows) }, [])
  const names = { db: t('stallDb'), screen: t('stallScreen'), animation: t('stallAnimation') }
  const stalls = readStalls()
  return (
    <>
      <p className="muted">{t('version')}: {version} · {t('openWindows')}: {windows}</p>
      {stalls.length ? (
        <ul className="muted">
          {stalls.map((s, i) => <li key={i}>{time(s.at)} · {names[s.what]}: {s.seconds} s{s.route && ` · ${s.route}`}</li>)}
        </ul>
      ) : <p className="muted">{t('noStalls')}</p>}
    </>
  )
}

/** Показва се веднага щом базата не отговори, вместо екранът да стои празен. */
export function StuckNote() {
  const t = useT()
  if (!useStore(dbStuck)) return null
  return (
    <div className="note warn stuck" role="alert">
      <p><strong>{t('dbStuck')}</strong> {t('dbStuckHelp')}</p>
      <button className="primary" onClick={() => location.reload()}>{t('reloadApp')}</button>
      <Report />
    </div>
  )
}

export function Diagnostics() {
  const t = useT()
  const [off, setOff] = useState(animationsOff())
  return (
    <Fold icon="diagnostics" title={t('diagnostics')} open={false}>
      <label className="check">
        <input type="checkbox" checked={!off} onChange={(e) => { setAnimationsOff(!e.target.checked); setOff(!e.target.checked) }} />
        <span>{t('animations')}</span>
      </label>
      <Report />
    </Fold>
  )
}

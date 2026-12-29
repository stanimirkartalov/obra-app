import { useState } from 'react'
import { allowAgain, autoState, autoStatus, backupNow, canPickFolder, chooseFolder, turnOff, useDownloads as startDownloads } from '../autoBackup'
import { formatDate, todayIso } from '../domain/quote'
import { useT } from '../i18n'
import { useStore } from '../store'

const when = (ms: number) => {
  const d = new Date(ms)
  return `${formatDate(todayIso(d))}, ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

/** На всеки екран: само когато копието е спряло и трябва натискане. */
export function AutoBackupNote() {
  const t = useT()
  const status = useStore(autoStatus)
  const { mode } = useStore(autoState)
  if (mode === 'off') return null
  if (status === 'ask') return (
    <p className="note warn" role="alert">{t('autoAsk')}{' '}
      <button onClick={() => void allowAgain()}>{t('autoAllow')}</button>{' '}
      <button onClick={() => void startDownloads()}>{t('autoNoAsk')}</button>
      <small>{t('autoNoAskHelp')}</small>
    </p>
  )
  if (status === 'failed') return <p className="note warn" role="alert"><a href="#/settings/backup">{t('autoFailed')}</a></p>
  return null
}

export function AutoBackup() {
  const t = useT()
  const status = useStore(autoStatus)
  const { mode, folder, last } = useStore(autoState)
  const [refused, setRefused] = useState(false)
  const pick = () => void chooseFolder().then((ok) => setRefused(!ok))
  return (
    <>
      <h3>{t('autoTitle')}</h3>
      {mode === 'off' ? <p>{t(canPickFolder ? 'autoHelp' : 'autoHelpDownload')}</p> : (
        <p className="note ok" role="status">
          {mode === 'folder' ? `${t('autoOnFolder')} „${folder}“.` : t('autoOnDownload')}{' '}
          {status === 'busy' ? t('preparing') : last ? `${t('autoLast')}: ${when(last)}.` : t('autoWaiting')}
        </p>
      )}
      {refused && <p className="error" role="alert">{t('autoRefused')}</p>}
      <div className="actions">
        {mode === 'off' && canPickFolder && <button className="primary" onClick={pick}>{t('autoPick')}</button>}
        {(mode === 'folder' || (mode === 'off' && (!canPickFolder || refused))) && <button onClick={() => void startDownloads()}>{t('autoDownload')}</button>}
        {mode !== 'off' && <button disabled={status === 'busy'} onClick={() => void backupNow()}>{t('autoNow')}</button>}
        {mode === 'folder' && <button disabled={status === 'busy'} onClick={pick}>{t('autoOther')}</button>}
        {mode !== 'off' && <button className="danger" disabled={status === 'busy'} onClick={() => confirm(t('confirmAutoOff')) && void turnOff()}>{t('autoOff')}</button>}
      </div>
      <p className="muted">{t('autoWarning')}</p>
    </>
  )
}

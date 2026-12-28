import { expect, it } from 'vitest'
import { BackupError, createSettingsFile, readBackup, readSettingsFile } from './backup'
import { emptyCompany, type Settings } from './types'

const png = 'data:image/png;base64,AAAA'
const phone: Settings = { key: 'main', lang: 'es', quoteCounter: 4, lastBackupAt: 'x', company: { ...emptyCompany(), name: 'Фирма', signature: png, logo: png } }
const laptop: Settings = { key: 'main', lang: 'bg', quoteCounter: 9, lastBackupAt: 'y', company: emptyCompany() }

it('пренася фирмата, логото, подписа и езика', () => {
  expect(readSettingsFile(createSettingsFile(phone), laptop)).toEqual({ ...laptop, lang: 'es', company: phone.company })
  expect(readSettingsFile(createSettingsFile(laptop), phone)).toMatchObject({ quoteCounter: 9, company: { name: '', logo: '' } })
})
it('отказва друг или повреден файл', () => {
  const bad = { ...phone, company: { ...phone.company, logo: 'https://x' } }
  for (const text of ['', '{}', '{"format":"obra-app-backup","version":5}', createSettingsFile(bad)])
    expect(() => readSettingsFile(text, laptop)).toThrow(BackupError)
  expect(() => readBackup(createSettingsFile(phone))).toThrow(BackupError)
})

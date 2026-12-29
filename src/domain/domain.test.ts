import { describe, expect, it } from 'vitest'
import { BackupError, createBackup, readBackup, type BackupData } from './backup'
import { parsePriceCsv, toPriceCsv } from './csv'
import { formatMoney, parseHundredths, toInput } from './number'
import { addDays, divRound, lineTotals, missingFields, monthGrid, quoteTotals, shiftMonth, weekOf } from './quote'
import { catalanName, samplePrices } from './samplePrices'
import { emptyCompany, type Quote, type QuoteLine } from './types'

const line = (qty: number | null, material: number | null, labor: number | null): QuoteLine => ({
  id: 'l', nameBg: 'тест', nameEs: 'prueba', unit: 'm2', qty, material, labor,
})

describe('числа', () => {
  it.each([
    ['12', 1200], ['12,5', 1250], ['12.05', 1205], ['1.234,56', 123456], ['1,234.56', 123456],
    ['1 234,50 €', 123450], ['0', 0],
  ])('чете %s', (s, n) => expect(parseHundredths(s)).toBe(n))
  it.each(['', 'abc', '-5', '1.234', '1,2,3', '12,345', '1e3', '99999999999'])(
    'отказва „%s"', (s) => expect(parseHundredths(s)).toBeNull())
  it('поле за въвеждане отива и се връща', () => {
    for (const n of [0, 5, 50, 1205, 1250, 120000]) expect(parseHundredths(toInput(n))).toBe(n)
  })
  it('показва евро по испански', () =>
    expect(formatMoney(123456).replace(/\s/g, ' ')).toBe('1.234,56 €'))
})

describe('сметки', () => {
  it('закръгля половинката нагоре', () => {
    expect(divRound(5, 10)).toBe(1)
    expect(divRound(4, 10)).toBe(0)
    expect(divRound(105 * 21, 100)).toBe(22) // 22,05
    expect(divRound(50 * 21, 100)).toBe(11) // 10,50
  })
  it('редът е количество × единична цена и частите се събират точно', () => {
    // 0,50 × 0,01 и 0,50 × 0,01: поотделно биха дали 0,02 вместо 0,01.
    expect(lineTotals(line(50, 1, 1))).toEqual({ unitPrice: 2, material: 1, labor: 0, total: 1 })
    expect(lineTotals(line(1250, 2000, 3000))).toEqual({
      unitPrice: 5000, material: 25000, labor: 37500, total: 62500,
    })
  })
  it('непълен ред няма сума', () => expect(lineTotals(line(null, 1, 1))).toBeNull())
  it('смята 21% и 10%', () => {
    const lines = [line(1000, 2000, 3000), line(100, 0, 10000)]
    expect(quoteTotals(lines, 21)).toMatchObject({
      material: 20000, labor: 40000, base: 60000, vat: 12600, total: 72600, materialShare: 3333,
    })
    expect(quoteTotals(lines, 10)).toMatchObject({ vat: 6000, total: 66000 })
  })
  it('точно 40% е разрешено, над 40% не, дори когато се закръгля на 40,00', () => {
    expect(quoteTotals([line(100, 4000, 6000)], 10).overMaterialLimit).toBe(false)
    const over = quoteTotals([line(100, 400001, 599999)], 10)
    expect(over.materialShare).toBe(4000)
    expect(over.overMaterialLimit).toBe(true)
  })
  it('празна оферта е нула', () =>
    expect(quoteTotals([], 21)).toMatchObject({ total: 0, materialShare: 0, overMaterialLimit: false }))
  it('големите суми остават точни', () => {
    expect(lineTotals(line(100_000_000, 99_999_999, 1))?.total).toBe(1e14)
  })
  it('срокът минава през месец и година', () => {
    expect(addDays('2026-12-15', 30)).toBe('2027-01-14')
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29')
  })
})

it('седмицата е от понеделник до неделя, и през Нова година', () => {
  const week = weekOf('2026-12-28')
  expect([week[0], week[6], week.length]).toEqual(['2026-12-28', '2027-01-03', 7])
  expect(weekOf('2027-01-03')).toEqual(week)
})

it('календарът на месеца е от цели седмици', () => {
  const at = (d: string) => { const g = monthGrid(d); return [g[0], g.at(-1), g.length] }
  expect(at('2026-12-29')).toEqual(['2026-11-30', '2027-01-03', 35])
  expect(at('2027-02-10')).toEqual(['2027-02-01', '2027-02-28', 28])
  expect(at('2027-05-31')).toEqual(['2027-04-26', '2027-06-06', 42])
  expect([shiftMonth('2026-12-31', 1), shiftMonth('2027-01-31', -1), shiftMonth('2027-01-31', 1)]).toEqual(['2027-01-01', '2026-12-01', '2027-02-01'])
})

const quote = (): Quote => ({
  id: 'q', siteId: 's', number: 'P-2026-001', date: '2026-01-10', validDays: 30,
  startDate: '2026-02-01', durationDays: 10, description: 'Reforma', vatRate: 21,
  lines: [line(100, 100, 100)], createdAt: 'x', approved: null,
})
const company = { ...emptyCompany(), name: 'Demo', taxId: 'B00000000', address: 'C/ Ejemplo 1', signature: 'data:image/png;base64,AA==' }
const client = { name: 'Cliente Ejemplo', taxId: '', phone: '', email: '' }

describe('готовност за одобрение', () => {
  it('пълна оферта няма липси', () =>
    expect(missingFields(quote(), company, client, 'C/ Ejemplo 2')).toEqual([]))
  it('каталонска оферта иска каталонски текстове', () => {
    const q: Quote = { ...quote(), lang: 'ca' }
    expect(missingFields(q, company, client, 'a')).toEqual(['description', 'incompleteLines'])
    q.descriptionCa = 'Reforma del bany'
    q.lines = [{ ...q.lines[0], nameCa: 'prova' }]
    expect(missingFields(q, company, client, 'a')).toEqual([])
  })
  it('казва какво липсва', () => {
    const q = { ...quote(), lines: [line(0, 1, 1)], validDays: null, startDate: '' }
    expect(missingFields(q, emptyCompany(), client, ' ')).toEqual([
      'companyName', 'companyTaxId', 'companyAddress', 'signature', 'address',
      'incompleteLines', 'validDays', 'startDate',
    ])
  })
})

describe('ценова листа CSV', () => {
  const head = 'code;category;name_bg;name_es;unit;material;labor\n'
  it('експортът се импортира обратно', () => {
    const rows = [...samplePrices, { ...samplePrices[0], code: 'X', nameEs: 'a; "b"\nc' }]
    expect(parsePriceCsv(toPriceCsv(rows))).toEqual({ rows, errors: [] })
  })
  it('приема и файл без колона за каталонски', () => {
    expect(parsePriceCsv(head + 'A;;;Pintura;m2;1;1\n').rows[0]).not.toHaveProperty('nameCa')
    expect(catalanName({ nameEs: 'Alisado de paredes' })).toBe('Allisat de parets')
    expect(catalanName({ nameEs: 'Alisado de paredes', nameCa: 'Meu' })).toBe('Meu')
  })
  it('чете запетаи с десетични в кавички', () => {
    const r = parsePriceCsv('code,category,name_bg,name_es,unit,material,labor\nA,,,Pintura,м²,"1,5",2\n')
    expect(r.rows[0]).toMatchObject({ nameBg: 'Pintura', unit: 'm2', material: 150, labor: 200 })
  })
  it('при грешка не връща нищо и посочва реда', () => {
    const r = parsePriceCsv(head + 'A;;;Uno;m2;1;1\nA;;;Dos;kg;-1;1\n')
    expect(r.rows).toEqual([])
    expect(r.errors).toEqual([
      { line: 3, code: 'duplicate' }, { line: 3, code: 'unit' }, { line: 3, code: 'price' },
    ])
  })
  it('отказва липсващи колони и празен файл', () => {
    expect(parsePriceCsv('a;b\n1;2').errors[0].code).toBe('columns')
    expect(parsePriceCsv('').errors[0].code).toBe('empty')
  })
})

describe('резервно копие', () => {
  const data = (): BackupData => ({
    clients: [{ id: 'c', ...client, createdAt: 'x' }],
    sites: [{ id: 's', clientId: 'c', client, address: 'C/ Ejemplo 2', notes: 'бележка', createdAt: 'x',
      rooms: [{ id: 'r', kind: 'kitchen', name: '', area: 1250, notes: '', perimeter: 1500, height: null }] }],
    photos: [1, 2].map((n) => ({ id: 'p' + n, siteId: 's', createdAt: 'x',
      blob: new Blob([new Uint8Array(70000).fill(n * 100)], { type: 'image/jpeg' }) })),
    prices: [{ id: 'i', ...samplePrices[0] }],
    quotes: [{ ...quote(), lang: 'ca', detailed: true, descriptionCa: 'Reforma', lines: [{ ...line(100, 100, 100), nameCa: 'prova', roomIds: ['r'], surface: 'walls', materials: [{ id: 'm', nameBg: '', nameEs: 'x', unit: 'pack', qty: 100, price: null, size: 222, sizeUnit: 'm2' }] }] }, { ...quote(), id: 'q2', approved: { at: 'x', company, client, address: 'a' } }],
    workers: [{ id: 'w', name: 'Работник Пример', trade: 'плочки', phone: '' }],
    shifts: [{ id: 'sh', date: '2027-01-04', workerId: 'w', siteId: 's', tasks: 'плочки' }],
    protocols: [{ id: 'pr', siteId: 's', createdAt: 'x', consentAt: 'x', wants: '• баня', agreed: '', message: '',
      transcript: 'т', messageLang: 'ca', questions: [{ id: 'q', text: 'Кога?', done: false }] }],
    payments: [{ id: 'pay', siteId: 's', date: '2027-01-05', amount: 36300, kind: 'deposit', note: '', createdAt: '' }],
    bought: [{ id: 'mat', siteId: 's', qty: 200 }],
    jobs: [{ id: 'j', siteId: 's', date: '2027-01-04', at: 1, worker: 'w', phone: '', address: 'a', tasks: [{ text: 'т', done: true }], need: [{ text: 'гипс', urgent: true, by: '2027-01-05' }], needId: 'n', sent: false }],
    requests: [{ id: 'n:x', siteId: 's', worker: 'w', text: 'x', urgent: true, by: '', createdAt: '', bought: false }],
    drawings: [{ id: 'dr', siteId: 's', createdAt: '', name: '', wall: null, sideWall: 2400, ceiling: 2500, items: [{ id: 'm', kind: 'sink', side: 'left', x: 0, y: 0, w: 600, h: 860, d: 600, guess: true }] }],
    settings: [{ key: 'main', lang: 'bg', company, quoteCounter: 3, lastBackupAt: '' }],
  })
  it('връща същите данни и снимки', async () => {
    const back = readBackup(await (await createBackup(data())).text())
    const { photos, ...rest } = data()
    expect(back).toMatchObject(rest)
    for (const [i, p] of photos.entries()) {
      expect(back.photos[i].blob.type).toBe('image/jpeg')
      expect(new Uint8Array(await back.photos[i].blob.arrayBuffer()))
        .toEqual(new Uint8Array(await p.blob.arrayBuffer()))
    }
  })
  it('пази логото, приема стари копия без лого и отказва чужд адрес', async () => {
    const withLogo = (logo?: string) => {
      const d = data()
      d.settings[0].company = { ...company, logo }
      return createBackup(d).then((b) => b.text())
    }
    const logo = 'data:image/png;base64,AA=='
    expect(readBackup(await withLogo(logo)).settings[0].company.logo).toBe(logo)
    expect(readBackup(await withLogo()).settings[0].company.logo).toBeUndefined()
    const remote = await withLogo('https://example.com/a.png')
    expect(() => readBackup(remote)).toThrow(BackupError)
  })
  it('приема копия от старите версии', async () => {
    const { drawings: _d, ...seventh } = JSON.parse(await (await createBackup(data())).text())
    expect(readBackup(JSON.stringify({ ...seventh, version: 7 }))).toMatchObject({ drawings: [], jobs: [{ id: 'j' }] })
    const { jobs: _j, requests: _r, ...sixth } = seventh
    expect(readBackup(JSON.stringify({ ...sixth, version: 6 }))).toMatchObject({ jobs: [], requests: [], bought: [{ id: 'mat' }] })
    const { payments: _y, bought: _b, ...fifth } = sixth
    expect(readBackup(JSON.stringify({ ...fifth, version: 5 }))).toMatchObject({ payments: [], bought: [], clients: [{ id: fifth.clients[0].id }] })
    expect(() => readBackup(JSON.stringify(fifth))).toThrow(BackupError)
    const { clients: _c, ...fourth } = fifth
    delete fourth.sites[0].clientId
    const read = readBackup(JSON.stringify({ ...fourth, version: 4 }))
    expect(read.clients).toMatchObject([client])
    expect(read.sites[0].clientId).toBe(read.clients[0].id)
    const { shifts: _s, ...third } = fourth
    expect(readBackup(JSON.stringify({ ...third, version: 3 }))).toMatchObject({ shifts: [], workers: [{ id: 'w' }] })
    const { workers: _w, ...second } = third
    expect(readBackup(JSON.stringify({ ...second, version: 2 }))).toMatchObject({ workers: [], protocols: [{ id: 'pr' }] })
    const { protocols: _p, ...old } = second
    expect(readBackup(JSON.stringify({ ...old, version: 1 })).protocols).toEqual([])
    expect(() => readBackup(JSON.stringify(old))).toThrow(BackupError)
  })
  it('пази сроковете и отказва невалидна дата', async () => {
    const d = data()
    Object.assign(d.sites[0], { startDate: '2027-01-01', endDate: '2027-02-01', done: true, priority: true, workerIds: ['w'] })
    const text = await (await createBackup(d)).text()
    expect(readBackup(text).sites).toEqual(d.sites)
    expect(() => readBackup(text.replace('2027-02-01', 'утре'))).toThrow(BackupError)
  })
  it('отказва чужд или повреден файл', async () => {
    const good = await (await createBackup(data())).text()
    for (const bad of ['', '{}', 'null', good.slice(0, -5), good.replace('"version":8', '"version":9'), good.replace('"amount":36300', '"amount":-1'), good.replace('"amount":36300', '"amount":0'), good.replace('"date":"2027-01-04"', '"date":""'), good.replace('"done":false', '"done":1'),
      good.replace('"vatRate":21', '"vatRate":4'), good.replace('"area":1250', '"area":"12"')])
      expect(() => readBackup(bad)).toThrow(BackupError)
  })
})

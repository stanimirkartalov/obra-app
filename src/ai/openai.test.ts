import { afterEach, expect, it, vi } from 'vitest'
import { audioFileName, openAi } from './openai'
import type { AiErrorCode } from './types'

const reply = (body: unknown, status = 200) =>
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(body), { status })))
const output = (value: unknown) => ({
  status: 'completed',
  output: [{ type: 'reasoning' }, { type: 'message', content: [{ type: 'output_text', text: JSON.stringify(value) }] }],
})
const sent = () => vi.mocked(fetch).mock.calls[0] as [string, RequestInit]
const fails = (p: Promise<unknown>, code: AiErrorCode) => expect(p).rejects.toMatchObject({ code })
afterEach(() => vi.unstubAllGlobals())

const ai = openAi('test-key')
const draft = { wants: ['Нова баня'], agreed: [], questions: ['Какви плочки?'] }

it('прави протокол, без да пази отговора и без лични данни', async () => {
  reply(output(draft))
  const room = { id: 'r', kind: 'bathroom' as const, name: 'на Иван', area: 1250, notes: 'тайна' }
  expect(await ai.makeProtocol('текст', [room])).toEqual(draft)
  const [url, init] = sent()
  const body = JSON.parse(init.body as string)
  expect(url).toBe('https://api.openai.com/v1/responses')
  expect(body.store).toBe(false)
  expect(JSON.parse(body.input)).toEqual({ rooms: [{ kind: 'bathroom', m2: 12.5 }], transcript: 'текст' })
})
it('преводът трябва да е със същия брой текстове', async () => {
  reply(output({ translations: ['Bany ', 'Cuina'] }))
  expect(await ai.toCatalan(['Baño', 'Cocina'])).toEqual(['Bany', 'Cuina'])
  reply(output({ translations: ['Bany'] }))
  await fails(ai.toCatalan(['Baño', 'Cocina']), 'service')
})
it('чете диктовка, без да праща цени и лични данни', async () => {
  const item = { price: 0, nameBg: 'Боя', nameEs: 'Pintura', nameCa: 'Pintura', unit: 'm2', quantity: null, rooms: [0], surface: null }
  reply(output({ items: [item] }))
  const price = { id: 'p', code: 'ТАЕН', category: 'к', nameBg: 'Боя', nameEs: 'Pintura', unit: 'm2' as const, material: 777, labor: 888 }
  const room = { id: 'r', kind: 'bedroom' as const, name: 'на Иван', area: 1200, notes: 'тайна' }
  expect(await ai.readDictation('боя в спалнята', [price], [room])).toEqual([item])
  const body = JSON.parse(sent()[1].body as string)
  expect(body.store).toBe(false)
  expect(JSON.parse(body.input)).toEqual({
    prices: [{ n: 0, bg: 'Боя', es: 'Pintura', unit: 'm2' }], rooms: [{ n: 0, kind: 'bedroom', m2: 12 }], transcript: 'боя в спалнята',
  })
  reply(output({ items: [item] }))
  await ai.readDictation('боя в детската', [], [{ ...room, name: 'Детска' }, room])
  expect(JSON.parse(JSON.parse(sent()[1].body as string).input).rooms).toEqual(
    [{ n: 0, kind: 'bedroom', m2: 12, name: 'Детска' }, { n: 1, kind: 'bedroom', m2: 12 }])
  for (const bad of [{ ...item, unit: 'kg' }, { ...item, quantity: '5' }, { ...item, rooms: null }]) {
    reply(output({ items: [bad] }))
    await fails(ai.readDictation('x', [price], [room]), 'service')
  }
})
it('чете помещения от диктовка', async () => {
  const room = { kind: 'hall', name: '', area: 7, length: null, width: null, perimeter: null, height: null }
  reply(output({ rooms: [room] }))
  expect(await ai.readRooms('коридор')).toEqual([room])
  for (const bad of [{ ...room, kind: 'garage' }, { ...room, area: '7' }, { kind: 'hall', name: '' }]) {
    reply(output({ rooms: [bad] }))
    await fails(ai.readRooms('x'), 'service')
  }
})
it('чете дейности за ценоразписа, без да праща записаните цени', async () => {
  const p = { known: null, nameBg: 'Врата', nameEs: 'Puerta', nameCa: 'Porta', category: 'Врати', unit: 'ud', labor: 80, material: 150, total: null }
  reply(output({ items: [p] }))
  const known = { id: 'p', code: 'ТАЕН', category: 'Боядисване', nameBg: 'Боя', nameEs: 'Pintura', unit: 'm2' as const, material: 777, labor: 888 }
  expect(await ai.readPrices('врата', [known])).toEqual([p])
  expect(JSON.parse(JSON.parse(sent()[1].body as string).input)).toEqual(
    { known: [{ n: 0, bg: 'Боя', es: 'Pintura', unit: 'm2' }], categories: ['Боядисване'], transcript: 'врата' })
  for (const bad of [{ ...p, unit: 'x' }, { ...p, labor: '80' }, { ...p, category: null }]) {
    reply(output({ items: [bad] }))
    await fails(ai.readPrices('x', []), 'service')
  }
})
it('чете материали, без да праща запомнените цени', async () => {
  const m = { known: 0, nameBg: 'Боя', nameEs: 'Pintura', nameCa: 'Pintura', unit: 'bucket', quantity: 2, price: 45, total: null, size: 15, sizeUnit: 'l' }
  reply(output({ materials: [m] }))
  const known = { nameBg: 'Боя', nameEs: 'Pintura', unit: 'bucket' as const, price: 777, size: 1500, sizeUnit: 'l' as const }
  expect(await ai.readMaterials('две кофи боя', [known])).toEqual([m])
  expect(JSON.parse(JSON.parse(sent()[1].body as string).input)).toEqual({ known: [{ n: 0, bg: 'Боя', es: 'Pintura' }], transcript: 'две кофи боя' })
  for (const bad of [{ ...m, unit: 'box' }, { ...m, price: '45' }, { ...m, sizeUnit: 'x' }]) {
    reply(output({ materials: [bad] }))
    await fails(ai.readMaterials('x', []), 'service')
  }
})
it('праща аудиото с правилно разширение и езици', async () => {
  reply({ text: ' Hola ' })
  expect(await ai.transcribe(new Blob(['x'], { type: 'audio/mp4' }))).toBe('Hola')
  const form = sent()[1].body as FormData
  expect((form.get('file') as File).name).toBe('audio.m4a')
  expect(form.getAll('languages[]')).toEqual(['bg', 'es', 'ca'])
  expect(audioFileName('audio/webm')).toBe('audio.webm')
})
it('разпознава грешките', async () => {
  for (const [status, code] of [[401, 'key'], [404, 'key'], [429, 'quota'], [500, 'service']] as const) {
    reply({}, status)
    await fails(ai.transcribe(new Blob()), code)
  }
  vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError() }))
  await fails(ai.checkKey(), 'network')
})
it('не приема отказ, прекъснат или повреден отговор', async () => {
  reply({ status: 'completed', output: [{ type: 'message', content: [{ type: 'refusal', refusal: 'no' }] }] })
  await fails(ai.makeProtocol('x', []), 'refused')
  for (const bad of [{ status: 'incomplete' }, output({ wants: 'x' }), output(null)]) {
    reply(bad)
    await fails(ai.makeProtocol('x', []), 'service')
  }
  reply(output({ message: ' ' }))
  await fails(ai.writeMessage(['x'], 'ca'), 'service')
})

it('картинка: праща само снимката и описанието, без да ги пази', async () => {
  reply({ data: [{ b64_json: btoa('готово'.length.toString()) }] })
  const image = await ai.editPhoto(new Blob(['x'], { type: 'image/jpeg' }), 'Бели плочки', { width: 1536, height: 1152 })
  expect([image.type, await image.text()]).toEqual(['image/jpeg', '6'])
  const [url, init] = sent()
  const body = JSON.parse(init.body as string)
  expect(url).toBe('https://api.openai.com/v1/images/edits')
  expect(body).toMatchObject({ store: false, n: 1, size: '1536x1152', images: [{ image_url: 'data:image/jpeg;base64,eA==' }] })
  expect(body.prompt.endsWith('Бели плочки')).toBe(true)
})
it('картинка: отказът и непотвърдената организация се различават', async () => {
  const edit = () => ai.editPhoto(new Blob(['x']), 'x', { width: 1024, height: 1024 })
  reply({ error: { code: 'moderation_blocked' } }, 400)
  await fails(edit(), 'refused')
  reply({ error: {} }, 403)
  await fails(edit(), 'verify')
  reply({ error: { code: 'billing_hard_limit_reached' } }, 400)
  await fails(edit(), 'quota')
  reply({ data: [] })
  await fails(edit(), 'service')
})

it('чертеж: мерките са в сантиметри, а номерата се броят от 1', async () => {
  const item = { n: 1, kind: 'base', side: null, top: 'sink', doors: null, leaves: null, width: 60, height: null, depth: null, bottom: null, gap: null, above: null }
  reply(output({ missed: ' червен цвят ', wall: 300, sideWall: null, ceiling: null, items: [item, { ...item, n: null, kind: 'upper', top: null, width: null, above: 1 }] }))
  const read = () => ai.readDrawing('мивката 60', [{ id: 'тайно', kind: 'sink', x: 0, y: 0, w: 450, h: 860, d: 600 }], 3000, null)
  expect(await read()).toMatchObject({ missed: 'червен цвят', wall: 300, items: [{ n: 0, above: null, width: 60 }, { n: null, above: 0 }] })
  expect(JSON.parse(JSON.parse(sent()[1].body as string).input)).toEqual({
    wall: 300, sideWall: null, known: [{ n: 1, kind: 'base', side: 'back', top: 'sink', doors: null, leaves: null, start: 0, bottom: 0, width: 45, height: 86, depth: 60 }], transcript: 'мивката 60' })
  for (const bad of [{ ...item, kind: 'x' }, { ...item, kind: 'hob' }, { ...item, top: 'x' }, { ...item, doors: 'x' }, { ...item, side: 'front' }, { ...item, width: '60' }, null]) {
    reply(output({ wall: null, sideWall: null, ceiling: null, items: [bad] }))
    await fails(read(), 'service')
  }
})

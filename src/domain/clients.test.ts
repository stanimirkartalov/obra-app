import { expect, it } from 'vitest'
import { isBlank, linkClients, matchesClient } from './clients'
import type { Client, Site } from './types'

const c = (p: Partial<Client> = {}): Client => ({ name: '', taxId: '', phone: '', email: '', ...p })
const site = (id: string, client: Client, clientId?: string) =>
  ({ id, client, address: '', notes: '', rooms: [], createdAt: id, ...(clientId ? { clientId } : {}) }) as Omit<Site, 'clientId'> & { clientId?: string }
const link = (...sites: ReturnType<typeof site>[]) => {
  let n = 0
  return linkClients(sites, [], () => `c${++n}`)
}

it('свързва обекти на един и същ човек', () => {
  const out = link(site('1', c({ name: 'Ана Пример', phone: '600 000 001' })), site('2', c({ name: 'ана  пример', phone: '+34600000001', email: 'a@example.com' })),
    site('3', c({ name: 'Друго име', taxId: 'X1' })), site('4', c({ name: 'Фирма', taxId: 'x1' })))
  expect(out.sites.map((s) => s.clientId)).toEqual(['c1', 'c1', 'c2', 'c2'])
  expect(out.clients[0]).toMatchObject({ name: 'Ана Пример', email: 'a@example.com', createdAt: '1' })
})
it('не слива само по име и не слива празни', () => {
  expect(link(site('1', c({ name: 'Мария' })), site('2', c({ name: 'Мария' })), site('3', c()), site('4', c())).clients).toHaveLength(4)
  expect(link(site('1', c({ name: 'Ана', phone: '600000001' })), site('2', c({ name: 'Иво', phone: '600000001' }))).clients).toHaveLength(2)
})
it('вече свързаното остава, а липсващ клиент се създава', () => {
  const known = { ...c({ name: 'А' }), id: 'k', createdAt: '0' }
  const out = linkClients([site('1', c({ name: 'А' }), 'k'), site('2', c({ name: 'Б' }), 'няма')], [known], () => 'new')
  expect(out.sites.map((s) => s.clientId)).toEqual(['k', 'new'])
  expect(out.clients).toHaveLength(2)
})
it('търси по име, данъчен номер и телефон', () => {
  const ana = c({ name: 'Ана Пример', phone: '600 000 001', taxId: 'X1' })
  for (const q of ['', 'пример', 'x1', '600000001', '000 001']) expect(matchesClient(ana, q)).toBe(true)
  for (const q of ['иво', '999']) expect(matchesClient(ana, q)).toBe(false)
  expect(isBlank(c({ name: ' ' }))).toBe(true)
  expect(isBlank(ana)).toBe(false)
})

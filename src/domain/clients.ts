import type { Client, ClientRecord, Site } from './types'

const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ')
const digits = (s: string) => s.replace(/\D/g, '').slice(-9)

export const isBlank = (c: Client) => ![c.name, c.taxId, c.phone, c.email].some((s) => s.trim())

export const matchesClient = (c: Client, query: string) => {
  const number = query.replace(/\D/g, '')
  return norm(`${c.name} ${c.email} ${c.taxId}`).includes(norm(query)) || (number.length > 2 && c.phone.replace(/\D/g, '').includes(number))
}

/** Само името не стига: двама души може да се казват еднакво. */
const samePerson = (a: Client, b: Client) =>
  (!!norm(a.taxId) && norm(a.taxId) === norm(b.taxId)) ||
  (!!norm(a.name) && norm(a.name) === norm(b.name) &&
    ((!!digits(a.phone) && digits(a.phone) === digits(b.phone)) || (!!norm(a.email) && norm(a.email) === norm(b.email))))

/** Свързва обектите отпреди списъка с клиенти. Данните на вече свързан обект идват от клиента. */
export function linkClients(
  sites: (Omit<Site, 'clientId'> & { clientId?: string })[], clients: ClientRecord[], newId: () => string,
): { sites: Site[]; clients: ClientRecord[] } {
  const all = [...clients]
  const linked = sites.toSorted((a, b) => a.createdAt.localeCompare(b.createdAt)).map((site): Site => {
    if (site.clientId && all.some((c) => c.id === site.clientId)) return { ...site, clientId: site.clientId }
    const i = all.findIndex((c) => samePerson(c, site.client))
    if (i < 0) {
      const created = { ...site.client, id: newId(), createdAt: site.createdAt }
      all.push(created)
      return { ...site, clientId: created.id }
    }
    // Допълва празното и не губи по-ново въведеното в обекта: то остава в него.
    const known = all[i]
    const merge = (k: keyof Client) => known[k].trim() ? known[k] : site.client[k]
    all[i] = { ...known, name: merge('name'), taxId: merge('taxId'), phone: merge('phone'), email: merge('email') }
    return { ...site, clientId: known.id }
  })
  return { sites: linked, clients: all }
}

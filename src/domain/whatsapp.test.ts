import { expect, it } from 'vitest'
import { whatsappNumber, whatsappUrl } from './whatsapp'

it.each([
  ['600 000 000', '34600000000'], ['+34 600-000-000', '34600000000'], ['0034600000000', '34600000000'],
  ['0880 000 000', '359880000000'], ['+359 880 000 000', '359880000000'],
  ['', ''], ['12345', ''], ['34600000000', ''],
])('номер „%s"', (phone, expected) => expect(whatsappNumber(phone)).toBe(expected))
it('текстът се кодира целият', () => {
  const text = 'пн 28/12: C/ Пример 1 & 2\nвт #3'
  const url = new URL(whatsappUrl('', text))
  expect(url.pathname).toBe('/')
  expect(url.searchParams.get('text')).toBe(text)
  expect(url.hash).toBe('')
})

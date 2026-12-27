import { formatMoney, formatQty } from './domain/number'
import { addDays, formatDate, lineTotals, quoteTotals } from './domain/quote'
import type { Quote, Unit } from './domain/types'

const UNIT_ES: Record<Unit, string> = { m2: 'm²', ml: 'ml', ud: 'ud', h: 'h', pa: 'p.a.' }
const ACCENT = '#2c3e50'
const ORANGE = '#e67e22'
const TOP = 26
const HEADER = 64
const MUTED = '#5c6662'

/** Описание на документа. Работи само с одобрена оферта и нейното запазено копие на данните. */
export function quoteDocument(quote: Quote) {
  if (!quote.approved) throw new Error('Quote is not approved')
  const { company, client, address } = quote.approved
  const totals = quoteTotals(quote.lines, quote.vatRate)
  const heading = (text: string) => ({ text, color: ACCENT, bold: true, fontSize: 11, margin: [0, 16, 0, 5] })
  const party = (title: string, lines: string[]) => ({
    stack: [
      { text: title, color: MUTED, fontSize: 8 },
      ...lines.filter(Boolean).map((text, i) => ({ text, bold: i === 0, margin: [0, 2, 0, 0] })),
    ],
  })
  const right = (text: string, extra = {}) => ({ text, alignment: 'right', noWrap: true, ...extra })
  const th = (text: string, alignment = 'left') => ({ text, alignment, bold: true, color: '#fff', fontSize: 9 })
  const box = { canvas: [{ type: 'rect', x: 0, y: 0, w: 9, h: 9, lineWidth: 1 }], width: 14 }

  return {
    pageSize: 'A4',
    pageMargins: [42, TOP, 42, 48],
    background: (page: number) => page > 1 ? null : {
      canvas: [
        { type: 'rect', x: 0, y: 0, w: 595.28, h: TOP * 2 + HEADER, color: ACCENT },
        { type: 'rect', x: 0, y: TOP * 2 + HEADER, w: 595.28, h: 4, color: ORANGE },
      ],
    },
    info: { title: `Presupuesto ${quote.number}`, author: company.name },
    defaultStyle: { fontSize: 9.5, lineHeight: 1.15 },
    footer: (page: number, pages: number) => ({
      columns: [
        { text: `Presupuesto ${quote.number}` },
        { text: `Página ${page} de ${pages}`, alignment: 'right' },
      ],
      margin: [42, 14, 42, 0], fontSize: 8, color: MUTED,
    }),
    content: [
      {
        // Фиксирана височина, за да съвпада с тъмната лента отзад.
        table: {
          widths: ['*', 'auto'],
          heights: [HEADER],
          body: [[
            company.logo
              ? { image: company.logo, fit: [230, HEADER] }
              : { text: company.name, fontSize: 17, bold: true, color: '#fff', margin: [0, 4, 0, 0] },
            {
              color: '#fff', alignment: 'right',
              stack: [
                { text: 'PRESUPUESTO', fontSize: 17, bold: true },
                { text: `N.º ${quote.number}`, bold: true },
                `Fecha: ${formatDate(quote.date)}`,
                `Válido hasta: ${formatDate(addDays(quote.date, quote.validDays!))}`,
              ],
            },
          ]],
        },
        layout: {
          defaultBorder: false,
          paddingLeft: () => 0, paddingRight: () => 0, paddingTop: () => 0, paddingBottom: () => 0,
        },
      },
      {
        margin: [0, TOP + 22, 0, 0], columnGap: 24,
        columns: [
          party('EMPRESA', [company.name, `NIF: ${company.taxId}`, company.address, company.phone, company.email]),
          party('CLIENTE', [client.name, client.taxId && `NIF/NIE: ${client.taxId}`, client.phone, client.email]),
        ],
      },
      heading('Dirección de la obra'),
      { text: address },
      heading('Descripción de los trabajos'),
      { text: quote.description },
      heading('Detalle'),
      {
        table: {
          headerRows: 1,
          dontBreakRows: true,
          widths: ['*', 'auto', 'auto', 'auto', 'auto'],
          body: [
            [th('Concepto'), th('Cantidad', 'right'), th('Ud.'), th('Precio', 'right'), th('Importe', 'right')],
            ...quote.lines.map((l) => {
              const t = lineTotals(l)!
              return [
                l.nameEs, right(formatQty(l.qty!)), UNIT_ES[l.unit],
                right(formatMoney(t.unitPrice)), right(formatMoney(t.total)),
              ]
            }),
          ],
        },
        layout: {
          fillColor: (row: number) => (row === 0 ? ACCENT : null),
          hLineWidth: (i: number) => (i < 2 ? 0 : 0.5),
          vLineWidth: () => 0,
          hLineColor: () => '#cfd5d2',
          paddingTop: () => 5,
          paddingBottom: () => 4,
        },
      },
      {
        margin: [0, 12, 0, 0],
        unbreakable: true,
        columns: [
          { text: '', width: '*' },
          {
            width: 220,
            table: {
              widths: ['*', 'auto'],
              body: [
                ['Base imponible', right(formatMoney(totals.base))],
                [`IVA ${quote.vatRate} %`, right(formatMoney(totals.vat))],
                [{ text: 'TOTAL (IVA incluido)', bold: true }, right(formatMoney(totals.total), { bold: true, fontSize: 12 })],
              ],
            },
            layout: {
              hLineWidth: (i: number) => (i === 2 ? 1 : 0),
              vLineWidth: () => 0,
              hLineColor: () => ORANGE,
              paddingTop: () => 4,
              paddingBottom: () => 3,
            },
          },
        ],
      },
      {
        unbreakable: true,
        stack: [
          heading('Plazos'),
          `Fecha aproximada de inicio: ${formatDate(quote.startDate)}`,
          `Duración aproximada: ${quote.durationDays} ${quote.durationDays === 1 ? 'día laborable' : 'días laborables'}`,
          `Validez del presupuesto: ${quote.validDays} ${quote.validDays === 1 ? 'día' : 'días'} desde la fecha de emisión`,
        ],
      },
      {
        unbreakable: true,
        margin: [0, 22, 0, 0],
        columnGap: 32,
        columns: [
          {
            stack: [
              { text: 'Por la empresa', bold: true, color: ACCENT },
              { image: company.signature, fit: [180, 62], margin: [0, 8, 0, 4] },
              { text: company.name },
              { text: `Fecha: ${formatDate(quote.date)}` },
            ],
          },
          {
            stack: [
              { text: 'Respuesta del cliente', bold: true, color: ACCENT },
              { columnGap: 4, columns: [box, { text: 'Acepto el presupuesto' }], margin: [0, 8, 0, 4] },
              { columnGap: 4, columns: [box, { text: 'Rechazo el presupuesto' }], margin: [0, 0, 0, 40] },
              { canvas: [{ type: 'line', x1: 0, y1: 0, x2: 220, y2: 0, lineWidth: 0.7 }] },
              { text: 'Firma del cliente', color: MUTED, fontSize: 8, margin: [0, 2, 0, 8] },
              'Fecha: ____ / ____ / ________',
            ],
          },
        ],
      },
    ],
  }
}

export async function quotePdf(quote: Quote): Promise<File> {
  const [{ default: pdfMake }, { default: vfs }] = await Promise.all([
    import('pdfmake/build/pdfmake'),
    import('pdfmake/build/vfs_fonts'),
  ])
  pdfMake.addVirtualFileSystem(vfs)
  const blob = await pdfMake.createPdf(quoteDocument(quote)).getBlob()
  return new File([blob], `Presupuesto-${quote.number}.pdf`, { type: 'application/pdf' })
}

import { formatMoney, formatQty } from './domain/number'
import { addDays, formatDate, lineName, lineTotals, quoteDescription, quoteTotals } from './domain/quote'
import { lineMaterials, materialCost, materialName } from './domain/materials'
import { PACKS, type Quote, type QuoteLine, type Unit } from './domain/types'

const day = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

const TEXT = {
  es: {
    units: { m2: 'm²', ml: 'ml', ud: 'ud', h: 'h', pa: 'p.a.' } satisfies Record<Unit, string>,
    file: 'Presupuesto', title: 'PRESUPUESTO', number: 'N.º', date: 'Fecha', validUntil: 'Válido hasta', company: 'EMPRESA', client: 'CLIENTE',
    address: 'Dirección de la obra', description: 'Descripción de los trabajos', detail: 'Detalle',
    columns: ['Concepto', 'Cantidad', 'Ud.', 'Precio', 'Importe'], mu: { pack: 'paq.', bucket: 'bote', sack: 'saco', roll: 'rollo', ud: 'ud', l: 'l', kg: 'kg', m2: 'm²', ml: 'ml' }, otherMaterials: 'Otros materiales y consumibles', materials: 'Materiales', labor: 'Mano de obra', detailedFile: 'detallado', base: 'Base imponible', total: 'TOTAL (IVA incluido)',
    terms: 'Plazos', start: 'Fecha aproximada de inicio',
    duration: (n: number) => `Duración aproximada: ${day(n, 'día laborable', 'días laborables')}`,
    validity: (n: number) => `Validez del presupuesto: ${day(n, 'día', 'días')} desde la fecha de emisión`,
    forCompany: 'Por la empresa', answer: 'Respuesta del cliente', accept: 'Acepto el presupuesto', reject: 'Rechazo el presupuesto',
    clientSignature: 'Firma del cliente', page: 'Página',
  },
  ca: {
    units: { m2: 'm²', ml: 'ml', ud: 'u.', h: 'h', pa: 'p.a.' } satisfies Record<Unit, string>,
    file: 'Pressupost', title: 'PRESSUPOST', number: 'Núm.', date: 'Data', validUntil: 'Vàlid fins al', company: 'EMPRESA', client: 'CLIENT',
    address: "Adreça de l'obra", description: 'Descripció dels treballs', detail: 'Detall',
    columns: ['Concepte', 'Quantitat', 'U.', 'Preu', 'Import'], mu: { pack: 'paq.', bucket: 'pot', sack: 'sac', roll: 'rotlle', ud: 'u.', l: 'l', kg: 'kg', m2: 'm²', ml: 'ml' }, otherMaterials: 'Altres materials i consumibles', materials: 'Materials', labor: "Mà d'obra", detailedFile: 'detallat', base: 'Base imposable', total: 'TOTAL (IVA inclòs)',
    terms: 'Terminis', start: "Data aproximada d'inici",
    duration: (n: number) => `Durada aproximada: ${day(n, 'dia laborable', 'dies laborables')}`,
    validity: (n: number) => `Validesa del pressupost: ${day(n, 'dia', 'dies')} des de la data d'emissió`,
    forCompany: "Per l'empresa", answer: 'Resposta del client', accept: 'Accepto el pressupost', reject: 'Rebutjo el pressupost',
    clientSignature: 'Signatura del client', page: 'Pàgina',
  },
}
const ACCENT = '#2c3e50'
const ORANGE = '#e67e22'
const TOP = 26
const HEADER = 64
const MUTED = '#5c6662'

/** Описание на документа. Работи само с одобрена оферта и нейното запазено копие на данните. */
export function quoteDocument(quote: Quote) {
  if (!quote.approved) throw new Error('Quote is not approved')
  const { company, client, address } = quote.approved
  const lang = quote.lang ?? 'es'
  const tx = TEXT[lang]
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

  const part = (name: string, price: number, total: number) => price === 0 ? [] : [[
    { text: name, margin: [12, 0, 0, 0], color: MUTED, fontSize: 8.5 }, '', '',
    right(formatMoney(price), { color: MUTED, fontSize: 8.5 }), right(formatMoney(total), { color: MUTED, fontSize: 8.5 }),
  ]]
  // Вложените материали и остатъкът се събират точно до сумата за материал на реда.
  const materialRows = (l: QuoteLine) => {
    if (!l.materials?.length) return []
    const small = { color: MUTED, fontSize: 8 }
    const { rest } = lineMaterials(l)
    return [
      ...l.materials.map((m) => [
        { text: `– ${materialName(m, lang)}${m.size && PACKS.includes(m.unit) ? ` (${formatQty(m.size)} ${tx.mu[m.sizeUnit]}/${tx.mu[m.unit]})` : ''}`, margin: [24, 0, 0, 0], ...small },
        right(formatQty(m.qty!), small), { text: tx.mu[m.unit], ...small },
        right(formatMoney(m.price!), small), right(formatMoney(materialCost(m)!), small),
      ]),
      ...(rest > 0 ? [[{ text: `– ${tx.otherMaterials}`, margin: [24, 0, 0, 0], ...small }, '', '', '', right(formatMoney(rest), small)]] : []),
    ]
  }
  const lineRows = quote.lines.map((l) => {
    const t = lineTotals(l)!
    return [
      [lineName(l, lang), right(formatQty(l.qty!)), tx.units[l.unit], right(formatMoney(t.unitPrice)), right(formatMoney(t.total))],
      ...(quote.detailed ? [...part(tx.materials, l.material!, t.material), ...materialRows(l), ...part(tx.labor, l.labor!, t.labor)] : []),
    ]
  })
  // Черта има само след цяла дейност, не между нея и разбивката ѝ.
  const lineEnds = new Set<number>()
  lineRows.reduce((row, rows) => { lineEnds.add(row + rows.length); return row + rows.length }, 1)
  const totalRows = [
    ...(quote.detailed ? [[tx.materials, right(formatMoney(totals.material))], [tx.labor, right(formatMoney(totals.labor))]] : []),
    [tx.base, right(formatMoney(totals.base))],
    [`IVA ${quote.vatRate} %`, right(formatMoney(totals.vat))],
    [{ text: tx.total, bold: true }, right(formatMoney(totals.total), { bold: true, fontSize: 12 })],
  ]

  return {
    pageSize: 'A4',
    pageMargins: [42, TOP, 42, 48],
    background: (page: number) => page > 1 ? null : {
      canvas: [
        { type: 'rect', x: 0, y: 0, w: 595.28, h: TOP * 2 + HEADER, color: ACCENT },
        { type: 'rect', x: 0, y: TOP * 2 + HEADER, w: 595.28, h: 4, color: ORANGE },
      ],
    },
    info: { title: `${tx.file} ${quote.number}`, author: company.name },
    defaultStyle: { fontSize: 9.5, lineHeight: 1.15 },
    footer: (page: number, pages: number) => ({
      columns: [
        { text: `${tx.file} ${quote.number}` },
        { text: `${tx.page} ${page} de ${pages}`, alignment: 'right' },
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
                { text: tx.title, fontSize: 17, bold: true },
                { text: `${tx.number} ${quote.number}`, bold: true },
                `${tx.date}: ${formatDate(quote.date)}`,
                `${tx.validUntil}: ${formatDate(addDays(quote.date, quote.validDays!))}`,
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
          party(tx.company, [company.name, `NIF: ${company.taxId}`, company.address, company.phone, company.email]),
          party(tx.client, [client.name, client.taxId && `NIF/NIE: ${client.taxId}`, client.phone, client.email]),
        ],
      },
      heading(tx.address),
      { text: address },
      heading(tx.description),
      { text: quoteDescription(quote) },
      heading(tx.detail),
      {
        table: {
          headerRows: 1,
          dontBreakRows: true,
          widths: ['*', 'auto', 'auto', 'auto', 'auto'],
          body: [
            tx.columns.map((c, i) => th(c, i === 0 || i === 2 ? 'left' : 'right')),
            ...lineRows.flat(),
          ],
        },
        layout: {
          fillColor: (row: number) => (row === 0 ? ACCENT : null),
          hLineWidth: (i: number) => (lineEnds.has(i) ? 0.5 : 0),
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
              body: totalRows,
            },
            layout: {
              hLineWidth: (i: number) => (i === totalRows.length - 1 ? 1 : 0),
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
          heading(tx.terms),
          `${tx.start}: ${formatDate(quote.startDate)}`,
          tx.duration(quote.durationDays!),
          tx.validity(quote.validDays!),
        ],
      },
      {
        unbreakable: true,
        margin: [0, 22, 0, 0],
        columnGap: 32,
        columns: [
          {
            stack: [
              { text: tx.forCompany, bold: true, color: ACCENT },
              { image: company.signature, fit: [180, 62], margin: [0, 8, 0, 4] },
              { text: company.name },
              { text: `${tx.date}: ${formatDate(quote.date)}` },
            ],
          },
          {
            stack: [
              { text: tx.answer, bold: true, color: ACCENT },
              { columnGap: 4, columns: [box, { text: tx.accept }], margin: [0, 8, 0, 4] },
              { columnGap: 4, columns: [box, { text: tx.reject }], margin: [0, 0, 0, 40] },
              { canvas: [{ type: 'line', x1: 0, y1: 0, x2: 220, y2: 0, lineWidth: 0.7 }] },
              { text: tx.clientSignature, color: MUTED, fontSize: 8, margin: [0, 2, 0, 8] },
              `${tx.date}: ____ / ____ / ________`,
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
  const tx = TEXT[quote.lang ?? 'es']
  return new File([blob], `${tx.file}-${quote.number}${quote.detailed ? `-${tx.detailedFile}` : ''}.pdf`, { type: 'application/pdf' })
}

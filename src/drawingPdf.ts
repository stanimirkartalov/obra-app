import { check, cm, moduleName, sideOf, usedSides, wallLength, type Drawing } from './domain/drawing'
import { frontView, numbered, solidView, startAngle, svgText, topView } from './domain/drawingArt'
import { formatDate, todayIso } from './domain/quote'
import type { Company, MessageLang } from './domain/types'

const TEXT = {
  es: { title: 'PLANO ORIENTATIVO', address: 'Obra', date: 'Fecha', front: 'Vista frontal (cm)', walls: { back: 'Pared principal', left: 'Pared izquierda', right: 'Pared derecha' }, side: 'Pared', top: 'Vista desde arriba (cm)', solid: 'Vista 3D', table: ['N.º', 'Elemento', 'Ancho', 'Alto', 'Fondo', 'Desde el suelo'], free: 'Libre', note: 'Medidas en centímetros. Se comprobarán en la obra antes de pedir los muebles. Los colores y los tiradores son orientativos.', file: 'Plano' },
  ca: { title: 'PLÀNOL ORIENTATIU', address: 'Obra', date: 'Data', front: 'Vista frontal (cm)', walls: { back: 'Paret principal', left: 'Paret esquerra', right: 'Paret dreta' }, side: 'Paret', top: 'Vista des de dalt (cm)', solid: 'Vista 3D', table: ['Núm.', 'Element', 'Amplada', 'Alçada', 'Fondària', 'Des de terra'], free: 'Lliure', note: "Mides en centímetres. Es comprovaran a l'obra abans de demanar els mobles. Els colors i els tiradors són orientatius.", file: 'Planol' },
}

export function drawingDocument(d: Drawing, lang: MessageLang, company: Company | undefined, address: string) {
  const tx = TEXT[lang]
  const heading = (text: string) => ({ text, bold: true, color: '#2c3e50', fontSize: 11, margin: [0, 12, 0, 4] })
  const { walls } = check(d)
  const sides = usedSides(d)
  const many = sides.length > 1
  const picture = (title: string, svg: string, fit: number[]) => ({ unbreakable: true, stack: [heading(title), { svg, fit, alignment: 'center' }] })
  return {
    pageSize: 'A4', pageMargins: [40, 36, 40, 36], defaultStyle: { fontSize: 10, color: '#1b2733' }, info: { title: tx.title },
    content: [
      { columns: [
        { stack: [{ text: tx.title, bold: true, fontSize: 16, color: '#2c3e50' }, ...(address.trim() ? [{ text: `${tx.address}: ${address}`, margin: [0, 4, 0, 0] }] : [])] },
        { stack: [{ text: company?.name ?? '', bold: true }, company?.phone ?? '', `${tx.date}: ${formatDate(todayIso())}`], alignment: 'right', width: 'auto' },
      ] },
      ...(many ? [picture(tx.solid, svgText(solidView(d, ...startAngle(d))), [515, 330]), picture(tx.top, svgText(topView(d)), [515, 300])] : []),
      ...sides.map((side) => picture(many ? `${tx.walls[side]} (cm)` : tx.front, svgText(frontView(d, '', side)), [515, 330])),
      ...(many ? [] : [picture(tx.top, svgText(topView(d)), [515, 190]), picture(tx.solid, svgText(solidView(d, ...startAngle(d))), [515, 340])]),
      {
        margin: [0, 16, 0, 8], unbreakable: d.items.length < 30, layout: 'lightHorizontalLines',
        table: { headerRows: 1, widths: ['auto', '*', ...(many ? ['auto'] : []), 'auto', 'auto', 'auto', 'auto'], body: [
          [...tx.table.slice(0, 2), ...(many ? [tx.side] : []), ...tx.table.slice(2)].map((text) => ({ text, bold: true })),
          ...numbered(d.items).map((m, i) => [String(i + 1), moduleName(m, lang), ...(many ? [tx.walls[sideOf(m)]] : []), cm(m.w), cm(m.h), cm(m.d), cm(m.y)]),
        ] },
      },
      ...walls.flatMap(({ side, left }) => {
        const wall = wallLength(d, side)
        return wall ? [`${tx.walls[side]}: ${cm(wall)} cm${left !== null && left > 0 ? ` · ${tx.free}: ${cm(left)} cm` : ''}`] : []
      }),
      { text: tx.note, color: '#5c6662', fontSize: 9, margin: [0, 10, 0, 0] },
    ],
  }
}

export async function drawingPdf(d: Drawing, lang: MessageLang, company: Company | undefined, address: string): Promise<File> {
  const [{ default: pdfMake }, { default: vfs }] = await Promise.all([import('pdfmake/build/pdfmake'), import('pdfmake/build/vfs_fonts')])
  pdfMake.addVirtualFileSystem(vfs)
  const blob = await pdfMake.createPdf(drawingDocument(d, lang, company, address)).getBlob()
  return new File([blob], `${TEXT[lang].file}-${todayIso()}.pdf`, { type: 'application/pdf' })
}

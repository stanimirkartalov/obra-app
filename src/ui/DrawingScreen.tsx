import { Fragment, useContext, useMemo, useRef, useState, type PointerEvent } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { createDrawing, db, newId } from '../db'
import {
  alignUpper, bodyOf, canHaveTop, check, cm, DEFAULTS, hasDoors, KIND_NAMES, makeCorner, moduleName, moveTo, MODULES, onFloor, place, resize, SIDES, sideOf, step, stuckInCorner, topOf, toWall, usedSides, withTop,
  type Drawing, type Module, type ModuleKind, type Side, type TopKind,
} from '../domain/drawing'
import { frontView, numbered, solidView, startAngle, topView, type Picture, type Shape } from '../domain/drawingArt'
import type { MessageLang } from '../domain/types'
import { drawingPdf } from '../drawingPdf'
import { LangContext, useT } from '../i18n'
import { buildOnce } from './build'
import { Decimal, Field, FileActions, Loading, Text, useRecord } from './common'
import { DrawingDictation } from './Dictation'
import { Fold, Hero, More } from './layout'
import { removeItem } from './remove'

const draw = (s: Shape, i: number) => 'p' in s
  ? <path key={i} d={`M${s.p.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L')}${s.open ? '' : 'Z'}`}
      fill={s.open ? 'none' : s.fill ?? 'none'} stroke={s.stroke ?? 'none'} strokeWidth={s.w} strokeDasharray={s.dash} />
  : <text key={i} x={s.x} y={s.y} fontSize={s.s} textAnchor="middle" fill={s.fill} fontWeight={s.bold ? 700 : 400}
      transform={s.turn ? `rotate(-90 ${s.x} ${s.y})` : undefined}>{s.t}</text>

function Plan({ picture, className, label, held, ...events }: {
  picture: Picture; className: string; label: string; held?: string
} & Pick<React.SVGProps<SVGSVGElement>, 'onPointerDown' | 'onPointerMove' | 'onPointerUp' | 'onPointerCancel'>) {
  return (
    <svg className={`plan ${className}`} viewBox={picture.box.join(' ')} role="img" aria-label={label} {...events}>
      {picture.back.map(draw)}
      {picture.items.map((i) => <g key={i.id} data-id={i.id} className={i.id === held ? 'held' : undefined}>{i.shapes.map(draw)}</g>)}
      {picture.front.map(draw)}
    </svg>
  )
}

/** Местене с пръст: докато трае, чертежът се смята наново от началното положение и се записва накрая. */
function Front({ drawing, side, selected, onSelect, onMove }: {
  drawing: Drawing; side: Side; selected: string; onSelect: (id: string) => void; onMove: (items: Module[]) => void
}) {
  const t = useT()
  const [moved, setMoved] = useState<Module[] | null>(null)
  const drag = useRef<{ id: string; from: number; fromY: number; x: number; y: number; scale: number; on: boolean; items: Module[] } | null>(null)
  const picture = useMemo(() => frontView(moved ? { ...drawing, items: moved } : drawing, selected, side), [drawing, moved, selected, side])
  const down = (e: PointerEvent<SVGSVGElement>) => {
    const id = (e.target as Element).closest('[data-id]')?.getAttribute('data-id')
    const m = drawing.items.find((i) => i.id === id)
    if (!m || e.button) return
    drag.current = { id: m.id, from: e.clientX, fromY: e.clientY, x: m.x, y: m.y, scale: (side === 'left' ? -1 : 1) * picture.box[2] / e.currentTarget.getBoundingClientRect().width, on: false, items: drawing.items }
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  const go = (e: PointerEvent) => {
    const d = drag.current
    if (!d) return
    if (!d.on && Math.hypot(e.clientX - d.from, e.clientY - d.fromY) < 6) return
    if (!d.on) { d.on = true; onSelect(d.id) }
    d.items = moveTo(drawing, d.id, d.x + (e.clientX - d.from) * d.scale, d.y - (e.clientY - d.fromY) * Math.abs(d.scale))
    setMoved(d.items)
  }
  const up = () => {
    const d = drag.current
    drag.current = null
    setMoved(null)
    if (!d) return
    if (d.on) onMove(d.items)
    else onSelect(d.id === selected ? '' : d.id)
  }
  const cancel = () => { drag.current = null; setMoved(null) }
  const held = moved?.find((m) => m.id === drag.current?.id)
  return (
    <>
      <Plan className="front" picture={picture} held={selected} label={t('viewFront')} onPointerDown={down} onPointerMove={go} onPointerUp={up} onPointerCancel={cancel} />
      <p className="muted hint">{held ? `${t(held.side ? 'dimCorner' : 'dimX')}: ${cm(held.x)} · ${t('dimY')}: ${cm(held.y)}` : t('drawingDrag')}</p>
    </>
  )
}

function Solid({ drawing }: { drawing: Drawing }) {
  const t = useT()
  const [[turn, tilt], setAngle] = useState(() => startAngle(drawing))
  const last = useRef<[number, number] | null>(null)
  const picture = useMemo(() => solidView(drawing, turn, tilt), [drawing, turn, tilt])
  const between = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))
  return (
    <Plan className="solid" picture={picture} label={t('viewSolid')}
      onPointerDown={(e) => { last.current = [e.clientX, e.clientY]; e.currentTarget.setPointerCapture(e.pointerId) }}
      onPointerMove={(e) => {
        if (!last.current) return
        const [dx, dy] = [e.clientX - last.current[0], e.clientY - last.current[1]]
        last.current = [e.clientX, e.clientY]
        // Гърбът е стена, затова се върти само отпред.
        setAngle(([a, b]) => [between(a + dx * 0.008, -1.25, 1.25), between(b + dy * 0.006, 0, 1.3)])
      }}
      onPointerUp={() => { last.current = null }} onPointerCancel={() => { last.current = null }} />
  )
}

const WALL = { back: 'wallBack', left: 'wallLeft', right: 'wallRight' } as const
const GROUPS: [string, ModuleKind[]][] = [
  ['groupKitchen', ['base', 'drawers', 'sink', 'hob', 'oven', 'dishwasher', 'washer', 'corner', 'upper', 'hood', 'fridge', 'tall']],
  ['groupBedroom', ['bed', 'nightstand', 'wardrobe', 'desk', 'shelves']],
  ['groupBathroom', ['toilet', 'bidet', 'bathtub', 'shower', 'mirror']],
  ['groupRoom', ['window', 'door', 'radiator', 'other']],
]
const mm = (v: number | null, max = 30000) => (v === null ? null : Math.min(max, Math.round(v / 10)))

function Edit({ drawing, module: m, onItems, onDelete }: {
  drawing: Drawing; module: Module; onItems: (items: Module[], key?: string) => void; onDelete: () => void
}) {
  const t = useT()
  const lang = useContext(LangContext)
  const names = KIND_NAMES[lang]
  const patch = (p: Partial<Module>) => onItems(drawing.items.map((i) => (i.id === m.id ? { ...i, ...p } : i)))
  const turnInto = (body: ModuleKind, top?: TopKind) =>
    patch({ ...withTop(body, top), ...(body !== bodyOf(m) && { doors: undefined, leaves: undefined }) })
  const size = (key: 'w' | 'h' | 'd' | 'x' | 'y', label: string) => (
    <Decimal label={label} value={m[key] * 10} onChange={(v) => {
      const next = mm(v, 9990)
      if (next !== null && (next > 0 || key === 'x' || key === 'y')) onItems(resize(drawing, m.id, { [key]: next }), m.id + key)
    }} />
  )
  return (
    <div className="card plan-edit">
      <h3>{numbered(drawing.items).findIndex((i) => i.id === m.id) + 1}. {moduleName(m, lang)}</h3>
      {m.guess && <p className="note warn">{t('drawingGuess')}</p>}
      <div className="grid three">{size('w', t('dimW'))}{size('h', t('dimH'))}{size('d', t('dimD'))}</div>
      {!onFloor(m) && size('y', t('dimY'))}
      <div className="actions">
        <button onClick={() => onItems(step(drawing, m.id, m.side === 'left' ? 1 : -1))}>← {t('moveLeft')}</button>
        <button onClick={() => onItems(step(drawing, m.id, m.side === 'left' ? -1 : 1))}>{t('moveRight')} →</button>
        <button className="danger" onClick={onDelete}>{t('delete')}</button>
      </div>
      <Field label={t('dimKind')}>{(id) => (
        <select id={id} value={bodyOf(m)} onChange={(e) => turnInto(e.target.value as ModuleKind, topOf(m))}>
          {MODULES.filter((k) => bodyOf({ kind: k }) === k).map((k) => <option key={k} value={k}>{names[k]}</option>)}
        </select>
      )}</Field>
      {canHaveTop(m.kind) && (
        <Field label={t('dimTop')}>{(id) => (
          <select id={id} value={topOf(m) ?? ''} onChange={(e) => turnInto(bodyOf(m), (e.target.value || undefined) as TopKind | undefined)}>
            <option value="">{t('topNone')}</option><option value="sink">{t('topSink')}</option><option value="hob">{t('topHob')}</option>
          </select>
        )}</Field>
      )}
      {(hasDoors(m.kind) || m.kind === 'drawers') && (
        <div className="grid">
          {hasDoors(m.kind) && <Field label={t('doors')}>{(id) => (
            <select id={id} value={m.doors ?? ''} onChange={(e) => patch({ doors: e.target.value ? 'horizontal' : undefined })}>
              <option value="">{t('doorsUp')}</option><option value="horizontal">{t('doorsFlat')}</option>
            </select>
          )}</Field>}
          <Field label={t(m.kind === 'drawers' ? 'drawerCount' : 'doorCount')}>{(id) => (
            <select id={id} value={m.leaves ?? ''} onChange={(e) => patch({ leaves: Number(e.target.value) || undefined })}>
              <option value="">{t('doorAuto')}</option>
              {Array.from({ length: Math.max(6, m.leaves ?? 0) }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}
            </select>
          )}</Field>
        </div>
      )}
      <More title={`${t('wallOf')}, ${t(m.side ? 'dimCorner' : 'dimX')}${onFloor(m) ? `, ${t('dimY')}` : ''}`}>
        <Field label={t('wallOf')}>{(id) => (
          <select id={id} value={sideOf(m)} onChange={(e) => onItems(toWall(drawing, m.id, e.target.value as Side))}>
            {SIDES.map((k) => <option key={k} value={k}>{t(WALL[k])}</option>)}
          </select>
        )}</Field>
        <div className="grid">{size('x', t(m.side ? 'dimCorner' : 'dimX'))}{onFloor(m) && size('y', t('dimY'))}</div>
      </More>
    </div>
  )
}

function Pdf({ drawing }: { drawing: Drawing }) {
  const t = useT()
  const [lang, setLang] = useState<MessageLang>('es')
  const [made, setMade] = useState<{ of: Drawing; lang: MessageLang; file: File | null } | null>(null)
  const [busy, setBusy] = useState(false)
  // След промяна старият файл не бива да се изпрати.
  const ready = made && made.of === drawing && made.lang === lang ? made : null
  const make = async () => {
    setBusy(true)
    const settings = await db.settings.get('main')
    const site = await db.sites.get(drawing.siteId)
    const file = await drawingPdf(drawing, lang, settings?.company, site?.address ?? '').catch((e) => { console.error(e); return null })
    setMade({ of: drawing, lang, file })
    setBusy(false)
  }
  return (
    <section className="card">
      <h2>{t('drawingPdf')}</h2>
      <fieldset className="segmented">
        {(['es', 'ca'] as const).map((l) => (
          <label key={l}><input type="radio" name="planLang" checked={lang === l} onChange={() => setLang(l)} />{l === 'es' ? 'Español' : 'Català'}</label>
        ))}
      </fieldset>
      {ready?.file ? <FileActions file={ready.file} label={t('download')} />
        : <button className="primary" disabled={busy} onClick={() => void make()}>{t('drawingMakePdf')}</button>}
      {ready && !ready.file && <p className="error" role="alert">{t('drawingPdfError')}</p>}
      <p className="muted hint">{t('drawingMeasure')}</p>
    </section>
  )
}

export function DrawingScreen({ id }: { id: string }) {
  const t = useT()
  const lang = useContext(LangContext)
  const names = KIND_NAMES[lang]
  const [drawing, update] = useRecord(db.drawings, id)
  const [view, setView] = useState<'front' | 'solid' | 'top'>('front')
  const [selected, setChosen] = useState('')
  const [side, setSide] = useState<Side>('back')
  const [said, setSaid] = useState('')
  const [missed, setMissed] = useState('')
  // Предишните положения са само докато екранът е отворен; писането в едно поле е една стъпка.
  const [past, setPast] = useState<{ key: string; was: Pick<Drawing, 'items' | 'wall' | 'sideWall' | 'ceiling'> }[]>([])
  if (!drawing) return <Loading value={drawing} />

  const change = (patch: Partial<Drawing>, key = '') => {
    const { items, wall, sideWall, ceiling } = drawing
    setPast((p) => (key && p.at(-1)?.key === key ? p : [...p, { key, was: { items, wall, sideWall, ceiling } }].slice(-50)))
    update(patch)
  }
  const setItems = (items: Module[], key?: string) => change({ items }, key)
  const undo = () => { update(past.at(-1)!.was); setPast(past.slice(0, -1)); setSaid(''); setMissed('') }
  const rows = numbered(drawing.items)
  const setSelected = (chosen: string) => {
    setChosen(chosen)
    const m = drawing.items.find((i) => i.id === chosen)
    if (m) setSide(sideOf(m))
  }
  const current = drawing.items.find((m) => m.id === selected)
  const { walls, overlaps, tooTall, tooDeep } = check(drawing)
  const [{ used, left }] = walls
  const stuck = stuckInCorner(drawing)
  const sides = usedSides(drawing)
  const aligned = alignUpper(drawing).every((m, i) => m.x === drawing.items[i].x && m.w === drawing.items[i].w)
  const nameOf = (m: Module) => `${rows.indexOf(m) + 1}. ${moduleName(m, lang)}`
  return (
    <>
      <a className="back" href={`#/site/${drawing.siteId}`}>‹ {t('site')}</a>
      <Hero eyebrow={t('drawings')} title={drawing.name || t('drawing')}
        subtitle={rows.length ? `${t('drawingUsed')} ${cm(used)} ${t('cmUnit')}${left !== null && left >= 0 ? ` · ${t('drawingLeft')} ${cm(left)} ${t('cmUnit')}` : ''}` : undefined} />
      <DrawingDictation drawing={drawing} onDraw={({ items, wall, sideWall, ceiling }, text, not) => { change({ items, wall, sideWall, ceiling }); setSide('back'); setSelected(''); setSaid(text); setMissed(not) }} />
      {said && <p className="muted">{t('drawingHeard')}: „{said}“</p>}
      {missed && <p className="note warn" role="alert">{t('drawingMissed')}: {missed}</p>}
      {past.length > 0 && <div className="actions"><button onClick={undo}>↶ {t('undo')}</button></div>}
      {walls.map((w) => w.left !== null && w.left < 0 && (
        <p className="note bad" role="alert" key={w.side}><strong>{sides.length > 1 && `${t(WALL[w.side])}: `}{t('drawingOver')} {cm(-w.left)} {t('cmUnit')}</strong></p>
      ))}
      {tooDeep.map((m) => <p className="note bad" key={m.id}>{t('drawingDeep')}: {nameOf(m)}</p>)}
      {stuck.map((m) => (
        <div className="note warn" key={m.id}>{nameOf(m)}: {t('drawingStuck')}
          {canHaveTop(m.kind) && <div className="actions"><button onClick={() => setItems(makeCorner(drawing, m.id))}>{t('drawingMakeCorner')}</button></div>}
        </div>
      ))}
      {overlaps.map(([a, b]) => <p className="note bad" key={a.id + b.id}>{t('drawingOverlap')}: {nameOf(a)} + {nameOf(b)}</p>)}
      {tooTall.length > 0 && <p className="note warn">{t('drawingHigh')}: {tooTall.map(nameOf).join(', ')}</p>}
      {rows.length === 0 ? <p className="card">{t('drawingEmpty')}</p> : (
        <>
          <fieldset className="segmented views">
            {([['front', 'viewFront'], ['solid', 'viewSolid'], ['top', 'viewTop']] as const).map(([v, label]) => (
              <label key={v}><input type="radio" name="planView" checked={view === v} onChange={() => setView(v)} />{t(label)}</label>
            ))}
          </fieldset>
          {view === 'front' && (
            <fieldset className="segmented views walls">
              {(['left', 'back', 'right'] as const).map((k) => (
                <label key={k}><input type="radio" name="planWall" checked={side === k} onChange={() => { setSide(k); setChosen('') }} />{t(WALL[k])}</label>
              ))}
            </fieldset>
          )}
          {view === 'front' && <Front drawing={drawing} side={side} selected={selected} onSelect={setSelected} onMove={setItems} />}
          {view === 'solid' && <Solid drawing={drawing} />}
          {view === 'top' && <Plan className="top" picture={topView(drawing, selected)} label={t('viewTop')} />}
          {view === 'solid' && <p className="muted hint">{t('drawingTurn')}</p>}
          {current && <Edit key={current.id} drawing={drawing} module={current} onItems={setItems}
            onDelete={() => { setItems(drawing.items.filter((m) => m.id !== current.id)); setSelected('') }} />}
          {!aligned && <button className="wide" onClick={() => setItems(alignUpper(drawing))}>{t('drawingAlign')}</button>}
          <h2>{t('drawingSizes')}</h2>
          <div className="plan-sizes card">
            {rows.map((m, i) => (
              <Fragment key={m.id}>
              {sides.length > 1 && (i === 0 || rows[i - 1].side !== m.side) && <h3>{t('wallOf')}: {t(WALL[sideOf(m)])}</h3>}
              <button aria-pressed={m.id === selected} onClick={() => setSelected(m.id === selected ? '' : m.id)}>
                <b>{i + 1}</b><span>{moduleName(m, lang)}{m.guess && <small className="muted"> ({t('drawingGuess')})</small>}</span>
                <strong>{cm(m.w)} × {cm(m.h)} × {cm(m.d)}</strong>
              </button>
              </Fragment>
            ))}
          </div>
        </>
      )}
      <Field label={t('drawingAdd')}>{(fid) => (
        <select id={fid} value="" onChange={(e) => {
          const m = place(drawing, e.target.value as ModuleKind, newId(), rows.length ? side : 'back')
          setItems([...drawing.items, m])
          setChosen(m.id)
        }}>
          <option value="" disabled>{t('drawingAdd')}</option>
          {GROUPS.map(([g, kinds]) => (
            <optgroup key={g} label={t(g as 'groupKitchen')}>
              {kinds.map((k) => <option key={k} value={k}>{names[k]} ({cm(DEFAULTS[k].w)} {t('cmUnit')})</option>)}
            </optgroup>
          ))}
        </select>
      )}</Field>
      <section className="card">
        <h2>{t('drawingRoom')}</h2>
        <div className="grid">
          <Decimal label={t('drawingWall')} value={drawing.wall === null ? null : drawing.wall * 10} onChange={(v) => change({ wall: mm(v) || null }, 'wall')} />
          <Decimal label={t('drawingSideWall')} value={drawing.sideWall ? drawing.sideWall * 10 : null} onChange={(v) => change({ sideWall: mm(v) || null }, 'sideWall')} />
          <Decimal label={t('drawingCeiling')} value={drawing.ceiling * 10} onChange={(v) => { const h = mm(v, 9990); if (h) change({ ceiling: h }, 'ceiling') }} />
        </div>
        <Text label={t('drawingName')} value={drawing.name} onChange={(name) => update({ name })} />
      </section>
      {rows.length > 0 && <Pdf drawing={drawing} />}
      <button className="link danger" onClick={() => removeItem({
        question: t('confirmDelete'), name: drawing.name || t('drawing'), from: null,
        remove: async () => { await db.drawings.delete(id); location.hash = `#/site/${drawing.siteId}` },
      })}>{t('delete')}: {drawing.name || t('drawing')}</button>
    </>
  )
}

export function Drawings({ siteId }: { siteId: string }) {
  const t = useT()
  const all = useLiveQuery(() => db.drawings.where('siteId').equals(siteId).sortBy('createdAt'), [siteId])
  return (
    <Fold icon="drawing" title={t('drawings')} open={false} state={all?.length ? 'done' : undefined} summary={all?.length || t('drawingsShort')}>
      {all?.map((d, i) => (
        <a className="plan-link" key={d.id} href={`#/drawing/${d.id}`} aria-label={d.name || `${t('drawing')} ${i + 1}`}>
          <strong>{d.name || `${t('drawing')} ${i + 1}`}</strong>
          {d.items.length > 0 && <Plan className="small" picture={solidView(d, ...startAngle(d))} label={t('viewSolid')} />}
        </a>
      ))}
      <button className="primary" onClick={() => buildOnce('.hero', async () => { location.hash = `#/drawing/${await createDrawing(siteId)}` })}>{t('newDrawing')}</button>
    </Fold>
  )
}

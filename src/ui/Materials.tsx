import { More } from './layout'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, newId, restoreMaterial } from '../db'
import { knownMaterials, lineMaterials, materialCost, packsFor, priceFromList } from '../domain/materials'
import { formatMoney, formatQty } from '../domain/number'
import { MATERIAL_UNITS, PACKS, SIZE_UNITS, type Material, type MessageLang, type QuoteLine } from '../domain/types'
import { useT } from '../i18n'
import { MaterialDictation } from './Dictation'
import { build, buildOnce } from './build'
import { removeItem } from './remove'
import { Decimal, Field, Text, useUnit } from './common'

function MaterialCard({ material: m, line, lang, onChange, onDelete }: {
  material: Material; line: QuoteLine; lang: MessageLang; onChange: (p: Partial<Material>) => void; onDelete: (from: Element) => void
}) {
  const t = useT()
  const unit = useUnit()
  const cost = materialCost(m)
  const isPack = PACKS.includes(m.unit)
  const packs = isPack && line.unit === 'm2' && m.sizeUnit === 'm2' && line.qty && m.size ? packsFor(line.qty, m.size) : null
  return (
    <div className="material">
      {m.nameBg && <p className="line-name">{m.nameBg}</p>}
      {lang === 'ca'
        ? <Text label={t('materialCa')} value={m.nameCa ?? ''} onChange={(nameCa) => onChange({ nameCa })} />
        : <Text label={t('materialEs')} value={m.nameEs} onChange={(nameEs) => onChange({ nameEs })} />}
      <div className="grid four">
        <Decimal label={t('materialQty')} value={m.qty} onChange={(qty) => onChange({ qty })} />
        <Field label={t('materialUnit')}>
          {(id) => (
            <select id={id} value={m.unit} onChange={(e) => onChange({ unit: e.target.value as Material['unit'] })}>
              {MATERIAL_UNITS.map((u) => <option key={u} value={u}>{t(`mu_${u}`)}</option>)}
            </select>
          )}
        </Field>
        {isPack && <Decimal label={t('packSize')} value={m.size} onChange={(size) => onChange({ size })} />}
        {isPack && (
          <Field label={t('packUnit')}>
            {(id) => (
              <select id={id} value={m.sizeUnit} onChange={(e) => onChange({ sizeUnit: e.target.value as Material['sizeUnit'] })}>
                {SIZE_UNITS.map((u) => <option key={u} value={u}>{t(`mu_${u}`)}</option>)}
              </select>
            )}
          </Field>
        )}
        <Decimal label={`${t('materialPrice')} ${t(`mu_${m.unit}`)}, €`} value={m.price} onChange={(price) => onChange({ price })} />
      </div>
      {packs !== null && packs !== m.qty && (
        <p><button onClick={() => onChange({ qty: packs })}>{t('packsNeeded')} {formatQty(line.qty!)} {unit('m2')}: {formatQty(packs)}</button></p>
      )}
      <div className="title-row">
        <button className="link danger" onClick={(e) => onDelete(e.currentTarget)}>{t('delete')}</button>
        <strong>{cost === null ? '—' : formatMoney(cost)}</strong>
      </div>
    </div>
  )
}

/** Вижда се само при подробна оферта. Сумата на реда идва от цената му; списъкът я обяснява. */
export function Materials({ line, lang, onChange }: {
  line: QuoteLine; lang: MessageLang; onChange: (p: Partial<QuoteLine>) => void
}) {
  const t = useT()
  const unit = useUnit()
  const known = useLiveQuery(async () => knownMaterials(await db.quotes.toArray())) ?? []
  const materials = line.materials ?? []
  const set = (next: Material[]) => onChange({ materials: next })
  const add = (value: string) => {
    const found = known[Number(value)]
    void buildOnce('.material', () => set([...materials, {
      ...(value !== 'other' && found ? found : { nameBg: '', nameEs: '', nameCa: '', unit: 'ud', price: null, size: null, sizeUnit: 'm2' }),
      id: newId(), qty: null,
    }]))
  }
  const { listed, rest } = lineMaterials(line)
  const price = priceFromList(line)
  return (
    <More title={`${t('materialsUsed')}${materials.length ? ` (${materials.length})` : ''}`}>
      <div className="materials">
      <MaterialDictation onAdd={(added) => build('.material', () => set([...materials, ...added]))} />
      {materials.map((m, i) => (
        <MaterialCard key={m.id} material={m} line={line} lang={lang}
          onChange={(p) => set(materials.map((x) => (x.id === m.id ? { ...x, ...p } : x)))}
          onDelete={(from) => removeItem({
            question: t('confirmDelete'), name: m.nameBg || m.nameEs || t('otherMaterial'), from,
            remove: () => set(materials.filter((x) => x.id !== m.id)), restore: () => restoreMaterial(line.id, m, i),
          })} />
      ))}
      <Field label={t('addMaterial')}>
        {(id) => (
          <select id={id} value="" onChange={(e) => add(e.target.value)}>
            <option value="" disabled>{t('choose')}</option>
            {known.map((m, i) => <option key={i} value={i}>{m.nameBg || m.nameEs}</option>)}
            <option value="other">{t('otherMaterial')}</option>
          </select>
        )}
      </Field>
      {materials.length > 0 && line.qty !== null && line.material !== null && (
        <>
          <dl className="totals">
            <dt>{t('materialsByPrice')}</dt><dd>{formatMoney(listed + rest)}</dd>
            <dt>{t('materialsListed')}</dt><dd>{formatMoney(listed)}</dd>
            {rest > 0 && <><dt>{t('materialsRest')}</dt><dd>{formatMoney(rest)}</dd></>}
          </dl>
          {rest > 0 && <p className="muted">{t('materialsRestHint')}</p>}
          {rest < 0 && <p className="note warn" role="alert">{t('materialsOver')} {formatMoney(-rest)}.</p>}
          {listed > 0 && price !== null && price !== line.material && (
            <>
              <button onClick={() => onChange({ material: price })}>{t('priceFromList')} {formatMoney(price)} / {unit(line.unit)}</button>
              <p className="muted hint">{t('priceFromListHint')}</p>
            </>
          )}
        </>
      )}
      </div>
    </More>
  )
}

import type { CsvRow } from './csv'

/** ИЗМИСЛЕНИ цени само за пример. Истинската листа се импортира от файл на телефона. */
export const samplePrices: CsvRow[] = [
  { code: 'DEM-01', category: 'Къртене', nameBg: 'Къртене на плочки', nameEs: 'Demolición de alicatado', unit: 'm2', material: 100, labor: 1400 },
  { code: 'DEM-02', category: 'Къртене', nameBg: 'Къртене на подова настилка', nameEs: 'Demolición de pavimento', unit: 'm2', material: 100, labor: 1500 },
  { code: 'DEM-03', category: 'Къртене', nameBg: 'Извозване на отпадъци', nameEs: 'Retirada de escombros a vertedero', unit: 'pa', material: 10000, labor: 20000 },
  { code: 'ALB-01', category: 'Зидария', nameBg: 'Преграда от гипсокартон', nameEs: 'Tabique de placa de yeso laminado', unit: 'm2', material: 1800, labor: 2200 },
  { code: 'ALB-02', category: 'Зидария', nameBg: 'Окачен таван от гипсокартон', nameEs: 'Falso techo de placa de yeso laminado', unit: 'm2', material: 1500, labor: 2000 },
  { code: 'REV-01', category: 'Настилки', nameBg: 'Лепене на стенни плочки', nameEs: 'Colocación de alicatado', unit: 'm2', material: 2000, labor: 3000 },
  { code: 'REV-02', category: 'Настилки', nameBg: 'Лепене на подови плочки', nameEs: 'Colocación de pavimento porcelánico', unit: 'm2', material: 2200, labor: 2800 },
  { code: 'REV-03', category: 'Настилки', nameBg: 'Ламиниран паркет', nameEs: 'Suministro y colocación de parqué laminado', unit: 'm2', material: 1600, labor: 1000 },
  { code: 'REV-04', category: 'Настилки', nameBg: 'Первази', nameEs: 'Colocación de rodapié', unit: 'ml', material: 400, labor: 500 },
  { code: 'PIN-01', category: 'Боядисване', nameBg: 'Боядисване с латекс', nameEs: 'Pintura plástica en paredes y techos', unit: 'm2', material: 200, labor: 700 },
  { code: 'PIN-02', category: 'Боядисване', nameBg: 'Шпакловка на стени', nameEs: 'Alisado de paredes', unit: 'm2', material: 300, labor: 1100 },
  { code: 'FON-01', category: 'ВиК', nameBg: 'ВиК точка', nameEs: 'Punto de agua y desagüe', unit: 'ud', material: 4000, labor: 8000 },
  { code: 'FON-02', category: 'ВиК', nameBg: 'Монтаж на тоалетна', nameEs: 'Suministro e instalación de inodoro', unit: 'ud', material: 15000, labor: 9000 },
  { code: 'ELE-01', category: 'Електро', nameBg: 'Контакт или ключ', nameEs: 'Punto de luz o enchufe', unit: 'ud', material: 1500, labor: 3000 },
  { code: 'GEN-01', category: 'Общи', nameBg: 'Работа на час', nameEs: 'Mano de obra por horas', unit: 'h', material: 0, labor: 3000 },
]

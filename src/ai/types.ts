import type { DictatedItem } from '../domain/dictation'
import type { DictatedMaterial } from '../domain/materialDictation'
import type { DictatedDrawing, Module } from '../domain/drawing'
import type { MaterialTemplate } from '../domain/materials'
import type { DictatedPrice } from '../domain/priceDictation'
import type { DictatedRoom } from '../domain/roomDictation'
import type { MessageLang, PriceItem, Room } from '../domain/types'

export interface ProtocolDraft {
  wants: string[]
  agreed: string[]
  questions: string[]
}

/** Всичко, което приложението иска от доставчик. По-късно може да мине през сървър. */
export interface AiProvider {
  checkKey(): Promise<void>
  transcribe(audio: Blob, kind?: 'visit' | 'dictation' | 'drawing'): Promise<string>
  /** Дейности от диктовка. Към доставчика не се пращат цени и неизречени имена на помещения. */
  readDictation(transcript: string, prices: PriceItem[], rooms: Room[]): Promise<DictatedItem[]>
  /** Помещения на обекта от диктовка. */
  readRooms(transcript: string): Promise<DictatedRoom[]>
  /** Мебели по стените на едно помещение. known са вече начертаните, а n в отговора е мястото им в него. */
  readDrawing(transcript: string, known: Module[], wall: number | null, sideWall: number | null): Promise<DictatedDrawing>
  /** Материали за една дейност. Запомнените цени не се пращат. */
  readMaterials(transcript: string, known: MaterialTemplate[]): Promise<DictatedMaterial[]>
  /** Дейности за ценоразписа. Записаните цени не се пращат. */
  readPrices(transcript: string, prices: PriceItem[]): Promise<DictatedPrice[]>
  makeProtocol(transcript: string, rooms: Room[]): Promise<ProtocolDraft>
  /** Превод на текстове за оферта от испански на каталонски, в същия ред. */
  toCatalan(texts: string[]): Promise<string[]>
  /** Примерна картинка „след ремонта“. Праща се само снимката и описанието. */
  editPhoto(photo: Blob, wish: string, size: { width: number; height: number }): Promise<Blob>
  writeMessage(questions: string[], lang: MessageLang): Promise<string>
}

export type AiErrorCode = 'noKey' | 'key' | 'quota' | 'network' | 'service' | 'refused' | 'empty' | 'verify'

export class AiError extends Error {
  constructor(readonly code: AiErrorCode, detail = '') {
    super(`${code} ${detail}`.trim())
  }
}

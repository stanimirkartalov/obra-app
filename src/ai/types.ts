import type { DictatedItem } from '../domain/dictation'
import type { MessageLang, PriceItem, Room } from '../domain/types'

export interface ProtocolDraft {
  wants: string[]
  agreed: string[]
  questions: string[]
}

/** Всичко, което приложението иска от доставчик. По-късно може да мине през сървър. */
export interface AiProvider {
  checkKey(): Promise<void>
  transcribe(audio: Blob, kind?: 'visit' | 'dictation'): Promise<string>
  /** Дейности от диктовка. Към доставчика не се пращат цени и имена на помещения. */
  readDictation(transcript: string, prices: PriceItem[], rooms: Room[]): Promise<DictatedItem[]>
  makeProtocol(transcript: string, rooms: Room[]): Promise<ProtocolDraft>
  /** Превод на текстове за оферта от испански на каталонски, в същия ред. */
  toCatalan(texts: string[]): Promise<string[]>
  writeMessage(questions: string[], lang: MessageLang): Promise<string>
}

export type AiErrorCode = 'noKey' | 'key' | 'quota' | 'network' | 'service' | 'refused' | 'empty'

export class AiError extends Error {
  constructor(readonly code: AiErrorCode, detail = '') {
    super(`${code} ${detail}`.trim())
  }
}

import { useSyncExternalStore } from 'react'

/** Малко състояние извън екраните, за да не спира записът при преминаване между тях. */
export function createStore<T>(value: T) {
  const listeners = new Set<() => void>()
  return {
    get: () => value,
    set(next: T) { value = next; listeners.forEach((l) => l()) },
    subscribe(l: () => void) { listeners.add(l); return () => { listeners.delete(l) } },
  }
}
export const useStore = <T,>(store: ReturnType<typeof createStore<T>>) =>
  useSyncExternalStore(store.subscribe, store.get)

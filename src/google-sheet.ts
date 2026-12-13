import type { InventoryRow } from './inventory'

type Snapshot = { rows: InventoryRow[]; version: string; savedId?: string }
type Change = {
  action: 'add' | 'edit' | 'delete'
  version: string
  id?: string
  values?: string[]
}
interface ScriptRunner {
  withSuccessHandler(handler: (result: Snapshot) => void): ScriptRunner
  withFailureHandler(handler: (error: Error) => void): ScriptRunner
  loadSheetInventory(): void
  updateSheetInventory(change: Change): void
}
const script = (window as Window & { google?: { script?: { run?: ScriptRunner } } }).google?.script?.run

export const usesGoogleSheet = Boolean(document.querySelector('meta[name="inventory-source"][content="google-sheet"]'))

export function requestSheet(change?: Change): Promise<Snapshot> {
  return new Promise((resolve, reject) => {
    if (!script) {
      reject(new Error('Google Sheets tidak tersedia.'))
      return
    }
    const request = script.withSuccessHandler(resolve).withFailureHandler(reject)
    if (change) request.updateSheetInventory(change)
    else request.loadSheetInventory()
  })
}

import type { InventoryRow } from './inventory'

type Change = {
  action: 'add' | 'edit' | 'delete'
  version?: string
  id?: string
  values?: string[]
}
type Snapshot = { rows: InventoryRow[] }
type SaveResult = { item?: InventoryRow; deletedId?: string; refreshNeeded?: boolean; timings: Record<string, number> }
interface ScriptRunner {
  withSuccessHandler(handler: (result: unknown) => void): ScriptRunner
  withFailureHandler(handler: (error: Error) => void): ScriptRunner
  loadSheetInventory(): void
  updateSheetInventory(change: Change): void
}
const script = (window as Window & { google?: { script?: { run?: ScriptRunner } } }).google?.script?.run

export const usesGoogleSheet = Boolean(document.querySelector('meta[name="inventory-source"][content="google-sheet"]'))

export function requestSheet(): Promise<Snapshot>
export function requestSheet(change: Change): Promise<SaveResult>
export function requestSheet(change?: Change): Promise<Snapshot | SaveResult> {
  return new Promise((resolve, reject) => {
    if (!script) {
      reject(new Error('Google Sheets tidak tersedia.'))
      return
    }
    const request = script.withSuccessHandler(result => resolve(result as Snapshot | SaveResult)).withFailureHandler(reject)
    if (change) request.updateSheetInventory(change)
    else request.loadSheetInventory()
  })
}

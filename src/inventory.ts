import Papa from 'papaparse'

export const columns = ['No Tas', 'No Barang', 'Jenis Barang', 'Ket', 'No Laci', 'Harga'] as const

export interface InventoryRow {
  id: string
  values: string[]
  searchableName: string
}

export function parseInventory(csv: string): InventoryRow[] {
  const parsed = Papa.parse<string[]>(csv, { delimiter: ',', skipEmptyLines: 'greedy' })
  if (parsed.errors.length) {
    throw new Error(parsed.errors[0].message)
  }

  const records = parsed.data.filter(record => record.some(value => value.trim() !== ''))
  const [header, ...rows] = records
  if (header?.length !== columns.length || !columns.every((column, index) => header[index].trim() === column)) {
    throw new Error('Header CSV tidak sesuai.')
  }

  const nameIndex = columns.indexOf('Ket')
  const occurrences = new Map<string, number>()
  return rows.map(values => {
    if (values.length !== columns.length) {
      throw new Error('Jumlah kolom pada baris CSV tidak sesuai.')
    }
    const key = JSON.stringify(values)
    const occurrence = (occurrences.get(key) ?? 0) + 1
    occurrences.set(key, occurrence)
    return { id: `csv:${occurrence}:${key}`, values, searchableName: values[nameIndex].toLowerCase() }
  })
}

export function findInventory(rows: InventoryRow[], input: string): InventoryRow[] {
  const query = input.trim().toLowerCase()
  return query ? rows.filter(row => row.searchableName.includes(query)) : rows
}

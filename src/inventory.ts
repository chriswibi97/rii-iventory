import Papa from 'papaparse'

export const columns = ['No Tas', 'No Barang', 'Jenis Barang', 'Ket', 'No Laci', 'Harga'] as const

export interface InventoryRow {
  id: string
  version?: string
  values: string[]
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
    return { id: `csv:${occurrence}:${key}`, values }
  })
}

export function findInventory(rows: InventoryRow[], input: string): InventoryRow[] {
  const query = input.trim().toLowerCase()
  if (!query) return rows

  const bagNumberPattern = /^tas\s*(\d+)$/
  const requestedBagNumber = query.match(bagNumberPattern)?.[1]
  if (query === 'tas' || requestedBagNumber !== undefined) {
    const bagIndex = columns.indexOf('No Tas')
    return rows.filter(({ values }) => {
      const bagNumber = values[bagIndex].trim().toLowerCase().match(bagNumberPattern)?.[1]
      return bagNumber !== undefined && (requestedBagNumber === undefined || bagNumber === requestedBagNumber)
    })
  }

  const nameIndex = columns.indexOf('Ket')
  const partNumberIndex = columns.indexOf('No Barang')
  const drawerIndex = columns.indexOf('No Laci')
  return rows.filter(({ values }) =>
    values[nameIndex].toLowerCase().includes(query) ||
    values[partNumberIndex].toLowerCase().includes(query) ||
    values[drawerIndex].toLowerCase().includes(query),
  )
}

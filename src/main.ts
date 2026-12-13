import { columns, findInventory, parseInventory, type InventoryRow } from './inventory'
import './style.css'

const search = document.querySelector<HTMLInputElement>('#search')!
const clear = document.querySelector<HTMLButtonElement>('#clear')!
const status = document.querySelector<HTMLParagraphElement>('#status')!
const results = document.querySelector<HTMLDivElement>('#results')!
const heading = document.querySelector<HTMLTableRowElement>('#columns')!
const tbody = document.querySelector<HTMLTableSectionElement>('#rows')!
const number = new Intl.NumberFormat('id-ID')
let inventory: InventoryRow[] | undefined

for (const column of columns) {
  const cell = document.createElement('th')
  cell.scope = 'col'
  cell.textContent = column
  heading.append(cell)
}

function renderResults() {
  clear.disabled = search.value === ''
  if (!inventory) return

  const matches = findInventory(inventory, search.value)
  const fragment = document.createDocumentFragment()

  for (const { values } of matches) {
    const row = document.createElement('tr')
    for (const value of values) {
      row.insertCell().textContent = value
    }
    fragment.append(row)
  }

  tbody.replaceChildren(fragment)
  results.hidden = matches.length === 0
  status.textContent = matches.length
    ? `${number.format(matches.length)} dari ${number.format(inventory.length)} barang`
    : '0 barang ditemukan.'
}

search.addEventListener('input', renderResults)
clear.addEventListener('click', () => {
  search.value = ''
  search.focus()
  renderResults()
})

async function loadInventory() {
  try {
    const response = await fetch(`${import.meta.env.BASE_URL}inventory.csv`)
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    inventory = parseInventory(await response.text())
    renderResults()
  } catch (error) {
    console.error('Gagal memuat CSV inventaris.', error)
    status.textContent = 'Inventaris gagal dimuat. Muat ulang halaman untuk mencoba lagi.'
  }
}

void loadInventory()

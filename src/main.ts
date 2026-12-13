import { columns, findInventory, parseInventory, type InventoryRow } from './inventory'
import { requestSheet, usesGoogleSheet } from './google-sheet'
import './style.css'

const search = document.querySelector<HTMLInputElement>('#search')!
const clear = document.querySelector<HTMLButtonElement>('#clear')!
const status = document.querySelector<HTMLParagraphElement>('#status')!
const results = document.querySelector<HTMLDivElement>('#results')!
const heading = document.querySelector<HTMLTableRowElement>('#columns')!
const tbody = document.querySelector<HTMLTableSectionElement>('#rows')!
const list = document.querySelector<HTMLElement>('#list')!
const detail = document.querySelector<HTMLElement>('#detail')!
const title = document.querySelector<HTMLHeadingElement>('#detail-title')!
const form = document.querySelector<HTMLFormElement>('#item-form')!
const fields = document.querySelector<HTMLDivElement>('#fields')!
const notice = document.querySelector<HTMLParagraphElement>('#save-status')!
const toast = document.querySelector<HTMLParagraphElement>('#save-toast')!
let toastTimer: number | undefined
const deleteButton = document.querySelector<HTMLButtonElement>('#delete-item')!
const deleteDialog = document.querySelector<HTMLDialogElement>('#delete-dialog')!
const deleted = 'deleted'
const add = document.querySelector<HTMLAnchorElement>('#add')!
const number = new Intl.NumberFormat('id-ID')
const nameIndex = columns.indexOf('Ket')
const storagePrefix = 'rii-inventory:item:'
let inventory: InventoryRow[] | undefined
let activeId: string | undefined
let sheetVersion = ''
let saving = false
const saveButton = form.querySelector<HTMLButtonElement>('button[type="submit"]')!

function setSaving(value: boolean) {
  saving = value
  saveButton.disabled = value
  deleteButton.disabled = value
}

const inputs = columns.map((column, index) => {
  const cell = document.createElement('th')
  cell.scope = 'col'
  cell.textContent = column
  heading.append(cell)

  const label = document.createElement('label')
  const input = index === nameIndex ? document.createElement('textarea') : document.createElement('input')
  input.id = `field-${index}`
  label.htmlFor = input.id
  label.textContent = column
  const field = document.createElement('div')
  field.append(label, input)
  fields.append(field)
  return input
})

function itemUrl(id: string) {
  return `#item/${encodeURIComponent(id)}`
}

function savedValues(id: string): string[] | undefined {
  const stored = localStorage.getItem(storagePrefix + id)
  if (stored === null || stored === deleted) return
  const values: unknown = JSON.parse(stored)
  if (Array.isArray(values) && values.length === columns.length && values.every(value => typeof value === 'string')) {
    return values
  }
}

function renderResults() {
  clear.disabled = search.value === ''
  if (!inventory) return

  const matches = findInventory(inventory, search.value)
  const fragment = document.createDocumentFragment()

  for (const { id, values } of matches) {
    const row = document.createElement('tr')
    const href = itemUrl(id)
    row.addEventListener('click', event => {
      if (event.target instanceof Element && !event.target.closest('a') && !window.getSelection()?.toString()) {
        location.hash = href
      }
    })
    values.forEach((value, index) => {
      const cell = row.insertCell()
      if (index === nameIndex) {
        const link = document.createElement('a')
        link.href = href
        link.textContent = value || values[1] || 'Lihat barang'
        cell.append(link)
      } else {
        cell.textContent = value
      }
    })
    fragment.append(row)
  }

  tbody.replaceChildren(fragment)
  results.hidden = matches.length === 0
  status.textContent = matches.length
    ? `${number.format(matches.length)} dari ${number.format(inventory.length)} barang`
    : '0 barang ditemukan.'
}

function showPage(announce = false) {
  if (!inventory) return
  const hash = location.hash
  const isNew = hash === '#new'
  const item = inventory.find(row => itemUrl(row.id) === hash)
  const isDetail = isNew || hash.startsWith('#item/')
  list.hidden = isDetail
  detail.hidden = !isDetail
  activeId = item?.id
  notice.classList.remove('celebrate')
  notice.textContent = ''
  if (!isDetail) {
    renderResults()
    if (announce) search.focus()
    return
  }

  title.textContent = isNew ? 'Tambah barang' : item ? 'Detail barang' : 'Barang tidak ditemukan'
  form.hidden = !isNew && !item
  deleteButton.hidden = !item
  if (!form.hidden) {
    inputs.forEach((input, index) => { input.value = item?.values[index] ?? '' })
    inputs[nameIndex].required = isNew
    inputs[nameIndex].setCustomValidity('')
  }
  if (announce) title.focus()
}

search.addEventListener('input', renderResults)
clear.addEventListener('click', () => {
  search.value = ''
  search.focus()
  renderResults()
})
inputs[nameIndex].addEventListener('input', () => inputs[nameIndex].setCustomValidity(''))
window.addEventListener('hashchange', () => showPage(true))

form.addEventListener('submit', async event => {
  event.preventDefault()
  if (saving) return
  if (!inventory) return
  const existing = inventory.find(row => row.id === activeId)
  if (!existing && location.hash !== '#new') return
  const values = inputs.map(input => input.value)
  if ((!existing || existing.values[nameIndex].trim()) && !values[nameIndex].trim()) {
    inputs[nameIndex].setCustomValidity('Isi nama atau keterangan barang.')
    inputs[nameIndex].reportValidity()
    return
  }

  let savedId: string
  setSaving(true)
  try {
    if (usesGoogleSheet) {
      const saved = await requestSheet({ action: existing ? 'edit' : 'add', version: sheetVersion, id: existing?.id, values })
      inventory = saved.rows
      sheetVersion = saved.version
      savedId = saved.savedId!
    } else {
      const row = existing ?? { id: 'new:' + crypto.randomUUID(), values }
      localStorage.setItem(storagePrefix + row.id, JSON.stringify(values))
      row.values = values
      if (!existing) inventory.push(row)
      savedId = row.id
    }
  } catch (error) {
    console.error('Gagal menyimpan barang.', error)
    notice.textContent = usesGoogleSheet && error instanceof Error
      ? error.message
      : 'Barang gagal disimpan. Coba lagi.'
    return
  } finally {
    setSaving(false)
  }

  if (existing) {
    toast.classList.add('celebrate')
    returnHome('Perubahan barang berhasil disimpan.')
    return
  }
  history.replaceState(null, '', itemUrl(savedId))
  showPage()
  title.focus()
  notice.classList.add('celebrate')
  notice.textContent = 'Barang disimpan.'
})

function returnHome(message: string) {
  history.replaceState(null, '', location.pathname + location.search)
  search.value = ''
  showPage(true)
  window.scrollTo(0, 0)
  toast.textContent = message
  window.clearTimeout(toastTimer)
  toastTimer = window.setTimeout(() => {
    toast.classList.remove('celebrate')
    toast.textContent = ''
  }, 4500)
}

deleteButton.addEventListener('click', () => {
  deleteDialog.returnValue = ''
  deleteDialog.showModal()
})

deleteDialog.addEventListener('close', async () => {
  if (deleteDialog.returnValue !== 'delete' || !inventory || !activeId || saving) return
  const id = activeId
  setSaving(true)
  try {
    if (usesGoogleSheet) {
      const saved = await requestSheet({ action: 'delete', version: sheetVersion, id })
      inventory = saved.rows
      sheetVersion = saved.version
    } else {
      localStorage.setItem(storagePrefix + id, deleted)
      inventory = inventory.filter(row => row.id !== id)
    }
  } catch (error) {
    console.error('Gagal menghapus barang.', error)
    notice.textContent = usesGoogleSheet && error instanceof Error
      ? error.message
      : 'Barang gagal dihapus. Coba lagi.'
    return
  } finally {
    setSaving(false)
  }

  toast.classList.remove('celebrate')
  returnHome('Barang berhasil dihapus.')
})

async function loadInventory() {
  try {
    if (usesGoogleSheet) {
      const snapshot = await requestSheet()
      inventory = snapshot.rows
      sheetVersion = snapshot.version
      add.hidden = false
      showPage()
      return
    }
    const response = await fetch(`${import.meta.env.BASE_URL}inventory.csv`)
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    let rows = parseInventory(await response.text())
    try {
      rows = rows.filter(row => localStorage.getItem(storagePrefix + row.id) !== deleted)
      for (const row of rows) {
        const values = savedValues(row.id)
        if (values) row.values = values
      }
      for (const key of Object.keys(localStorage)) {
        if (!key.startsWith(storagePrefix + 'new:')) continue
        const id = key.slice(storagePrefix.length)
        const values = savedValues(id)
        if (values) rows.push({ id, values })
      }
    } catch (error) {
      console.error('Gagal membaca perubahan lokal.', error)
      document.querySelector<HTMLElement>('#storage-warning')!.hidden = false
    }
    inventory = rows
    add.hidden = false
    showPage()
  } catch (error) {
    console.error('Gagal memuat inventaris.', error)
    status.textContent = usesGoogleSheet
      ? 'Inventaris gagal dimuat dari Google Sheets. Periksa izin akun Google Anda dan muat ulang.'
      : 'Inventaris gagal dimuat. Muat ulang halaman untuk mencoba lagi.'
  }
}

void loadInventory()

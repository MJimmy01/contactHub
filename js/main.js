const STORAGE_KEY = 'contacthub_v2'

const TAB_META = {
  all:       { title: 'All Contacts',  subtitle: 'Manage your personal and professional connections' },
  favorites: { title: 'Favorites',     subtitle: 'Quick access to starred contacts' },
  emergency: { title: 'Emergency',     subtitle: 'Important contacts for urgent calls' },
}

const AVATAR_COLORS = [
  ['#2563eb','#3b82f6'],
  ['#7c3aed','#a78bfa'],
  ['#16a34a','#4ade80'],
  ['#d97706','#fbbf24'],
  ['#dc2626','#f87171'],
  ['#0ea5e9','#38bdf8'],
  ['#ec4899','#f472b6'],
  ['#14b8a6','#2dd4bf'],
]

const GROUP_COLORS = {
  Family:  { bg: '#f0fdf4', color: '#16a34a', border: '#bbf7d0' },
  Friends: { bg: '#eff6ff', color: '#2563eb', border: '#bfdbfe' },
  Work:    { bg: '#faf5ff', color: '#7c3aed', border: '#ddd6fe' },
  School:  { bg: '#fff7ed', color: '#c2410c', border: '#fed7aa' },
  Other:   { bg: '#f1f5f9', color: '#475569', border: '#cbd5e1' },
}

let contacts = []
let activeTab = 'all'
let searchTerm = ''
let editingId = null

const $  = (id) => document.getElementById(id)
const bsModal = () => bootstrap.Modal.getOrCreateInstance($('contactModal'))

function load() {
  try { contacts = JSON.parse(localStorage.getItem(STORAGE_KEY)) || [] }
  catch { contacts = [] }
}
function save() { localStorage.setItem(STORAGE_KEY, JSON.stringify(contacts)) }

function colorFor(name) {
  return AVATAR_COLORS[name.charCodeAt(0) % AVATAR_COLORS.length]
}
function initials(name) {
  const p = name.trim().split(/\s+/)
  return ((p[0]?.[0] ?? '') + (p[1]?.[0] ?? '')).toUpperCase() || '?'
}
function esc(str) {
  const d = document.createElement('div'); d.textContent = str; return d.innerHTML
}
function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 6)
}
function toast(icon, title) {
  Swal.fire({ toast: true, position: 'top-end', icon, title,
    showConfirmButton: false, timer: 2200, timerProgressBar: true })
}

function isValidName(v)  { return /^[A-Za-z\u0600-\u06FF\s]{2,50}$/.test(v.trim()) }
function isValidPhone(v) { return /^01\d{9}$/.test(v.replace(/[\s\-]/g,'')) }
function isValidEmail(v) {
  const trimmed = v.trim();
  if (!trimmed) return true;
  return trimmed.includes('@') && trimmed.includes('.') && trimmed.length >= 11;
}

function showErr(inputId, errId, show) {
  $(inputId).classList.toggle('error', show)
  $(errId).classList.toggle('show', show)
}
function clearErrors() {
  [['nameInput','nameError'],['phoneInput','phoneError'],['emailInput','emailError']]
    .forEach(([i,e]) => showErr(i, e, false))
}

function updateStats() {
  const total = contacts.length
  $('statTotal').textContent     = total
  $('statFav').textContent       = contacts.filter(c => c.favorite).length
  $('statEmergency').textContent = contacts.filter(c => c.emergency).length
  $('tabSubtitle').textContent   = `Manage and organize your ${total} contact${total === 1 ? '' : 's'}`
}

function visible() {
  let list = contacts
  if (activeTab === 'favorites') list = list.filter(c => c.favorite)
  if (activeTab === 'emergency') list = list.filter(c => c.emergency)
  if (searchTerm) {
    const q = searchTerm.toLowerCase()
    list = list.filter(c =>
      c.name.toLowerCase().includes(q) ||
      c.phone.includes(q) ||
      (c.email || '').toLowerCase().includes(q)
    )
  }
  return list
}

function renderList() {
  const list = visible()
  const el   = $('contactsList')
  const emp  = $('emptyState')

  if (!list.length) { el.innerHTML = ''; emp.classList.remove('d-none'); return }
  emp.classList.add('d-none')

  el.innerHTML = list.map(c => {
    const [c1, c2] = colorFor(c.name)
    const gStyle   = GROUP_COLORS[c.group] || {}
    const gBadge   = c.group
      ? `<span class="ci-group-badge" style="background:${gStyle.bg};color:${gStyle.color};border-color:${gStyle.border}">${esc(c.group)}</span>`
      : ''
    const cls = [c.favorite ? 'is-fav':'', c.emergency ? 'is-emergency':''].filter(Boolean).join(' ')

    return `
    <div class="contact-item ${cls}" data-id="${c.id}">
      <div class="ci-avatar" style="background:linear-gradient(135deg,${c1},${c2})">${initials(c.name)}</div>
      <div class="ci-info">
        <div class="ci-name">
          ${esc(c.name)}
          ${c.favorite  ? '<i class="fa-solid fa-star badge-star"   title="Favorite"></i>'              : ''}
          ${c.emergency ? '<i class="fa-solid fa-heart-pulse badge-emerg" title="Emergency"></i>' : ''}
        </div>
        <div class="ci-phone"><i class="fa-solid fa-phone"></i> ${esc(c.phone)}</div>
        ${c.email ? `<div class="ci-email"><i class="fa-regular fa-envelope"></i> ${esc(c.email)}</div>` : ''}
        ${gBadge}
      </div>
      <div class="ci-actions">
        <button class="ci-btn ci-btn-call" data-act="call" data-id="${c.id}" title="Call">
          <i class="fa-solid fa-phone-flip"></i>
        </button>
        <button class="ci-btn ci-btn-edit" data-act="edit" data-id="${c.id}" title="Edit">
          <i class="fa-solid fa-pen"></i>
        </button>
        <button class="ci-btn ci-btn-del"  data-act="del"  data-id="${c.id}" title="Delete">
          <i class="fa-solid fa-trash"></i>
        </button>
      </div>
    </div>`
  }).join('')
}

function renderSidebar() {
  renderSidebarSection('sidebarFavList',       contacts.filter(c => c.favorite), 'No favorites yet')
  renderSidebarSection('sidebarEmergencyList', contacts.filter(c => c.emergency), 'No emergency contacts')
}
function renderSidebarSection(elId, list, emptyText) {
  const el = $(elId)
  if (!list.length) {
    el.innerHTML = `<div class="sidebar-empty">${emptyText}</div>`; return
  }
  el.innerHTML = list.map(c => {
    const [c1, c2] = colorFor(c.name)
    return `<div class="sidebar-item">
      <div class="sidebar-mini-avatar" style="background:linear-gradient(135deg,${c1},${c2})">${initials(c.name)}</div>
      <span class="sidebar-item-name">${esc(c.name)}</span>
    </div>`
  }).join('')
}

function render() { renderList(); renderSidebar(); updateStats() }

function setTab(tab) {
  activeTab = tab
  document.querySelectorAll('.ch-tab').forEach(t => t.classList.toggle('active', t.dataset.tab === tab))
  $('tabTitle').textContent    = TAB_META[tab].title
  $('tabSubtitle').textContent = TAB_META[tab].subtitle
  renderList()
}

function openAdd() {
  editingId = null
  $('contactForm').reset()
  $('contactId').value = ''
  clearErrors()
  $('modalTitle').textContent = 'Add New Contact'
  $('saveContactBtn').innerHTML = '<i class="fa-solid fa-check"></i> Save Contact'
  bsModal().show()
}

function openEdit(id) {
  const c = contacts.find(x => x.id === id)
  if (!c) return
  editingId = id
  $('contactId').value   = c.id
  $('nameInput').value   = c.name
  $('phoneInput').value  = c.phone
  $('emailInput').value  = c.email || ''
  $('addressInput').value= c.address || ''
  $('groupInput').value  = c.group || ''
  $('notesInput').value  = c.notes || ''
  $('favInput').checked       = c.favorite
  $('emergencyInput').checked = c.emergency
  clearErrors()
  $('modalTitle').textContent = 'Edit Contact'
  $('saveContactBtn').innerHTML = '<i class="fa-solid fa-check"></i> Update Contact'
  bsModal().show()
}

function saveContact() {
  const name     = $('nameInput').value.trim()
  const phone    = $('phoneInput').value.trim()
  const email    = $('emailInput').value.trim()
  const address  = $('addressInput').value.trim()
  const group    = $('groupInput').value
  const notes    = $('notesInput').value.trim()
  const favorite  = $('favInput').checked
  const emergency = $('emergencyInput').checked

  clearErrors()
  let ok = true
  if (!isValidName(name))  { showErr('nameInput',  'nameError',  true); ok = false }
  if (!isValidPhone(phone)){ showErr('phoneInput', 'phoneError', true); ok = false }
  if (!isValidEmail(email)){ showErr('emailInput', 'emailError', true); ok = false }
  if (!ok) return

  if (editingId) {
    const c = contacts.find(x => x.id === editingId)
    if (c) Object.assign(c, { name, phone, email, address, group, notes, favorite, emergency })
    toast('success', 'Contact updated')
  } else {
    contacts.push({ id: uid(), name, phone, email, address, group, notes, favorite, emergency })
    toast('success', 'Contact added')
  }

  save(); render(); bsModal().hide()
}

async function deleteContact(id) {
  const c = contacts.find(x => x.id === id)
  if (!c) return
  const res = await Swal.fire({
    title: 'Delete contact?',
    html: `Remove <strong>${esc(c.name)}</strong>? This cannot be undone.`,
    icon: 'warning',
    showCancelButton: true,
    confirmButtonText: 'Delete',
    confirmButtonColor: '#dc2626',
    cancelButtonColor: '#64748b',
  })
  if (res.isConfirmed) {
    contacts = contacts.filter(x => x.id !== id)
    save(); render()
    toast('success', 'Contact deleted')
  }
}

function callContact(id) {
  const c = contacts.find(x => x.id === id)
  if (!c) return
  window.location.href = `tel:${c.phone}`
}

function init() {
  load(); render()

  $('openAddBtn').addEventListener('click', openAdd)
  $('saveContactBtn').addEventListener('click', saveContact)

  $('searchInput').addEventListener('input', e => {
    searchTerm = e.target.value
    renderList()
  })

  document.querySelectorAll('.ch-tab').forEach(t =>
    t.addEventListener('click', () => setTab(t.dataset.tab))
  )

  $('contactsList').addEventListener('click', e => {
    const btn = e.target.closest('[data-act]')
    if (!btn) return
    const { act, id } = btn.dataset
    if (act === 'edit') openEdit(id)
    if (act === 'del')  deleteContact(id)
    if (act === 'call') callContact(id)
  })

  $('nameInput').addEventListener('input',  e => { showErr('nameInput',  'nameError',  !isValidName(e.target.value)) })
  $('phoneInput').addEventListener('input', e => { showErr('phoneInput', 'phoneError', !isValidPhone(e.target.value)) })
  $('emailInput').addEventListener('input', e => { showErr('emailInput', 'emailError', !isValidEmail(e.target.value)) })
}

init()

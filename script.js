/* =====================================================
   LE STANDARD — logique de l'application
   ===================================================== */

const STORAGE_KEY = 'lestandard_clients_v1';

let clients = loadClients();
let activeFilter = 'tous';
let searchTerm = '';
let editingId = null;

/* ---------- persistence ---------- */
function loadClients(){
  try{
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  }catch(e){
    console.error('Erreur de lecture du stockage local', e);
    return [];
  }
}
function saveClients(){
  try{
    localStorage.setItem(STORAGE_KEY, JSON.stringify(clients));
  }catch(e){
    console.error('Erreur de sauvegarde', e);
    showToast("Le stockage local n'a pas pu enregistrer les données");
  }
}

/* ---------- labels ---------- */
const INTEREST_LABELS = { 'site-web':'Site web', 'saas':'SaaS', 'ads':'Publicité' };
const CATEGORY_LABELS = { 'potentiel':'Potentiel', 'pas-clair':"Pas d'idée claire", 'hors-contexte':'Hors contexte' };
const CHECKLIST_LABELS = {
  prix: 'Prix des packs / forfaits',
  delais: 'Délais de livraison',
  realisations: 'Exemples de réalisations',
  paiement: 'Modalités de paiement',
  'apres-vente': 'Support après-vente'
};

/* ---------- DOM refs ---------- */
const tableBody = document.getElementById('tableBody');
const emptyState = document.getElementById('emptyState');
const overlay = document.getElementById('overlay');
const drawer = document.getElementById('drawer');
const clientForm = document.getElementById('clientForm');
const drawerTitle = document.getElementById('drawerTitle');
const drawerEyebrow = document.getElementById('drawerEyebrow');
const deleteBtn = document.getElementById('deleteClientBtn');
const toast = document.getElementById('toast');

/* ---------- rendering ---------- */
function render(){
  renderStats();
  renderTable();
}

function renderStats(){
  const total = clients.length;
  const devis = clients.filter(c => c.pipeline.devis).length;
  const ventes = clients.filter(c => c.pipeline.vente).length;
  const taux = total ? Math.round((ventes / total) * 100) : 0;

  document.getElementById('statTotal').textContent = total;
  document.getElementById('statDevis').textContent = devis;
  document.getElementById('statVentes').textContent = ventes;
  document.getElementById('statTaux').textContent = taux + '%';
}

function getFiltered(){
  return clients.filter(c => {
    const matchesFilter = activeFilter === 'tous' || c.category === activeFilter;
    const term = searchTerm.trim().toLowerCase();
    const matchesSearch = !term || c.name.toLowerCase().includes(term) || c.phone.toLowerCase().includes(term);
    return matchesFilter && matchesSearch;
  });
}

function renderTable(){
  const list = getFiltered();
  tableBody.innerHTML = '';

  if(list.length === 0){
    emptyState.style.display = 'flex';
    document.querySelector('.ledger').style.display = clients.length === 0 ? 'none' : 'table';
    if(clients.length > 0){
      emptyState.querySelector('p').textContent = 'Aucun résultat.';
      emptyState.querySelector('span').textContent = 'Essayez un autre filtre ou une autre recherche.';
    }
    return;
  }
  emptyState.style.display = 'none';
  document.querySelector('.ledger').style.display = 'table';

  list.slice().reverse().forEach(c => {
    const tr = document.createElement('tr');
    tr.dataset.id = c.id;

    const interestTags = (c.interests || []).map(i => `<span class="tag">${INTEREST_LABELS[i] || i}</span>`).join('') || '<span class="tag">—</span>';

    tr.innerHTML = `
      <td class="cell-name">${escapeHtml(c.name)}</td>
      <td class="cell-phone">${escapeHtml(c.phone)}</td>
      <td><div class="tag-row">${interestTags}</div></td>
      <td><span class="badge badge-${c.category}">${CATEGORY_LABELS[c.category] || '—'}</span></td>
      <td><span class="badge badge-${c.payment}">${c.payment === 'paye' ? 'Payé' : 'Non confirmé'}</span></td>
      <td>${renderSignalChain(c.pipeline)}</td>
      <td>
        <div class="row-actions">
          <button class="icon-btn" data-action="edit" title="Modifier">
            <svg viewBox="0 0 24 24" width="15" height="15"><path fill="currentColor" d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75zm17.71-10.04a1 1 0 0 0 0-1.41l-2.51-2.51a1 1 0 0 0-1.41 0l-1.96 1.96 3.75 3.75z"/></svg>
          </button>
        </div>
      </td>
    `;
    tr.addEventListener('click', (e) => {
      if(e.target.closest('[data-action]') || true) openDrawer(c.id);
    });
    tableBody.appendChild(tr);
  });
}

function renderSignalChain(pipeline){
  const steps = [
    { key: 'appele', cls: 'n-appele' },
    { key: 'devis', cls: 'n-devis' },
    { key: 'rdv', cls: 'n-rdv' },
    { key: 'vente', cls: 'n-vente' }
  ];
  let html = '<div class="signal-chain">';
  steps.forEach((s, idx) => {
    const filled = !!pipeline[s.key];
    html += `<span class="node ${filled ? 'filled ' + s.cls : ''}"></span>`;
    if(idx < steps.length - 1){
      const nextFilled = filled && pipeline[steps[idx+1].key];
      html += `<span class="link ${filled ? 'filled' : ''}"></span>`;
    }
  });
  html += '</div>';
  return html;
}

function escapeHtml(str){
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

/* ---------- drawer / form ---------- */
function openDrawer(id = null){
  editingId = id;
  clientForm.reset();
  document.querySelectorAll('#interestGroup input, #checklistGroup input').forEach(i => i.checked = false);
  document.querySelectorAll('.switch').forEach(i => i.checked = false);

  if(id){
    const c = clients.find(x => x.id === id);
    if(!c) return;
    drawerTitle.textContent = c.name;
    drawerEyebrow.textContent = 'Fiche client';
    deleteBtn.style.display = 'inline-flex';

    document.getElementById('fieldName').value = c.name;
    document.getElementById('fieldPhone').value = c.phone;
    document.getElementById('fieldNotes').value = c.notes || '';

    document.querySelectorAll('#interestGroup input').forEach(i => {
      i.checked = (c.interests || []).includes(i.value);
    });
    const catRadio = document.querySelector(`#categoryGroup input[value="${c.category}"]`);
    if(catRadio) catRadio.checked = true;
    const payRadio = document.querySelector(`input[name="payment"][value="${c.payment}"]`);
    if(payRadio) payRadio.checked = true;

    document.querySelectorAll('#checklistGroup input').forEach(i => {
      i.checked = (c.checklist || []).includes(i.value);
    });
    document.querySelectorAll('.switch').forEach(i => {
      i.checked = !!c.pipeline[i.dataset.step];
    });
  } else {
    drawerTitle.textContent = 'Nouveau client';
    drawerEyebrow.textContent = 'Fiche client';
    deleteBtn.style.display = 'none';
    document.querySelector('input[name="payment"][value="non-confirme"]').checked = true;
  }

  overlay.classList.add('show');
  drawer.classList.add('open');
  setTimeout(() => document.getElementById('fieldName').focus(), 250);
}

function closeDrawer(){
  overlay.classList.remove('show');
  drawer.classList.remove('open');
  editingId = null;
}

function collectFormData(){
  const name = document.getElementById('fieldName').value.trim();
  const phone = document.getElementById('fieldPhone').value.trim();
  const notes = document.getElementById('fieldNotes').value.trim();

  const interests = Array.from(document.querySelectorAll('#interestGroup input:checked')).map(i => i.value);
  const categoryEl = document.querySelector('#categoryGroup input:checked');
  const paymentEl = document.querySelector('input[name="payment"]:checked');
  const checklist = Array.from(document.querySelectorAll('#checklistGroup input:checked')).map(i => i.value);

  const pipeline = {};
  document.querySelectorAll('.switch').forEach(i => { pipeline[i.dataset.step] = i.checked; });

  return {
    name, phone, notes, interests,
    category: categoryEl ? categoryEl.value : 'pas-clair',
    payment: paymentEl ? paymentEl.value : 'non-confirme',
    checklist, pipeline
  };
}

clientForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const data = collectFormData();
  if(!data.name || !data.phone){
    showToast('Nom et téléphone sont requis');
    return;
  }

  if(editingId){
    const idx = clients.findIndex(c => c.id === editingId);
    if(idx > -1){
      clients[idx] = { ...clients[idx], ...data };
      showToast('Client mis à jour');
    }
  } else {
    clients.push({
      id: 'c_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7),
      createdAt: new Date().toISOString(),
      ...data
    });
    showToast('Client ajouté au registre');
  }

  saveClients();
  render();
  closeDrawer();
});

deleteBtn.addEventListener('click', () => {
  if(!editingId) return;
  if(!confirm('Supprimer ce client du registre ?')) return;
  clients = clients.filter(c => c.id !== editingId);
  saveClients();
  render();
  closeDrawer();
  showToast('Client supprimé');
});

document.getElementById('addClientBtn').addEventListener('click', () => openDrawer(null));
document.getElementById('closeDrawer').addEventListener('click', closeDrawer);
document.getElementById('cancelBtn').addEventListener('click', closeDrawer);
overlay.addEventListener('click', closeDrawer);
document.addEventListener('keydown', (e) => { if(e.key === 'Escape') closeDrawer(); });

/* ---------- filters & search ---------- */
document.getElementById('categoryFilters').addEventListener('click', (e) => {
  const btn = e.target.closest('.chip');
  if(!btn) return;
  document.querySelectorAll('#categoryFilters .chip').forEach(c => c.classList.remove('active'));
  btn.classList.add('active');
  activeFilter = btn.dataset.filter;
  renderTable();
});

document.getElementById('searchInput').addEventListener('input', (e) => {
  searchTerm = e.target.value;
  renderTable();
});

/* ---------- export to excel ---------- */
document.getElementById('exportBtn').addEventListener('click', () => {
  if(clients.length === 0){
    showToast('Aucun client à exporter');
    return;
  }

  const rows = clients.map(c => ({
    'Nom': c.name,
    'Téléphone': c.phone,
    'Intérêt': (c.interests || []).map(i => INTEREST_LABELS[i] || i).join(', '),
    'Catégorie': CATEGORY_LABELS[c.category] || c.category,
    'Paiement': c.payment === 'paye' ? 'Payé' : 'Non confirmé',
    'Appel effectué': c.pipeline.appele ? 'Oui' : 'Non',
    'Devis envoyé': c.pipeline.devis ? 'Oui' : 'Non',
    'RDV fixé': c.pipeline.rdv ? 'Oui' : 'Non',
    'Vente conclue': c.pipeline.vente ? 'Oui' : 'Non',
    'À dire au client': (c.checklist || []).map(k => CHECKLIST_LABELS[k] || k).join(', '),
    'Notes': c.notes || '',
    'Ajouté le': c.createdAt ? new Date(c.createdAt).toLocaleDateString('fr-FR') : ''
  }));

  const ws = XLSX.utils.json_to_sheet(rows);
  ws['!cols'] = [
    { wch: 20 }, { wch: 15 }, { wch: 18 }, { wch: 16 }, { wch: 14 },
    { wch: 14 }, { wch: 14 }, { wch: 10 }, { wch: 14 }, { wch: 30 }, { wch: 30 }, { wch: 12 }
  ];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Clients');

  const today = new Date().toISOString().slice(0, 10);
  XLSX.writeFile(wb, `le-standard-clients-${today}.xlsx`);
  showToast('Fichier Excel téléchargé');
});

/* ---------- toast ---------- */
let toastTimer = null;
function showToast(msg){
  toast.textContent = msg;
  toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('show'), 2600);
}

/* ---------- init ---------- */
render();

const app = document.getElementById('app');

let destinations = [];

async function init() {
  try {
    const res = await fetch('/api/destinations');
    if (!res.ok) throw new Error('Réponse serveur invalide');
    destinations = await res.json();
    render();
  } catch (err) {
    app.innerHTML = `<p class="error">Impossible de charger les destinations. Réessaie dans un instant.</p>`;
    console.error(err);
  }
}

// Destinations dépliées, conservées d'un rendu à l'autre : un ajout ne doit
// pas refermer l'accordéon sur lequel le visiteur travaille.
const openDestinations = new Set();

function render() {
  app.innerHTML = '';
  app.appendChild(renderAddDestination());
  for (const destination of destinations) {
    app.appendChild(renderDestination(destination));
  }
}

/* ---------- Ajout d'un lieu ---------- */

function renderAddDestination() {
  const wrapper = document.createElement('div');
  wrapper.className = 'add-block';

  const toggle = document.createElement('button');
  toggle.className = 'btn btn-add';
  toggle.type = 'button';
  toggle.textContent = '➕ Ajouter un lieu';

  const form = buildForm({
    fields: [
      { name: 'name', label: 'Nom du lieu', maxLength: 60, placeholder: 'Ex : Monastère de Studenica' },
      { name: 'region', label: 'Région', maxLength: 40, placeholder: 'Ex : Serbie centrale' },
      { name: 'blurb', label: 'Courte description', maxLength: 200, textarea: true, placeholder: 'En une phrase, ce qui rend ce lieu intéressant.' },
    ],
    submitLabel: 'Ajouter le lieu',
    onSubmit: async (values) => {
      const created = await postJson('/api/destinations', values);
      destinations.push(created);
      render();
    },
  });

  toggle.addEventListener('click', () => {
    const open = form.classList.toggle('open');
    toggle.textContent = open ? '✕ Annuler' : '➕ Ajouter un lieu';
    if (open) form.querySelector('input')?.focus();
  });

  wrapper.append(toggle, form);
  return wrapper;
}

/* ---------- Destinations ---------- */

function renderDestination(destination) {
  const details = document.createElement('details');
  details.className = 'destination';
  details.open = openDestinations.has(destination.id);
  details.addEventListener('toggle', () => {
    if (details.open) openDestinations.add(destination.id);
    else openDestinations.delete(destination.id);
  });

  const summary = document.createElement('summary');
  summary.innerHTML = `
    <div class="name-row">
      <span>${escapeHtml(destination.name)}${destination.contributed ? ' <span class="badge">ajouté</span>' : ''}</span>
      <span class="chevron">▶</span>
    </div>
    <span class="region">${escapeHtml(destination.region)}</span>
    <span class="blurb">${escapeHtml(destination.blurb)}</span>
  `;
  details.appendChild(summary);

  const list = document.createElement('div');
  list.className = 'activities';

  if (!destination.activities.length) {
    const empty = document.createElement('p');
    empty.className = 'empty';
    empty.textContent = "Aucune activité pour l'instant — ajoute la première.";
    list.appendChild(empty);
  }

  for (const activity of destination.activities) {
    list.appendChild(renderActivity(destination, activity));
  }

  list.appendChild(renderAddActivity(destination));
  details.appendChild(list);

  return details;
}

function renderAddActivity(destination) {
  const wrapper = document.createElement('div');
  wrapper.className = 'add-block add-block-inline';

  const toggle = document.createElement('button');
  toggle.className = 'btn btn-add btn-add-small';
  toggle.type = 'button';
  toggle.textContent = '➕ Ajouter une activité';

  const form = buildForm({
    fields: [
      { name: 'title', label: 'Titre', maxLength: 80, placeholder: 'Ex : Balade sur les remparts' },
      { name: 'teaser', label: 'Courte accroche', maxLength: 160, textarea: true, placeholder: 'En quelques mots, de quoi il s’agit.' },
    ],
    submitLabel: "Ajouter l'activité",
    onSubmit: async (values) => {
      const created = await postJson(`/api/destinations/${destination.id}/activities`, values);
      destination.activities.push(created);
      render();
    },
  });

  toggle.addEventListener('click', (e) => {
    e.stopPropagation();
    const open = form.classList.toggle('open');
    toggle.textContent = open ? '✕ Annuler' : '➕ Ajouter une activité';
    if (open) form.querySelector('input')?.focus();
  });

  wrapper.append(toggle, form);
  return wrapper;
}

/* ---------- Formulaire générique ---------- */

function buildForm({ fields, submitLabel, onSubmit }) {
  const form = document.createElement('form');
  form.className = 'add-form';

  for (const field of fields) {
    const label = document.createElement('label');
    label.className = 'field';
    label.textContent = field.label;

    const input = document.createElement(field.textarea ? 'textarea' : 'input');
    input.name = field.name;
    input.maxLength = field.maxLength;
    input.required = true;
    input.placeholder = field.placeholder || '';
    if (field.textarea) input.rows = 2;

    label.appendChild(input);
    form.appendChild(label);
  }

  const error = document.createElement('p');
  error.className = 'form-error';

  const submit = document.createElement('button');
  submit.className = 'btn';
  submit.type = 'submit';
  submit.textContent = submitLabel;

  form.append(error, submit);

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    error.textContent = '';
    submit.disabled = true;
    submit.textContent = 'Envoi…';

    const values = Object.fromEntries(new FormData(form).entries());

    try {
      await onSubmit(values);
    } catch (err) {
      error.textContent = err.message;
      submit.disabled = false;
      submit.textContent = submitLabel;
    }
  });

  return form;
}

async function postJson(url, body) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Erreur inconnue');
  return data;
}

/* ---------- Activités et fiches détaillées ---------- */

function renderActivity(destination, activity) {
  const wrapper = document.createElement('div');
  wrapper.className = 'activity';

  const header = document.createElement('button');
  header.className = 'activity-header';
  header.type = 'button';
  header.innerHTML = `
    <div>
      <div class="activity-title">${escapeHtml(activity.title)}${activity.contributed ? ' <span class="badge">ajouté</span>' : ''}</div>
      <div class="activity-teaser">${escapeHtml(activity.teaser)}</div>
    </div>
    <span class="chevron">▶</span>
  `;

  const detail = document.createElement('div');
  detail.className = 'activity-detail';

  let loaded = false;

  header.addEventListener('click', async () => {
    const isOpen = wrapper.classList.toggle('open');
    if (isOpen && !loaded) {
      loaded = true;
      await loadDetail(destination, activity, detail);
    }
  });

  wrapper.append(header, detail);
  return wrapper;
}

async function loadDetail(destination, activity, detail, forceRefresh = false) {
  detail.innerHTML = `<p><span class="spinner"></span> Recherche &amp; rédaction en cours…</p>`;
  try {
    const data = await postJson('/api/enrich', {
      destinationId: destination.id,
      activityId: activity.id,
      refresh: forceRefresh,
    });
    renderDetail(detail, destination, activity, data);
  } catch (err) {
    detail.innerHTML = `<p class="error">Échec de la génération : ${escapeHtml(err.message)}</p>`;
  }
}

function renderDetail(detail, destination, activity, data) {
  const sourcesHtml = (data.sources || [])
    .slice(0, 5)
    .map((s) => `<a href="${escapeHtml(s.url)}" target="_blank" rel="noopener">${escapeHtml(s.title)}</a>`)
    .join('');

  const date = data.generatedAt ? new Date(data.generatedAt).toLocaleDateString('fr-FR') : '';

  detail.innerHTML = `
    <p class="detail-text">${escapeHtml(data.text)}</p>
    ${sourcesHtml ? `<div class="sources">${sourcesHtml}</div>` : ''}
    <div class="detail-meta">
      ${data.fromCache ? 'Déjà rédigé' : 'Rédigé'} ${date ? 'le ' + date : ''} · <button class="btn refresh-btn" type="button">Régénérer</button>
    </div>
  `;

  detail.querySelector('.refresh-btn')?.addEventListener('click', async (e) => {
    e.stopPropagation();
    await loadDetail(destination, activity, detail, true);
  });
}

function escapeHtml(str) {
  return String(str ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}

init();

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
}

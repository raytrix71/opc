const app = document.getElementById('app');

async function init() {
  try {
    const res = await fetch('/api/destinations');
    if (!res.ok) throw new Error('Réponse serveur invalide');
    const destinations = await res.json();
    render(destinations);
  } catch (err) {
    app.innerHTML = `<p class="error">Impossible de charger les destinations. Vérifie que le serveur tourne.</p>`;
    console.error(err);
  }
}

function render(destinations) {
  app.innerHTML = '';
  for (const destination of destinations) {
    app.appendChild(renderDestination(destination));
  }
}

function renderDestination(destination) {
  const details = document.createElement('details');
  details.className = 'destination';

  const summary = document.createElement('summary');
  summary.innerHTML = `
    <div class="name-row">
      <span>${destination.name}</span>
      <span class="chevron">▶</span>
    </div>
    <span class="region">${destination.region}</span>
    <span class="blurb">${destination.blurb}</span>
  `;
  details.appendChild(summary);

  const list = document.createElement('div');
  list.className = 'activities';
  for (const activity of destination.activities) {
    list.appendChild(renderActivity(destination, activity));
  }
  details.appendChild(list);

  return details;
}

function renderActivity(destination, activity) {
  const wrapper = document.createElement('div');
  wrapper.className = 'activity';

  const header = document.createElement('button');
  header.className = 'activity-header';
  header.innerHTML = `
    <div>
      <div class="activity-title">${activity.title}</div>
      <div class="activity-teaser">${activity.teaser}</div>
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

  wrapper.appendChild(header);
  wrapper.appendChild(detail);
  return wrapper;
}

function cacheKey(destination, activity) {
  return `serbia-travel:${destination.id}/${activity.id}`;
}

function readCache(destination, activity) {
  try {
    const raw = localStorage.getItem(cacheKey(destination, activity));
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeCache(destination, activity, data) {
  try {
    localStorage.setItem(cacheKey(destination, activity), JSON.stringify(data));
  } catch {
    /* stockage plein ou indisponible : tant pis, pas bloquant */
  }
}

async function loadDetail(destination, activity, detail, forceRefresh = false) {
  if (!forceRefresh) {
    const cached = readCache(destination, activity);
    if (cached) {
      renderDetail(detail, destination, activity, cached, true);
      return;
    }
  }

  detail.innerHTML = `<p><span class="spinner"></span> Recherche &amp; rédaction en cours…</p>`;
  try {
    const res = await fetch('/api/enrich', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        destinationId: destination.id,
        activityId: activity.id,
      }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Erreur inconnue');
    writeCache(destination, activity, data);
    renderDetail(detail, destination, activity, data, false);
  } catch (err) {
    detail.innerHTML = `<p class="error">Échec de la génération : ${escapeHtml(err.message)}</p>`;
  }
}

function renderDetail(detail, destination, activity, data, fromCache) {
  const sourcesHtml = (data.sources || [])
    .slice(0, 5)
    .map((s) => `<a href="${escapeAttr(s.url)}" target="_blank" rel="noopener">${escapeHtml(s.title)}</a>`)
    .join('');

  const date = data.generatedAt ? new Date(data.generatedAt).toLocaleString('fr-FR') : '';

  detail.innerHTML = `
    <p class="detail-text">${escapeHtml(data.text)}</p>
    ${sourcesHtml ? `<div class="sources">${sourcesHtml}</div>` : ''}
    <div class="detail-meta">
      ${fromCache ? 'Depuis le cache local' : 'Généré'} ${date ? 'le ' + date : ''} · <button class="btn refresh-btn" type="button">Régénérer</button>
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

function escapeAttr(str) {
  return escapeHtml(str);
}

init();

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
}

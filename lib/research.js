const USER_AGENT = 'SerbieTravel/1.0 (https://github.com/raytrix71/opc)';

// Wikivoyage est un guide de voyage collaboratif, Wikipedia une encyclopédie :
// les deux exposent la même API MediaWiki, publique, sans clé ni quota
// contraignant à cette échelle. On interroge Wikivoyage en premier (contenu
// pensé pour les voyageurs), puis Wikipedia en complément.
const WIKIS = [
  { host: 'fr.wikivoyage.org', label: 'Wikivoyage' },
  { host: 'fr.wikipedia.org', label: 'Wikipedia' },
];

async function queryWiki({ host, label }, search) {
  const url = new URL(`https://${host}/w/api.php`);
  url.search = new URLSearchParams({
    action: 'query',
    format: 'json',
    prop: 'extracts',
    exintro: '1',
    explaintext: '1',
    generator: 'search',
    gsrsearch: search,
    gsrlimit: '2',
    origin: '*',
  }).toString();

  const res = await fetch(url, { headers: { 'user-agent': USER_AGENT } });
  if (!res.ok) return [];

  const data = await res.json();
  const pages = Object.values(data?.query?.pages || {});

  return pages
    .filter((page) => page.extract?.trim())
    .map((page) => ({
      title: page.title,
      label,
      url: `https://${host}/?curid=${page.pageid}`,
      extract: page.extract.trim().slice(0, 1500),
    }));
}

/**
 * Documentation libre sur un lieu, utilisée comme matière première pour la
 * rédaction de la fiche. Une source indisponible n'est jamais bloquante :
 * on rend ce qu'on a pu récupérer.
 */
export async function research(destination, activity) {
  const queries = [
    `${activity.title} ${destination.name}`,
    destination.name,
  ];

  const results = await Promise.all(
    WIKIS.flatMap((wiki) =>
      queries.map((q) => queryWiki(wiki, q).catch(() => []))
    )
  );

  const seen = new Set();
  const sources = [];
  for (const page of results.flat()) {
    if (seen.has(page.url)) continue;
    seen.add(page.url);
    sources.push(page);
    if (sources.length >= 4) break;
  }

  return sources;
}

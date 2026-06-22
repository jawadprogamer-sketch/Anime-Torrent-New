const NYAA_API = 'https://nyaa.si/api/v2';

function buildUrl(query, options) {
  let term = query.titles?.[0] || '';
  if (query.episode) term += ' ' + String(query.episode).padStart(2, '0');
  const p = new URLSearchParams({ q: term.trim(), s: 'seeders', o: 'desc' });
  if (options.category) p.append('c', options.category);
  p.append('f', options.filter || '0');
  return `${NYAA_API}/search?${p}`;
}

function isExcluded(title, exclusions = []) {
  const t = title.toLowerCase();
  return exclusions.some(e => t.includes(e.toLowerCase()));
}

export default {
  async test() {
    try {
      const r = await fetch(`${NYAA_API}/search?q=test&limit=1`, { headers: { 'Accept': 'application/json' } });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const d = await r.json();
      if (!d.torrents) throw new Error('Format API berubah');
      return true;
    } catch (e) {
      throw new Error('Nyaa.si tidak dapat diakses. Gunakan VPN atau cek koneksi internet.\n' + e.message);
    }
  },

  async single(query, options = {}) {
    if (!query?.titles?.length) return [];
    try {
      const r = await query.fetch(buildUrl(query, options), { headers: { 'Accept': 'application/json' } });
      if (!r.ok) return [];
      const d = await r.json();
      return (d.torrents || []).filter(t => !isExcluded(t.name, query.exclusions)).map(t => ({
        title: t.name,
        link: t.magnet || `https://nyaa.si/download/${t.id}.torrent`,
        id: +t.id,
        seeders: +t.seeders || 0,
        leechers: +t.leechers || 0,
        downloads: +t.downloads || 0,
        accuracy: 'medium',
        hash: t.hash || '',
        size: +t.filesize || 0,
        date: new Date(t.timestamp * 1000)
      }));
    } catch {
      return [];
    }
  },

  async batch(query, options = {}) {
    const q = { ...query };
    delete q.episode;
    return this.single(q, options);
  },

  async movie(query, options = {}) {
    const q = { ...query };
    delete q.episode;
    return this.single(q, options);
  }
};

// Nyaa.si Extension for Hayasaka
// Version 1.0.0

const NYAA_BASE_URL = 'https://nyaa.si';
const NYAA_API_URL = 'https://nyaa.si/api/v2';

/**
 * Build search URL for Nyaa.si API
 */
function buildSearchUrl(query, options = {}) {
  const params = new URLSearchParams();
  
  // Build search term
  let searchTerm = query.titles[0] || '';
  if (query.episode) {
    // Match common episode patterns: E01, EP01, - 01, etc.
    const epNum = String(query.episode).padStart(2, '0');
    searchTerm += ` ${epNum}`;
  }
  
  params.append('q', searchTerm);
  
  // Category filter
  const category = options.category || '1_2';
  if (category) {
    params.append('c', category);
  }
  
  // Filter
  const filter = options.filter || '0';
  params.append('f', filter);
  
  // Sorting by seeders
  params.append('s', 'seeders');
  params.append('o', 'desc');
  
  return `${NYAA_API_URL}/search?${params.toString()}`;
}

/**
 * Clean up torrent title for better matching
 */
function cleanTitle(title) {
  return title.toLowerCase()
    .replace(/[._]/g, ' ')
    .replace(/[\(\[].*?[\)\]]/g, '')
    .trim();
}

/**
 * Check if result should be excluded
 */
function shouldExclude(title, query, options) {
  const lowerTitle = title.toLowerCase();
  
  // Check exclusions from query
  if (query.exclusions && query.exclusions.length > 0) {
    for (const exclusion of query.exclusions) {
      if (lowerTitle.includes(exclusion.toLowerCase())) {
        return true;
      }
    }
  }
  
  // Exclude batches if option is set
  if (options.exclude_batches && 
      (lowerTitle.includes('batch') || 
       lowerTitle.match(/e\d{2,3}[-_]\d{2,3}/i) ||
       lowerTitle.match(/ep\d{2,3}[-_]\d{2,3}/i) ||
       lowerTitle.match(/\d{2,3}[-_]\d{2,3}/))) {
    return true;
  }
  
  return false;
}

/**
 * Determine result type
 */
function determineType(title, query) {
  const lowerTitle = title.toLowerCase();
  
  // Check if batch release
  if (lowerTitle.includes('batch') || 
      lowerTitle.match(/e\d{2,3}[-_]\d{2,3}/i) ||
      lowerTitle.match(/ep\d{2,3}[-_]\d{2,3}/i) ||
      lowerTitle.match(/\d{2,3}[-_]\d{2,3}/)) {
    return 'batch';
  }
  
  return undefined;
}

/**
 * Parse Nyaa.si API response to TorrentResult array
 */
function parseResults(data, query, options) {
  if (!data || !data.torrents || !Array.isArray(data.torrents)) {
    return [];
  }
  
  const results = [];
  
  for (const torrent of data.torrents) {
    // Skip if should be excluded
    if (shouldExclude(torrent.name, query, options)) {
      continue;
    }
    
    const result = {
      title: torrent.name,
      link: torrent.magnet || `${NYAA_BASE_URL}/download/${torrent.id}.torrent`,
      id: parseInt(torrent.id),
      seeders: parseInt(torrent.seeders) || 0,
      leechers: parseInt(torrent.leechers) || 0,
      downloads: parseInt(torrent.downloads) || 0,
      accuracy: 'medium',
      hash: torrent.hash || '',
      size: parseInt(torrent.filesize) || 0,
      date: new Date(torrent.timestamp * 1000),
      type: determineType(torrent.name, query)
    };
    
    results.push(result);
  }
  
  return results;
}

/**
 * Perform search on Nyaa.si
 */
async function performSearch(query, options = {}) {
  const url = buildSearchUrl(query, options);
  
  try {
    const response = await query.fetch(url, {
      headers: {
        'Accept': 'application/json',
        'User-Agent': 'Hayasaka-Extension/1.0'
      },
      timeout: 10000
    });
    
    if (!response.ok) {
      throw new Error(`Nyaa.si returned status ${response.status}: ${response.statusText}`);
    }
    
    const data = await response.json();
    return parseResults(data, query, options);
    
  } catch (error) {
    // Handle network errors
    if (error.name === 'AbortError' || error.message.includes('timeout')) {
      throw new Error('Connection to Nyaa.si timed out. Please check your internet connection.');
    }
    if (error.message.includes('Failed to fetch') || error.message.includes('NetworkError')) {
      throw new Error('Cannot connect to Nyaa.si. The site might be down or blocked in your region.');
    }
    throw error;
  }
}

// Main extension object
const NyaaSiExtension = {
  /**
   * Test if extension is working
   */
  async test() {
    try {
      const response = await fetch(`${NYAA_API_URL}/search?q=test&limit=1`, {
        headers: { 'Accept': 'application/json' }
      });
      
      if (!response.ok) {
        throw new Error(`Nyaa.si returned status ${response.status}. The site might be down or blocked.`);
      }
      
      const data = await response.json();
      if (!data || !Array.isArray(data.torrents)) {
        throw new Error('Nyaa.si returned unexpected data format. The API might have changed.');
      }
      
      return true;
    } catch (error) {
      if (error.message.includes('Failed to fetch') || error.message.includes('NetworkError')) {
        throw new Error('Cannot connect to Nyaa.si. Please check your internet connection or VPN settings. Nyaa.si may be blocked in your region.');
      }
      throw new Error(`Nyaa.si extension test failed: ${error.message}`);
    }
  },
  
  /**
   * Single episode search
   */
  async single(query, options = {}) {
    if (!query || !query.titles || query.titles.length === 0) {
      return [];
    }
    
    return await performSearch(query, options);
  },
  
  /**
   * Batch search
   */
  async batch(query, options = {}) {
    if (!query || !query.titles || query.titles.length === 0) {
      return [];
    }
    
    // For batch, we don't include episode number
    const batchQuery = { ...query };
    batchQuery.episode = undefined;
    
    // Don't exclude batches for batch search
    const batchOptions = { ...options, exclude_batches: false };
    
    return await performSearch(batchQuery, batchOptions);
  },
  
  /**
   * Movie search
   */
  async movie(query, options = {}) {
    if (!query || !query.titles || query.titles.length === 0) {
      return [];
    }
    
    // Movies typically don't have episode numbers
    const movieQuery = { ...query };
    movieQuery.episode = undefined;
    
    return await performSearch(movieQuery, options);
  }
};

export default NyaaSiExtension;
/**
 * Cobalt provider for non-TikTok platforms (YouTube, Instagram, Facebook,
 * X/Twitter, Reddit, Pinterest, Vimeo, Twitch clips, SoundCloud, etc.).
 *
 * Uses free community Cobalt instances. Instances rotate and may go down or
 * start requiring auth, so several are tried in order. Override the list with
 * the COBALT_INSTANCES env var (comma-separated) and optionally COBALT_API_KEY
 * when pointing at a self-hosted instance.
 */
const DEFAULT_INSTANCES = [
  'https://rue-cobalt.xenon.zone',
  'https://cobaltapi.cjs.nz',
  // Slower, but its YouTube session works for videos the others reject
  // with error.api.youtube.login
  'https://api.cobalt.liubquanti.click'
];

function getInstances() {
  const fromEnv = (process.env.COBALT_INSTANCES || '')
    .split(',')
    .map((s) => s.trim().replace(/\/+$/, ''))
    .filter(Boolean);
  return fromEnv.length > 0 ? fromEnv : DEFAULT_INSTANCES;
}

async function cobaltRequest(instance, payload, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const headers = {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
    };
    if (process.env.COBALT_API_KEY) {
      headers.Authorization = `Api-Key ${process.env.COBALT_API_KEY}`;
    }
    const response = await fetch(`${instance}/`, {
      method: 'POST',
      signal: controller.signal,
      headers,
      body: JSON.stringify(payload)
    });
    const data = await response.json().catch(() => null);
    return { status: response.status, data };
  } finally {
    clearTimeout(timer);
  }
}

function friendlyError(code, platformName) {
  if (!code) return `Gagal mengambil media dari ${platformName}. Silakan coba lagi.`;
  if (code.includes('youtube.login') || code.includes('youtube')) {
    return 'YouTube sedang membatasi unduhan untuk video ini. Coba lagi nanti atau gunakan link video lain.';
  }
  if (code.includes('fetch.empty') || code.includes('fetch.fail')) {
    return `Media tidak ditemukan di ${platformName}. Pastikan link benar dan konten bersifat publik.`;
  }
  if (code.includes('auth')) {
    return 'Server unduhan gratis sedang sibuk. Silakan coba lagi beberapa saat.';
  }
  if (code.includes('rate')) {
    return 'Terlalu banyak permintaan ke server unduhan. Tunggu sebentar lalu coba lagi.';
  }
  if (code.includes('content.too_long') || code.includes('duration')) {
    return 'Durasi media terlalu panjang untuk diunduh lewat jalur gratis.';
  }
  return `Gagal mengambil media dari ${platformName}. Silakan coba lagi.`;
}

/**
 * Tries each instance for one payload. Returns the first successful cobalt
 * response body, or the last error code seen.
 */
async function tryInstances(payload, { timeoutMs = 20000 } = {}) {
  let lastCode = '';
  for (const instance of getInstances()) {
    try {
      const { data } = await cobaltRequest(instance, payload, timeoutMs);
      if (data && (data.status === 'tunnel' || data.status === 'redirect' || data.status === 'picker')) {
        return { ok: true, data };
      }
      if (data?.error?.code) lastCode = data.error.code;
    } catch {
      // instance down / timed out: try the next one
    }
  }
  return { ok: false, code: lastCode };
}

async function fetchOEmbed(platform, url) {
  const endpoints = {
    youtube: `https://www.youtube.com/oembed?url=${encodeURIComponent(url)}&format=json`,
    vimeo: `https://vimeo.com/api/oembed.json?url=${encodeURIComponent(url)}`
  };
  const endpoint = endpoints[platform];
  if (!endpoint) return null;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6000);
    const response = await fetch(endpoint, { signal: controller.signal });
    clearTimeout(timer);
    if (!response.ok) return null;
    const data = await response.json();
    return {
      title: data.title || '',
      author: data.author_name || '',
      cover: data.thumbnail_url || ''
    };
  } catch {
    return null;
  }
}

/**
 * Fetches media for a supported non-TikTok URL and normalizes it into the
 * same shape the frontend already renders for TikTok results.
 */
async function fetchFromCobalt(url, platform) {
  const platformName = platform.name;
  const [videoResult, audioResult, meta] = await Promise.all([
    tryInstances({ url, videoQuality: '1080', filenameStyle: 'basic' }),
    tryInstances({ url, downloadMode: 'audio', audioFormat: 'mp3', filenameStyle: 'basic' }),
    fetchOEmbed(platform.id, url)
  ]);

  if (!videoResult.ok && !audioResult.ok) {
    return {
      ok: false,
      status: 502,
      error: friendlyError(videoResult.code || audioResult.code, platformName)
    };
  }

  const data = {
    provider: 'cobalt',
    platform: platform.id,
    platformName,
    id: '',
    title: meta?.title || `${platformName} Video`,
    author: meta?.author || platformName,
    username: meta?.author || platformName,
    avatar: '',
    cover: meta?.cover || '',
    play: '',
    hdplay: '',
    music: '',
    images: [],
    isPhotoPost: false,
    duration: 0
  };

  if (videoResult.ok) {
    const v = videoResult.data;
    if (v.status === 'picker' && Array.isArray(v.picker)) {
      const videos = v.picker.filter((item) => item.type === 'video' && item.url);
      const photos = v.picker.filter((item) => item.type !== 'video' && item.url);
      if (videos.length > 0) data.play = videos[0].url;
      data.images = photos.map((item) => item.url);
      data.isPhotoPost = data.images.length > 0 && !data.play;
      if (!data.cover && v.picker[0]?.thumb) data.cover = v.picker[0].thumb;
    } else if (v.url) {
      data.play = v.url;
    }
    if (v.filename && !meta?.title) {
      data.title = v.filename.replace(/\.[a-z0-9]+$/i, '').replace(/[_-]+/g, ' ');
    }
  }

  if (audioResult.ok && audioResult.data.url) {
    data.music = audioResult.data.url;
  }

  if (!data.play && !data.music && data.images.length === 0) {
    return {
      ok: false,
      status: 502,
      error: friendlyError(videoResult.code, platformName)
    };
  }

  return { ok: true, data };
}

module.exports = {
  fetchFromCobalt,
  getInstances
};

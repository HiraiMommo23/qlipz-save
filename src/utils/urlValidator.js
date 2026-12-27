const dns = require('dns').promises;
const net = require('net');

const TIKTOK_ALLOWED_HOSTS = new Set([
  'tiktok.com',
  'www.tiktok.com',
  'm.tiktok.com',
  'vm.tiktok.com',
  'vt.tiktok.com',
  'v.tiktok.com',
  'lite.tiktok.com'
]);

const PLATFORMS = [
  { id: 'tiktok', name: 'TikTok', hosts: ['tiktok.com'] },
  { id: 'youtube', name: 'YouTube', hosts: ['youtube.com', 'youtu.be', 'youtube-nocookie.com'] },
  { id: 'instagram', name: 'Instagram', hosts: ['instagram.com'] },
  { id: 'facebook', name: 'Facebook', hosts: ['facebook.com', 'fb.watch', 'fb.com'] },
  { id: 'twitter', name: 'X (Twitter)', hosts: ['twitter.com', 'x.com'] },
  { id: 'reddit', name: 'Reddit', hosts: ['reddit.com', 'redd.it'] },
  { id: 'pinterest', name: 'Pinterest', hosts: ['pinterest.com', 'pin.it'] },
  { id: 'vimeo', name: 'Vimeo', hosts: ['vimeo.com'] },
  { id: 'twitch', name: 'Twitch', hosts: ['twitch.tv'] },
  { id: 'soundcloud', name: 'SoundCloud', hosts: ['soundcloud.com'] },
  { id: 'snapchat', name: 'Snapchat', hosts: ['snapchat.com'] },
  { id: 'dailymotion', name: 'Dailymotion', hosts: ['dailymotion.com', 'dai.ly'] },
  { id: 'bilibili', name: 'Bilibili', hosts: ['bilibili.com', 'b23.tv'] },
  { id: 'tumblr', name: 'Tumblr', hosts: ['tumblr.com'] },
  { id: 'vk', name: 'VK', hosts: ['vk.com', 'vkvideo.ru'] }
];

function detectPlatform(hostname) {
  const host = hostname.toLowerCase();
  for (const platform of PLATFORMS) {
    if (platform.hosts.some((h) => host === h || host.endsWith(`.${h}`))) {
      return platform;
    }
  }
  // Regional Pinterest domains such as pinterest.co.id / id.pinterest.com
  if (/(^|\.)pinterest\.[a-z.]+$/.test(host)) {
    return PLATFORMS.find((p) => p.id === 'pinterest');
  }
  return null;
}

const MEDIA_ALLOWED_SUFFIXES = [
  'tikwm.com',
  'tiktokcdn.com',
  'tiktokcdn-us.com',
  'tiktokcdn-in.com',
  'tiktokv.com',
  'tiktok.com',
  'ibytedtos.com',
  'muscdn.com',
  'byteoversea.com',
  'ttwstatic.com',
  // Cobalt tunnel instances (free community servers)
  'xenon.zone',
  'cjs.nz',
  'meowing.de',
  'liubquanti.click',
  // Platform media CDNs returned by the cobalt provider
  'googlevideo.com',
  'ytimg.com',
  'fbcdn.net',
  'cdninstagram.com',
  'twimg.com',
  'vimeocdn.com',
  'vimeo.com',
  'redditmedia.com',
  'redd.it',
  'pinimg.com',
  'sndcdn.com',
  'scdn.co',
  'jtvnw.net',
  'dailymotion.com',
  'dmcdn.net',
  'bilivideo.com',
  'hdslb.com',
  'tumblr.com',
  'vkuser.net',
  'userapi.com'
];

/**
 * Checks whether an IPv4 or IPv6 address belongs to a private, loopback,
 * link-local, or otherwise non-routable internal range.
 */
function isPrivateIp(ip) {
  if (!ip || typeof ip !== 'string') return true;

  // Handle IPv4-mapped IPv6 addresses (e.g. ::ffff:127.0.0.1)
  const normalized = ip.toLowerCase().startsWith('::ffff:')
    ? ip.slice(7)
    : ip.toLowerCase();

  if (net.isIPv4(normalized)) {
    const parts = normalized.split('.').map(Number);
    const [a, b] = parts;
    if (a === 0) return true;                          // 0.0.0.0/8
    if (a === 10) return true;                         // 10.0.0.0/8
    if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 (CGNAT)
    if (a === 127) return true;                        // 127.0.0.0/8 (Loopback)
    if (a === 169 && b === 254) return true;           // 169.254.0.0/16 (Link-local / Cloud metadata)
    if (a === 172 && b >= 16 && b <= 31) return true;  // 172.16.0.0/12
    if (a === 192 && b === 168) return true;           // 192.168.0.0/16
    if (a >= 224) return true;                         // Multicast & Reserved
    return false;
  }

  if (net.isIPv6(normalized)) {
    if (normalized === '::1' || normalized === '::') return true;
    if (normalized.startsWith('fc') || normalized.startsWith('fd')) return true; // fc00::/7
    if (normalized.startsWith('fe80')) return true; // fe80::/10 link-local
    return false;
  }

  return true;
}

/**
 * Validates that a user-submitted URL is a legitimate public TikTok URL.
 */
function validateTikTokUrl(rawUrl) {
  if (typeof rawUrl !== 'string') {
    return { valid: false, error: 'URL harus berupa teks.' };
  }

  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 500) {
    return { valid: false, error: 'Panjang URL tidak valid.' };
  }

  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, error: 'Format URL tidak valid.' };
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return { valid: false, error: 'Protokol URL harus HTTP atau HTTPS.' };
  }

  const hostname = parsed.hostname.toLowerCase();
  const isAllowed =
    TIKTOK_ALLOWED_HOSTS.has(hostname) || hostname.endsWith('.tiktok.com');

  if (!isAllowed) {
    return {
      valid: false,
      error: 'Masukkan link video TikTok yang valid (contoh: https://www.tiktok.com/@user/video/...)'
    };
  }

  return { valid: true, url: parsed.toString() };
}

/**
 * Validates a user-submitted URL against every supported platform and
 * reports which platform it belongs to.
 */
function validateMediaPageUrl(rawUrl) {
  if (typeof rawUrl !== 'string') {
    return { valid: false, error: 'URL harus berupa teks.' };
  }
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 500) {
    return { valid: false, error: 'Panjang URL tidak valid.' };
  }
  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, error: 'Format URL tidak valid.' };
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return { valid: false, error: 'Protokol URL harus HTTP atau HTTPS.' };
  }
  const platform = detectPlatform(parsed.hostname);
  if (!platform) {
    return {
      valid: false,
      error: 'Platform belum didukung. Gunakan link TikTok, YouTube, Instagram, Facebook, X, Reddit, Pinterest, Vimeo, Twitch, atau SoundCloud.'
    };
  }
  return { valid: true, url: parsed.toString(), platform };
}

/**
 * Checks if a hostname matches the allowed media CDN suffixes.
 */
function isAllowedMediaHost(hostname) {
  const host = hostname.toLowerCase();
  if (net.isIP(host)) return false;
  return MEDIA_ALLOWED_SUFFIXES.some(
    (suffix) => host === suffix || host.endsWith(`.${suffix}`)
  );
}

/**
 * Validates a media URL against protocol, domain allowlist, and DNS/IP checks.
 */
async function validateMediaUrl(rawUrl) {
  if (typeof rawUrl !== 'string' || rawUrl.length > 2048) {
    throw new Error('Invalid media URL');
  }

  let parsed;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error('Malformed media URL');
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('Unsupported media protocol');
  }

  if (!isAllowedMediaHost(parsed.hostname)) {
    throw new Error('Media host is not in allowlist');
  }

  const records = await dns.lookup(parsed.hostname, { all: true });
  if (!records || records.length === 0) {
    throw new Error('DNS resolution failed');
  }

  for (const record of records) {
    if (isPrivateIp(record.address)) {
      throw new Error('Blocked private or internal IP');
    }
  }

  return parsed.toString();
}

/**
 * Fetches a media URL with SSRF-safe redirect validation and request timeout.
 */
async function safeFetchMedia(rawUrl, { timeoutMs = 15000, maxRedirects = 3 } = {}) {
  let currentUrl = await validateMediaUrl(rawUrl);

  for (let i = 0; i <= maxRedirects; i++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetch(currentUrl, {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
        }
      });

      if (response.status >= 300 && response.status < 400) {
        const location = response.headers.get('location');
        if (!location) {
          throw new Error('Redirect without Location header');
        }
        const nextUrl = new URL(location, currentUrl).toString();
        currentUrl = await validateMediaUrl(nextUrl);
        continue;
      }

      return response;
    } finally {
      clearTimeout(timer);
    }
  }

  throw new Error('Too many redirects');
}

module.exports = {
  PLATFORMS,
  detectPlatform,
  isPrivateIp,
  validateTikTokUrl,
  validateMediaPageUrl,
  validateMediaUrl,
  safeFetchMedia
};

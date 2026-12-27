const { fetchFromTikwm } = require('./tikwm');
const { fetchFromCobalt } = require('./cobalt');

/**
 * Routes a validated media URL to the right provider: TikTok keeps using
 * TikWM (no watermark, HD, photo posts), every other supported platform
 * goes through the free Cobalt instances.
 */
async function fetchMedia(url, platform) {
  if (!platform || platform.id === 'tiktok') {
    const result = await fetchFromTikwm(url);
    if (result.ok) {
      result.data.platform = 'tiktok';
      result.data.platformName = 'TikTok';
    }
    return result;
  }
  return fetchFromCobalt(url, platform);
}

module.exports = {
  fetchMedia,
  // Backwards-compatible alias
  fetchTikTokMedia: (url) => fetchMedia(url, { id: 'tiktok', name: 'TikTok' })
};

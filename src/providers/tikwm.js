/**
 * TikWM provider implementation for fetching public TikTok media metadata.
 */
async function fetchFromTikwm(tiktokUrl, { timeoutMs = 12000 } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const apiUrl = `https://www.tikwm.com/api/?url=${encodeURIComponent(tiktokUrl)}&hd=1`;
    const response = await fetch(apiUrl, {
      method: 'GET',
      signal: controller.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        Accept: 'application/json'
      }
    });

    if (!response.ok) {
      throw new Error(`Upstream provider returned HTTP ${response.status}`);
    }

    const payload = await response.json();
    if (payload.code !== 0 || !payload.data) {
      return {
        ok: false,
        status: 404,
        error: payload.msg || 'Video tidak ditemukan, sudah dihapus, atau bersifat privat.'
      };
    }

    const v = payload.data;
    const images = Array.isArray(v.images) ? v.images.filter(Boolean) : [];
    const hasHd = Boolean(v.hdplay && v.hdplay !== v.play);

    return {
      ok: true,
      data: {
        provider: 'tikwm',
        id: String(v.id || ''),
        title: v.title || 'TikTok Video',
        author: v.author?.nickname || v.author?.unique_id || 'TikTok Creator',
        username: v.author?.unique_id ? `@${v.author.unique_id}` : '',
        avatar: v.author?.avatar || '',
        cover: v.cover || v.origin_cover || '',
        play: v.play || '',
        hdplay: hasHd ? v.hdplay : '',
        music: v.music || '',
        images,
        isPhotoPost: images.length > 0,
        duration: Number(v.duration) || 0
      }
    };
  } finally {
    clearTimeout(timer);
  }
}

module.exports = {
  fetchFromTikwm
};

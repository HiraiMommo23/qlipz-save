const express = require('express');
const path = require('path');
const { Readable, Transform } = require('stream');
const { pipeline } = require('stream/promises');
const { securityHeaders, createRateLimiter } = require('./src/middleware/security');
const { validateMediaPageUrl, safeFetchMedia } = require('./src/utils/urlValidator');
const { fetchMedia } = require('./src/providers');

const app = express();
const PORT = process.env.PORT || 3000;
const MAX_FILE_BYTES = 100 * 1024 * 1024; // 100 MB safety cap

app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(securityHeaders);
app.use(express.json({ limit: '16kb' }));
app.use(express.static(path.join(__dirname, 'public')));

const downloadLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 25,
  message: 'Terlalu banyak permintaan. Silakan tunggu sebentar sebelum mencoba lagi.'
});

const fileLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 40,
  message: 'Terlalu banyak unduhan dalam waktu singkat. Silakan coba lagi nanti.'
});

const ALLOWED_CONTENT_PREFIXES = [
  'video/',
  'audio/',
  'image/',
  'application/octet-stream'
];

function sanitizeFilename(rawName) {
  const base = String(rawName || 'qlipz-save-media.mp4')
    .replace(/[\r\n"]/g, '')
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .slice(0, 120);
  return base || 'qlipz-save-media.mp4';
}

// API endpoint to fetch media metadata for any supported platform
app.post('/api/download', downloadLimiter, async (req, res) => {
  const check = validateMediaPageUrl(req.body?.url);
  if (!check.valid) {
    return res.status(400).json({
      success: false,
      error: check.error
    });
  }

  try {
    const result = await fetchMedia(check.url, check.platform);
    if (!result.ok) {
      return res.status(result.status || 404).json({
        success: false,
        error: result.error
      });
    }

    return res.json({
      success: true,
      data: result.data
    });
  } catch (err) {
    console.error('Download API Error:', err?.name || 'Error');
    const isTimeout = err?.name === 'AbortError';
    return res.status(isTimeout ? 504 : 502).json({
      success: false,
      error: isTimeout
        ? 'Permintaan ke server sumber memakan waktu terlalu lama. Silakan coba lagi.'
        : 'Gagal mengambil data video. Silakan coba lagi.'
    });
  }
});

// Streaming proxy endpoint to force browser download safely
app.get('/api/file', fileLimiter, async (req, res) => {
  const { url, filename } = req.query;
  if (!url || typeof url !== 'string') {
    return res.status(400).send('URL is required');
  }

  try {
    const upstream = await safeFetchMedia(url, { timeoutMs: 20000, maxRedirects: 3 });

    if (!upstream.ok) {
      return res.status(upstream.status).send('Gagal mengunduh file dari sumber.');
    }

    const contentType = (upstream.headers.get('content-type') || 'application/octet-stream').toLowerCase();
    const isAllowedType = ALLOWED_CONTENT_PREFIXES.some((prefix) => contentType.startsWith(prefix));
    if (!isAllowedType) {
      return res.status(415).send('Tipe file tidak didukung.');
    }

    const contentLengthHeader = upstream.headers.get('content-length');
    if (contentLengthHeader) {
      const length = Number(contentLengthHeader);
      if (Number.isFinite(length) && length > MAX_FILE_BYTES) {
        return res.status(413).send('Ukuran file melebihi batas maksimal (100 MB).');
      }
      if (Number.isFinite(length) && length > 0) {
        res.setHeader('Content-Length', String(length));
      }
    }

    const safeName = sanitizeFilename(filename);
    res.setHeader('Content-Disposition', `attachment; filename="${safeName}"`);
    res.setHeader('Content-Type', contentType);
    res.setHeader('Cache-Control', 'no-store');

    if (!upstream.body) {
      return res.status(502).send('Stream sumber tidak tersedia.');
    }

    let transferred = 0;
    const sizeGuard = new Transform({
      transform(chunk, encoding, callback) {
        transferred += chunk.length;
        if (transferred > MAX_FILE_BYTES) {
          callback(new Error('FILE_TOO_LARGE'));
          return;
        }
        callback(null, chunk);
      }
    });

    const nodeStream = Readable.fromWeb(upstream.body);
    req.on('close', () => {
      nodeStream.destroy();
    });

    await pipeline(nodeStream, sizeGuard, res);
  } catch (err) {
    if (err?.message === 'FILE_TOO_LARGE') {
      if (!res.headersSent) {
        return res.status(413).send('Ukuran file melebihi batas maksimal (100 MB).');
      }
      res.destroy();
      return;
    }

    const isBlocked =
      err?.message?.includes('allowlist') ||
      err?.message?.includes('Blocked') ||
      err?.message?.includes('Invalid media URL') ||
      err?.message?.includes('Malformed media URL');

    if (!res.headersSent) {
      if (isBlocked) {
        return res.status(403).send('URL media tidak diizinkan.');
      }
      return res.status(502).send('Terjadi kesalahan saat mengunduh file.');
    }
    res.destroy();
  }
});

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`Qlipz Save server berjalan di http://localhost:${PORT}`);
  });
}

module.exports = app;

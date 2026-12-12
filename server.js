const express = require('express');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// API endpoint to fetch TikTok video info (no watermark)
app.post('/api/download', async (req, res) => {
  const { url } = req.body;

  if (!url || !url.includes('tiktok.com')) {
    return res.status(400).json({
      success: false,
      error: 'Masukkan link video TikTok yang valid (contoh: https://www.tiktok.com/@user/video/...)'
    });
  }

  try {
    const apiUrl = `https://www.tikwm.com/api/?url=${encodeURIComponent(url.trim())}&hd=1`;
    const response = await fetch(apiUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
      }
    });

    const data = await response.json();

    if (data.code !== 0 || !data.data) {
      return res.status(404).json({
        success: false,
        error: data.msg || 'Video tidak ditemukan atau bersifat privat.'
      });
    }

    const video = data.data;
    return res.json({
      success: true,
      data: {
        id: video.id,
        title: video.title || 'TikTok Video',
        author: video.author?.nickname || video.author?.unique_id || 'TikTok Creator',
        avatar: video.author?.avatar || '',
        cover: video.cover,
        play: video.play,         // No watermark MP4
        hdplay: video.hdplay,     // HD No watermark MP4 (if available)
        music: video.music,       // Audio MP3
        duration: video.duration
      }
    });
  } catch (err) {
    console.error('Download API Error:', err);
    return res.status(500).json({
      success: false,
      error: 'Gagal mengambil data video. Silakan coba lagi.'
    });
  }
});

// Proxy endpoint to force browser download into Downloads folder
app.get('/api/file', async (req, res) => {
  const { url, filename } = req.query;
  if (!url) {
    return res.status(400).send('URL is required');
  }

  try {
    const response = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
      }
    });

    if (!response.ok) {
      return res.status(response.status).send('Gagal mengunduh file');
    }

    const safeName = (filename || 'qlipz-save-video.mp4').replace(/[^a-zA-Z0-9._-]/g, '_');
    const contentType = response.headers.get('content-type') || 'application/octet-stream';

    res.setHeader('Content-Disposition', `attachment; filename="${safeName}"`);
    res.setHeader('Content-Type', contentType);

    const arrayBuffer = await response.arrayBuffer();
    res.send(Buffer.from(arrayBuffer));
  } catch (err) {
    console.error('File Proxy Error:', err);
    res.status(500).send('Terjadi kesalahan saat mengunduh file.');
  }
});

app.listen(PORT, () => {
  console.log(`Qlipz Save server berjalan di http://localhost:${PORT}`);
});

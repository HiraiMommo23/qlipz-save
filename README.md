# Qlipz Save — Multi-Platform Video Downloader (White-Label)

Website downloader video semua platform dengan desain **Dark Glassmorphism**, mendukung download langsung (MP4, HD, MP3), multi-bahasa, FAQ SEO, dan slot iklan siap pakai.

## Platform yang Didukung
Satu kolom tempel link, platform terdeteksi otomatis:
TikTok (tanpa watermark, via TikWM), YouTube & Shorts, Instagram, Facebook,
X (Twitter), Reddit, Pinterest, Vimeo, Twitch, SoundCloud, Snapchat,
Dailymotion, Bilibili, Tumblr, dan VK (via instance Cobalt gratis).

## Konfigurasi Provider (Opsional)
Platform selain TikTok memakai instance Cobalt komunitas gratis. Instance
bisa berganti/mati sewaktu-waktu; daftarnya bisa dioverride lewat environment
variable di Vercel:

- `COBALT_INSTANCES` — daftar URL instance dipisah koma, dicoba berurutan.
- `COBALT_API_KEY` — hanya jika memakai instance Cobalt milik sendiri.

## Cara Ganti Nama Brand & Email
Cukup edit 1 file: `public/config.js`
```js
window.APP_CONFIG = {
  brandName: 'NamaBrandKamu',
  footerBrand: 'NamaBrandKamu',
  contactEmail: 'email@domainkamu.com',
  year: '2026'
};
```

## Cara Pasang Kode Iklan
Buka `public/index.html` lalu cari komentar:
- `<!-- Tempel kode iklan Top Anchor / Sticky di sini -->`
- `<!-- Tempel kode iklan di bawah hasil download di sini -->`
- `<!-- Tempel kode iklan AdSense / Adsterra / Monetag di sini -->`

## Cara Menjalankan Lokal
```bash
npm install
npm start
```
Buka `http://localhost:3000`.

## Deploy ke Vercel
Push repository ke GitHub, lalu **Import** di [vercel.com](https://vercel.com) dan klik **Deploy**.

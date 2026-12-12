# Qlipz Save — TikTok Video Downloader (White-Label)

Website downloader video TikTok tanpa watermark dengan desain **Dark Glassmorphism**, mendukung download langsung (MP4, HD, MP3), multi-bahasa (ID/EN), FAQ SEO, dan slot iklan siap pakai.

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

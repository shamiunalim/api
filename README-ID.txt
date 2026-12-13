MAX-X'TREEM API — GITHUB PAGES EDITION
======================================

VERSI INI TIDAK MEMERLUKAN RENDER / NODE.JS / DATABASE.

CARA UPLOAD KE GITHUB:
1. Buat repository baru di GitHub, misalnya max-xtreem-api.
2. Ekstrak ZIP ini.
3. Upload SEMUA ISI folder hasil ekstrak ke halaman utama repository (root), bukan folder luarnya.
4. Buka repository > Settings > Pages.
5. Pada "Build and deployment", pilih "Deploy from a branch".
6. Branch: main. Folder: /(root). Tekan Save.
7. Tunggu beberapa menit. Buka URL Pages yang diberikan GitHub.

CARA PAKAI:
1. Buka website GitHub Pages.
2. Pilih menu Fake Call Maker.
3. Pilih foto, isi nama dan durasi.
4. Pilih masa simpan link: 1, 6, 24, atau 48 jam.
5. Tekan Generate & Upload.
6. Setelah berhasil, salin URL file atau buka URL preview.

CARA KERJA:
- JavaScript Canvas membuat gambar PNG di browser.
- PNG diunggah ke API resmi TempFile.org: https://tempfile.org/api/upload/local
- Website menampilkan URL halaman file dan URL preview gambar.
- TempFile menghapus file otomatis sesuai masa simpan yang dipilih.

PENTING:
1. GitHub Pages hanya meng-host website statis. Ini BUKAN backend REST API Node.js.
2. API Key MAX-XTREEM-2026 hanya ditampilkan sebagai key default/label di dashboard. TempFile.org tidak memakai key itu. Karena kode website publik, key ini bukan rahasia dan bukan sistem keamanan.
3. TempFile.org menyatakan link file adalah halaman file, bukan direct-download URL seperti /dl/. URL preview gambar tersedia dengan pola /{fileId}/preview.
4. File di TempFile bersifat sementara, maksimal 48 jam, dan tunduk pada batas penggunaan layanan.
5. Untuk dipanggil langsung oleh bot Baileys melalui endpoint /api/fakecall dan mendapat respons JSON/PNG, tetap diperlukan backend yang menjalankan server. GitHub Pages tidak bisa menjalankan Node.js.
6. Jika browser menolak upload karena jaringan/CORS atau layanan sedang bermasalah, proses upload akan menampilkan pesan gagal.

Tidak ada API key rahasia, password, atau akun yang diperlukan pada website ini.

# MAX-X'TREEM API

Node.js API Key dashboard + Fake Call Maker. Siap di-upload ke GitHub dan di-deploy ke hosting Node.js seperti Render.

## Fitur

- Dashboard admin untuk membuat API Key unik per user.
- API Key disimpan sebagai SHA-256 hash, bukan teks asli.
- Cabut API Key dan hapus user.
- Endpoint `/api/test`.
- Endpoint `/fakecall` menghasilkan gambar PNG 720 × 1280.
- Penyimpanan JSON pada folder `DATA_DIR`.
- Validasi URL gambar HTTPS, batas ukuran 8 MB, timeout, dan penolakan alamat IP privat.

## Persyaratan

- Node.js 20 atau lebih baru.
- Hosting yang mendukung Node.js.
- Untuk hosting dengan filesystem sementara, gunakan persistent disk dan atur `DATA_DIR`.

## Jalankan lokal di Termux

```bash
pkg update -y
pkg install nodejs-lts git -y
cd max-xtreem-api
npm install
```

Salin `.env.example` menjadi `.env`, lalu atur `ADMIN_PASSWORD`. Node.js tidak membaca `.env` secara otomatis; jalankan dengan environment variable, misalnya:

```bash
export ADMIN_PASSWORD='ganti-dengan-password-panjang'
export DATA_DIR="$PWD/data"
npm start
```

Buka `http://127.0.0.1:8080`.

Catatan: dependency `sharp` menyediakan binary prebuilt untuk platform hosting umum. Dukungan Android/Termux dapat berbeda. Jika `npm install` gagal di Termux, deploy melalui hosting Linux atau gunakan komputer/CI untuk pengujian; source ini ditujukan untuk hosting Node.js online.

## Upload ke GitHub

Buat repository baru di GitHub, lalu dari folder proyek:

```bash
git init
git add .
git commit -m "Initial MAX-X'TREEM API"
git branch -M main
git remote add origin https://github.com/USERNAME/REPOSITORY.git
git push -u origin main
```

Ganti `USERNAME` dan `REPOSITORY` sesuai repository milikmu.

Jangan upload `.env`, password admin, API Key, atau folder data. `.gitignore` sudah mengecualikan file tersebut.

## Deploy ke Render

1. Push source code ke GitHub.
2. Masuk ke Render dan pilih **New > Blueprint**.
3. Hubungkan repository GitHub.
4. Render membaca `render.yaml` dan membuat web service.
5. Periksa Environment: `ADMIN_PASSWORD` harus memiliki nilai rahasia yang kuat. Blueprint meng-generate nilainya.
6. Deploy dan buka URL service Render.
7. Buka dashboard, masukkan nilai `ADMIN_PASSWORD` dari Environment Render.

`render.yaml` mengonfigurasi persistent disk pada `/var/data` agar database JSON tetap tersimpan saat service restart. Persistent disk biasanya membutuhkan paket berbayar; cek harga dan ketersediaan Render sebelum deploy. Jika paket hosting tidak mendukung disk persisten, gunakan database eksternal atau storage persisten.

## Endpoint

### Health check

```http
GET /health
```

### Buat API Key

Admin only:

```http
POST /admin/create
x-admin-password: PASSWORD_ADMIN
Content-Type: application/json

{"username":"User1"}
```

API Key mentah hanya ditampilkan satu kali pada response. Simpan dengan aman.

### Daftar user

```http
GET /admin/users
x-admin-password: PASSWORD_ADMIN
```

### Cabut API Key

```http
POST /admin/revoke
x-admin-password: PASSWORD_ADMIN
Content-Type: application/json

{"id":"USER_ID"}
```

### Uji API Key

```http
GET /api/test
x-api-key: API_KEY_USER
```

### Fake Call Maker

```http
GET /fakecall?url=https%3A%2F%2Fexample.com%2Fphoto.jpg&nama=ADEE&waktu=15%3A42
x-api-key: API_KEY_USER
```

Response sukses berupa `image/png`. Contoh curl:

```bash
curl -G "https://YOUR-SERVICE.onrender.com/fakecall" \
  -H "x-api-key: API_KEY_USER" \
  --data-urlencode "url=https://example.com/photo.jpg" \
  --data-urlencode "nama=ADEE ❤️" \
  --data-urlencode "waktu=15:42" \
  --output fakecall.png
```

Untuk testing lokal saja, kamu boleh mengatur `DEMO_API_KEY=123`. Jangan gunakan key sederhana ini pada server publik.

## Keamanan dan batasan

- Jangan menaruh password admin atau API Key di repository publik.
- API Key user hanya ditampilkan saat dibuat. Jika hilang, cabut key lama dan buat key baru.
- Gunakan HTTPS hosting.
- Batasi akses dashboard admin dan rotasi password bila bocor.
- Endpoint menerima URL HTTPS publik saja dan menolak alamat IP privat/lokal. Untuk sistem berisiko tinggi, gunakan egress firewall/proxy yang membatasi tujuan jaringan; pemeriksaan DNS aplikasi saja bukan perlindungan SSRF sempurna.
- Data JSON cocok untuk proyek kecil/satu instance. Untuk banyak instance atau trafik tinggi, pindahkan data ke database terkelola seperti PostgreSQL.
- API ini membuat gambar ilustrasi Fake Call; jangan gunakan untuk menyamar sebagai panggilan atau bukti komunikasi nyata.

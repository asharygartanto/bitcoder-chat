# dev_run.md — Panduan Running Lokal Tanpa Docker

## Prasyarat

Install di komputer Anda:

| Software | Versi | Download |
|----------|-------|----------|
| Node.js | 22.x | https://nodejs.org/ |
| PostgreSQL | 16.x | https://www.postgresql.org/download/windows/ |

Cek versi:
```powershell
node --version
npm --version
psql --version
```

---

## Step 1 — Setup PostgreSQL

### Install PostgreSQL

Download dan install PostgreSQL 16 dari link di atas. Saat instalasi:
- Set password untuk user `postgres` (catat password ini)
- Port default: `5432` (jangan diubah)
- Centang pgAdmin jika ingin GUI

### Buat Database

Buka **pgAdmin** atau **Command Prompt**:

```powershell
# Login sebagai postgres
psql -U postgres
```

Di dalam psql, jalankan:

```sql
CREATE USER chatbitcoder WITH ENCRYPTED PASSWORD 'chatbitcoder';
CREATE DATABASE chatbitcoder OWNER chatbitcoder;
GRANT ALL PRIVILEGES ON DATABASE chatbitcoder TO chatbitcoder;
\q
```

Verifikasi:

```powershell
psql -U chatbitcoder -d chatbitcoder -h localhost -c "SELECT 1;"
# Masukkan password: chatbitcoder
# Harus return: ?column?
#                   1
```

---

## Step 2 — Buat File `.env`

```powershell
cd D:\Anto\bitcoder5
copy .env.example .env
```

Edit file `.env` dengan editor apapun (VS Code, Notepad, dll):

```env
NODE_ENV=development
PORT=3000
APP_URL=http://localhost:3000

DATABASE_URL=postgresql://chatbitcoder:chatbitcoder@localhost:5432/chatbitcoder?schema=public

GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=

JWT_SECRET=dev-secret-key-change-in-production-1234567890
JWT_EXPIRES_IN=7d

AI_API_KEY=your-bitcoder-api-key
AI_API_BASE_URL=https://api.bitcoder.ai/v1
AI_MODEL=bitcoder-chat
AI_MAX_TOKENS=4096
AI_TEMPERATURE=0.7
```

> **PENTING**: `AI_API_KEY` wajib diisi agar AI bisa merespons. Google OAuth biarkan kosong.

---

## Step 3 — Install Dependencies

```powershell
cd D:\Anto\bitcoder5
npm install
```

Tunggu sampai selesai. Akan ada proses `prisma generate` otomatis via postinstall.

---

## Step 4 — Migrasi Database

```powershell
npx prisma migrate dev --name init
```

Ini akan membuat semua tabel: `User`, `ChatSession`, `ChatMessage`, `TokenUsage`.

Verifikasi tabel berhasil dibuat:

```powershell
psql -U chatbitcoder -d chatbitcoder -h localhost -c "\dt"
```

Harus muncul:

```
 public | ChatMessage  | table | chatbitcoder
 public | ChatSession  | table | chatbitcoder
 public | TokenUsage   | table | chatbitcoder
 public | User         | table | chatbitcoder
 public | _prisma_migrations | table | chatbitcoder
```

---

## Step 5 — Jalankan Aplikasi

```powershell
npm run start:dev
```

Output yang diharapkan:

```
[Nest] 12345  - 04/09/2026     Nest application successfully started
```

Buka browser: **http://localhost:3000**

---

## Step 6 — Test Fitur

### 6.1 Chat Tanpa Login

1. Buka http://localhost:3000
2. Langsung ketik pesan di kolom input
3. Akan muncul badge "5 pertanyaan tersisa"
4. Kirim 5 pesan → muncul popup "Batas Tercapai"
5. Klik "Nanti saja" → input disabled

### 6.2 Dev Login (Tanpa Google)

1. Buka http://localhost:3000/api/auth/dev-login
2. Masukkan nama dan email (sudah terisi default)
3. Klik "Login"
4. Redirect ke halaman utama, sudah login

### 6.3 Chat Dengan Login

1. Setelah dev login, kirim pesan
2. Pesan tersimpan ke database
3. Sidebar menampilkan sesi chat
4. Kirim beberapa pesan → judul sesi otomatis berubah
5. Klik sesi lain di sidebar → load pesan-pesan sebelumnya

### 6.4 Riwayat Chat

1. Kirim beberapa pesan di beberapa sesi berbeda
2. Klik "New Chat" (tombol + di sidebar)
3. Sidebar menampilkan riwayat dengan grouping: Hari ini, Kemarin, dll
4. Hover sesi → muncul tombol hapus (X)
5. Klik X → sesi terhapus

### 6.5 Penggunaan Token

1. Klik ikon bar chart di top bar (hanya muncul setelah login)
2. Lihat summary: total permintaan, total token, dll
3. Ubah filter: Hari Ini, 7 Hari, Bulan Ini, Kustom
4. Tabel daily breakdown dan detail per request

### 6.6 Guest Refresh Reset

1. Tanpa login, kirim 3 pesan → badge "2 pertanyaan tersisa"
2. Refresh browser (F5)
3. Counter reset ke 5 lagi

---

## Command Penting

```powershell
# Jalankan development (auto-reload)
npm run start:dev

# Build production
npm run build

# Jalankan production build
npm run start:prod

# Reset database (hapus semua data!)
npx prisma migrate reset

# Lihat database di browser GUI
npx prisma studio
# Buka http://localhost:5555

# Cek data manual
psql -U chatbitcoder -d chatbitcoder -h localhost -c "SELECT * FROM \"User\";"
psql -U chatbitcoder -d chatbitcoder -h localhost -c "SELECT * FROM \"ChatSession\" ORDER BY \"updatedAt\" DESC LIMIT 5;"
psql -U chatbitcoder -d chatbitcoder -h localhost -c "SELECT * FROM \"ChatMessage\" ORDER BY \"createdAt\" DESC LIMIT 10;"
psql -U chatbitcoder -d chatbitcoder -h localhost -c "SELECT * FROM \"TokenUsage\" ORDER BY \"createdAt\" DESC LIMIT 10;"

# Hapus semua data token usage
psql -U chatbitcoder -d chatbitcoder -h localhost -c "TRUNCATE TABLE \"TokenUsage\";"

# Hapus semua data (semua tabel)
psql -U chatbitcoder -d chatbitcoder -h localhost -c "TRUNCATE TABLE \"TokenUsage\", \"ChatMessage\", \"ChatSession\", \"User\" CASCADE;"
```

---

## Troubleshooting

### Error: `connect ECONNREFUSED 127.0.0.1:5432`

PostgreSQL tidak berjalan atau password salah.

```powershell
# Cek PostgreSQL service berjalan
# Buka Services (services.msc) → cari "postgresql-x64-16" → pastikan Running

# Atau via command:
pg_isready -h localhost -p 5432

# Jika tidak running:
# Services → klik kanan PostgreSQL → Start
```

### Error: `P1001` Can't reach database server

```powershell
# Cek .env DATABASE_URL
# Pastikan password cocok
# Pastikan port 5432 tidak dipakai aplikasi lain
netstat -ano | findstr :5432
```

### Error: `EADDRINUSE` port 3000 sudah dipakai

```powershell
# Cek apa yang pakai port 3000
netstat -ano | findstr :3000

# Kill proses (ganti PID)
taskkill /PID 12345 /F

# Atau ganti PORT di .env
PORT=3001
```

### Google Strategy error saat startup

```powershell
# Pastikan di .env:
NODE_ENV=development

# Saat development, Google OAuth tidak wajib
# Jika masih error, pastikan GOOGLE_CLIENT_ID dan GOOGLE_CLIENT_SECRET kosong
```

### AI tidak merespons / error 500

```powershell
# Pastikan AI_API_KEY terisi dan valid di .env
# Test API manual (PowerShell):
$headers = @{ "Content-Type" = "application/json"; "Authorization" = "Bearer YOUR_API_KEY" }
$body = '{"model":"bitcoder-chat","messages":[{"role":"user","content":"Hello"}],"max_tokens":50}'
Invoke-RestMethod -Uri "https://api.bitcoder.ai/v1/chat/completions" -Method POST -Headers $headers -Body $body
```

### Prisma client error

```powershell
# Regenerate
npx prisma generate

# Jika masih error, hapus dan ulangi
Remove-Item -Recurse -Force node_modules/.prisma
npm install
npx prisma generate
```

---

## Perintah NPM yang Tersedia

| Perintah | Fungsi |
|----------|--------|
| `npm run start:dev` | Jalankan dengan auto-reload |
| `npm run start:prod` | Jalankan production build |
| `npm run build` | Build TypeScript ke `dist/` |
| `npm run lint` | Jalankan ESLint |
| `npm run typecheck` | Cek TypeScript types |
| `npm run prisma:generate` | Generate Prisma client |
| `npm run prisma:migrate` | Jalankan migrasi production |
| `npm run prisma:migrate:dev` | Buat migrasi baru (dev) |

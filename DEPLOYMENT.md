# DEPLOYMENT GUIDE — chat.bitcoder
## Deploy ke chat.gartanto.site

---

## DAFTAR ISI

**— LOKAL (Development) —**
0. [Testing Lokal Tanpa Google OAuth](#0-testing-lokal-tanpa-google-oauth)

**— PRODUCTION —**
1. [Prasyarat Server](#1-prasyarat-server)
2. [Setup DNS](#2-setup-dns)
3. [Install Dependencies di Server](#3-install-dependencies-di-server)
4. [Setup Google OAuth](#4-setup-google-oauth)
5. [Clone & Build Project](#5-clone--build-project)
6. [Konfigurasi Environment](#6-konfigurasi-environment)
7. [Setup PostgreSQL](#7-setup-postgresql)
8. [Database Migration](#8-database-migration)
9. [SSL Certificate (Let's Encrypt)](#9-ssl-certificate-lets-encrypt)
10. [Konfigurasi Nginx](#10-konfigurasi-nginx)
11. [Jalankan dengan PM2](#11-jalankan-dengan-pm2)
12. [Verifikasi Deployment](#12-verifikasi-deployment)
13. [Alternatif: Docker Deployment](#13-alternatif-docker-deployment)
14. [Maintenance & Monitoring](#14-maintenance--monitoring)
15. [Troubleshooting](#15-troubleshooting)

---

## 0. Testing Lokal Tanpa Google OAuth

> Bagian ini menjelaskan cara menjalankan chat.bitcoder di komputer lokal Anda untuk testing, **TANPA perlu setup Google OAuth**. Anda hanya membutuhkan Node.js dan PostgreSQL.

### 0.1 Prasyarat Lokal

Pastikan terinstall di komputer Anda:
- **Node.js 22** — [Download](https://nodejs.org/)
- **PostgreSQL 16** — [Download](https://www.postgresql.org/download/) atau gunakan Docker
- **Git**

Cek versi:
```bash
node --version    # v22.x.x
npm --version     # 10.x.x
psql --version    # psql 16.x
```

### 0.2 Setup Database Lokal

**Opsi A: PostgreSQL langsung install**

```bash
# Masuk ke psql
psql -U postgres

# Jalankan:
CREATE USER chatbitcoder WITH ENCRYPTED PASSWORD 'chatbitcoder';
CREATE DATABASE chatbitcoder OWNER chatbitcoder;
GRANT ALL PRIVILEGES ON DATABASE chatbitcoder TO chatbitcoder;
\q
```

**Opsi B: Docker (paling mudah)**

```bash
# Di folder project
docker compose -f docker-compose.dev.yml up -d
```

Ini akan menjalankan PostgreSQL di port 5432 dengan:
- User: `chatbitcoder`
- Password: `chatbitcoder`
- Database: `chatbitcoder`

Cek berjalan:
```bash
docker compose -f docker-compose.dev.yml ps
```

### 0.3 Buat File `.env` untuk Development

```bash
cd D:\Anto\bitcoder5    # atau folder project Anda

# Copy template
cp .env.example .env
```

Edit file `.env`, ganti isinya menjadi:

```env
# === DEVELOPMENT CONFIG ===
NODE_ENV=development
PORT=3000
APP_URL=http://localhost:3000

# PostgreSQL lokal
DATABASE_URL=postgresql://chatbitcoder:chatbitcoder@localhost:5432/chatbitcoder?schema=public

# Google OAuth — BIARKAN KOSONG untuk dev
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=

# JWT — gunakan secret apa saja untuk dev
JWT_SECRET=dev-secret-key-change-in-production-1234567890
JWT_EXPIRES_IN=7d

# Bitcoder AI API — ISI dengan API key Anda
AI_API_KEY=your-bitcoder-api-key
AI_API_BASE_URL=https://api.bitcoder.ai/v1
AI_MODEL=bitcoder-chat
AI_MAX_TOKENS=4096
AI_TEMPERATURE=0.7
```

> **PENTING**: `AI_API_KEY` harus diisi dengan API key yang valid agar AI bisa merespons. Jika belum punya, chat akan error tapi UI tetap bisa ditest.

### 0.4 Install Dependencies & Migrasi Database

```bash
# Install semua dependencies
npm install

# Generate Prisma client
npx prisma generate

# Jalankan migrasi (buat tabel)
npx prisma migrate dev --name init

# Verifikasi tabel
psql -U chatbitcoder -d chatbitcoder -h localhost -c "\dt"
# Jika pakai Docker:
# docker compose -f docker-compose.dev.yml exec postgres psql -U chatbitcoder -d chatbitcoder -c "\dt"
```

### 0.5 Jalankan Aplikasi

```bash
# Mode development (auto-reload saat edit file)
npm run start:dev
```

Atau jika ingin build dulu:

```bash
npm run build
npm run start:prod
```

Buka browser: **http://localhost:3000**

### 0.6 Login Tanpa Google (Dev Login)

Saat `NODE_ENV=development`, tersedia halaman dev login yang **tidak memerlukan Google OAuth**.

1. Buka **http://localhost:3000/api/auth/dev-login**
2. Masukkan nama dan email (sudah terisi default)
3. Klik **Login**
4. Anda akan di-redirect ke halaman chat, sudah terautentikasi

Halaman ini **TIDAK tersedia** di production (`NODE_ENV=production`).

### 0.7 Fitur yang Bisa Ditest

| Fitur | Cara Test |
|-------|-----------|
| **Chat tanpa login** | Langsung ketik pesan, max 5 pertanyaan |
| **Guest limit** | Kirim 5 pesan tanpa login → muncul popup login |
| **Dev login** | Buka `/api/auth/dev-login` → login dengan email |
| **Chat dengan login** | Setelah dev login, kirim pesan → tersimpan di riwayat |
| **Riwayat chat** | Login → kirim beberapa pesan → cek sidebar |
| **Hapus sesi** | Hover sesi di sidebar → klik tombol X |
| **Token usage** | Login → klik ikon bar chart di topbar |
| **Penggunaan harian** | Di halaman usage, ubah filter ke "Hari Ini" |
| **Responsive** | Resize browser ke ukuran mobile |
| **Refresh = reset guest** | Chat 3x tanpa login → refresh → counter reset |

### 0.8 Struktur Data di Database

Untuk cek data langsung:

```bash
# Lihat semua user
psql -U chatbitcoder -d chatbitcoder -h localhost -c "SELECT * FROM \"User\";"

# Lihat semua sesi chat
psql -U chatbitcoder -d chatbitcoder -h localhost -c "SELECT * FROM \"ChatSession\";"

# Lihat semua pesan
psql -U chatbitcoder -d chatbitcoder -h localhost -c "SELECT * FROM \"ChatMessage\" ORDER BY \"createdAt\" DESC LIMIT 10;"

# Lihat penggunaan token
psql -U chatbitcoder -d chatbitcoder -h localhost -c "SELECT * FROM \"TokenUsage\" ORDER BY \"createdAt\" DESC LIMIT 10;"

# Lihat penggunaan token per IP (guest)
psql -U chatbitcoder -d chatbitcoder -h localhost -c "SELECT \"ipAddress\", COUNT(*) as requests, SUM(\"totalTokens\") as tokens FROM \"TokenUsage\" WHERE \"isGuest\" = true GROUP BY \"ipAddress\";"
```

### 0.9 Troubleshooting Lokal

**Error: `ECONNREFUSED` database**
```bash
# Cek PostgreSQL berjalan
# Jika Docker:
docker compose -f docker-compose.dev.yml ps
docker compose -f docker-compose.dev.yml up -d

# Jika install langsung:
pg_isready -h localhost -p 5432
```

**Error: `P1001` Can't reach database server**
```bash
# Pastikan .env DATABASE_URL benar
# Pastikan PostgreSQL berjalan
# Pastikan password cocok
```

**Error: Google Strategy crash**
```bash
# Pastikan NODE_ENV=development di .env
# Saat development, Google OAuth tidak wajib
```

**AI tidak merespons**
```bash
# Pastikan AI_API_KEY terisi dengan valid key
# Cek API manual:
curl -X POST https://api.bitcoder.ai/v1/chat/completions ^
  -H "Content-Type: application/json" ^
  -H "Authorization: Bearer YOUR_API_KEY" ^
  -d "{\"model\":\"bitcoder-chat\",\"messages\":[{\"role\":\"user\",\"content\":\"Hello\"}],\"max_tokens\":50}"
```

**Hapus semua data (fresh start)**
```bash
npx prisma migrate reset
# Ini akan menghapus semua data dan menjalankan ulang migrasi
```

---

## 1. Prasyarat Server

Minimum requirements:
- **OS**: Ubuntu 22.04 LTS atau lebih baru
- **RAM**: 2 GB minimum (4 GB recommended)
- **Storage**: 20 GB minimum
- **CPU**: 2 vCPU minimum
- **Akses**: Root atau sudo user

---

## 2. Setup DNS

Tambahkan DNS record di domain registrar Anda (tempat Anda mengelola gartanto.site):

```
Type:  A
Name:  chat
Value: IP_ADDRESS_SERVER_ANDA
TTL:   300
```

Verifikasi propagasi DNS:

```bash
dig chat.gartanto.site +short
# Harus mengembalikan IP server Anda
```

---

## 3. Install Dependencies di Server

SSH ke server Anda:

```bash
ssh root@IP_SERVER_ANDA
```

### Update sistem

```bash
sudo apt update && sudo apt upgrade -y
```

### Install Node.js 22

```bash
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt install -y nodejs
node --version   # v22.x.x
npm --version    # 10.x.x
```

### Install PM2

```bash
sudo npm install -g pm2
```

### Install PostgreSQL 16

```bash
sudo sh -c 'echo "deb http://apt.postgresql.org/pub/repos/apt $(lsb_release -cs)-pgdg main" > /etc/apt/sources.list.d/pgdg.list'
curl -fsSL https://www.postgresql.org/media/keys/ACCC4CF8.asc | sudo gpg --dearmor -o /etc/apt/trusted.gpg.d/postgresql.gpg
sudo apt update
sudo apt install -y postgresql-16
```

### Install Nginx

```bash
sudo apt install -y nginx
```

### Install Certbot (SSL)

```bash
sudo apt install -y certbot python3-certbot-nginx
```

### Install Git

```bash
sudo apt install -y git
```

---

## 4. Setup Google OAuth

1. Buka [Google Cloud Console](https://console.cloud.google.com/)
2. Buat project baru atau pilih project yang ada
3. Pergi ke **APIs & Services > Credentials**
4. Klik **Create Credentials > OAuth client ID**
5. Application type: **Web application**
6. Name: `chat.bitcoder`
7. Authorized JavaScript origins:
   - `https://chat.gartanto.site`
8. Authorized redirect URIs:
   - `https://chat.gartanto.site/api/auth/google/callback`
9. Klik **Create**
10. **Salin Client ID dan Client Secret** — ini akan dimasukkan ke `.env`

---

## 5. Clone & Build Project

```bash
# Buat direktori aplikasi
sudo mkdir -p /opt/chat-bitcoder
sudo chown $USER:$USER /opt/chat-bitcoder

# Clone dari repository (sesuaikan dengan repo Anda)
cd /opt/chat-bitcoder
git clone YOUR_REPO_URL .

# Install dependencies
npm ci

# Build project
npm run build
```

---

## 6. Konfigurasi Environment

```bash
cd /opt/chat-bitcoder

# Salin template
cp .env.example .env

# Edit file .env
nano .env
```

Isi semua nilai berikut:

```env
# Application
NODE_ENV=production
PORT=3000
APP_URL=https://chat.gartanto.site

# PostgreSQL — GANTI PASSWORD INI!
DATABASE_URL=postgresql://chatbitcoder:PASSWORD_AMAN_ANDA@localhost:5432/chatbitcoder?schema=public

# Google OAuth — dari step 4
GOOGLE_CLIENT_ID=xxxxxxxxxxxx.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=GOCSPX-xxxxxxxxxxxx

# JWT — Generate dengan: openssl rand -base64 64
JWT_SECRET=OUTPUT_DARI_OPENSSL_RAND
JWT_EXPIRES_IN=7d

# Bitcoder AI API
AI_API_KEY=your-bitcoder-api-key
AI_API_BASE_URL=https://api.bitcoder.ai/v1
AI_MODEL=bitcoder-chat
AI_MAX_TOKENS=4096
AI_TEMPERATURE=0.7
```

Generate JWT secret yang aman:

```bash
openssl rand -base64 64
```

**PENTING**: Set permission file `.env` agar hanya bisa dibaca oleh owner:

```bash
chmod 600 .env
```

---

## 7. Setup PostgreSQL

```bash
# Masuk ke PostgreSQL shell
sudo -u postgres psql

# Di dalam psql, jalankan:
CREATE USER chatbitcoder WITH ENCRYPTED PASSWORD 'PASSWORD_AMAN_ANDA';
CREATE DATABASE chatbitcoder OWNER chatbitcoder;
GRANT ALL PRIVILEGES ON DATABASE chatbitcoder TO chatbitcoder;
\q
```

Verifikasi koneksi:

```bash
psql -U chatbitcoder -d chatbitcoder -h localhost -c "SELECT 1;"
# Masukkan password saat diminta
```

Pastikan di file `.env` nilai `DATABASE_URL` menggunakan password yang sama.

---

## 8. Database Migration

```bash
cd /opt/chat-bitcoder

# Generate Prisma client
npx prisma generate

# Jalankan migrasi
npx prisma migrate deploy

# Verifikasi tabel
psql -U chatbitcoder -d chatbitcoder -h localhost -c "\dt"
```

---

## 9. SSL Certificate (Let's Encrypt)

```bash
# Pastikan Nginx berjalan
sudo systemctl start nginx

# Dapatkan sertifikat SSL
sudo certbot --nginx -d chat.gartanto.site

# Ikuti prompt:
# - Masukkan email Anda
# - Setujui terms of service
# - Pilih redirect HTTP ke HTTPS (Yes)

# Verifikasi auto-renewal
sudo certbot renew --dry-run
```

---

## 10. Konfigurasi Nginx

```bash
# Salin konfigurasi Nginx
sudo cp /opt/chat-bitcoder/nginx/chat.gartanto.site.conf /etc/nginx/sites-available/chat.gartanto.site

# Buat symlink
sudo ln -sf /etc/nginx/sites-available/chat.gartanto.site /etc/nginx/sites-enabled/

# Hapus default config (opsional)
sudo rm -f /etc/nginx/sites-enabled/default

# Test konfigurasi
sudo nginx -t

# Reload Nginx
sudo systemctl reload nginx
```

---

## 11. Jalankan dengan PM2

```bash
cd /opt/chat-bitcoder

# Jalankan aplikasi
pm2 start ecosystem.config.js

# Simpan konfigurasi PM2
pm2 save

# Set PM2 untuk auto-start saat reboot
pm2 startup
# PM2 akan mengeluarkan perintah sudo — jalankan perintah tersebut

# Verifikasi aplikasi berjalan
pm2 status
pm2 logs chat-bitcoder
```

Perintah PM2 yang berguna:

```bash
pm2 restart chat-bitcoder     # Restart
pm2 stop chat-bitcoder        # Stop
pm2 logs chat-bitcoder        # Lihat logs
pm2 monit                     # Monitor CPU/RAM
```

---

## 12. Verifikasi Deployment

### Cek aplikasi berjalan

```bash
curl -I http://localhost:3000
# Harus return 200 OK
```

### Cek dari browser

1. Buka `https://chat.gartanto.site`
2. Harus menampilkan halaman chat dengan logo "chat.bitcoder"
3. Klik "Login dengan Google" → harus redirect ke Google OAuth
4. Setelah login, sidebar harus menampilkan riwayat chat
5. Ketik pesan dan kirim → harus mendapat respons AI

### Cek health endpoint

```bash
curl http://localhost:3000/api/auth/me
# Harus return 401 (Unauthorized) jika belum login
```

---

## 13. Alternatif: Docker Deployment

Jika Anda lebih memilih Docker:

```bash
cd /opt/chat-bitcoder

# Buat file .env (sama seperti step 6)
cp .env.example .env
nano .env

# Tambahkan DB_PASSWORD ke .env
# DB_PASSWORD=PASSWORD_AMAN_ANDA

# Build dan jalankan
docker compose up -d

# Jalankan migrasi
docker compose exec app npx prisma migrate deploy

# Lihat logs
docker compose logs -f app
```

Pastikan di Nginx, proxy_pass mengarah ke `http://127.0.0.1:3000` (port yang sama).

---

## 14. Maintenance & Monitoring

### Update aplikasi

```bash
cd /opt/chat-bitcoder
git pull origin main
npm ci
npm run build
pm2 restart chat-bitcoder
```

### Backup database

```bash
# Buat backup
pg_dump -U chatbitcoder -d chatbitcoder -h localhost -F c -f /tmp/chatbitcoder-backup-$(date +%Y%m%d).dump

# Restore dari backup
pg_restore -U chatbitcoder -d chatbitcoder -h localhost /tmp/chatbitcoder-backup-YYYYMMDD.dump
```

### Setup backup otomatis (cron)

```bash
crontab -e
# Tambahkan baris berikut (backup harian jam 2 pagi):
0 2 * * * pg_dump -U chatbitcoder -d chatbitcoder -h localhost -F c -f /opt/backups/chatbitcoder-$(date +\%Y\%m\%d).dump
```

```bash
sudo mkdir -p /opt/backups
```

### Monitoring

```bash
# Install PM2 log rotation
pm2 install pm2-logrotate

# Setup monitoring (opsional)
pm2 install pm2-server-monit
```

---

## 15. Troubleshooting

### Aplikasi tidak bisa start

```bash
pm2 logs chat-bitcoder --lines 50
# Periksa error message
```

### Koneksi database gagal

```bash
# Cek PostgreSQL berjalan
sudo systemctl status postgresql

# Cek koneksi
psql -U chatbitcoder -d chatbitcoder -h localhost -c "SELECT 1;"

# Periksa .env DATABASE_URL
```

### Google OAuth gagal

1. Pastikan `GOOGLE_CLIENT_ID` dan `GOOGLE_CLIENT_SECRET` benar di `.env`
2. Pastikan redirect URI di Google Console: `https://chat.gartanto.site/api/auth/google/callback`
3. Pastikan `APP_URL` di `.env` = `https://chat.gartanto.site`

### SSL certificate error

```bash
# Renew manual
sudo certbot renew

# Check certificate
sudo certbot certificates
```

### AI tidak merespons

1. Pastikan `AI_API_KEY` valid
2. Cek `AI_API_BASE_URL` benar
3. Test API manual:

```bash
curl -X POST https://api.bitcoder.ai/v1/chat/completions \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer YOUR_API_KEY" \
  -d '{"model":"bitcoder-chat","messages":[{"role":"user","content":"Hello"}],"max_tokens":50}'
```

### Nginx 502 Bad Gateway

```bash
# Cek aplikasi berjalan
pm2 status

# Cek port 3000
sudo lsof -i :3000

# Restart aplikasi
pm2 restart chat-bitcoder
```

---

## Ringkasan Arsitektur

```
User Browser
    ↓ HTTPS
Nginx (Reverse Proxy + SSL)
    ↓ HTTP :3000
NestJS App (PM2 Cluster)
    ├── /api/auth/*       → Google OAuth + JWT + Dev Login
    ├── /api/chat/*       → Chat sessions & messages + streaming
    ├── /api/ai/*         → AI streaming/completion (guest & authed)
    ├── /api/usage/*      → Token usage statistics
    └── /*                → Static frontend (public/)
    ↓
PostgreSQL (chatbitcoder DB)
    ├── User              → Google OAuth / Dev users
    ├── ChatSession       → User chat sessions
    ├── ChatMessage       → User + assistant messages
    └── TokenUsage        → Token tracking per user/IP (guest+authed)
    ↓
Bitcoder AI API (External)
```

## API Endpoints

| Method | Path | Auth | Deskripsi |
|--------|------|------|-----------|
| GET | `/api/auth/google` | No | Mulai Google OAuth flow |
| GET | `/api/auth/google/callback` | No | Google OAuth callback |
| GET | `/api/auth/dev-login` | No | **Dev only** - Halaman login tanpa Google |
| POST | `/api/auth/dev-login` | No | **Dev only** - Proses login dev |
| GET | `/api/auth/me` | JWT | Info user yang login |
| GET | `/api/auth/logout` | No | Hapus cookie JWT |
| POST | `/api/chat/sessions` | JWT | Buat sesi chat baru |
| GET | `/api/chat/sessions` | JWT | Daftar semua sesi |
| GET | `/api/chat/sessions/:id` | JWT | Detail sesi + pesan |
| DELETE | `/api/chat/sessions/:id` | JWT | Hapus sesi |
| POST | `/api/chat/sessions/:id/stream` | JWT | Kirim pesan + stream response |
| POST | `/api/ai/guest/stream` | No* | AI streaming untuk guest (max 5/IP) |
| POST | `/api/ai/guest/complete` | No* | AI completion untuk guest |
| GET | `/api/ai/guest/remaining` | No | Sisa pertanyaan guest |
| GET | `/api/usage/me` | JWT | Penggunaan token user |
| GET | `/api/usage/guest` | JWT | Penggunaan token guest (semua IP) |
| GET | `/api/usage/all` | JWT | Semua penggunaan token |

*\* Rate limited: max 5 request per IP, reset saat browser refresh*

## Port & Service Summary

| Service     | Port | Internal |
|-------------|------|----------|
| Nginx       | 80/443 | Public  |
| NestJS App  | 3000 | Localhost only |
| PostgreSQL  | 5432 | Localhost only |

---

**chat.bitcoder** — Powered by Bitcoder AI

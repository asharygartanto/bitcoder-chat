# Deployment Guide — chat.bitcoder (chat.gartanto.site)

## Arsitektur

```
Internet → Cloudflare (CDN + SSL + DDoS Protection) → Nginx (Port 80/443) → NestJS App (PM2 :3001) → PostgreSQL (:5432)
                                                                                  ↓
                                                                        Bitcoder AI API (External)
```

---

## Prasyarat

- VPS dengan OS Ubuntu 22.04 atau 24.04 LTS
- Domain `gartanto.site` sudah aktif di Cloudflare
- Akses SSH ke VPS (root)
- VPS IP: `VPS_IP` (ganti dengan IP Anda di semua langkah)

---

## Langkah 1: Login ke VPS

```bash
ssh root@VPS_IP
```

---

## Langkah 2: Update Sistem

```bash
apt update && apt upgrade -y
```

---

## Langkah 3: Buat User `chatbitcoder`

Jangan jalankan aplikasi sebagai root. Buat user khusus:

```bash
# Buat user
adduser chatbitcoder

# Isi password dan data (atau tekan Enter untuk skip)
# Full Name: Chat Bitcoder
# Other fields: kosongkan

# Beri akses sudo
usermod -aG sudo chatbitcoder

# Verifikasi
id chatbitcoder
```

> **PENTING:** Mulai dari Langkah 4, semua command dijalankan sebagai user `chatbitcoder` dengan prefix `sudo` untuk command yang butuh akses root. Kecuali yang secara eksplisit menyebutkan "sebagai root".

Switch ke user chatbitcoder:

```bash
su - chatbitcoder
```

---

## Langkah 3: Setup DNS di Cloudflare

Karena `gartanto.site` sudah aktif di Cloudflare, cukup **tambah DNS record** untuk subdomain `chat`.

### 3.1 Tambah DNS Record

1. Login https://dash.cloudflare.com
2. Pilih domain **gartanto.site**
3. Buka menu **DNS** → **Records**
4. Klik **Add record**
5. Tambahkan:

| Type | Name | Content   | Proxy status           | TTL  |
|------|------|-----------|------------------------|------|
| A    | chat | VPS_IP    | Proxied (orange cloud) | Auto |

> **PENTING:** Proxy status harus **ORANGE** (Proxied), bukan abu-abu. Ini mengaktifkan Cloudflare CDN + SSL + DDoS protection untuk `chat.gartanto.site`.

### 3.2 Verifikasi DNS

```bash
dig chat.gartanto.site +short
```

Harus mengembalikan IP Cloudflare (bukan IP VPS langsung).

### 3.3 Cek Konfigurasi SSL Cloudflare

Pastikan SSL mode sudah benar:

1. Di Cloudflare → **SSL/TLS** → **Overview**
2. Pilih **Full (strict)**

> Jika sebelumnya sudah setup Full (strict) untuk gartanto.site, ini otomatis berlaku untuk semua subdomain.

---

## Langkah 4: Install Node.js 22

```bash
sudo curl -fsSL https://deb.nodesource.com/setup_22.x | sudo bash -
sudo apt install -y nodejs

node --version
npm --version
```

---

## Langkah 5: Install PostgreSQL 16

```bash
sudo sh -c 'echo "deb http://apt.postgresql.org/pub/repos/apt $(lsb_release -cs)-pgdg main" > /etc/apt/sources.list.d/pgdg.list'
curl -fsSL https://www.postgresql.org/media/keys/ACCC4CF8.asc | sudo gpg --dearmor -o /etc/apt/trusted.gpg.d/postgresql.gpg
sudo apt update
sudo apt install -y postgresql-16
```

---

## Langkah 6: Setup Database

```bash
sudo -u postgres psql
```

Di dalam psql:

```sql
CREATE USER chatbitcoder WITH ENCRYPTED PASSWORD 'PASSWORD_AMAN_ANDA';
CREATE DATABASE chatbitcoder OWNER chatbitcoder;
GRANT ALL PRIVILEGES ON DATABASE chatbitcoder TO chatbitcoder;
\q
```

Verifikasi:

```bash
psql -U chatbitcoder -d chatbitcoder -h localhost -c "SELECT 1;"
```

---

## Langkah 7: Install PM2 & Nginx & Git

```bash
sudo npm install -g pm2
sudo apt install -y nginx git
```

---

## Langkah 8: Setup Firewall

```bash
sudo ufw allow OpenSSH
sudo ufw allow 'Nginx Full'
sudo ufw --force enable
sudo ufw status
```

---

## Langkah 9: Clone Project

```bash
cd /home/chatbitcoder
git clone https://github.com/YOUR_USERNAME/chat-bitcoder.git chat-bitcoder
cd chat-bitcoder
```

> **Catatan:** Jika repo belum ada di GitHub, upload manual dari komputer local:
> ```bash
> # Dari komputer local (PowerShell):
> scp -r D:\Anto\bitcoder5/* chatbitcoder@VPS_IP:/home/chatbitcoder/chat-bitcoder/
> ```

---

## Langkah 10: Konfigurasi Environment

```bash
cd /home/chatbitcoder/chat-bitcoder
cp .env.example .env
nano .env
```

Isi semua nilai:

```env
NODE_ENV=production
PORT=3001
APP_URL=https://chat.gartanto.site

DATABASE_URL=postgresql://chatbitcoder:PASSWORD_AMAN_ANDA@localhost:5432/chatbitcoder?schema=public

GOOGLE_CLIENT_ID=xxxxxxxxxxxx.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=GOCSPX-xxxxxxxxxxxx

JWT_SECRET=OUTPUT_DARI_OPENSSL_RAND
JWT_EXPIRES_IN=7d

AI_API_KEY=your-bitcoder-api-key
AI_API_BASE_URL=https://api.bitcoder.ai/v1
AI_MODEL=bitcoder-chat
AI_MAX_TOKENS=4096
AI_TEMPERATURE=1.0
```

Generate JWT secret:

```bash
openssl rand -base64 64
```

Set permission:

```bash
chmod 600 .env
```

---

## Langkah 11: Install Dependencies & Migrate

```bash
cd /home/chatbitcoder/chat-bitcoder

npm ci
npx prisma generate
npx prisma migrate deploy
```

Verifikasi tabel:

```bash
psql -U chatbitcoder -d chatbitcoder -h localhost -c "\dt"
```

---

## Langkah 12: Build & Jalankan

```bash
cd /home/chatbitcoder/chat-bitcoder

npm run build
pm2 start ecosystem.config.js
pm2 save
pm2 startup
```

PM2 akan mengeluarkan perintah `sudo` — jalankan perintah tersebut.

Verifikasi:

```bash
pm2 status
curl http://localhost:3001
```

---

## Langkah 13: Setup SSL Origin Certificate

Karena Cloudflare SSL mode **Full (strict)**, VPS perlu SSL certificate.

### 13.1 Buat Cloudflare Origin Certificate

1. Di Cloudflare → **SSL/TLS** → **Origin Server**
2. Klik **Create Certificate**
3. Pilih:
   - Private key type: **RSA (2048)**
   - Hostnames: `*.gartanto.site` (default sudah include semua subdomain)
   - Certificate Validity: **15 years**
4. Klik **Create**

### 13.2 Simpan Certificate di VPS

```bash
sudo mkdir -p /etc/nginx/ssl

# Paste Origin Certificate
sudo nano /etc/nginx/ssl/gartanto.site.pem

# Paste Private Key
sudo nano /etc/nginx/ssl/gartanto.site.key

# Set permission
sudo chmod 600 /etc/nginx/ssl/gartanto.site.key
sudo chmod 644 /etc/nginx/ssl/gartanto.site.pem
```

> **Note:** Jika Anda sudah pernah membuat Origin Certificate untuk `*.gartanto.site` saat deploy gartanto.site, **bisa dipakai ulang** untuk chat.gartanto.site. Tidak perlu buat baru.

---

## Langkah 14: Setup Nginx Reverse Proxy

```bash
sudo nano /etc/nginx/sites-available/chat.gartanto.site
```

Isi dengan:

```nginx
server {
    listen 80;
    server_name chat.gartanto.site;
    return 301 https://$host$request_uri;
}

server {
    listen 443 ssl http2;
    server_name chat.gartanto.site;

    ssl_certificate     /etc/nginx/ssl/gartanto.site.pem;
    ssl_certificate_key /etc/nginx/ssl/gartanto.site.key;

    ssl_protocols TLSv1.2 TLSv1.3;
    ssl_ciphers HIGH:!aNULL:!MD5;
    ssl_prefer_server_ciphers on;

    # Security headers
    add_header X-Frame-Options DENY always;
    add_header X-Content-Type-Options nosniff always;
    add_header X-XSS-Protection "1; mode=block" always;
    add_header Referrer-Policy strict-origin-when-cross-origin always;
    add_header Strict-Transport-Security "max-age=63072000; includeSubDomains; preload" always;

    # Real IP from Cloudflare
    set_real_ip_from 103.21.244.0/22;
    set_real_ip_from 103.22.200.0/22;
    set_real_ip_from 103.31.4.0/22;
    set_real_ip_from 104.16.0.0/13;
    set_real_ip_from 104.24.0.0/14;
    set_real_ip_from 108.162.192.0/18;
    set_real_ip_from 131.0.72.0/22;
    set_real_ip_from 141.101.64.0/18;
    set_real_ip_from 162.158.0.0/15;
    set_real_ip_from 172.64.0.0/13;
    set_real_ip_from 173.245.48.0/20;
    set_real_ip_from 188.114.96.0/20;
    set_real_ip_from 190.93.240.0/20;
    set_real_ip_from 197.234.240.0/22;
    set_real_ip_from 198.41.128.0/17;
    real_ip_header CF-Connecting-IP;

    location / {
        proxy_pass http://127.0.0.1:3001;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $http_cf_connecting_ip;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_cache_bypass $http_upgrade;

        # SSE support
        proxy_buffering off;
        proxy_cache off;
        chunked_transfer_encoding on;
        proxy_read_timeout 300s;
        proxy_send_timeout 300s;
    }
}
```

### 14.1 Enable Site

```bash
sudo ln -sf /etc/nginx/sites-available/chat.gartanto.site /etc/nginx/sites-enabled/
sudo nginx -t
sudo systemctl reload nginx
```

---

## Langkah 15: Setup Google OAuth

### 15.1 Buat OAuth Credential

1. Buka https://console.cloud.google.com/
2. Pilih project → **APIs & Services** → **Credentials**
3. Klik **Create Credentials** → **OAuth client ID**
4. Application type: **Web application**
5. Name: `chat.bitcoder`
6. Authorized JavaScript origins:
   - `https://chat.gartanto.site`
7. Authorized redirect URIs:
   - `https://chat.gartanto.site/api/auth/google/callback`
8. Klik **Create**
9. Salin **Client ID** dan **Client Secret**

### 15.2 Update .env

```bash
nano /home/chatbitcoder/chat-bitcoder/.env
```

Isi Google OAuth credentials, lalu restart:

```bash
pm2 restart chat-bitcoder
```

---

## Langkah 16: Verifikasi

Buka browser: **https://chat.gartanto.site**

### Checklist

- [ ] Halaman chat muncul dengan logo Bitcoder
- [ ] Icon gembok di address bar (SSL aktif)
- [ ] Response header mengandung `server: cloudflare`
- [ ] Chat tanpa login bisa digunakan (max 5x)
- [ ] Setelah 5x, popup login muncul
- [ ] Login dengan Google berhasil
- [ ] Chat tersimpan di riwayat
- [ ] Halaman usage menampilkan token usage
- [ ] Code block ada tombol Copy dan Minimize

### Cek via Terminal

```bash
# Cek response
curl -I https://chat.gartanto.site

# Cek Cloudflare header
curl -sI https://chat.gartanto.site | grep -i "server\|cf-"

# Cek app berjalan
pm2 status

# Cek database
psql -U chatbitcoder -d chatbitcoder -h localhost -c "SELECT COUNT(*) FROM \"TokenUsage\";"
```

---

## Langkah 17: Buat Deploy Script

```bash
chmod +x /home/chatbitcoder/chat-bitcoder/deploy.sh
```

---

## Selesai! Ringkasan

| Komponen      | Detail                                    |
|---------------|-------------------------------------------|
| OS            | Ubuntu 22.04/24.04 LTS                    |
| User          | chatbitcoder (non-root, sudo)             |
| Cloudflare    | Free Plan (CDN + SSL + DDoS Protect)      |
| App Runtime   | Node.js 22 + PM2 Cluster                  |
| Database      | PostgreSQL 16                             |
| Web Server    | Nginx (Reverse Proxy + SSL)               |
| SSL           | Cloudflare Origin Certificate (*.gartanto.site) |
| Domain        | chat.gartanto.site (subdomain)            |
| Auth          | Google OAuth 2.0                          |
| AI Model      | Bitcoder API (OpenAI-compatible)          |
| App Port      | 3001 (internal)                           |
| App Directory | /home/chatbitcoder/chat-bitcoder           |
| Exposed       | 80 (HTTP) + 443 (HTTPS)                  |

---

## Update & Redeploy

### Via Deploy Script

```bash
cd /home/chatbitcoder/chat-bitcoder
./deploy.sh
```

### Manual

```bash
cd /home/chatbitcoder/chat-bitcoder
git pull origin main
npm ci
npm run build
npx prisma migrate deploy
pm2 restart chat-bitcoder
```

### Build Tanpa Cache (Jika Ada Masalah)

```bash
cd /home/chatbitcoder/chat-bitcoder
git pull origin main
rm -rf dist/
npm ci
npm run build
pm2 restart chat-bitcoder
```

### Rollback

```bash
cd /home/chatbitcoder/chat-bitcoder
git log --oneline -10
git checkout <commit-hash>
npm ci
npm run build
pm2 restart chat-bitcoder
```

---

## Cloudflare Cache Purge

Setelah deploy, agar visitor langsung melihat versi terbaru:

1. Login https://dash.cloudflare.com
2. Pilih **gartanto.site**
3. Buka **Caching** → **Configuration**
4. Klik **Purge Everything**
5. Konfirmasi

---

## Cloudflare: Apa yang Perlu Dikonfigurasi?

Karena `gartanto.site` sudah aktif di Cloudflare, **hanya perlu 1 hal**:

| Apa                | Action                                   |
|--------------------|------------------------------------------|
| DNS Record         | Tambah A record: `chat` → VPS_IP, Proxied |
| SSL                | Sudah cover `*.gartanto.site` (otomatis)   |
| DDoS Protection    | Otomatis untuk semua subdomain             |
| CDN / Cache        | Otomatis, bisa purge setelah deploy        |

**Yang TIDAK perlu diubah:**
- Nameserver — sudah Cloudflare
- SSL mode — sudah Full (strict)
- Origin certificate — bisa dipakai ulang jika `*.gartanto.site`
- Page rules — tidak perlu khusus untuk chat

---

## Useful Commands

```bash
# === PM2 ===
pm2 status                          # Cek status
pm2 logs chat-bitcoder              # Lihat logs
pm2 logs chat-bitcoder --lines 50   # 50 baris terakhir
pm2 restart chat-bitcoder           # Restart
pm2 stop chat-bitcoder              # Stop
pm2 monit                           # Monitor CPU/RAM

# === Nginx ===
sudo systemctl status nginx          # Cek status
sudo systemctl reload nginx          # Reload config
sudo nginx -t                        # Test config
sudo tail -f /var/log/nginx/error.log    # Error logs
sudo tail -f /var/log/nginx/access.log   # Access logs

# === PostgreSQL ===
psql -U chatbitcoder -d chatbitcoder -h localhost -c "\dt"
psql -U chatbitcoder -d chatbitcoder -h localhost -c "SELECT COUNT(*) FROM \"User\";"
psql -U chatbitcoder -d chatbitcoder -h localhost -c "SELECT COUNT(*) FROM \"TokenUsage\";"

# === Backup Database ===
pg_dump -U chatbitcoder -d chatbitcoder -h localhost -F c -f /tmp/chatbitcoder-backup-$(date +%Y%m%d).dump

# === Restore Backup ===
pg_restore -U chatbitcoder -d chatbitcoder -h localhost /tmp/chatbitcoder-backup-YYYYMMDD.dump

# === System ===
free -h                             # Cek memory
df -h                               # Cek disk space
uptime                              # Cek uptime
```

---

## Setup Backup Otomatis

```bash
sudo mkdir -p /opt/backups
sudo chown chatbitcoder:chatbitcoder /opt/backups

# Tambah cron job
crontab -e
```

Tambahkan baris:

```
0 2 * * * pg_dump -U chatbitcoder -d chatbitcoder -h localhost -F c -f /opt/backups/chatbitcoder-$(date +\%Y\%m\%d).dump
```

---

## Troubleshooting

### Cloudflare Error 522 (Connection timed out)

```bash
sudo systemctl status nginx
pm2 status
curl http://localhost:3001
sudo ufw status
```

### Cloudflare Error 525 (SSL handshake failed)

```bash
ls -la /etc/nginx/ssl/
sudo nginx -t
```

> Jika Origin Certificate belum ada untuk `*.gartanto.site`, buat baru di Cloudflare → SSL/TLS → Origin Server.

### Too Many Redirects

Di Cloudflare → SSL/TLS → Overview → pastikan mode **Full (strict)**, BUKAN **Flexible**.

### Google OAuth Gagal

1. Cek redirect URI di Google Console: `https://chat.gartanto.site/api/auth/google/callback`
2. Cek `.env` Google credentials
3. Restart: `pm2 restart chat-bitcoder`

### AI Tidak Merespons

```bash
# Cek API key di .env
grep AI_API_KEY /home/chatbitcoder/chat-bitcoder/.env

# Test manual
curl -X POST https://api.bitcoder.ai/v1/chat/completions \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer YOUR_API_KEY" \
  -d '{"model":"bitcoder-chat","messages":[{"role":"user","content":"Hello"}],"max_tokens":50}'
```

### PM2 Tidak Auto-start Saat Reboot

```bash
pm2 save
pm2 startup
# Jalankan perintah sudo yang muncul
```

### Nginx 502 Bad Gateway

```bash
pm2 status
pm2 restart chat-bitcoder
curl http://localhost:3001
```

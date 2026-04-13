#!/bin/bash
set -e

APP_DIR="/home/chatbitcoder/chat-bitcoder"

echo "=== chat.bitcoder Deploy Script ==="
echo ""

cd "$APP_DIR"

echo "[1/6] Pulling latest code..."
git pull origin main

echo "[2/6] Installing dependencies..."
npm ci

echo "[3/6] Generating Prisma client..."
npx prisma generate

echo "[4/6] Running database migrations..."
npx prisma migrate deploy

echo "[5/6] Building application..."
npm run build

echo "[6/6] Restarting PM2..."
pm2 restart chat-bitcoder

echo ""
echo "=== Deploy complete! ==="
pm2 status

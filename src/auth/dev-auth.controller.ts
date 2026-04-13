import { Controller, Post, Body, Res, Get } from '@nestjs/common';
import { Response } from 'express';
import { AuthService } from './auth.service';
import { PrismaService } from '../prisma/prisma.service';
import { z } from 'zod';

const devLoginSchema = z.object({
  email: z.string().email(),
  name: z.string().min(1).max(100),
});

@Controller('auth')
export class DevAuthController {
  constructor(
    private authService: AuthService,
    private prisma: PrismaService,
  ) {}

  @Get('dev-login')
  devLoginPage(@Res() res: Response) {
    return res.send(`<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Dev Login - chat.bitcoder</title>
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet">
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body { font-family: 'Inter', sans-serif; background: #f9fafb; display: flex; align-items: center; justify-content: center; min-height: 100vh; }
    .card { background: #fff; border: 1px solid #e5e7eb; border-radius: 16px; padding: 40px 32px; max-width: 400px; width: 90%; box-shadow: 0 4px 6px -1px rgba(0,0,0,0.07); }
    .badge { display: inline-block; background: #fef3c7; color: #92400e; font-size: 11px; font-weight: 600; padding: 4px 10px; border-radius: 20px; margin-bottom: 16px; text-transform: uppercase; letter-spacing: 0.04em; }
    h1 { font-size: 20px; font-weight: 700; color: #111827; margin-bottom: 8px; }
    p { font-size: 13px; color: #6b7280; margin-bottom: 24px; line-height: 1.5; }
    label { display: block; font-size: 13px; font-weight: 500; color: #374151; margin-bottom: 6px; }
    input { width: 100%; padding: 10px 12px; border: 1px solid #d1d5db; border-radius: 8px; font-size: 14px; font-family: inherit; outline: none; margin-bottom: 16px; transition: border-color 0.2s; }
    input:focus { border-color: #157382; box-shadow: 0 0 0 3px rgba(21,115,130,0.1); }
    button { width: 100%; padding: 12px; background: #157382; color: #fff; border: none; border-radius: 10px; font-size: 14px; font-weight: 600; font-family: inherit; cursor: pointer; transition: background 0.2s; }
    button:hover { background: #105b67; }
    .error { color: #ef4444; font-size: 13px; margin-top: 12px; display: none; }
    .note { margin-top: 20px; padding: 12px; background: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 8px; font-size: 12px; color: #166534; line-height: 1.5; }
  </style>
</head>
<body>
  <div class="card">
    <span class="badge">Development Mode</span>
    <h1>Dev Login</h1>
    <p>Login tanpa Google OAuth untuk testing lokal.</p>
    <form id="form">
      <label for="name">Nama</label>
      <input type="text" id="name" value="Developer" required>
      <label for="email">Email</label>
      <input type="email" id="email" value="dev@bitcoder.local" required>
      <button type="submit">Login</button>
      <div class="error" id="error"></div>
    </form>
    <div class="note">
      Halaman ini hanya tersedia saat <strong>NODE_ENV=development</strong>. Tidak akan muncul di production.
    </div>
  </div>
  <script>
    document.getElementById('form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const name = document.getElementById('name').value;
      const email = document.getElementById('email').value;
      const errorEl = document.getElementById('error');
      errorEl.style.display = 'none';
      try {
        const res = await fetch('/api/auth/dev-login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, name }),
        });
        if (res.ok) {
          window.location.href = '/';
        } else {
          const data = await res.json();
          errorEl.textContent = data.message || 'Login gagal';
          errorEl.style.display = 'block';
        }
      } catch (err) {
        errorEl.textContent = 'Terjadi kesalahan';
        errorEl.style.display = 'block';
      }
    });
  </script>
</body>
</html>`);
  }

  @Post('dev-login')
  async devLogin(@Body() body: unknown, @Res() res: Response) {
    const parsed = devLoginSchema.safeParse(body);
    if (!parsed.success) {
      return res.status(400).json({ message: 'Email dan nama wajib diisi' });
    }

    const { email, name } = parsed.data;
    const fakeGoogleId = `dev_${email}`;

    const user = await this.prisma.user.upsert({
      where: { googleId: fakeGoogleId },
      update: { name },
      create: {
        googleId: fakeGoogleId,
        email,
        name,
      },
    });

    const token = this.authService.generateToken(user.id);

    res.cookie('token', token, {
      httpOnly: true,
      secure: false,
      sameSite: 'lax',
      maxAge: 7 * 24 * 60 * 60 * 1000,
      path: '/',
    });

    return res.json({ success: true, user: { id: user.id, email: user.email, name: user.name } });
  }
}

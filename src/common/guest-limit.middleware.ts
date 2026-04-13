import { Injectable, NestMiddleware } from '@nestjs/common';
import { Request, Response, NextFunction } from 'express';

interface GuestLimitStore {
  count: number;
  lastReset: number;
}

const GUEST_MAX_QUESTIONS = 5;
const GUEST_SESSION_TTL = 24 * 60 * 60 * 1000;

const guestStore = new Map<string, GuestLimitStore>();

@Injectable()
export class GuestLimitMiddleware implements NestMiddleware {
  use(req: Request, res: Response, next: NextFunction) {
    if (req.path.startsWith('/api/ai/guest') && req.method === 'POST') {
      const ip = req.clientIp || req.socket.remoteAddress || 'unknown';
      const now = Date.now();

      let entry = guestStore.get(ip);

      if (!entry || now - entry.lastReset > GUEST_SESSION_TTL) {
        entry = { count: 0, lastReset: now };
        guestStore.set(ip, entry);
      }

      if (entry.count >= GUEST_MAX_QUESTIONS) {
        res.status(429).json({
          error: 'Guest limit reached',
          message: 'Anda telah mencapai batas 5 pertanyaan. Silakan login untuk melanjutkan.',
          limit: GUEST_MAX_QUESTIONS,
          remaining: 0,
        });
        return;
      }

      entry.count += 1;

      res.setHeader('X-Guest-Limit', GUEST_MAX_QUESTIONS.toString());
      res.setHeader('X-Guest-Remaining', (GUEST_MAX_QUESTIONS - entry.count).toString());
    }

    next();
  }
}

export function getGuestRemaining(ip: string): number {
  const entry = guestStore.get(ip);
  if (!entry || Date.now() - entry.lastReset > GUEST_SESSION_TTL) {
    return GUEST_MAX_QUESTIONS;
  }
  return Math.max(0, GUEST_MAX_QUESTIONS - entry.count);
}

export function resetGuestLimit(ip: string): void {
  guestStore.delete(ip);
}

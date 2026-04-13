import { Injectable, NestMiddleware } from '@nestjs/common';
import { Request, Response, NextFunction } from 'express';

declare module 'express' {
  interface Request {
    clientIp?: string;
  }
}

@Injectable()
export class IpMiddleware implements NestMiddleware {
  use(req: Request, _res: Response, next: NextFunction) {
    const forwarded = req.headers['x-forwarded-for'] as string | string[] | undefined;
    if (typeof forwarded === 'string' && forwarded.length > 0) {
      req.clientIp = forwarded.split(',')[0]?.trim() || 'unknown';
    } else if (Array.isArray(forwarded) && forwarded.length > 0 && forwarded[0]) {
      req.clientIp = forwarded[0].trim();
    } else {
      req.clientIp = req.socket.remoteAddress || 'unknown';
    }
    next();
  }
}

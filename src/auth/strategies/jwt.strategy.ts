import { Injectable } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { AuthService } from '../auth.service';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(private authService: AuthService) {
    super({
      jwtFromRequest: ExtractJwt.fromExtractors([
        (request: Record<string, unknown>): string | null => {
          const cookies = request.cookies as Record<string, string> | undefined;
          if (cookies?.token) return cookies.token;
          const headers = request.headers as Record<string, string> | undefined;
          if (headers?.authorization) {
            const parts = headers.authorization.split(' ');
            if (parts.length === 2 && parts[0] === 'Bearer') return parts[1] ?? null;
          }
          return null;
        },
      ]),
      ignoreExpiration: false,
      secretOrKey: process.env.JWT_SECRET || 'change-me-in-production',
    });
  }

  async validate(payload: { sub: string }) {
    const user = await this.authService.validateUser(payload.sub);
    return user;
  }
}

import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class AuthService {
  constructor(
    private prisma: PrismaService,
    private jwtService: JwtService,
  ) {}

  async validateOAuthUser(profile: { id: string; emails: { value: string }[]; displayName: string; photos: { value: string }[] }) {
    const email = profile.emails[0]?.value;
    if (!email) return null;

    const avatar = profile.photos[0]?.value;

    const user = await this.prisma.user.upsert({
      where: { googleId: profile.id },
      update: {
        name: profile.displayName,
        avatar,
      },
      create: {
        googleId: profile.id,
        email,
        name: profile.displayName,
        avatar,
      },
    });

    return user;
  }

  generateToken(userId: string): string {
    return this.jwtService.sign({ sub: userId });
  }

  async validateUser(userId: string) {
    return this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true, name: true, avatar: true },
    });
  }
}

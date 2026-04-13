import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { GoogleStrategy } from './strategies/google.strategy';
import { JwtStrategy } from './strategies/jwt.strategy';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { GoogleAuthGuard } from './guards/google-auth.guard';
import { DevAuthController } from './dev-auth.controller';
import { PrismaService } from '../prisma/prisma.service';

const controllers: (typeof AuthController)[] = [AuthController];

if (process.env.NODE_ENV !== 'production') {
  controllers.push(DevAuthController as unknown as typeof AuthController);
}

@Module({
  imports: [
    PassportModule.register({ defaultStrategy: 'jwt' }),
    JwtModule.register({
      secret: process.env.JWT_SECRET || 'change-me-in-production',
      signOptions: { expiresIn: '7d' },
    }),
  ],
  controllers,
  providers: [AuthService, GoogleStrategy, JwtStrategy, JwtAuthGuard, GoogleAuthGuard, PrismaService],
  exports: [JwtAuthGuard, JwtModule],
})
export class AuthModule {}

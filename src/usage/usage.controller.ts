import { Controller, Get, Query, Req, UseGuards } from '@nestjs/common';
import { Request } from 'express';
import { UsageService, UsagePeriod } from './usage.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { z } from 'zod';

const usageQuerySchema = z.object({
  period: z.enum(['day', 'week', 'month', 'custom']).default('month'),
  from: z.string().optional(),
  to: z.string().optional(),
});

@Controller('usage')
export class UsageController {
  constructor(private usageService: UsageService) {}

  @Get('me')
  @UseGuards(JwtAuthGuard)
  async getMyUsage(@Req() req: Request, @Query() query: unknown) {
    const parsed = usageQuerySchema.safeParse(query);
    if (!parsed.success) {
      return { error: 'Invalid query parameters' };
    }

    const user = req.user as { id: string };
    return this.usageService.getUserUsage(
      user.id,
      parsed.data.period as UsagePeriod,
      parsed.data.from,
      parsed.data.to,
    );
  }

  @Get('guest')
  @UseGuards(JwtAuthGuard)
  async getGuestUsage(@Query() query: unknown) {
    const parsed = usageQuerySchema.safeParse(query);
    if (!parsed.success) {
      return { error: 'Invalid query parameters' };
    }

    return this.usageService.getGuestUsage(
      parsed.data.period as UsagePeriod,
      parsed.data.from,
      parsed.data.to,
    );
  }

  @Get('all')
  @UseGuards(JwtAuthGuard)
  async getAllUsage(@Query() query: unknown) {
    const parsed = usageQuerySchema.safeParse(query);
    if (!parsed.success) {
      return { error: 'Invalid query parameters' };
    }

    return this.usageService.getAllUsage(
      parsed.data.period as UsagePeriod,
      parsed.data.from,
      parsed.data.to,
    );
  }
}

import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { Prisma } from '@prisma/client';

export type UsagePeriod = 'day' | 'week' | 'month' | 'custom';

interface DateRange {
  from: Date;
  to: Date;
}

@Injectable()
export class UsageService {
  constructor(private prisma: PrismaService) {}

  private getDateRange(period: UsagePeriod, customFrom?: string, customTo?: string): DateRange {
    const now = new Date();
    const to = new Date(now);

    switch (period) {
      case 'day': {
        const from = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        return { from, to };
      }
      case 'week': {
        const from = new Date(now);
        from.setDate(now.getDate() - 7);
        return { from, to };
      }
      case 'month': {
        const from = new Date(now.getFullYear(), now.getMonth(), 1);
        return { from, to };
      }
      case 'custom': {
        const from = customFrom ? new Date(customFrom) : new Date(now.getFullYear(), now.getMonth(), now.getDate());
        const toCustom = customTo ? new Date(customTo) : now;
        toCustom.setHours(23, 59, 59, 999);
        return { from, to: toCustom };
      }
    }
  }

  async getUserUsage(userId: string, period: UsagePeriod, customFrom?: string, customTo?: string) {
    const { from, to } = this.getDateRange(period, customFrom, customTo);

    const usages = await this.prisma.tokenUsage.findMany({
      where: {
        userId,
        createdAt: { gte: from, lte: to },
      },
      orderBy: { createdAt: 'desc' },
    });

    const summary = this.calculateSummary(usages);
    const dailyBreakdown = this.getDailyBreakdown(usages, from, to);

    return {
      period,
      from: from.toISOString(),
      to: to.toISOString(),
      summary,
      dailyBreakdown,
      details: usages.map((u) => ({
        id: u.id,
        model: u.model,
        promptTokens: u.promptTokens,
        completionTokens: u.completionTokens,
        totalTokens: u.totalTokens,
        ipAddress: u.ipAddress,
        isGuest: u.isGuest,
        createdAt: u.createdAt,
      })),
    };
  }

  async getGuestUsage(period: UsagePeriod, customFrom?: string, customTo?: string) {
    const { from, to } = this.getDateRange(period, customFrom, customTo);

    const usages = await this.prisma.tokenUsage.findMany({
      where: {
        isGuest: true,
        createdAt: { gte: from, lte: to },
      },
      orderBy: { createdAt: 'desc' },
    });

    const summary = this.calculateSummary(usages);
    const dailyBreakdown = this.getDailyBreakdown(usages, from, to);
    const byIp = this.getIpBreakdown(usages);

    return {
      period,
      from: from.toISOString(),
      to: to.toISOString(),
      summary,
      dailyBreakdown,
      byIp,
      totalRecords: usages.length,
    };
  }

  async getAllUsage(period: UsagePeriod, customFrom?: string, customTo?: string) {
    const { from, to } = this.getDateRange(period, customFrom, customTo);

    const [authedUsages, guestUsages] = await Promise.all([
      this.prisma.tokenUsage.findMany({
        where: { isGuest: false, createdAt: { gte: from, lte: to } },
        orderBy: { createdAt: 'desc' },
        include: { user: { select: { email: true, name: true } } },
      }),
      this.prisma.tokenUsage.findMany({
        where: { isGuest: true, createdAt: { gte: from, lte: to } },
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    const allUsages = [...authedUsages, ...guestUsages];
    const summary = this.calculateSummary(allUsages);
    const dailyBreakdown = this.getDailyBreakdown(allUsages, from, to);

    return {
      period,
      from: from.toISOString(),
      to: to.toISOString(),
      summary,
      dailyBreakdown,
      authedCount: authedUsages.length,
      guestCount: guestUsages.length,
    };
  }

  private calculateSummary(usages: { promptTokens: number; completionTokens: number; totalTokens: number }[]) {
    return {
      totalRequests: usages.length,
      totalPromptTokens: usages.reduce((sum, u) => sum + u.promptTokens, 0),
      totalCompletionTokens: usages.reduce((sum, u) => sum + u.completionTokens, 0),
      totalTokens: usages.reduce((sum, u) => sum + u.totalTokens, 0),
    };
  }

  private getDailyBreakdown(
    usages: { createdAt: Date; promptTokens: number; completionTokens: number; totalTokens: number }[],
    _from: Date,
    _to: Date,
  ) {
    const daily = new Map<string, { date: string; requests: number; promptTokens: number; completionTokens: number; totalTokens: number }>();

    for (const u of usages) {
      const dateKey = u.createdAt.toISOString().split('T')[0];
      if (!dateKey) continue;
      const existing = daily.get(dateKey);
      if (existing) {
        existing.requests += 1;
        existing.promptTokens += u.promptTokens;
        existing.completionTokens += u.completionTokens;
        existing.totalTokens += u.totalTokens;
      } else {
        daily.set(dateKey!, {
          date: dateKey,
          requests: 1,
          promptTokens: u.promptTokens,
          completionTokens: u.completionTokens,
          totalTokens: u.totalTokens,
        });
      }
    }

    return Array.from(daily.values()).sort((a, b) => a.date.localeCompare(b.date));
  }

  private getIpBreakdown(usages: { ipAddress: string; promptTokens: number; completionTokens: number; totalTokens: number }[]) {
    const byIp = new Map<string, { ip: string; requests: number; promptTokens: number; completionTokens: number; totalTokens: number }>();

    for (const u of usages) {
      const existing = byIp.get(u.ipAddress);
      if (existing) {
        existing.requests += 1;
        existing.promptTokens += u.promptTokens;
        existing.completionTokens += u.completionTokens;
        existing.totalTokens += u.totalTokens;
      } else {
        byIp.set(u.ipAddress, {
          ip: u.ipAddress,
          requests: 1,
          promptTokens: u.promptTokens,
          completionTokens: u.completionTokens,
          totalTokens: u.totalTokens,
        });
      }
    }

    return Array.from(byIp.values()).sort((a, b) => b.totalTokens - a.totalTokens);
  }
}

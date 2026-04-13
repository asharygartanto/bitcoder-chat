import { Controller, Post, Body, Res, Req, UseGuards, Get, Query } from '@nestjs/common';
import { Request, Response } from 'express';
import { AiService, ChatMessageInput } from './ai.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PrismaService } from '../prisma/prisma.service';
import { getGuestRemaining } from '../common/guest-limit.middleware';
import { SearchService } from '../search/search.service';
import { z } from 'zod';

const chatSchema = z.object({
  messages: z.array(
    z.object({
      role: z.enum(['user', 'assistant', 'system']),
      content: z.string().min(1).max(10000),
    }),
  ).min(1).max(50),
});

@Controller('ai')
export class AiController {
  constructor(
    private aiService: AiService,
    private prisma: PrismaService,
    private searchService: SearchService,
  ) {}

  @Post('stream')
  @UseGuards(JwtAuthGuard)
  async streamChat(@Body() body: unknown, @Res() res: Response) {
    const parsed = chatSchema.safeParse(body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid input' });
      return;
    }

    const messages: ChatMessageInput[] = parsed.data.messages;
    await this.handleStream(res, messages);
  }

  @Post('complete')
  @UseGuards(JwtAuthGuard)
  async completeChat(@Body() body: unknown) {
    const parsed = chatSchema.safeParse(body);
    if (!parsed.success) {
      return { error: 'Invalid input', details: parsed.error.flatten() };
    }

    const messages: ChatMessageInput[] = parsed.data.messages;
    const result = await this.aiService.completeChat(messages);
    return { content: result.content, tokenCount: result.tokenCount };
  }

  @Post('guest/stream')
  async guestStream(@Body() body: unknown, @Res() res: Response, @Req() req: Request) {
    const parsed = chatSchema.safeParse(body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid input' });
      return;
    }

    const messages: ChatMessageInput[] = parsed.data.messages.slice(-10);
    const ip = req.clientIp || 'unknown';
    const lastUserMsg = messages.filter((m) => m.role === 'user').pop();
    const searchResults = lastUserMsg ? await this.searchService.search(lastUserMsg.content) : [];
    const searchContext = this.searchService.formatResultsForContext(searchResults);
    await this.handleStream(res, messages, ip, true, searchContext);
  }

  @Post('guest/complete')
  async guestComplete(@Body() body: unknown, @Req() req: Request) {
    const parsed = chatSchema.safeParse(body);
    if (!parsed.success) {
      return { error: 'Invalid input', details: parsed.error.flatten() };
    }

    const messages: ChatMessageInput[] = parsed.data.messages.slice(-10);
    const ip = req.clientIp || 'unknown';
    const lastUserMsg = messages.filter((m) => m.role === 'user').pop();
    const searchResults = lastUserMsg ? await this.searchService.search(lastUserMsg.content) : [];
    const searchContext = this.searchService.formatResultsForContext(searchResults);
    const result = await this.aiService.completeChat(messages, searchContext);

    await this.prisma.tokenUsage.create({
      data: {
        ipAddress: ip,
        model: this.aiService.getModel(),
        promptTokens: result.tokenCount.promptTokens,
        completionTokens: result.tokenCount.completionTokens,
        totalTokens: result.tokenCount.totalTokens,
        isGuest: true,
      },
    });

    const remaining = getGuestRemaining(ip);
    return { content: result.content, tokenCount: result.tokenCount, guestRemaining: remaining };
  }

  @Get('guest/remaining')
  async guestRemaining(@Req() req: Request) {
    const ip = req.clientIp || 'unknown';
    const remaining = getGuestRemaining(ip);
    return { remaining, limit: 5 };
  }

  private async handleStream(
    res: Response,
    messages: ChatMessageInput[],
    ip: string = 'unknown',
    isGuest: boolean = false,
    searchContext?: string,
  ) {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');

    if (isGuest) {
      const remaining = getGuestRemaining(ip);
      res.setHeader('X-Guest-Remaining', remaining.toString());
    }

    res.flushHeaders();

    let promptTokens = 0;
    let completionTokens = 0;
    let totalTokens = 0;

    try {
      for await (const chunk of this.aiService.streamChat(messages, searchContext)) {
        completionTokens += 1;
        res.write(`data: ${JSON.stringify({ content: chunk })}\n\n`);
      }

      promptTokens = messages.reduce((acc, m) => acc + Math.ceil(m.content.length / 4), 0);
      totalTokens = promptTokens + completionTokens;

      res.write(`data: ${JSON.stringify({ done: true, tokenCount: { promptTokens, completionTokens, totalTokens } })}\n\n`);

      await this.prisma.tokenUsage.create({
        data: {
          ipAddress: ip,
          model: this.aiService.getModel(),
          promptTokens,
          completionTokens,
          totalTokens,
          isGuest,
        },
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Stream error';
      res.write(`data: ${JSON.stringify({ error: message })}\n\n`);
    } finally {
      res.end();
    }
  }
}

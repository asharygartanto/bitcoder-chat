import {
  Controller,
  Get,
  Post,
  Delete,
  Put,
  Body,
  Param,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { Request, Response } from 'express';
import { ChatService } from './chat.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { z } from 'zod';

const sendMessageSchema = z.object({
  content: z.string().min(1).max(10000),
});

const updateTitleSchema = z.object({
  title: z.string().min(1).max(200),
});

@Controller('chat')
export class ChatController {
  constructor(private chatService: ChatService) {}

  @Post('sessions')
  @UseGuards(JwtAuthGuard)
  async createSession(@Req() req: Request) {
    const user = req.user as { id: string };
    return this.chatService.createSession(user.id);
  }

  @Get('sessions')
  @UseGuards(JwtAuthGuard)
  async getSessions(@Req() req: Request) {
    const user = req.user as { id: string };
    return this.chatService.getSessions(user.id);
  }

  @Get('sessions/:id')
  @UseGuards(JwtAuthGuard)
  async getSession(@Param('id') id: string, @Req() req: Request) {
    const user = req.user as { id: string };
    return this.chatService.getSession(id, user.id);
  }

  @Delete('sessions/:id')
  @UseGuards(JwtAuthGuard)
  async deleteSession(@Param('id') id: string, @Req() req: Request) {
    const user = req.user as { id: string };
    return this.chatService.deleteSession(id, user.id);
  }

  @Put('sessions/:id/title')
  @UseGuards(JwtAuthGuard)
  async updateTitle(
    @Param('id') id: string,
    @Req() req: Request,
    @Body() body: unknown,
  ) {
    const user = req.user as { id: string };
    const parsed = updateTitleSchema.safeParse(body);
    if (!parsed.success) {
      return { error: 'Invalid input' };
    }
    return this.chatService.updateSessionTitle(id, user.id, parsed.data.title);
  }

  @Post('sessions/:id/messages')
  @UseGuards(JwtAuthGuard)
  async sendMessage(
    @Param('id') id: string,
    @Req() req: Request,
    @Body() body: unknown,
  ) {
    const user = req.user as { id: string };
    const ip = req.clientIp || 'unknown';
    const parsed = sendMessageSchema.safeParse(body);
    if (!parsed.success) {
      return { error: 'Invalid input', details: parsed.error.flatten() };
    }
    return this.chatService.sendMessage(user.id, id, parsed.data.content, ip);
  }

  @Post('sessions/:id/stream')
  @UseGuards(JwtAuthGuard)
  async streamMessage(
    @Param('id') id: string,
    @Req() req: Request,
    @Body() body: unknown,
    @Res() res: Response,
  ) {
    const user = req.user as { id: string };
    const ip = req.clientIp || 'unknown';
    const parsed = sendMessageSchema.safeParse(body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid input' });
      return;
    }

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders();

    try {
      for await (const event of this.chatService.streamMessage(user.id, id, parsed.data.content, ip)) {
        res.write(`data: ${JSON.stringify(event)}\n\n`);
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Stream error';
      res.write(`data: ${JSON.stringify({ type: 'error', data: message })}\n\n`);
    } finally {
      res.end();
    }
  }
}

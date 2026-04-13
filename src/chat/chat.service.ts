import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AiService } from '../ai/ai.service';
import { SearchService } from '../search/search.service';

@Injectable()
export class ChatService {
  constructor(
    private prisma: PrismaService,
    private aiService: AiService,
    private searchService: SearchService,
  ) {}

  async createSession(userId: string, title?: string) {
    return this.prisma.chatSession.create({
      data: {
        userId,
        title: title || 'New Chat',
      },
    });
  }

  async getSessions(userId: string) {
    return this.prisma.chatSession.findMany({
      where: { userId },
      orderBy: { updatedAt: 'desc' },
      select: {
        id: true,
        title: true,
        createdAt: true,
        updatedAt: true,
        _count: { select: { messages: true } },
      },
    });
  }

  async getSession(sessionId: string, userId: string) {
    const session = await this.prisma.chatSession.findFirst({
      where: { id: sessionId, userId },
      include: {
        messages: { orderBy: { createdAt: 'asc' } },
      },
    });

    if (!session) throw new NotFoundException('Session not found');
    return session;
  }

  async deleteSession(sessionId: string, userId: string) {
    const session = await this.prisma.chatSession.findFirst({
      where: { id: sessionId, userId },
    });

    if (!session) throw new NotFoundException('Session not found');

    return this.prisma.chatSession.delete({
      where: { id: sessionId },
    });
  }

  async sendMessage(userId: string, sessionId: string, content: string, ip: string) {
    const session = await this.prisma.chatSession.findFirst({
      where: { id: sessionId, userId },
      include: { messages: { orderBy: { createdAt: 'asc' } } },
    });

    if (!session) throw new NotFoundException('Session not found');

    const userMessage = await this.prisma.chatMessage.create({
      data: {
        role: 'user',
        content,
        sessionId,
      },
    });

    const chatHistory = [...session.messages, userMessage].map((m) => ({
      role: m.role as 'user' | 'assistant' | 'system',
      content: m.content,
    }));

    const searchResults = await this.searchService.search(content);
    const searchContext = this.searchService.formatResultsForContext(searchResults);

    const result = await this.aiService.completeChat(chatHistory, searchContext);

    const assistantMessage = await this.prisma.chatMessage.create({
      data: {
        role: 'assistant',
        content: result.content,
        sessionId,
      },
    });

    await this.prisma.tokenUsage.create({
      data: {
        userId,
        ipAddress: ip,
        model: this.aiService.getModel(),
        promptTokens: result.tokenCount.promptTokens,
        completionTokens: result.tokenCount.completionTokens,
        totalTokens: result.tokenCount.totalTokens,
        isGuest: false,
        messageId: assistantMessage.id,
      },
    });

    if (session.title === 'New Chat') {
      const title = content.length > 50 ? content.slice(0, 50) + '...' : content;
      await this.prisma.chatSession.update({
        where: { id: sessionId },
        data: { title },
      });
    }

    return {
      userMessage,
      assistantMessage,
      tokenCount: result.tokenCount,
    };
  }

  async *streamMessage(userId: string, sessionId: string, content: string, ip: string) {
    const session = await this.prisma.chatSession.findFirst({
      where: { id: sessionId, userId },
      include: { messages: { orderBy: { createdAt: 'asc' } } },
    });

    if (!session) throw new NotFoundException('Session not found');

    const userMessage = await this.prisma.chatMessage.create({
      data: {
        role: 'user',
        content,
        sessionId,
      },
    });

    yield { type: 'user_message', data: userMessage };

    const chatHistory = [...session.messages, userMessage].map((m) => ({
      role: m.role as 'user' | 'assistant' | 'system',
      content: m.content,
    }));

    const searchResults = await this.searchService.search(content);
    const searchContext = this.searchService.formatResultsForContext(searchResults);

    if (searchContext) {
      yield { type: 'search_status', data: 'Searching the web...' };
    }

    let fullContent = '';
    let promptTokens = 0;
    let completionTokens = 0;

    for await (const chunk of this.aiService.streamChat(chatHistory, searchContext)) {
      fullContent += chunk;
      completionTokens += 1;
      yield { type: 'chunk', data: chunk };
    }

    promptTokens = chatHistory.reduce((acc, m) => acc + Math.ceil(m.content.length / 4), 0);
    const totalTokens = promptTokens + completionTokens;

    const assistantMessage = await this.prisma.chatMessage.create({
      data: {
        role: 'assistant',
        content: fullContent,
        sessionId,
      },
    });

    await this.prisma.tokenUsage.create({
      data: {
        userId,
        ipAddress: ip,
        model: this.aiService.getModel(),
        promptTokens,
        completionTokens,
        totalTokens,
        isGuest: false,
        messageId: assistantMessage.id,
      },
    });

    if (session.title === 'New Chat') {
      const title = content.length > 50 ? content.slice(0, 50) + '...' : content;
      await this.prisma.chatSession.update({
        where: { id: sessionId },
        data: { title },
      });
    }

    yield {
      type: 'assistant_message',
      data: assistantMessage,
      tokenCount: { promptTokens, completionTokens, totalTokens },
    };
  }

  async updateSessionTitle(sessionId: string, userId: string, title: string) {
    const session = await this.prisma.chatSession.findFirst({
      where: { id: sessionId, userId },
    });

    if (!session) throw new NotFoundException('Session not found');

    return this.prisma.chatSession.update({
      where: { id: sessionId },
      data: { title },
    });
  }
}

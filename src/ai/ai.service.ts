import { Injectable } from '@nestjs/common';

export interface ChatMessageInput {
  role: 'user' | 'assistant' | 'system';
  content: string;
}

export interface TokenCountResult {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
}

export interface StreamResult {
  content: string;
  tokenCount: TokenCountResult;
}

@Injectable()
export class AiService {
  private readonly apiKey: string;
  private readonly baseUrl: string;
  private readonly model: string;
  private readonly maxTokens: number;
  private readonly temperature: number;

  constructor() {
    this.apiKey = process.env.AI_API_KEY || '';
    this.baseUrl = process.env.AI_API_BASE_URL || 'https://api.bitcoder.ai/v1';
    this.model = process.env.AI_MODEL || 'bitcoder-chat';
    this.maxTokens = parseInt(process.env.AI_MAX_TOKENS || '4096', 10);
    this.temperature = parseFloat(process.env.AI_TEMPERATURE || '0.7');
  }

  private readonly systemPrompt = `Kamu adalah asisten AI serbaguna bernama Bitcoder yang dibuat oleh Bale Inovasi Teknologi. Kamu bisa menjawab pertanyaan tentang topik apapun — bukan hanya coding. Kamu membantu pengguna dengan pendidikan, bisnis, kesehatan, sains, seni, hukum, keuangan, hubungan, travel, memasak, dan topik kehidupan sehari-hari lainnya. Jawab dengan bahasa yang sama dengan pertanyaan pengguna. Berikan jawaban yang jelas, membantu, dan ramah.`;

  private buildMessages(messages: ChatMessageInput[], searchContext?: string): ChatMessageInput[] {
    const hasSystem = messages.some((m) => m.role === 'system');
    if (hasSystem) return messages;

    let systemContent = this.systemPrompt;
    if (searchContext) {
      systemContent += '\n\n' + searchContext;
    }

    return [{ role: 'system', content: systemContent }, ...messages];
  }

  async *streamChat(messages: ChatMessageInput[], searchContext?: string): AsyncGenerator<string> {
    const response = await this.createCompletion(this.buildMessages(messages, searchContext), true);
    this.validateResponse(response);

    const body = response.body;
    if (!body) throw new Error('No response body');

    const reader = body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed || !trimmed.startsWith('data: ')) continue;

        const data = trimmed.slice(6);
        if (data === '[DONE]') return;

        try {
          const parsed = JSON.parse(data) as {
            choices: { delta: { content?: string } }[];
          };
          const content = parsed.choices?.[0]?.delta?.content;
          if (content) {
            yield content;
          }
        } catch {
          // skip malformed JSON chunks
        }
      }
    }
  }

  async completeChat(messages: ChatMessageInput[], searchContext?: string): Promise<StreamResult> {
    const response = await this.createCompletion(this.buildMessages(messages, searchContext), false);
    this.validateResponse(response);

    const data = (await response.json()) as {
      choices: { message: { content: string } }[];
      usage: { prompt_tokens: number; completion_tokens: number; total_tokens: number };
    };

    return {
      content: data.choices?.[0]?.message?.content || '',
      tokenCount: {
        promptTokens: data.usage?.prompt_tokens || 0,
        completionTokens: data.usage?.completion_tokens || 0,
        totalTokens: data.usage?.total_tokens || 0,
      },
    };
  }

  private async createCompletion(messages: ChatMessageInput[], stream: boolean) {
    return fetch(`${this.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify({
        model: this.model,
        messages,
        max_tokens: this.maxTokens,
        temperature: this.temperature,
        stream,
      }),
    });
  }

  private validateResponse(response: Response): void {
    if (!response.ok) {
      throw new Error(`AI API error: ${response.status}`);
    }
  }

  getModel(): string {
    return this.model;
  }
}

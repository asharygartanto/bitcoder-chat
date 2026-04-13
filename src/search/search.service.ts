import { Injectable } from '@nestjs/common';

export interface SearchResult {
  title: string;
  snippet: string;
  url: string;
}

@Injectable()
export class SearchService {
  private readonly enabled: boolean;

  constructor() {
    this.enabled = process.env.WEB_SEARCH_ENABLED === 'true';
  }

  isEnabled(): boolean {
    return this.enabled;
  }

  async search(query: string, maxResults = 5): Promise<SearchResult[]> {
    if (!this.enabled) return [];

    try {
      return await this.searchDDG(query, maxResults);
    } catch {
      return [];
    }
  }

  private async searchDDG(query: string, maxResults: number): Promise<SearchResult[]> {
    const url = `https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`;

    const response = await fetch(url, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        Accept: 'text/html',
        'Accept-Language': 'id,en-US;q=0.9,en;q=0.8',
      },
      signal: AbortSignal.timeout(8000),
    });

    if (!response.ok) return [];

    const html = await response.text();
    return this.parseDDG(html, maxResults);
  }

  private parseDDG(html: string, maxResults: number): SearchResult[] {
    const results: SearchResult[] = [];

    const resultRegex =
      /<a[^>]+class="result__a"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a[\s\S]*?<a[^>]+class="result__snippet"[^>]*>([\s\S]*?)<\/a/gi;

    let match: RegExpExecArray | null;
    while ((match = resultRegex.exec(html)) !== null && results.length < maxResults) {
      const url = this.decodeHtmlEntities(match[1] || '');
      const title = this.stripHtml(match[2] || '').trim();
      const snippet = this.stripHtml(match[3] || '').trim();

      if (title && snippet) {
        results.push({ title, snippet, url });
      }
    }

    if (results.length > 0) return results;

    return this.parseDDGFallback(html, maxResults);
  }

  private parseDDGFallback(html: string, maxResults: number): SearchResult[] {
    const results: SearchResult[] = [];

    const linkRegex = /<a[^>]+class="[^"]*result[^"]*"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;
    let match: RegExpExecArray | null;

    while ((match = linkRegex.exec(html)) !== null && results.length < maxResults) {
      const url = this.decodeHtmlEntities(match[1] || '');
      const title = this.stripHtml(match[2] || '').trim();

      if (
        title &&
        url &&
        !url.includes('duckduckgo.com') &&
        !url.includes('javascript:') &&
        title.length > 5
      ) {
        results.push({ title, snippet: title, url });
      }
    }

    return results;
  }

  private stripHtml(html: string): string {
    return html
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  private decodeHtmlEntities(text: string): string {
    return text
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/&#x27;/g, "'")
      .replace(/&nbsp;/g, ' ');
  }

  formatResultsForContext(results: SearchResult[]): string {
    if (results.length === 0) return '';

    let text = 'Berikut adalah hasil pencarian web terkini:\n\n';
    for (const result of results) {
      text += `[${results.indexOf(result) + 1}] ${result.title}\n${result.snippet}\nSumber: ${result.url}\n\n`;
    }
    text +=
      'Gunakan informasi di atas untuk menjawab pertanyaan. Selalu sebutkan sumber jika relevan. Jika hasil pencarian tidak cukup, jawab berdasarkan pengetahuan umum dan sampaikan bahwa informasi mungkin tidak terbaru.';
    return text;
  }
}

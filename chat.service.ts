import {
  Injectable,
  Logger,
  HttpException,
  HttpStatus,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Response } from 'express';
import { ChatRequestDto } from './dto/chat.dto';

@Injectable()
export class ChatService implements OnModuleInit {
  private readonly logger = new Logger(ChatService.name);
  private apiKey: string;
  private apiUrl: string;
  private apiVersion: string;
  private defaultModel: string;
  private defaultMaxTokens: number;
  private allowedModels: string[];

  constructor(private readonly configService: ConfigService) {}

  onModuleInit() {
    this.apiKey = this.configService.get<string>('anthropic.apiKey');
    this.apiUrl = this.configService.get<string>('anthropic.apiUrl');
    this.apiVersion = this.configService.get<string>('anthropic.version');
    this.defaultModel = this.configService.get<string>('anthropic.defaultModel');
    this.defaultMaxTokens = this.configService.get<number>('anthropic.maxTokens');
    this.allowedModels = this.configService.get<string[]>('anthropic.allowedModels');

    if (!this.apiKey) {
      this.logger.warn('⚠️  ANTHROPIC_API_KEY is not set. Requests will fail.');
    } else {
      this.logger.log('✅  Anthropic API key loaded.');
    }
  }

  /* ── Helpers ─────────────────────────────────────────────── */

  private validateApiKey() {
    if (!this.apiKey) {
      throw new HttpException(
        'Anthropic API key is not configured on the server.',
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  private resolveModel(requested?: string): string {
    if (!requested) return this.defaultModel;
    if (!this.allowedModels.includes(requested)) {
      throw new HttpException(
        `Model "${requested}" is not allowed. Allowed: ${this.allowedModels.join(', ')}`,
        HttpStatus.BAD_REQUEST,
      );
    }
    return requested;
  }

  private buildHeaders() {
    return {
      'Content-Type': 'application/json',
      'x-api-key': this.apiKey,
      'anthropic-version': this.apiVersion,
    };
  }

  private handleAnthropicError(status: number, body: any) {
    const message = body?.error?.message || 'Anthropic API error';
    this.logger.error(`Anthropic error ${status}: ${message}`);
    const httpStatus =
      status === 401 ? HttpStatus.UNAUTHORIZED :
      status === 429 ? HttpStatus.TOO_MANY_REQUESTS :
      status === 400 ? HttpStatus.BAD_REQUEST :
      HttpStatus.BAD_GATEWAY;
    throw new HttpException({ error: message, status }, httpStatus);
  }

  /* ── Non-streaming ───────────────────────────────────────── */

  async chat(dto: ChatRequestDto) {
    this.validateApiKey();
    const model = this.resolveModel(dto.model);

    const body = {
      model,
      max_tokens: dto.max_tokens || this.defaultMaxTokens,
      messages: dto.messages,
    };

    this.logger.debug(`[chat] model=${model} messages=${dto.messages.length}`);

    const response = await fetch(this.apiUrl, {
      method: 'POST',
      headers: this.buildHeaders(),
      body: JSON.stringify(body),
    });

    const data = await response.json();

    if (!response.ok) {
      this.handleAnthropicError(response.status, data);
    }

    return {
      id: data.id,
      model: data.model,
      role: 'assistant',
      content: data.content?.[0]?.text || '',
      usage: data.usage,
      stop_reason: data.stop_reason,
    };
  }

  /* ── Streaming ───────────────────────────────────────────── */

  async chatStream(dto: ChatRequestDto, res: Response) {
    this.validateApiKey();
    const model = this.resolveModel(dto.model);

    const body = {
      model,
      max_tokens: dto.max_tokens || this.defaultMaxTokens,
      stream: true,
      messages: dto.messages,
    };

    this.logger.debug(`[stream] model=${model} messages=${dto.messages.length}`);

    // Set SSE headers
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no'); // disable nginx buffering
    res.flushHeaders();

    let anthropicRes: globalThis.Response;

    try {
      anthropicRes = await fetch(this.apiUrl, {
        method: 'POST',
        headers: this.buildHeaders(),
        body: JSON.stringify(body),
      });
    } catch (err) {
      this.logger.error('Network error reaching Anthropic:', err.message);
      res.write(`data: ${JSON.stringify({ error: 'Failed to reach Anthropic API' })}\n\n`);
      res.end();
      return;
    }

    if (!anthropicRes.ok) {
      const errBody = await anthropicRes.json().catch(() => ({}));
      const message = errBody?.error?.message || 'Anthropic API error';
      res.write(`data: ${JSON.stringify({ error: message, status: anthropicRes.status })}\n\n`);
      res.end();
      return;
    }

    const reader = anthropicRes.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    // Handle client disconnect
    res.on('close', () => {
      reader.cancel().catch(() => {});
      this.logger.debug('[stream] client disconnected');
    });

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || ''; // keep incomplete line

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed || trimmed === 'data: [DONE]') continue;
          if (!trimmed.startsWith('data: ')) continue;

          // Forward the raw SSE event directly to client
          res.write(trimmed + '\n\n');
        }
      }

      // Flush remaining buffer
      if (buffer.trim().startsWith('data: ')) {
        res.write(buffer.trim() + '\n\n');
      }

      res.write('data: [DONE]\n\n');
    } catch (err) {
      if (err.name !== 'AbortError') {
        this.logger.error('Stream read error:', err.message);
        res.write(`data: ${JSON.stringify({ error: 'Stream interrupted' })}\n\n`);
      }
    } finally {
      res.end();
    }
  }

  /* ── Models list ─────────────────────────────────────────── */

  getModels() {
    return {
      models: [
        { id: 'claude-opus-4-5',           name: 'Claude Opus',   description: 'Most powerful' },
        { id: 'claude-sonnet-4-5',         name: 'Claude Sonnet', description: 'Balanced' },
        { id: 'claude-haiku-4-5-20251001', name: 'Claude Haiku',  description: 'Fastest' },
      ],
    };
  }

  /* ── Health ──────────────────────────────────────────────── */

  getHealth() {
    return {
      status: 'ok',
      timestamp: new Date().toISOString(),
      apiKeyConfigured: !!this.apiKey,
      defaultModel: this.defaultModel,
    };
  }
}

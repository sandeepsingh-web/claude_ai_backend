import {
  Controller,
  Post,
  Get,
  Body,
  Res,
  HttpCode,
  HttpStatus,
  UsePipes,
  ValidationPipe,
  Logger,
} from '@nestjs/common';
import { Response } from 'express';
import { ChatService } from './chat.service';
import { ChatRequestDto } from './dto/chat.dto';

@Controller('api')
export class ChatController {
  private readonly logger = new Logger(ChatController.name);

  constructor(private readonly chatService: ChatService) {}

  /**
   * POST /api/chat
   * Standard (non-streaming) chat completion.
   * Returns the full assistant message as JSON.
   */
  @Post('chat')
  @HttpCode(HttpStatus.OK)
  @UsePipes(new ValidationPipe({ whitelist: true, transform: true }))
  async chat(@Body() dto: ChatRequestDto) {
    this.logger.log(`[POST /api/chat] model=${dto.model || 'default'}`);
    return this.chatService.chat(dto);
  }

  /**
   * POST /api/chat/stream
   * Streaming chat completion via Server-Sent Events.
   * Pipes Anthropic's SSE stream directly to the client.
   */
  @Post('chat/stream')
  @HttpCode(HttpStatus.OK)
  @UsePipes(new ValidationPipe({ whitelist: true, transform: true }))
  async chatStream(@Body() dto: ChatRequestDto, @Res() res: Response) {
    this.logger.log(`[POST /api/chat/stream] model=${dto.model || 'default'}`);
    await this.chatService.chatStream(dto, res);
  }

  /**
   * GET /api/models
   * Returns the list of available models.
   */
  @Get('models')
  getModels() {
    return this.chatService.getModels();
  }

  /**
   * GET /api/health
   * Health check endpoint — useful for Docker/K8s probes.
   */
  @Get('health')
  getHealth() {
    return this.chatService.getHealth();
  }
}

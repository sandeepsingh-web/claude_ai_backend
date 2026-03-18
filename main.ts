import { NestFactory } from '@nestjs/core';
import { ValidationPipe, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import helmet from 'helmet';
import { AppModule } from './app.module';

async function bootstrap() {
  const logger = new Logger('Bootstrap');
  const app = await NestFactory.create(AppModule, {
    logger: ['log', 'warn', 'error', 'debug'],
  });

  const configService = app.get(ConfigService);
  const port       = configService.get<number>('port');
  const nodeEnv    = configService.get<string>('nodeEnv');
  const origins    = configService.get<string[]>('cors.origins');

  /* ── Security ─────────────────────────────────────────────── */
  app.use(helmet({
    // Allow SSE (streaming) through by not setting strict CSP
    contentSecurityPolicy: false,
    crossOriginEmbedderPolicy: false,
  }));

  /* ── CORS ─────────────────────────────────────────────────── */
  app.enableCors({
    origin: (origin, callback) => {
      // Allow requests with no origin (e.g. curl, Postman, server-to-server)
      if (!origin) return callback(null, true);
      if (origins.includes(origin) || nodeEnv === 'development') {
        return callback(null, true);
      }
      callback(new Error(`CORS: Origin "${origin}" not allowed`));
    },
    methods: ['GET', 'POST', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    credentials: true,
  });

  /* ── Global Validation ────────────────────────────────────── */
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,          // strip unknown fields
      forbidNonWhitelisted: true,
      transform: true,          // auto-cast primitives
      transformOptions: { enableImplicitConversion: true },
    }),
  );

  /* ── Shutdown hooks ───────────────────────────────────────── */
  app.enableShutdownHooks();

  await app.listen(port);

  logger.log(`🚀 Claude Backend running on http://localhost:${port}`);
  logger.log(`🌍 Environment : ${nodeEnv}`);
  logger.log(`🔗 CORS origins: ${origins.join(', ')}`);
  logger.log(`📡 Endpoints:`);
  logger.log(`   POST http://localhost:${port}/api/chat`);
  logger.log(`   POST http://localhost:${port}/api/chat/stream`);
  logger.log(`   GET  http://localhost:${port}/api/models`);
  logger.log(`   GET  http://localhost:${port}/api/health`);
}

bootstrap();

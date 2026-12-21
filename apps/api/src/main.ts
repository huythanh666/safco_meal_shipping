import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { existsSync } from 'fs';
import { resolve } from 'path';
import { AppModule } from './app.module';

// Load .env from apps/api/.env or workspace root if present
for (const candidate of [resolve(process.cwd(), '.env'), resolve(process.cwd(), '../../.env')]) {
  if (existsSync(candidate) && typeof (process as any).loadEnvFile === 'function') {
    try {
      (process as any).loadEnvFile(candidate);
      break;
    } catch {
      // Ignore if env file cannot be loaded
    }
  }
}

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  app.setGlobalPrefix('api');

  app.enableCors({
    origin: process.env.CORS_ORIGIN?.split(',') || ['http://localhost:3000'],
    credentials: true,
    exposedHeaders: ['X-Cache', 'X-Idempotent-Replay', 'X-RateLimit-Limit', 'X-RateLimit-Remaining'],
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: true,
    }),
  );

  const port = Number(process.env.PORT || 3001);
  await app.listen(port);
  console.log(`SAFCO Meal Shipping API running on http://localhost:${port}/api`);
}

bootstrap();

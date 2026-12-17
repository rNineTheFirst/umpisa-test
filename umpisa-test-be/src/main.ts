import { ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import type { NextFunction, Request, Response } from 'express';
import { AppModule } from './app.module.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  const config = app.get(ConfigService);
  const feOrigin = config.getOrThrow<string>('API_FE_ORIGIN');

  app.setGlobalPrefix('api');
  // Browsers must use the Content-Type as sent (images are served with their stored type).
  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    next();
  });
  app.enableCors({ origin: feOrigin, credentials: true });
  app.enableCsrfProtection({ trustedOrigins: [feOrigin] });
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true }));

  await app.listen(config.get<string>('API_PORT') ?? 3001);
}
await bootstrap();

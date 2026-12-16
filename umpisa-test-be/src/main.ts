import { ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  const config = app.get(ConfigService);
  const feOrigin = config.getOrThrow<string>('API_FE_ORIGIN');

  app.setGlobalPrefix('api');
  app.enableCors({ origin: feOrigin, credentials: true });
  app.enableCsrfProtection({ trustedOrigins: [feOrigin] });
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true }));

  await app.listen(config.get<string>('API_PORT') ?? 3001);
}
await bootstrap();

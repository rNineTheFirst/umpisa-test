import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { DatabaseModule } from '../database/database.module.js';
import { CommentsController } from './comments.controller.js';
import { PostsController } from './posts.controller.js';
import { PostsRepository } from './posts.repository.js';
import { PostsService } from './posts.service.js';

@Module({
  imports: [DatabaseModule, AuthModule],
  controllers: [PostsController, CommentsController],
  providers: [PostsRepository, PostsService],
})
export class PostsModule {}

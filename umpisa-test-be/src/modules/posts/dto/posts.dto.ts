import {
  IsIn,
  IsISO8601,
  IsNumberString,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';
import { REACTIONS, type Reaction } from '../content-permissions.js';

/** GET /api/posts. Query values arrive as strings (ValidationPipe's transform is off). */
export class FeedQueryDto {
  @IsOptional()
  @IsIn(['newest', 'trending'])
  sort?: 'newest' | 'trending';

  @IsOptional()
  @IsNumberString({ no_symbols: true })
  offset?: string;

  /** The time of the first page: later pages only include posts created by then. */
  @IsOptional()
  @IsISO8601()
  asOf?: string;
}

/** GET /api/posts/:id/comments */
export class OffsetQueryDto {
  @IsOptional()
  @IsNumberString({ no_symbols: true })
  offset?: string;
}

/** POST /api/posts. Trimmed and checked for blanks by the controller. */
export class CreatePostDto {
  @IsString()
  @MaxLength(200)
  title: string;

  @IsString()
  @MaxLength(50000)
  body: string;
}

/** PATCH /api/posts/:id: at least one field. */
export class UpdatePostDto {
  @IsOptional()
  @IsString()
  @MaxLength(200)
  title?: string;

  @IsOptional()
  @IsString()
  @MaxLength(50000)
  body?: string;
}

/** POST /api/posts/:id/comments and PATCH /api/comments/:id. */
export class CommentDto {
  @IsString()
  @MaxLength(2000)
  body: string;
}

/** PUT .../reaction */
export class ReactionDto {
  @IsIn(REACTIONS)
  reaction: Reaction;
}

/** POST /api/shares/:token/visits: a 22-character base64url token. */
export class ShareTokenParam {
  @Matches(/^[A-Za-z0-9_-]{22}$/)
  token: string;
}

import { IsBoolean, IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import type { NameFormat } from '../../auth/auth-user.js';

/**
 * PATCH /api/account/profile. Every field is optional: only the ones sent are
 * saved, and at least one must be sent. Names and bio are trimmed by the
 * controller (ValidationPipe's transform is off), which also checks that
 * the first and last names aren't blank.
 */
export class UpdateProfileDto {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  fName?: string;

  /** Empty saves as no middle name (NULL). */
  @IsOptional()
  @IsString()
  @MaxLength(100)
  mName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  lName?: string;

  /** Empty saves as no bio (NULL). */
  @IsOptional()
  @IsString()
  @MaxLength(160)
  bio?: string;

  @IsOptional()
  @IsIn(['FULL', 'DEFAULT', 'COMPACT'])
  nameFormat?: NameFormat;

  @IsOptional()
  @IsBoolean()
  isPrivate?: boolean;
}

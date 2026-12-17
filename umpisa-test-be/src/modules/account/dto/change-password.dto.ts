import {
  IsByteLength,
  IsNotEmpty,
  IsString,
  Matches,
  MinLength,
} from 'class-validator';

export class ChangePasswordDto {
  @IsString()
  @IsNotEmpty()
  @IsByteLength(1, 4096) // PasswordHasher's limit is 4096 UTF-8 bytes
  currentPassword: string;

  @IsString()
  @MinLength(8)
  @IsByteLength(1, 4096)
  @Matches(/\p{Ll}/u, { message: 'newPassword must contain a lowercase letter' })
  @Matches(/\p{Lu}/u, { message: 'newPassword must contain an uppercase letter' })
  @Matches(/\p{N}/u, { message: 'newPassword must contain a number' })
  @Matches(/[^\p{L}\p{N}]/u, {
    message:
      'newPassword must contain a special character (not a letter or a number)',
  })
  newPassword: string;
}

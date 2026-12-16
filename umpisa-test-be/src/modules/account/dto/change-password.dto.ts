import { IsByteLength, IsNotEmpty, IsString, MinLength } from 'class-validator';

export class ChangePasswordDto {
  @IsString()
  @IsNotEmpty()
  @IsByteLength(1, 4096) // PasswordHasher's limit is 4096 UTF-8 bytes
  currentPassword: string;

  @IsString()
  @MinLength(8)
  @IsByteLength(1, 4096)
  newPassword: string;
}

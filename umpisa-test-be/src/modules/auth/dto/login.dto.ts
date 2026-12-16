import { IsByteLength, IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class LoginDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(50) // users.username is VARCHAR(50)
  username: string;

  @IsString()
  @IsNotEmpty()
  @IsByteLength(1, 4096) // PasswordHasher's limit is 4096 UTF-8 bytes
  password: string;
}

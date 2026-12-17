import { IsBoolean } from 'class-validator';

/** PATCH /api/account/profile. Only `isPrivate` for now, and it's required. */
export class UpdateProfileDto {
  @IsBoolean()
  isPrivate: boolean;
}

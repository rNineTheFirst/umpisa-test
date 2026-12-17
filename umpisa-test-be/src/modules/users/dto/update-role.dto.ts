import { IsIn } from 'class-validator';
import type { Role } from '../../auth/auth-user.js';

/** PATCH /api/users/:id/role. ROOT is never assignable. */
export class UpdateRoleDto {
  @IsIn(['USER', 'MODERATOR', 'ADMIN'])
  role: Exclude<Role, 'ROOT'>;
}

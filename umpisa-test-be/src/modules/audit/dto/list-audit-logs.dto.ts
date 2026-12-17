import { IsIn, IsNumberString, IsOptional, IsString, MaxLength } from 'class-validator';
import { AUDIT_ACTIONS, type AuditAction } from '../audit.repository.js';

/** Query of GET /api/audit-logs. Query values arrive as strings (ValidationPipe's transform is off). */
export class ListAuditLogsDto {
  @IsOptional()
  @IsIn(AUDIT_ACTIONS)
  action?: AuditAction;

  /** Part of the actor's username. */
  @IsOptional()
  @IsString()
  @MaxLength(50)
  actor?: string;

  @IsOptional()
  @IsNumberString({ no_symbols: true })
  page?: string;

  @IsOptional()
  @IsIn(['10', '20', '50'])
  pageSize?: string;
}

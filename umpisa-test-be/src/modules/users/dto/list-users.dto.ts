import { IsIn, IsNumberString, IsOptional, IsString, MaxLength } from 'class-validator';

/** Query of GET /api/users. Query values arrive as strings (ValidationPipe's transform is off). */
export class ListUsersDto {
  /** Part of the username or any name. */
  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;

  @IsOptional()
  @IsNumberString({ no_symbols: true })
  page?: string;

  @IsOptional()
  @IsIn(['10', '20', '50'])
  pageSize?: string;
}

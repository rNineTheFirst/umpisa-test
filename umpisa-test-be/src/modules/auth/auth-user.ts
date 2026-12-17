export type Role = 'USER' | 'MODERATOR' | 'ADMIN' | 'ROOT';
export type UserStatus = 'TEMP' | 'NORMAL' | 'DELETED';
export type NameFormat = 'FULL' | 'DEFAULT' | 'COMPACT';

/** The account created by `npm run db:root`. It is always private, whatever `is_private` says. */
export const ROOT_USERNAME = 'root';

/** Whether a user is the root account (by username, not by role). */
export const isRootAccount = (username: string) => username === ROOT_USERNAME;

/** The logged-in user, as `@CurrentUser()` gives it. Never holds the password hash. */
export interface AuthUser {
  id: number;
  username: string;
  role: Role;
  user_status: UserStatus;
  f_name: string;
  m_name: string | null;
  l_name: string;
  name_format: NameFormat;
  bio: string | null;
  is_private: boolean;
  has_avatar: boolean;
  has_cover: boolean;
}

declare module '@nestjs/authentication' {
  interface AuthenticationTypes {
    user: AuthUser;
  }
}

export type Role = 'USER' | 'MODERATOR' | 'ADMIN' | 'ROOT';
export type UserStatus = 'TEMP' | 'NORMAL' | 'DELETED';

/** The logged-in user, as `@CurrentUser()` gives it. Never holds the password hash. */
export interface AuthUser {
  id: number;
  username: string;
  role: Role;
  user_status: UserStatus;
  f_name: string;
  m_name: string | null;
  l_name: string;
  bio: string | null;
  is_private: boolean;
}

declare module '@nestjs/authentication' {
  interface AuthenticationTypes {
    user: AuthUser;
  }
}

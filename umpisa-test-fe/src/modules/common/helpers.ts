import axios from "axios";

/** The API client: every request goes to VITE_API_URL and carries the session cookie. */
export const api = axios.create({
  baseURL: `${import.meta.env.VITE_API_URL}/api`,
  withCredentials: true,
});

/**
 * The message to show for a failed request: the API's `message`
 * (a string, or a list from validation), else the error's own message.
 */
export function getErrorMessage(error: unknown): string {
  if (axios.isAxiosError<{ message?: string | string[] }>(error)) {
    const message = error.response?.data?.message;
    if (Array.isArray(message)) return message.join(". ");
    if (message) return message;
  }
  return error instanceof Error ? error.message : String(error);
}

/** "1 comment", "2 comments": a count with its word, singular or plural. */
export function plural(count: number, one: string, many = `${one}s`) {
  return `${count} ${count === 1 ? one : many}`;
}

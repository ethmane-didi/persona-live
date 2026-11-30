import type { Usage } from "./usage";

/** The signed-in user, as the page needs it. */
export type Account = {
  email: string;
  /** Null if usage couldn't be read (e.g. supabase/schema.sql not run yet). */
  usage: Usage | null;
};

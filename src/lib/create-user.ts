import { createClient } from "@supabase/supabase-js";

/**
 * Creates a login without signing the admin out: a throwaway client that keeps no session.
 * The new account can see nothing until the admin gives it a role.
 */
export async function createLogin(email: string, password: string, fullName: string) {
  const client = createClient(
    import.meta.env.VITE_SUPABASE_URL,
    import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
    { auth: { persistSession: false, autoRefreshToken: false, storageKey: "slr-new-user" } },
  );
  const { data, error } = await client.auth.signUp({
    email,
    password,
    options: { data: { full_name: fullName } },
  });
  if (error) throw new Error(error.message);
  // an already-registered email comes back with no identities
  if (!data.user?.identities?.length) throw new Error("This email already has an account");
  return { id: data.user.id, needsConfirm: !data.session };
}

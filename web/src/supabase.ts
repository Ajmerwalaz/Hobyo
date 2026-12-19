import { createClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

// If the settings are missing (for example on the live site before we add them),
// login is simply switched off instead of breaking the page.
export const supabase = url && key ? createClient(url, key) : null;

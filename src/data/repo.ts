import { demo } from './demo'
import type { Repo } from './types'
const url = import.meta.env.VITE_SUPABASE_URL, key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
/** With no keys the whole thing runs in the browser. The Supabase half isn't even downloaded. */
export const repo: Promise<Repo> = url && key ? import('./supabase').then((m) => m.supabaseRepo(url, key)) : Promise.resolve(demo)

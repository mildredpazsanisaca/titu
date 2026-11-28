import { isDemoMode } from '../config';
import type { Repo } from '../types';
import { createLocalRepo } from './localRepo';
import { createSupabaseRepo } from './supabaseRepo';

export function createRepo(opts: { userId: string; getToken: () => Promise<string | null> }): Repo {
  return isDemoMode ? createLocalRepo(opts.userId) : createSupabaseRepo(opts.userId, opts.getToken);
}

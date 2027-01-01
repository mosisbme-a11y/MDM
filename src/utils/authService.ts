import { createClient } from '@supabase/supabase-js';
import {
  supabase,
  supabaseUrl,
  supabaseAnonKey,
  isSupabaseConfigured,
  isSupabasePausedError
} from '../lib/supabase';
import { AuthUser } from '../types';

const REMEMBER_KEY = 'epss_remember_login';
const SESSION_ACTIVE_KEY = 'epss_session_active';

/**
 * Old versions kept user accounts in localStorage.
 */
export function purgeLegacyCredentials(): void {
  // Logic removed to ensure zero local storage interaction
}

interface ProfileRow {
  uid: string;
  email: string;
  full_name: string | null;
  username: string | null;
  role: string | null;
  hub: string | null;
  is_admin: boolean | null;
  is_active: boolean | null;
}

async function loadProfile(
  userId: string,
  email: string,
  userMetadata?: Record<string, any>
): Promise<AuthUser | null> {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from('users')
    .select('uid,email,full_name,username,role,hub,is_admin,is_active')
    .eq('uid', userId)
    .maybeSingle();

  if (error || !data) return null;
  const row = data as ProfileRow;
  if (row.is_active === false) return null;

  const allowedActivities = Array.isArray(userMetadata?.allowed_activities)
    ? userMetadata.allowed_activities.filter((id: unknown): id is string => typeof id === 'string')
    : undefined;

  return {
    id: row.uid,
    uid: row.uid,
    username: row.username || email.split('@')[0],
    name: row.full_name || email,
    email: row.email || email,
    role: row.role || 'viewer',
    hub: row.hub || '',
    isAdmin: Boolean(row.is_admin),
    allowedActivities
  };
}

export interface SignInResult {
  user?: AuthUser;
  error?: string;
}

export async function signInWithPassword(
  email: string,
  password: string,
  remember: boolean
): Promise<SignInResult> {
  if (!supabase || !isSupabaseConfigured) {
    return { error: 'Supabase is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env and rebuild.' };
  }

  try {
    const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (error || !data.user) {
      if (isSupabasePausedError(error) || error?.message?.toLowerCase().includes('fetch') || error?.message?.toLowerCase().includes('network')) {
        return {
          error: 'Network error. Try again'
        };
      }
      return { error: 'Invalid email or password.' };
    }

    const profile = await loadProfile(data.user.id, data.user.email || email, data.user.user_metadata);
    if (!profile) {
      await supabase.auth.signOut();
      return { error: 'This account has no active profile. Ask the System Admin to activate it.' };
    }

    try {
      sessionStorage.setItem(SESSION_ACTIVE_KEY, '1');
    } catch {
      // ignore
    }
    return { user: profile };
  } catch (err: any) {
    if (isSupabasePausedError(err) || err?.message?.toLowerCase().includes('fetch') || err?.message?.toLowerCase().includes('network')) {
      return {
        error: 'Network error. Try again'
      };
    }
    return { error: err?.message || 'Network error. Try again' };
  }
}

/**
 * Restores the signed-in user after a page reload.
 */
export async function restoreSession(): Promise<AuthUser | null> {
  if (!supabase) return null;
  try {
    const { data } = await supabase.auth.getSession();
    let session = data.session;
    if (!session) return null;

    const activeThisSession = sessionStorage.getItem(SESSION_ACTIVE_KEY) === '1';
    if (!activeThisSession) {
      await supabase.auth.signOut();
      return null;
    }

    // Check if token is expired or close to expiring (within 30 seconds)
    const expiresAt = session.expires_at ? session.expires_at * 1000 : 0;
    if (expiresAt > 0 && expiresAt <= Date.now() + 30_000) {
      try {
        const { data: refreshed, error } = await supabase.auth.refreshSession();
        if (error || !refreshed.session) {
          console.warn('[AuthService] Stored session has expired and could not be refreshed:', error?.message);
          await signOut();
          return null;
        }
        session = refreshed.session;
      } catch (err) {
        console.warn('[AuthService] Refresh failed during session restoration:', err);
        await signOut();
        return null;
      }
    }

    const profile = await loadProfile(session.user.id, session.user.email || '', session.user.user_metadata);
    if (!profile) {
      await supabase.auth.signOut();
      return null;
    }
    return profile;
  } catch {
    return null;
  }
}

export async function signOut(): Promise<void> {
  try {
    sessionStorage.removeItem(SESSION_ACTIVE_KEY);
    if (supabase) await supabase.auth.signOut();
  } catch {
    // ignore
  }
}

/**
 * Calls back with null when the session ends (sign-out elsewhere, expired refresh token, account removed).
 */
export function onSignedOut(callback: () => void): () => void {
  if (!supabase) return () => {};
  const { data } = supabase.auth.onAuthStateChange((event) => {
    if (event === 'SIGNED_OUT') callback();
  });
  return () => data.subscription.unsubscribe();
}

export interface ChangePasswordResult {
  success: boolean;
  error?: string;
}

export async function changePasswordWithCurrent(
  email: string,
  currentPassword: string,
  newPassword: string
): Promise<ChangePasswordResult> {
  if (!supabase || !isSupabaseConfigured) {
    return { success: false, error: 'Authentication service is not configured.' };
  }

  const trimmedEmail = email.trim();
  if (!trimmedEmail || !trimmedEmail.includes('@')) {
    return { success: false, error: 'Please enter a valid email address.' };
  }
  if (!currentPassword) {
    return { success: false, error: 'Please enter your current password.' };
  }
  if (typeof newPassword !== 'string' || newPassword.length < 8) {
    return { success: false, error: 'New password must be at least 8 characters.' };
  }
  if (newPassword === currentPassword) {
    return { success: false, error: 'New password must be different from your current password.' };
  }

  try {
    const { data, error } = await supabase.auth.signInWithPassword({
      email: trimmedEmail,
      password: currentPassword
    });
    if (error || !data.user) {
      if (
        isSupabasePausedError(error) ||
        error?.message?.toLowerCase().includes('fetch') ||
        error?.message?.toLowerCase().includes('network')
      ) {
        return { success: false, error: 'Network error. Try again.' };
      }
      return { success: false, error: 'Invalid email or current password.' };
    }

    const profile = await loadProfile(
      data.user.id,
      data.user.email || trimmedEmail,
      data.user.user_metadata
    );
    if (!profile) {
      await supabase.auth.signOut();
      return {
        success: false,
        error: 'This account has no active profile. Contact the System Admin.'
      };
    }

    const { error: updateError } = await supabase.auth.updateUser({
      password: newPassword
    });
    await supabase.auth.signOut();

    if (updateError) {
      if (
        isSupabasePausedError(updateError) ||
        updateError.message?.toLowerCase().includes('fetch') ||
        updateError.message?.toLowerCase().includes('network')
      ) {
        return { success: false, error: 'Network error. Try again.' };
      }
      return { success: false, error: updateError.message || 'Could not update password.' };
    }

    return { success: true };
  } catch (err: any) {
    try {
      await supabase.auth.signOut();
    } catch {
      // ignore cleanup error
    }
    if (
      isSupabasePausedError(err) ||
      err?.message?.toLowerCase().includes('fetch') ||
      err?.message?.toLowerCase().includes('network')
    ) {
      return { success: false, error: 'Network error. Try again.' };
    }
    return { success: false, error: err?.message || 'Unexpected error. Try again.' };
  }
}

export interface VerifyPasswordResult {
  success: boolean;
  error?: string;
}

/**
 * Verifies the currently signed-in user's password against Supabase Auth
 * using an isolated ephemeral client so the active browser session is never mutated.
 */
export async function verifyCurrentUserPassword(
  email: string,
  password: string
): Promise<VerifyPasswordResult> {
  if (!isSupabaseConfigured || !supabaseUrl || !supabaseAnonKey) {
    return { success: false, error: 'Authentication service is not configured.' };
  }

  const trimmedEmail = email.trim();
  if (!trimmedEmail || !trimmedEmail.includes('@')) {
    return { success: false, error: 'Signed-in user email is invalid. Please sign in again.' };
  }
  if (!password) {
    return { success: false, error: 'Please enter your user password.' };
  }

  const verifierClient = createClient(supabaseUrl, supabaseAnonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false
    }
  });

  try {
    const { data, error } = await verifierClient.auth.signInWithPassword({
      email: trimmedEmail,
      password
    });

    await verifierClient.auth.signOut().catch(() => {});

    if (error || !data.user) {
      if (
        isSupabasePausedError(error) ||
        error?.message?.toLowerCase().includes('fetch') ||
        error?.message?.toLowerCase().includes('network')
      ) {
        return { success: false, error: 'Network error while verifying password. Try again.' };
      }
      return { success: false, error: 'Incorrect user password. Please try again.' };
    }

    return { success: true };
  } catch (err: any) {
    await verifierClient.auth.signOut().catch(() => {});
    if (
      isSupabasePausedError(err) ||
      err?.message?.toLowerCase().includes('fetch') ||
      err?.message?.toLowerCase().includes('network')
    ) {
      return { success: false, error: 'Network error while verifying password. Try again.' };
    }
    return { success: false, error: err?.message || 'Could not verify user password.' };
  }
}



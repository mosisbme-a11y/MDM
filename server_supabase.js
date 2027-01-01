import 'dotenv/config';
import { createClient } from '@supabase/supabase-js';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const envPath = path.join(__dirname, '.env');
const envExamplePath = path.join(__dirname, 'env.example');



if (!fs.existsSync(envPath) && fs.existsSync(envExamplePath)) {
  try {
    fs.copyFileSync(envExamplePath, envPath);
  } catch (err) {
    // ignore
  }
}

const DEFAULT_SUPABASE_URL = 'https://oyfhffheomcrrcmerodx.supabase.co';
const DEFAULT_SUPABASE_SERVICE_ROLE_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im95ZmhmZmhlb21jcnJjbWVyb2R4Iiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc5MzY5Mjg2NywiZXhwIjoyMTA5MjY4ODY3fQ.WIkME2B7LmHYQ60K0yzpglaZZp18Vu9U_yxtr8FILwU';

const normalizeSupabaseUrl = (raw) => {
  let trimmed = String(raw || '').trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  const dashboardMatch = trimmed.match(/supabase\.com\/(?:dashboard\/)?project\/([a-z0-9]+)/i);
  if (dashboardMatch && dashboardMatch[1]) {
    return `https://${dashboardMatch[1]}.supabase.co`;
  }
  if (!trimmed.startsWith('http://') && !trimmed.startsWith('https://')) {
    trimmed = `https://${trimmed.replace(/\.supabase\.co$/, '')}.supabase.co`;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.hostname.endsWith('.supabase.co')) {
      return parsed.origin;
    }
  } catch {
    // keep trimmed for isValidUrl check
  }
  return trimmed;
};

const url = normalizeSupabaseUrl(process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || DEFAULT_SUPABASE_URL);
const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || DEFAULT_SUPABASE_SERVICE_ROLE_KEY).trim();

const isValidUrl = (u) => {
  if (!u) return false;
  try {
    const parsed = new URL(u);
    return (parsed.protocol === 'http:' || parsed.protocol === 'https:') && parsed.host !== '';
  } catch (e) {
    return false;
  }
};

export const isSupabaseAdminConfigured = Boolean(
  url &&
  serviceKey &&
  isValidUrl(url) &&
  !url.includes('your-project-id') &&
  !serviceKey.includes('your-service')
);

let adminClient = null;
if (isSupabaseAdminConfigured) {
  try {
    adminClient = createClient(url, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false }
    });
  } catch (err) {
    console.error('[Supabase] CRITICAL: Failed to initialize Primary Admin Client:', err.message);
  }
}

export const supabaseAdmin = adminClient;

// Optional Cloud 2 (Secondary Supabase) for offloading Inbound/Procurement/Contracts/Files
const secondaryUrl = normalizeSupabaseUrl(process.env.SUPABASE_SECONDARY_URL || '');
const secondaryKey = String(process.env.SUPABASE_SECONDARY_SERVICE_ROLE_KEY || '').trim();

export const isSupabaseSecondaryConfigured = Boolean(
  secondaryUrl &&
  secondaryKey &&
  isValidUrl(secondaryUrl) &&
  !secondaryUrl.includes('your-project-id') &&
  !secondaryKey.includes('your-service') &&
  secondaryUrl !== url
);

let secondaryClient = null;
if (isSupabaseSecondaryConfigured) {
  try {
    secondaryClient = createClient(secondaryUrl, secondaryKey, {
      auth: { persistSession: false, autoRefreshToken: false }
    });
  } catch (err) {
    console.error('[Supabase Cloud 2] CRITICAL: Failed to initialize Secondary Admin Client:', err.message);
  }
}

export const supabaseSecondaryAdmin = secondaryClient;

if (!isSupabaseAdminConfigured) {
  console.warn(
    '[Supabase] SERVICE ROLE configuration is missing or invalid. ' +
    'Backend data sync and admin auth features will be disabled. ' +
    'Ensure SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are set correctly in your environment.'
  );
} else if (isSupabaseSecondaryConfigured) {
  console.log('[Supabase] Dual-Cloud mode active: Cloud 1 (Primary) + Cloud 2 (Secondary) connected.');
}

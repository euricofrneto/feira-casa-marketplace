import 'server-only';
import { fetchCredential } from './database';

let _cached: { baseUrl: string; apiKey: string; instance: string } | null = null;

async function getConfig() {
  if (_cached) return _cached;
  const [baseUrl, apiKey, instance] = await Promise.all([
    fetchCredential('evolution_api_url'),
    fetchCredential('evolution_api_key'),
    fetchCredential('evolution_instance'),
  ]);
  if (!baseUrl || !apiKey || !instance) return null;
  _cached = { baseUrl: baseUrl.replace(/\/$/, ''), apiKey, instance };
  return _cached;
}

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

// Random int between min and max (inclusive)
function rand(min: number, max: number) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

// Standard send — for transactional messages (order notifications etc.)
export async function sendWhatsApp(phone: string, message: string): Promise<void> {
  const number = phone.replace(/\D/g, '');
  if (!number) return;

  const cfg = await getConfig();
  if (!cfg) return;

  try {
    await fetch(`${cfg.baseUrl}/message/sendText/${cfg.instance}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: cfg.apiKey },
      body: JSON.stringify({ number, text: message }),
    });
  } catch {
    // Fire-and-forget — never break order flow
  }
}

// Human-like send — for CRM campaigns.
// 1. Sends "composing" presence indicator (shows "digitando..." in WhatsApp)
// 2. Waits a random time proportional to message length (simulates actual typing)
// 3. Sends the text
// 4. Clears composing indicator
// This avoids Meta's bulk-send detection heuristics.
export async function sendWhatsAppHuman(phone: string, message: string): Promise<void> {
  const number = phone.replace(/\D/g, '');
  if (!number) return;

  const cfg = await getConfig();
  if (!cfg) return;

  const headers = { 'Content-Type': 'application/json', apikey: cfg.apiKey };

  try {
    // Show "digitando..." indicator
    await fetch(`${cfg.baseUrl}/chat/updatePresence/${cfg.instance}`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ number, options: { presence: 'composing' } }),
    }).catch(() => {});

    // Simulate typing speed: 40–80ms per char, capped at 8 seconds
    const typingMs = Math.min(message.length * rand(40, 80), 8000);
    // Add slight random jitter ±500ms so each message feels different
    await sleep(typingMs + rand(-500, 500));

    // Send the actual message
    await fetch(`${cfg.baseUrl}/message/sendText/${cfg.instance}`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ number, text: message }),
    });

    // Clear composing indicator
    await fetch(`${cfg.baseUrl}/chat/updatePresence/${cfg.instance}`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ number, options: { presence: 'paused' } }),
    }).catch(() => {});
  } catch {
    // Never break caller flow
  }
}

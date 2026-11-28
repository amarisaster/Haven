/**
 * Haven TTS — supports browser voices, ElevenLabs, and local Cove servers.
 */

import { apiBase, authedFetch } from './api';

const LS_VOICE = 'haven-tts-voice';
const LS_ELEVEN_KEY = 'haven-eleven-key';
const LS_ELEVEN_VOICE = 'haven-eleven-voice-id';
const LS_COVE_URL = 'haven-cove-url';

export interface TTSSettings {
  mode: 'browser' | 'elevenlabs' | 'cove';
  browserVoice: string;  // voice name
  elevenLabsKey: string;
  elevenLabsVoiceId: string;
  coveUrl: string;  // local Cove server, e.g. http://192.168.1.50:8440
}

export function getTTSSettings(): TTSSettings {
  return {
    mode: (localStorage.getItem('haven-tts-mode') as 'browser' | 'elevenlabs' | 'cove') || 'browser',
    browserVoice: localStorage.getItem(LS_VOICE) || '',
    elevenLabsKey: localStorage.getItem(LS_ELEVEN_KEY) || '',
    elevenLabsVoiceId: localStorage.getItem(LS_ELEVEN_VOICE) || '',
    coveUrl: localStorage.getItem(LS_COVE_URL) || '',
  };
}

export function saveTTSSettings(settings: Partial<TTSSettings>) {
  if (settings.mode !== undefined) {
    localStorage.setItem('haven-tts-mode', settings.mode);
    import('./api').then(({ pushPreference }) => pushPreference('tts-mode', settings.mode!)).catch(() => {});
  }
  if (settings.browserVoice !== undefined) localStorage.setItem(LS_VOICE, settings.browserVoice);
  if (settings.elevenLabsKey !== undefined) localStorage.setItem(LS_ELEVEN_KEY, settings.elevenLabsKey);
  if (settings.elevenLabsVoiceId !== undefined) localStorage.setItem(LS_ELEVEN_VOICE, settings.elevenLabsVoiceId);
  if (settings.coveUrl !== undefined) localStorage.setItem(LS_COVE_URL, settings.coveUrl);
}

export function getBrowserVoices(): SpeechSynthesisVoice[] {
  // Web Speech API isn't universally present in Android WebView; returning an
  // empty list keeps callers from throwing on undefined.
  if (typeof speechSynthesis === 'undefined') return [];
  try {
    return speechSynthesis.getVoices();
  } catch {
    return [];
  }
}

let currentAudio: HTMLAudioElement | null = null;

// Web Audio for Cove: Android's app-WebView (Haven is Capacitor, not a browser) won't
// reliably play a bare <audio> element fed from an async fetch, but a decoded Web Audio
// buffer played through an AudioContext that was UNLOCKED on the user's tap works — this is
// the same thing Nexus (which plays fine) does under the hood.
let coveCtx: AudioContext | null = null;
let coveSource: AudioBufferSourceNode | null = null;

function unlockCoveCtx(): AudioContext | null {
  try {
    if (!coveCtx) {
      const AC = window.AudioContext
        || (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      coveCtx = new AC();
    }
    // Must be kicked off inside the tap gesture; deliberately not awaited here.
    if (coveCtx.state === 'suspended') void coveCtx.resume();
    return coveCtx;
  } catch { return null; }
}

export async function speak(text: string, onEnd?: () => void): Promise<void> {
  stop();
  const settings = getTTSSettings();

  if (settings.mode === 'cove' && settings.coveUrl) {
    unlockCoveCtx(); // unlock Web Audio inside the tap gesture, before any async work
    await speakCove(text, settings, onEnd);
  } else if (settings.mode === 'elevenlabs' && settings.elevenLabsKey && settings.elevenLabsVoiceId) {
    await speakElevenLabs(text, settings, onEnd);
  } else {
    speakBrowser(text, settings, onEnd);
  }
}

// Cove — local LuxTTS server, reached over Tailscale on mobile. Retries a couple times on a
// transient network blip (so it doesn't silently fall back), and on total failure ends
// quietly rather than swapping to the phone's built-in voice (Cove is a chosen voice).
// Fetch Cove's audio via the WebView's own fetch — the same engine the phone's browser uses
// to reach Cove fine over local WiFi. (CapacitorHttp / native OkHttp timed out on everything,
// even a browser-reachable LAN IP, so it's out.) allowMixedContent=true lets this https app
// fetch the plain-http:// Cove server. Returns null on failure and records why in `reason`.
async function fetchCoveAudio(ttsUrl: string, text: string, reason: { msg: string }): Promise<ArrayBuffer | null> {
  // Simple GET (text in the query, no custom headers, no body) — a "simple" cross-origin
  // request that skips the CORS preflight the WebView hangs on. This is the exact request
  // shape the phone's browser used to reach Cove successfully.
  const url = `${ttsUrl}?text=${encodeURIComponent(text.slice(0, 2000))}`;
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), 25000);
  try {
    const resp = await fetch(url, { method: 'GET', signal: ac.signal });
    if (!resp.ok) { reason.msg = `HTTP ${resp.status}`; return null; }
    return await resp.arrayBuffer();
  } catch (e) { reason.msg = `fetch failed: ${(e as Error)?.name || ''} ${(e as Error)?.message || String(e)}`; return null; }
  finally { clearTimeout(timer); }
}

async function speakCove(text: string, settings: TTSSettings, onEnd?: () => void) {
  const url = `${settings.coveUrl.replace(/\/+$/, '')}/api/tts`;
  const reason = { msg: 'never ran' };
  for (let attempt = 0; attempt < 3; attempt++) {
    const bytes = await fetchCoveAudio(url, text, reason);
    if (!bytes) continue;

    // decode + play via Web Audio (reliable in the WebView)
    const ctx = unlockCoveCtx();
    if (ctx) {
      try {
        if (ctx.state === 'suspended') await ctx.resume();
        const buf = await ctx.decodeAudioData(bytes.slice(0)); // slice: decode detaches the buffer
        const src = ctx.createBufferSource();
        coveSource = src;
        src.buffer = buf;
        src.connect(ctx.destination);
        src.onended = () => { if (coveSource === src) coveSource = null; onEnd?.(); };
        src.start();
        return;
      } catch (e) { reason.msg = `Web Audio failed (ctx=${ctx.state}): ${(e as Error)?.message || String(e)}`; }
    } else {
      reason.msg = 'no AudioContext available';
    }

    // fallback: HTMLAudioElement
    try {
      const objUrl = URL.createObjectURL(new Blob([bytes], { type: 'audio/wav' }));
      const audio = new Audio(objUrl);
      currentAudio = audio;
      audio.onended = () => { URL.revokeObjectURL(objUrl); currentAudio = null; onEnd?.(); };
      audio.onerror = () => { URL.revokeObjectURL(objUrl); currentAudio = null; onEnd?.(); };
      await audio.play();
      return;
    } catch (e) { reason.msg = `<audio> play failed: ${(e as Error)?.message || String(e)}`; }
  }
  console.warn(`Cove read-aloud failed: ${reason.msg}`);
  onEnd?.();
}

export function stop() {
  // Guarded: some Android WebViews have no speechSynthesis, and an unguarded .cancel()
  // throws here — which killed read-aloud before it ever started (speak() calls stop() first).
  try { if (typeof speechSynthesis !== 'undefined') speechSynthesis.cancel(); } catch { /* ignore */ }
  if (coveSource) {
    try { coveSource.onended = null; coveSource.stop(); } catch { /* already stopped */ }
    coveSource = null;
  }
  if (currentAudio) {
    currentAudio.pause();
    currentAudio.src = '';
    currentAudio = null;
  }
}

function speakBrowser(text: string, settings: TTSSettings, onEnd?: () => void) {
  // Check if Web Speech API is available (not on Android WebView)
  if (!('speechSynthesis' in window) || window.speechSynthesis.getVoices().length === 0) {
    speakCloud(text, onEnd);
    return;
  }

  const utterance = new SpeechSynthesisUtterance(text);

  if (settings.browserVoice) {
    const voices = speechSynthesis.getVoices();
    const match = voices.find(v => v.name === settings.browserVoice);
    if (match) utterance.voice = match;
  }

  utterance.onend = () => onEnd?.();
  utterance.onerror = () => onEnd?.();
  speechSynthesis.speak(utterance);
}

async function speakCloud(text: string, onEnd?: () => void) {
  // Cloud TTS fallback — routes through the user's own Haven Worker at /api/tts.
  // If their Worker doesn't implement /api/tts, the fetch returns 404 and we
  // silently give up. Users needing Android TTS should configure ElevenLabs.
  const base = apiBase();
  if (!base) { onEnd?.(); return; }
  try {
    const resp = await authedFetch(`${base}/api/tts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: text.slice(0, 1000) }),
    });
    if (!resp.ok) { onEnd?.(); return; }

    const blob = await resp.blob();
    const url = URL.createObjectURL(blob);
    const audio = new Audio(url);
    currentAudio = audio;
    audio.onended = () => { URL.revokeObjectURL(url); currentAudio = null; onEnd?.(); };
    audio.onerror = () => { URL.revokeObjectURL(url); currentAudio = null; onEnd?.(); };
    audio.play();
  } catch {
    onEnd?.();
  }
}

async function speakElevenLabs(text: string, settings: TTSSettings, onEnd?: () => void) {
  try {
    const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${settings.elevenLabsVoiceId}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'xi-api-key': settings.elevenLabsKey,
      },
      body: JSON.stringify({
        text,
        model_id: 'eleven_multilingual_v2',
        voice_settings: { stability: 0.5, similarity_boost: 0.75 },
      }),
    });

    if (!res.ok) {
      console.error('ElevenLabs error:', res.status);
      // Fall back to browser
      speakBrowser(text, settings, onEnd);
      return;
    }

    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const audio = new Audio(url);
    currentAudio = audio;
    audio.onended = () => {
      URL.revokeObjectURL(url);
      currentAudio = null;
      onEnd?.();
    };
    audio.onerror = () => {
      URL.revokeObjectURL(url);
      currentAudio = null;
      onEnd?.();
    };
    audio.play();
  } catch {
    speakBrowser(text, settings, onEnd);
  }
}

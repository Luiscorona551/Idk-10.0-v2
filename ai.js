const DEFAULT_BASE_URL = 'https://api.openai.com/v1';
const GOOGLE_OPENAI_BASE = 'https://generativelanguage.googleapis.com/v1beta/openai';
const GOOGLE_NATIVE_BASE = 'https://generativelanguage.googleapis.com/v1beta';
const MAX_MESSAGES = 24;
const MAX_TEXT = 12000;
const REQUEST_TIMEOUT = 45000;

const configuredKey = () => String(process.env.AI_API_KEY || process.env.OPENAI_API_KEY || '').trim();
const configuredModel = () => String(process.env.AI_MODEL || 'gpt-4o-mini').trim() || 'gpt-4o-mini';
const isGoogleKey = value => /^(AQ[._A-Za-z0-9-]{6,}|AIza[A-Za-z0-9_-]{20,})/.test(String(value || '').trim());

function baseURL(key = '') {
  const fallback = isGoogleKey(key || configuredKey()) ? GOOGLE_OPENAI_BASE : DEFAULT_BASE_URL;
  const value = String(process.env.AI_BASE_URL || fallback)
    .trim()
    .replace(/\/(chat\/completions|images\/generations)\/?$/i, '')
    .replace(/\/+$/, '');
  try {
    const parsed = new URL(value);
    if (!['http:', 'https:'].includes(parsed.protocol)) throw new Error('Unsupported protocol');
    return parsed.toString().replace(/\/+$/, '');
  } catch {
    return fallback;
  }
}

function effectiveModel(value) {
  const model = String(value || '').trim() || 'gpt-4o-mini';
  const lowered = model.toLowerCase();
  if (baseURL().includes('generativelanguage.googleapis.com')) {
    if (['gpt-4o-mini', 'gpt-4o', 'gpt-3.5-turbo', 'gemini-2.5-flash', 'gemini-2.0-flash'].includes(lowered)) return 'gemini-3.6-flash';
  }
  return model;
}

function cleanMessages(value) {
  if (!Array.isArray(value)) return [];
  return value.slice(-MAX_MESSAGES).flatMap(item => {
    if (!item || !['system', 'user', 'assistant'].includes(item.role)) return [];
    const content = String(item.content ?? '').trim().slice(0, MAX_TEXT);
    return content ? [{ role: item.role, content }] : [];
  });
}

function sendError(res, status, message) {
  return res.status(status).json({ error: { message } });
}

export function aiStatus() {
  let provider = 'OpenAI-compatible provider';
  try { provider = new URL(baseURL()).hostname; } catch { /* use the label above */ }
  return { configured: Boolean(configuredKey()), model: effectiveModel(configuredModel()), provider };
}

export async function aiRequest(req, res) {
  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const mode = ['chat', 'code', 'image'].includes(body.mode) ? body.mode : 'chat';
  const key = String(body.apiKey || configuredKey()).trim();
  if (!key) return sendError(res, 503, 'The AI key is not configured. Set AI_API_KEY on the server or add a one-time key in the AI window.');

  const model = effectiveModel(String(body.model || configuredModel()).trim().slice(0, 120));
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT);
  const image = mode === 'image';
  const base = baseURL(key);
  const googleNative = isGoogleKey(key) && base.includes('generativelanguage.googleapis.com');
  const url = `${base}/${image ? 'images/generations' : 'chat/completions'}`;
  const prompt = String(body.prompt || '').trim().slice(0, MAX_TEXT);
  const messages = cleanMessages(body.messages);

  if (image && !prompt) {
    clearTimeout(timeout);
    return sendError(res, 400, 'An image description is required.');
  }
  if (!image && !messages.length) {
    clearTimeout(timeout);
    return sendError(res, 400, 'A message is required.');
  }

  const payload = image
    ? { model, prompt, n: 1, size: '1024x1024' }
    : { model, messages, temperature: .7 };

  try {
    if (image && googleNative) {
      const nativeUrl = `${GOOGLE_NATIVE_BASE}/models/${model}:generateContent`;
      const nativeResponse = await fetch(nativeUrl, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: prompt }] }], generationConfig: { responseModalities: ['TEXT', 'IMAGE'] } }),
        signal: controller.signal
      });
      const nativeText = await nativeResponse.text();
      let nativeData;
      try { nativeData = nativeText ? JSON.parse(nativeText) : {}; } catch { nativeData = { error: { message: nativeText || 'The AI returned an unreadable response.' } }; }
      if (!nativeResponse.ok) return res.status(nativeResponse.status).json(nativeData);
      const parts = nativeData.candidates?.[0]?.content?.parts || [];
      const imagePart = parts.find(part => part.inlineData?.data);
      if (!imagePart) return sendError(res, 502, 'The AI returned no image for that description.');
      return res.json({ data: [{ b64_json: imagePart.inlineData.data }], created: Math.floor(Date.now() / 1000) });
    }
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` },
      body: JSON.stringify(payload),
      signal: controller.signal
    });
    const text = await response.text();
    let data;
    try { data = text ? JSON.parse(text) : {}; } catch { data = { error: { message: text || 'The AI returned an unreadable response.' } }; }
    if (!response.ok) return res.status(response.status).json(data);
    return res.json(data);
  } catch (error) {
    return sendError(res, error.name === 'AbortError' ? 504 : 502, error.name === 'AbortError' ? 'The AI request timed out.' : 'The AI service could not be reached.');
  } finally {
    clearTimeout(timeout);
  }
}

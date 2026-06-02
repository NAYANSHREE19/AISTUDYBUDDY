'use strict';

const express        = require('express');
const router         = express.Router();
const OpenAI         = require('openai');
const fs             = require('fs');
const path           = require('path');
const authMiddleware = require('../middleware/authMiddleware');

// ─────────────────────────────────────────────────────────────
// Data helpers
// ─────────────────────────────────────────────────────────────
const DATA_FILE = path.join(__dirname, '../data/pdfs.json');

function getPdfs() {
  if (!fs.existsSync(DATA_FILE)) return [];
  try { return JSON.parse(fs.readFileSync(DATA_FILE, 'utf8')); }
  catch { return []; }
}

function getPdfForUser(pdfId, userId) {
  const pdfs = getPdfs();
  return pdfs.find((p) => p.id === pdfId && p.userId === userId) || null;
}

// ─────────────────────────────────────────────────────────────
// OpenRouter client
// ─────────────────────────────────────────────────────────────
const OPENROUTER_KEY = process.env.OPENROUTER_API_KEY || '';

if (!OPENROUTER_KEY || OPENROUTER_KEY === 'your_openrouter_key_here') {
  console.error('❌ [ai.js] OPENROUTER_API_KEY is missing or still the placeholder.');
  console.error('   → Get a free key at https://openrouter.ai/keys');
  console.error('   → Set it in backend/.env:  OPENROUTER_API_KEY=sk-or-...');
}

const client = new OpenAI({
  baseURL: 'https://openrouter.ai/api/v1',
  apiKey:  OPENROUTER_KEY,
  defaultHeaders: {
    'HTTP-Referer': 'http://localhost:5173',
    'X-Title':      'AI Study Buddy',
  },
});

// ─────────────────────────────────────────────────────────────
// Model lists
// ─────────────────────────────────────────────────────────────
// For /chat and /quiz — full fallback chain
const CHAT_MODELS = [
  'mistralai/mistral-7b-instruct:free',
  'meta-llama/llama-3.1-8b-instruct:free',
  'meta-llama/llama-3.3-70b-instruct:free',
  'openai/gpt-3.5-turbo',
];

// For /explain — two-model simple chain (primary + one paid fallback)
const EXPLAIN_MODELS = [
  'mistralai/mistral-7b-instruct:free',
  'openai/gpt-3.5-turbo',
];

// ─────────────────────────────────────────────────────────────
// Error helpers
// ─────────────────────────────────────────────────────────────
function isRateLimit(err) {
  const msg = (err && err.message) ? err.message : '';
  return err?.status === 429 || msg.includes('429') || msg.includes('Too Many Requests') || msg.includes('rate limit');
}

function isModelError(err) {
  const msg = (err && err.message) ? err.message : '';
  return err?.status === 404 || msg.includes('404') || msg.includes('not found') || msg.includes('No endpoints');
}

function isBadKey(err) {
  const msg = (err && err.message) ? err.message : '';
  return err?.status === 401 || msg.includes('401') || msg.includes('Unauthorized') || msg.includes('Missing Authentication');
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

// Logs full error to terminal, returns clean frontend string
function fmtError(err, route) {
  const tag = `[OpenRouter/${route || '?'}]`;
  console.error(`${tag} ── Error ──────────────────────────`);
  console.error(`${tag}  message : ${err?.message ?? 'n/a'}`);
  console.error(`${tag}  status  : ${err?.status ?? err?.statusCode ?? 'n/a'}`);
  console.error(`${tag}  cause   : ${JSON.stringify(err?.cause ?? {})}`);
  console.error(`${tag} ────────────────────────────────────`);

  const msg = err?.message ?? '';
  if (isBadKey(err))     return 'Invalid or missing API key. Set OPENROUTER_API_KEY in backend/.env.';
  if (isRateLimit(err))  return 'Rate limit reached. Please wait a moment and try again.';
  if (isModelError(err)) return 'AI model unavailable. Automatic fallback also failed. Please try again shortly.';
  if (msg.includes('402') || msg.includes('credits')) return 'OpenRouter credits exhausted. Add credits at openrouter.ai.';
  if (msg.includes('blocked') || msg.includes('SAFETY')) return 'Request blocked by content filters. Try rephrasing.';
  return msg || 'An unexpected AI error occurred. Check the backend terminal for details.';
}

// ─────────────────────────────────────────────────────────────
// callWithFallback — tries each model in the list in order.
//   • Skips to next on 404 / model errors
//   • Waits 8 s and retries once on 429
//   • Aborts immediately on 401 (bad key)
// ─────────────────────────────────────────────────────────────
async function callWithFallback(models, buildParams) {
  let lastErr = null;

  for (const model of models) {
    try {
      console.log(`[AI] → trying model: ${model}`);
      const params   = buildParams(model);
      const response = await client.chat.completions.create(params);
      console.log(`[AI] ✅ success   : ${model}`);
      return response;
    } catch (err) {
      lastErr = err;
      console.warn(`[AI] ⚠️  failed   : ${model} | status=${err?.status ?? 'n/a'} | ${err?.message}`);

      if (isBadKey(err)) throw err;           // wrong key — stop immediately

      if (isRateLimit(err)) {
        console.log(`[AI]    rate-limit on ${model} — waiting 8 s…`);
        await sleep(8000);
        try {
          const response = await client.chat.completions.create(buildParams(model));
          console.log(`[AI] ✅ retry ok  : ${model}`);
          return response;
        } catch (retryErr) {
          lastErr = retryErr;
          console.warn(`[AI]    retry failed: ${model}`);
        }
      }
      // model error or other — continue to next
    }
  }

  throw lastErr;
}

// Safely extract text from a completion response
function extractContent(response) {
  return response?.choices?.[0]?.message?.content ?? null;
}

// ─────────────────────────────────────────────────────────────
// Semantic Chunking
// ─────────────────────────────────────────────────────────────
function chunkText(text, chunkSize = 1800) {
  if (!text || typeof text !== 'string') return [];
  const chunks = [];
  const step   = Math.floor(chunkSize * 0.8);
  let start    = 0;
  while (start < text.length) {
    const end = Math.min(start + chunkSize, text.length);
    const c   = text.slice(start, end).trim();
    if (c.length > 50) chunks.push(c);
    if (end === text.length) break;
    start += step;
  }
  return chunks;
}

function findRelevantChunks(chunks, query, topN = 3) {
  if (!chunks || chunks.length === 0) return [];
  if (!query  || query.trim() === '')  return chunks.slice(0, topN);

  const STOP = new Set([
    'a','an','the','is','it','in','on','at','to','for','of','and','or','but','not',
    'with','this','that','was','are','be','as','by','from','have','has','had','do',
    'does','did','will','would','could','should','may','might','what','how','why',
    'when','where','who','which','can','i','my','we','you','your','its','their',
    'there','then','than','so','if','about','after','all',
  ]);

  const keywords = [
    ...new Set(
      query.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/)
           .filter((w) => w.length > 2 && !STOP.has(w))
    ),
  ];

  if (keywords.length === 0) return chunks.slice(0, topN);

  const scored = chunks.map((chunk, idx) => {
    const lower = chunk.toLowerCase();
    let score = 0;
    for (const kw of keywords) {
      let pos = 0;
      while ((pos = lower.indexOf(kw, pos)) !== -1) { score++; pos += kw.length; }
    }
    return { chunk, score, idx };
  });

  scored.sort((a, b) => b.score - a.score || a.idx - b.idx);
  return scored.slice(0, topN).map((s) => s.chunk);
}

function buildContext(chunks, maxChars) {
  let ctx = '';
  for (const c of (chunks || [])) {
    if (ctx.length + c.length + 4 > maxChars) break;
    ctx += c + '\n\n';
  }
  return ctx.trim();
}

// ─────────────────────────────────────────────────────────────
// POST /api/ai/chat
// ─────────────────────────────────────────────────────────────
router.post('/chat', authMiddleware, async (req, res) => {
  const { pdfId, message, history = [] } = req.body;
  if (!pdfId || !message)
    return res.status(400).json({ error: 'pdfId and message are required' });

  const pdf = getPdfForUser(pdfId, req.user.id);
  if (!pdf)             return res.status(404).json({ error: 'PDF not found' });
  if (!pdf.text?.trim()) return res.status(422).json({ error: 'PDF has no readable text.' });

  const allChunks      = chunkText(pdf.text);
  const relevant       = findRelevantChunks(allChunks, message, 3);
  const context        = buildContext(relevant, 8000);

  console.log(`[AI/chat] pdf="${pdf.filename}" | allChunks=${allChunks.length} | selected=${relevant.length} | ctxChars=${context.length}`);

  const system = `You are an AI Study Buddy.

Rules:
- Answer ONLY from the provided study notes.
- Keep answers concise (max 200 words).
- If the answer is not in the notes say: "This topic was not found in the uploaded notes."
- Do not repeat information.

Study Notes (from "${pdf.filename}"):
${context}`;

  try {
    const response = await callWithFallback(CHAT_MODELS, (model) => ({
      model,
      messages: [
        { role: 'system', content: system },
        ...history.map((h) => ({ role: h.role, content: h.content })),
        { role: 'user',   content: message },
      ],
      max_tokens:  300,
      temperature: 0.3,
    }));

    const reply = extractContent(response)?.trim() || 'No response received.';
    res.json({ reply });
  } catch (err) {
    const status = isBadKey(err) ? 502 : isRateLimit(err) ? 429 : 500;
    res.status(status).json({ error: fmtError(err, 'chat') });
  }
});

// ─────────────────────────────────────────────────────────────
// POST /api/ai/explain
// ─────────────────────────────────────────────────────────────
router.post('/explain', authMiddleware, async (req, res) => {
  const { pdfId, topic, eli5 = false } = req.body;

  // ── guards ──────────────────────────────────────────────────
  if (!pdfId)
    return res.status(400).json({ error: 'pdfId is required' });

  const pdf = getPdfForUser(pdfId, req.user.id);
  if (!pdf)
    return res.status(404).json({ error: 'PDF not found' });

  if (!pdf.text || pdf.text.trim().length === 0) {
    console.error(`[AI/explain] PDF "${pdf.filename}" has no extracted text`);
    return res.status(422).json({ error: 'This PDF has no readable text. Try re-uploading it.' });
  }

  // ── chunk & select ──────────────────────────────────────────
  const allChunks = chunkText(pdf.text);   // never throws — returns []

  if (allChunks.length === 0) {
    console.error(`[AI/explain] chunkText produced 0 chunks for "${pdf.filename}"`);
    return res.status(422).json({ error: 'Document could not be processed. Try re-uploading.' });
  }

  // TOP 3 chunks, max 6000 chars — aggressive to avoid token overflow
  const relevant = topic
    ? findRelevantChunks(allChunks, topic, 3)
    : allChunks.slice(0, 3);

  const context = buildContext(relevant, 6000);

  const topicStr = topic ? `"${topic}"` : 'the main concepts in this document';

  // ── build prompt ────────────────────────────────────────────
  const prompt = eli5
    ? `Explain ${topicStr} to a 5-year-old child using the study notes below.

Study Notes (from "${pdf.filename}"):
${context}

Instructions:
- Use VERY simple words a child can understand
- Use fun analogies and comparisons to everyday things (toys, food, animals)
- Very short sentences
- No jargon or technical terms
- Add 1-2 fun emojis per paragraph
- End with "Remember This!"
- Max 250 words`
    : `Explain ${topicStr} based on the study notes below.

Study Notes (from "${pdf.filename}"):
${context}

Instructions:
- Simple, clear language
- Use bullet points and headings
- Bold key terms
- End with "Key Takeaways"
- Max 250 words`;

  // ── log ─────────────────────────────────────────────────────
  console.log(`[AI/explain] pdf="${pdf.filename}" | topic=${topic || '(overview)'}`);
  console.log(`[AI/explain] allChunks=${allChunks.length} | selected=${relevant.length} | ctxChars=${context.length} | promptChars=${prompt.length}`);

  // ── call AI with two-model fallback ─────────────────────────
  let lastError = null;
  let answer    = null;

  const explainSystem = eli5
    ? 'You are a fun, friendly teacher who explains things to 5-year-old children. Use simple words, playful tone, and everyday analogies. Never use jargon.'
    : 'You are an AI Study Buddy. Explain topics clearly and concisely from the provided study notes.';

  for (const model of EXPLAIN_MODELS) {
    try {
      console.log(`[AI/explain] calling model: ${model} | promptChars=${prompt.length} | eli5=${eli5}`);

      const completion = await client.chat.completions.create({
        model,
        messages: [
          { role: 'system', content: explainSystem },
          { role: 'user',   content: prompt },
        ],
        max_tokens: 250,
      });

      answer = completion?.choices?.[0]?.message?.content ?? null;

      if (!answer || answer.trim().length === 0) {
        console.warn(`[AI/explain] model ${model} returned empty content — trying next`);
        lastError = new Error('Empty response from model');
        continue;
      }

      console.log(`[AI/explain] ✅ success with ${model} | answer=${answer.length} chars`);
      break; // got a valid answer — stop trying

    } catch (err) {
      lastError = err;
      console.error(`[AI/explain] ❌ model ${model} threw:`);
      console.error(`  status  : ${err?.status ?? 'n/a'}`);
      console.error(`  message : ${err?.message}`);

      if (isBadKey(err)) {
        // Wrong key — no point trying other models
        return res.status(502).json({ error: fmtError(err, 'explain') });
      }

      if (isRateLimit(err)) {
        console.log(`[AI/explain] rate-limited — waiting 8 s before next model…`);
        await sleep(8000);
      }
      // continue to next model
    }
  }

  // ── respond ─────────────────────────────────────────────────
  if (answer && answer.trim().length > 0) {
    return res.json({ explanation: answer.trim() });
  }

  // All models failed
  console.error('[AI/explain] All models exhausted — returning error to frontend');
  const status = isBadKey(lastError) ? 502 : isRateLimit(lastError) ? 429 : 500;
  return res.status(status).json({
    error: lastError ? fmtError(lastError, 'explain') : 'No explanation could be generated.',
  });
});

// ─────────────────────────────────────────────────────────────
// POST /api/ai/quiz
// ─────────────────────────────────────────────────────────────
router.post('/quiz', authMiddleware, async (req, res) => {
  const { pdfId, count = 5 } = req.body;
  if (!pdfId) return res.status(400).json({ error: 'pdfId is required' });

  const pdf = getPdfForUser(pdfId, req.user.id);
  if (!pdf)             return res.status(404).json({ error: 'PDF not found' });
  if (!pdf.text?.trim()) return res.status(422).json({ error: 'PDF has no readable text.' });

  const safeCount = Math.min(Math.max(parseInt(count) || 5, 3), 15);
  const allChunks = chunkText(pdf.text);
  const context   = buildContext(allChunks.slice(0, 8), 10000);

  console.log(`[AI/quiz] pdf="${pdf.filename}" | count=${safeCount} | allChunks=${allChunks.length} | ctxChars=${context.length}`);

  const system = `You are a quiz generator. Create exactly ${safeCount} multiple-choice questions based ONLY on the study notes.

Study Notes (from "${pdf.filename}"):
${context}

CRITICAL: Return ONLY a raw JSON array, no markdown fences, no explanation.
[
  {
    "question": "...",
    "options": ["A) ...", "B) ...", "C) ...", "D) ..."],
    "answer": "A) ...",
    "explanation": "..."
  }
]`;

  try {
    const response = await callWithFallback(CHAT_MODELS, (model) => ({
      model,
      messages: [
        { role: 'system', content: system },
        { role: 'user',   content: `Generate ${safeCount} quiz questions.` },
      ],
      max_tokens:  1200,
      temperature: 0.3,
    }));

    let text = (extractContent(response) || '').trim();
    text = text.replace(/^```json\s*/i, '').replace(/^```\s*/i, '').replace(/```\s*$/i, '').trim();

    const quiz = JSON.parse(text);
    if (!Array.isArray(quiz)) throw new Error('Response is not a JSON array');
    res.json({ quiz });
  } catch (err) {
    if (err instanceof SyntaxError) {
      console.error('[AI/quiz] JSON parse failed:', err.message);
      return res.status(500).json({ error: 'AI returned malformed JSON. Try again.' });
    }
    const status = isBadKey(err) ? 502 : isRateLimit(err) ? 429 : 500;
    res.status(status).json({ error: fmtError(err, 'quiz') });
  }
});

// ─────────────────────────────────────────────────────────────
// POST /api/ai/mood-plan
// ─────────────────────────────────────────────────────────────
router.post('/mood-plan', authMiddleware, async (req, res) => {
  const { pdfId, mood, topic } = req.body;
  if (!pdfId || !mood) return res.status(400).json({ error: 'pdfId and mood are required' });

  const pdf = getPdfForUser(pdfId, req.user.id);
  if (!pdf)              return res.status(404).json({ error: 'PDF not found' });
  if (!pdf.text?.trim()) return res.status(422).json({ error: 'PDF has no readable text.' });

  const allChunks = chunkText(pdf.text);
  const relevant  = topic ? findRelevantChunks(allChunks, topic, 3) : allChunks.slice(0, 3);
  const context   = buildContext(relevant, 6000);
  const topicStr  = topic || 'the main content of this document';

  const MOOD_PROMPTS = {
    tired: {
      system: 'You are a calm, gentle AI tutor helping a tired student. Keep everything short, easy, and encouraging.',
      tone: 'The student is TIRED. Give a very short summary (3-4 bullets max). Suggest micro-study breaks. Use a calming, supportive tone. End with one motivating sentence.',
    },
    stressed: {
      system: 'You are a supportive AI tutor helping a stressed, anxious student. Be reassuring and help them prioritize.',
      tone: 'The student is STRESSED. Start with a calming message. List only the MOST important 3-4 things to focus on. Remind them they can do this. Warm, reassuring tone.',
    },
    motivated: {
      system: 'You are an energetic, enthusiastic AI tutor for a highly motivated student. Go deep and challenge them.',
      tone: 'The student is MOTIVATED! Give an in-depth breakdown. Include key concepts, deeper connections, and a challenge question at the end. Energetic, exciting tone with 🔥 emojis.',
    },
    confused: {
      system: 'You are a patient AI tutor helping a confused student. Start from the very basics and build up step by step.',
      tone: 'The student is CONFUSED. Start from scratch. Use a simple analogy. Break into numbered steps. Quick recap at end. Patient, clear tone.',
    },
  };

  const moodConfig = MOOD_PROMPTS[mood] || MOOD_PROMPTS.motivated;

  const prompt = `Help the student understand "${topicStr}".

${moodConfig.tone}

Study Notes (from "${pdf.filename}"):
${context}

Max 300 words.`;

  console.log(`[AI/mood-plan] pdf="${pdf.filename}" | mood=${mood} | topic=${topic || '(overview)'}`);

  try {
    const response = await callWithFallback(CHAT_MODELS, (model) => ({
      model,
      messages: [
        { role: 'system', content: moodConfig.system },
        { role: 'user',   content: prompt },
      ],
      max_tokens:  500,
      temperature: 0.5,
    }));

    const plan = extractContent(response)?.trim() || 'No plan generated.';
    res.json({ plan });
  } catch (err) {
    const status = isBadKey(err) ? 502 : isRateLimit(err) ? 429 : 500;
    res.status(status).json({ error: fmtError(err, 'mood-plan') });
  }
});

// ─────────────────────────────────────────────────────────────
// POST /api/ai/revision-plan
// ─────────────────────────────────────────────────────────────

// Robustly extract the first complete JSON object from any model output.
// Handles markdown fences, preamble text, and postamble text.
function extractJSON(raw) {
  if (!raw) return null;
  // Strip markdown fences first
  let text = raw
    .replace(/^```json\s*/im, '')
    .replace(/^```\s*/im, '')
    .replace(/```\s*$/im, '')
    .trim();

  // Find the outermost { ... } block
  const start = text.indexOf('{');
  if (start === -1) return null;

  let depth = 0;
  let end   = -1;
  for (let i = start; i < text.length; i++) {
    if (text[i] === '{') depth++;
    else if (text[i] === '}') {
      depth--;
      if (depth === 0) { end = i; break; }
    }
  }
  if (end === -1) return null;
  return text.slice(start, end + 1);
}

router.post('/revision-plan', authMiddleware, async (req, res) => {
  const { pdfId, weakTopics = [] } = req.body;
  if (!pdfId) return res.status(400).json({ error: 'pdfId is required' });

  const pdf = getPdfForUser(pdfId, req.user.id);
  if (!pdf)              return res.status(404).json({ error: 'PDF not found' });
  if (!pdf.text?.trim()) return res.status(422).json({ error: 'PDF has no readable text.' });

  const allChunks = chunkText(pdf.text);
  const context   = buildContext(allChunks.slice(0, 5), 6000);

  const topicsText = weakTopics.length > 0
    ? `The student answered these questions incorrectly:\n${weakTopics.map((t, i) => `${i + 1}. ${t}`).join('\n')}`
    : 'Create a general revision plan covering the entire document.';

  const system = `You are an expert study planner. Create a structured revision schedule.
Return ONLY a raw JSON object — no markdown fences, no extra text before or after the JSON.
Exact format:
{
  "days": [
    { "day": 1, "title": "Day 1 — Topic", "focus": "brief description", "tasks": ["task 1", "task 2"], "duration": "30 minutes" }
  ],
  "tip": "one motivational study tip"
}`;

  const prompt = `Create a 3-5 day revision plan for "${pdf.filename}".

${topicsText}

Context from notes:
${context}`;

  console.log(`[AI/revision-plan] pdf="${pdf.filename}" | weakTopics=${weakTopics.length}`);

  try {
    const response = await callWithFallback(CHAT_MODELS, (model) => ({
      model,
      messages: [
        { role: 'system', content: system },
        { role: 'user',   content: prompt },
      ],
      max_tokens:  1400,   // increased: 800 was too low, truncating JSON mid-object
      temperature: 0.4,
    }));

    const raw     = extractContent(response) || '';
    const jsonStr = extractJSON(raw);

    if (!jsonStr) {
      console.error('[AI/revision-plan] No JSON object found in response. Raw:', raw.slice(0, 300));
      return res.status(500).json({ error: 'AI did not return a valid plan. Please try again.' });
    }

    const plan = JSON.parse(jsonStr);

    // Validate shape
    if (!Array.isArray(plan?.days) || plan.days.length === 0) {
      console.error('[AI/revision-plan] Invalid plan shape:', JSON.stringify(plan).slice(0, 200));
      return res.status(500).json({ error: 'AI returned an unexpected plan format. Please try again.' });
    }

    console.log(`[AI/revision-plan] ✅ plan generated: ${plan.days.length} days`);
    res.json({ plan });
  } catch (err) {
    if (err instanceof SyntaxError) {
      console.error('[AI/revision-plan] JSON parse failed:', err.message);
      return res.status(500).json({ error: 'AI returned malformed response. Please try again.' });
    }
    const status = isBadKey(err) ? 502 : isRateLimit(err) ? 429 : 500;
    res.status(status).json({ error: fmtError(err, 'revision-plan') });
  }
});

module.exports = router;

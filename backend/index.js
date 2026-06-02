require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');

const authRoutes = require('./routes/auth');
const pdfRoutes = require('./routes/pdf');
const aiRoutes = require('./routes/ai');

const app = express();
const port = process.env.PORT || 4000;

// ── Startup: validate critical env vars ──────────────────────────────────────
if (!process.env.OPENROUTER_API_KEY) {
  console.error('❌ MISSING OPENROUTER_API_KEY — add it to backend/.env and restart');
} else {
  console.log(`🔑 OPENROUTER_API_KEY loaded: ${process.env.OPENROUTER_API_KEY.slice(0, 8)}…`);
}

if (!process.env.JWT_SECRET) {
  console.error('❌ MISSING JWT_SECRET — add it to backend/.env and restart');
}

// Ensure required directories and files exist
if (!fs.existsSync('./data')) fs.mkdirSync('./data');
if (!fs.existsSync('./data/users.json')) fs.writeFileSync('./data/users.json', '[]');
if (!fs.existsSync('./data/pdfs.json')) fs.writeFileSync('./data/pdfs.json', '[]');
if (!fs.existsSync('./uploads')) fs.mkdirSync('./uploads');

app.use(cors({ origin: ['http://localhost:5173', 'http://127.0.0.1:5173'] }));
app.use(express.json());
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

app.use('/api/auth', authRoutes);
app.use('/api/pdf', pdfRoutes);
app.use('/api/ai', aiRoutes);

app.get('/api/health', (req, res) => res.json({ status: 'ok' }));

// ── Debug route: GET /api/test-ai ─────────────────────────────────────────────
// Sends "Hello" to the AI model via OpenRouter and returns the raw response.
// Open http://localhost:4000/api/test-ai in your browser to diagnose issues.
app.get('/api/test-ai', async (req, res) => {
  const OpenAI = require('openai');

  const key = process.env.OPENROUTER_API_KEY;
  if (!key || key === 'your_openrouter_key_here') {
    return res.status(500).json({
      error: 'OPENROUTER_API_KEY is not set or is still the placeholder value.',
      fix: 'Add your real key to backend/.env: OPENROUTER_API_KEY=sk-or-...',
    });
  }

  try {
    const client = new OpenAI({
      baseURL: 'https://openrouter.ai/api/v1',
      apiKey: key,
    });

    const response = await client.chat.completions.create({
      model: 'meta-llama/llama-3.1-8b-instruct:free',
      messages: [{ role: 'user', content: 'Hello! Respond with one short sentence.' }],
      max_tokens: 50,
    });

    const text = response.choices[0]?.message?.content?.trim() || '(empty response)';
    console.log('[test-ai] ✅ Success:', text);

    return res.json({
      status: 'ok',
      model: 'meta-llama/llama-3.1-8b-instruct:free',
      keyPrefix: key.slice(0, 8) + '…',
      response: text,
    });
  } catch (err) {
    console.error('[test-ai] ❌ Error:');
    console.error('  message:', err.message);
    console.error('  status :', err.status ?? err.statusCode ?? 'n/a');

    const msg = err.message || '';
    let hint = 'Unknown error — see backend terminal for details.';
    if (err.status === 401 || msg.includes('401') || msg.includes('Unauthorized'))
      hint = 'Invalid API key. Get yours at openrouter.ai/keys.';
    else if (err.status === 429 || msg.includes('rate limit'))
      hint = 'Rate limited. Wait a moment and try again.';
    else if (err.status === 402 || msg.includes('credits'))
      hint = 'Out of credits. Add more at openrouter.ai or use a free model.';
    else if (err.status === 404 || msg.includes('not found'))
      hint = 'Model not found. Check the model name at openrouter.ai/models.';

    return res.status(500).json({
      status: 'error',
      error: msg,
      hint,
      keyPrefix: key.slice(0, 8) + '…',
    });
  }
});

app.listen(port, () => {
  console.log(`✅ AI Study Buddy backend running at http://localhost:${port}`);
  console.log(`🧪 AI test:  http://localhost:${port}/api/test-ai`);
});
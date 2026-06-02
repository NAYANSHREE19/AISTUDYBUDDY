# 🎓 AI Study Buddy

**Transform your static PDFs into an active learning ecosystem.**

Upload any document and let AI help you chat, explain, quiz, and plan your way to mastery.





## 📖 Overview

AI Study Buddy is a full-stack student assistant that combines **semantic document retrieval** with **personalized AI modes**. It reads your uploaded PDFs and powers a suite of study tools — all grounded strictly in your own material, so the AI never hallucinates facts.

---

## ✨ Features

| Feature | Description |
|---|---|
| 🔒 **Auth** | JWT-based register, login & protected routes |
| 📂 **PDF Upload** | Upload documents up to 20MB, text is auto-extracted |
| 💬 **AI Chat** | Ask questions answered strictly from your PDF |
| 💡 **Explain** | Standard or ELI5 (Explain Like I'm 5) summaries |
| 🎭 **Mood Mode** | Study plans adapted to Tired / Stressed / Motivated / Confused |
| 🧠 **Quiz** | Auto-generated multiple-choice tests with explanations |
| 📆 **Revision Plan** | 3–5 day schedule targeting your weak quiz topics |
| 🛡️ **AI Fallback** | Cascades across 4 LLMs automatically if one fails |

---

## 🛠️ Tech Stack

**Frontend** — React 19, Vite, React Router 7, Axios, Custom Glassmorphic CSS

**Backend** — Express 5, Multer, PDF-Parse, OpenAI SDK via OpenRouter, JWT, BcryptJS

**Storage** — Local JSON files (`users.json`, `pdfs.json`) — zero DB setup needed

---

## 📂 Project Structure

```
AISTUDYBUDDY/
├── backend/
│   ├── data/               # JSON storage (users & pdf metadata)
│   ├── middleware/         # Auth guard
│   ├── routes/
│   │   ├── auth.js         # Register & login
│   │   ├── pdf.js          # Upload, list, delete
│   │   └── ai.js           # Chat, explain, quiz, mood, revision
│   ├── uploads/            # Stored PDF files
│   └── index.js            # Server entry point
│
└── frontend/
    └── src/
        ├── components/     # Shared UI elements
        └── pages/
            ├── AuthPage.jsx
            ├── Dashboard.jsx
            ├── ChatPage.jsx
            ├── ExplainPage.jsx
            ├── QuizPage.jsx
            ├── MoodPage.jsx
            └── RevisionPage.jsx
```

---

## 🚀 Getting Started

### Prerequisites
- Node.js v18 or later
- npm

### 1. Backend

```bash
cd backend
npm install
```

Create `backend/.env`:

```env
PORT=4000
JWT_SECRET=your_secret_key
OPENROUTER_API_KEY=your_openrouter_key
```

> Get a free API key at [openrouter.ai/keys](https://openrouter.ai/keys)

### 2. Frontend

```bash
cd frontend
npm install
```

---

## ▶️ Running Locally

Open **two terminals**:

```bash
# Terminal 1 — Backend
cd backend && npm run dev
# Runs at http://localhost:4000

# Terminal 2 — Frontend
cd frontend && npm run dev
# Runs at http://localhost:5173
```

> **AI Diagnostics:** Visit `http://localhost:4000/api/test-ai` to verify your OpenRouter connection is working.

---

## 🔌 API Reference

All routes marked 🔐 require `Authorization: Bearer <token>` header.

### Auth
| Method | Route | Description |
|---|---|---|
| `POST` | `/api/auth/register` | Create new account |
| `POST` | `/api/auth/login` | Login & get JWT |

### PDFs
| Method | Route | Description |
|---|---|---|
| `POST` | `/api/pdf/upload` 🔐 | Upload a PDF file |
| `GET` | `/api/pdf/list` 🔐 | List your uploaded PDFs |
| `DELETE` | `/api/pdf/:id` 🔐 | Delete a PDF |

### AI Endpoints
| Method | Route | Description |
|---|---|---|
| `POST` | `/api/ai/chat` 🔐 | Context-grounded Q&A from your PDF |
| `POST` | `/api/ai/explain` 🔐 | Standard or ELI5 topic explanation |
| `POST` | `/api/ai/quiz` 🔐 | Generate multiple-choice quiz questions |
| `POST` | `/api/ai/mood-plan` 🔐 | Mood-adaptive study summary |
| `POST` | `/api/ai/revision-plan` 🔐 | Personalized revision schedule |

---

## 🧠 How It Works

### Semantic Retrieval (RAG)
Rather than dumping the whole PDF into every prompt, the backend:
1. Splits document text into overlapping \~1800-character chunks
2. Scores each chunk against your query by keyword frequency
3. Sends only the top 3 most relevant chunks to the AI

This keeps responses accurate, fast, and cost-efficient.

### AI Fallback Chain
If a model is rate-limited or unavailable, the system automatically tries the next:

```
Mistral 7B → Llama 3.1 8B → Llama 3.3 70B → GPT-3.5 Turbo
```

Rate limit errors trigger an 8-second wait before retrying. Bad API keys fail immediately.


## 🐛 Troubleshooting

| Issue | Fix |
|---|---|
| AI returns empty or no response | Check `OPENROUTER_API_KEY` in `backend/.env` — no quotes, no trailing spaces |
| File upload fails | Max size is **20MB**. Split large PDFs into chapters |
| Quiz JSON parse error | Click **Regenerate** — the fallback chain will retry with a different model |
 Llama 3.3 70B → GPT-3.5 Turbo
```

Rate limit errors trigger an 8-second wait before retrying. Bad API keys fail immediately.

---

## 🐛 Troubleshooting

| Issue | Fix |
|---|---|
| AI returns empty or no response | Check `OPENROUTER_API_KEY` in `backend/.env` — no quotes, no trailing spaces |
| File upload fails | Max size is **20MB**. Split large PDFs into chapters |
| Quiz JSON parse error | Click **Regenerate** — the fallback chain will retry with a different model |

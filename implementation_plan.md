# AI Study Buddy — MVP Implementation Plan

## Overview
Build a full-stack AI Study Buddy with Login/Signup, PDF upload, AI-powered chat, simple explanation mode, and quiz generation — using the existing React + Vite frontend and Express backend.

## Tech Stack
| Layer | Tech |
|---|---|
| Frontend | React + Vite + React Router DOM |
| Backend | Express.js + Multer + pdf-parse |
| AI | Google Gemini 1.5 Flash (`@google/generative-ai`) |
| Auth | JWT + bcryptjs (users stored in `users.json`) |
| Styling | Vanilla CSS — dark glassmorphism design |

---

## Backend Structure
```
backend/
├── index.js              ← main server with CORS, routes
├── routes/
│   ├── auth.js           ← POST /api/auth/register, /login
│   ├── pdf.js            ← POST /api/pdf/upload, GET /api/pdf/list
│   └── ai.js             ← POST /api/ai/chat, /explain, /quiz
├── middleware/
│   └── authMiddleware.js ← JWT verification
├── data/
│   └── users.json        ← user store (MVP, no DB)
├── uploads/              ← uploaded PDFs
└── .env                  ← GEMINI_API_KEY, JWT_SECRET
```

## Frontend Structure
```
frontend/src/
├── App.jsx               ← router with protected routes
├── index.css             ← global dark theme + design tokens
├── pages/
│   ├── AuthPage.jsx      ← Login / Signup tabs
│   ├── Dashboard.jsx     ← PDF list + upload
│   ├── ChatPage.jsx      ← AI chat interface
│   ├── ExplainPage.jsx   ← Simplified explanation mode
│   └── QuizPage.jsx      ← Quiz generator + results
├── components/
│   ├── Navbar.jsx
│   ├── PDFUploader.jsx
│   ├── ChatInterface.jsx
│   ├── QuizCard.jsx
│   └── ProtectedRoute.jsx
└── utils/
    └── api.js            ← axios instance + all API calls
```

## Proposed Changes

### Backend
#### [MODIFY] index.js — full server with all routes + CORS
#### [NEW] routes/auth.js — register & login
#### [NEW] routes/pdf.js — multer upload + pdf-parse
#### [NEW] routes/ai.js — Gemini chat / explain / quiz
#### [NEW] middleware/authMiddleware.js — JWT guard
#### [NEW] .env — env template

### Frontend
#### [MODIFY] index.html — meta tags + Google Fonts
#### [MODIFY] src/index.css — full dark glassmorphism design system
#### [MODIFY] src/App.jsx — React Router with protected routes
#### [NEW] src/utils/api.js
#### [NEW] src/pages/AuthPage.jsx
#### [NEW] src/pages/Dashboard.jsx
#### [NEW] src/pages/ChatPage.jsx
#### [NEW] src/pages/ExplainPage.jsx
#### [NEW] src/pages/QuizPage.jsx
#### [NEW] src/components/Navbar.jsx
#### [NEW] src/components/ProtectedRoute.jsx

## Verification Plan
- Run `npm install` in both `/backend` and `/frontend`
- Start both servers and confirm no errors
- Walk through: signup → upload PDF → chat → explain → quiz

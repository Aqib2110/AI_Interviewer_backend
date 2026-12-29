<div align="center">

# 🎙️ Intervia Backend

### The API behind AI-powered voice interviews

Practice interviews on your own, or let hiring teams run AI-assisted candidate assessments.

**[🚀 Live Demo](https://ai-intervia.vercel.app)** &nbsp;•&nbsp;
**[📊 Sample Report](https://ai-intervia.vercel.app/public/report/3ef327ec7bc47f14517078e0aa6bf602)** &nbsp;•&nbsp;
**[💻 Frontend Repo](https://github.com/Aqib2110/AI-Interviewer-frontend)**

</div>

---

## 📊 Sample Candidate Report

See what a hiring team gets after an interview:

> ### 👉 [View a sample interview candidate report](https://ai-intervia.vercel.app/public/report/3ef327ec7bc47f14517078e0aa6bf602)

Intervia processes completed interviews in the background and generates AI-powered scores and evaluation reports.

---

## ✨ Features

| | Feature | Description |
|---|---|---|
| 🗣️ | **Live voice interviews** | Structured, real-time conversations powered by Google Gemini Live |
| 🏢 | **Multi-tenant workspaces** | Personal and organization interviews, members and invitations |
| 👥 | **Candidate management** | Organize candidates across interviews |
| 📄 | **Resume parsing** | Extract skills and project experience from uploaded resumes |
| 🎥 | **Recording storage** | Interview recordings stored in Cloudflare R2 |
| 📈 | **AI evaluation** | Automated scores and evaluation reports |
| 🔐 | **Authentication** | JWT access and refresh tokens |
| ⚙️ | **Background jobs** | Resume parsing, emails and assessments handled by BullMQ |

---

## 🔄 How It Works

```mermaid
flowchart LR
    A[📝 Create interview] --> B[👤 Candidate joins<br/>in browser]
    B --> C[🎙️ Live AI interview<br/>Gemini Live]
    C --> D[💾 Store messages<br/>and recording]
    D --> E[⚙️ Background<br/>workers]
    E --> F[📊 Scores and<br/>report]
    F --> G[✅ Team reviews<br/>results]
```

Hiring teams can review performance, transcripts, scores and recordings in one place.

---

## 🛠️ Tech Stack

| Layer | Technology |
|---|---|
| **API** | Node.js, TypeScript, Express |
| **Database** | PostgreSQL, Prisma ORM |
| **Cache** | Redis |
| **Background jobs** | BullMQ |
| **AI interviews** | Google Gemini Live |
| **AI assessment** | Google Gemini |
| **File and video storage** | Cloudflare R2 |
| **Resume parsing** | PDF Parse, Mammoth |
| **Email** | Nodemailer, Gmail SMTP |

---

## 🚀 Getting Started

### Prerequisites

- Node.js
- PostgreSQL 15+
- Redis
- Google Gemini API key
- Cloudflare R2 credentials
- Gmail app password (for email delivery)

### 1. Clone and install

```bash
git clone https://github.com/Aqib2110/AI_Interviewer_backend.git
cd AI_Interviewer_backend
npm install
```

### 2. Configure environment variables

Create a `.env` file in the project root:

```env
# Database and Redis
DATABASE_URL="postgresql://USER:PASSWORD@localhost:5432/DATABASE"
REDIS_URL="redis://localhost:6379"

# Authentication: use long, random, separate secrets
JWT_ACCESS_SECRET="your-access-token-secret"
JWT_REFRESH_SECRET="your-refresh-token-secret"

# Frontend origin(s); separate multiple origins with commas
FRONTEND_URL="http://localhost:3000"

# Google Gemini (required)
GEMINI_API_KEY="your-gemini-api-key"
GEMINI_EVALUATION_MODEL="your-gemini-evaluation-model"
GEMINI_LIVE_VOICE_MODEL=""
GEMINI_EVALUATION_FALLBACK_MODELS=""

# Cloudflare R2 (required for resume and recording storage)
R2_ENDPOINT="https://YOUR_ACCOUNT_ID.r2.cloudflarestorage.com"
R2_ACCESS_KEY_ID="your-r2-access-key-id"
R2_SECRET_ACCESS_KEY="your-r2-secret-access-key"
R2_BUCKET_NAME="your-r2-bucket-name"

# Email (optional; required to send invitation and interview emails)
GMAIL_USER="you@example.com"
GMAIL_APP_PASSWORD="your-gmail-app-password"

# Optional integrations/runtime settings
NODE_ENV="development"
```

`GEMINI_EVALUATION_FALLBACK_MODELS` accepts a comma-separated list of fallback model names. `FRONTEND_URL` is used for origin validation and links in email. Set `NODE_ENV` to `production` when deploying. 

> [!WARNING]
> Keep all credentials private and never commit your `.env` file.

### 3. Build and start the API

```bash
npm run build
npm start
```

The API runs at `http://localhost:3001`.

### 4. Start the background workers

In a second terminal:

```bash
npm run workers
```

Workers handle resume processing, email delivery and interview assessments.

---

## 📁 Project Structure

```text
src/
├── routes/          # API routes
├── controllers/     # Request handling
├── services/        # Business logic and database operations
├── middleware/      # Authentication and access control
├── workers/         # Background job processors
├── lib/             # Shared integrations and utilities
└── prisma/          # Database schema and contracts
```

---

## 🌐 Frontend Configuration

The frontend is expected to run at `http://localhost:3000`. To use a different URL, update the origin in `src/server.ts` and the `FRONTEND_URL` environment variable.

---

## 🔗 Links

| Resource | URL |
|---|---|
| Live application | https://ai-intervia.vercel.app |
| Sample report | [View report](https://ai-intervia.vercel.app/public/report/3ef327ec7bc47f14517078e0aa6bf602) |
| Frontend repository | https://github.com/Aqib2110/AI-Interviewer-frontend |
| Backend repository | https://github.com/Aqib2110/AI_Interviewer_backend |

---

## 📜 License

This project is available for viewing as part of my development portfolio.
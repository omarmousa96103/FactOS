# FactOS

**A full-stack news platform that pulls stories from several news APIs, merges duplicate coverage, and uses an LLM to label each story's reliability and category. It also includes a chat-style fact-checker for any claim.**

Built with React, Node.js, Express, and MongoDB. The AI runs on Llama 3.3 70B through the Groq API.

<!-- Add screenshots here, for example:
![Home feed](docs/home.png)
![Fact-checker](docs/factcheck.png)
-->

---

## What it does

- **Aggregated news feed:** fetches articles from **GNews** and **Currents** in parallel, normalizes them into one schema, and shows them in Latest, Popular, Regional, and Local tabs.
- **Duplicate story merging:** when two outlets cover the same story, FactOS shows it once and lists every source that reported it. "Popular" is ranked by how many sources cover a story.
- **AI labelling:** each article gets a **category** (Politics, Economy, Sport, World, …) and a **reliability status** (Confirmed, Rumored, Not Confirmed, Unverified).
- **Fact-checker:** type any claim and get a verdict, a short explanation, sources, and a 0–100 confidence score.
- **Search and filters:** full-text search over cached articles, plus filters for category, status, and region.
- **Accounts:** sign up and log in with JWT authentication, bcrypt-hashed passwords, and protected profile and password routes.

## How it works

```
GNews API ─┐
           ├─► normalize ─► deduplicate & merge ─► LLM batch labelling ─► MongoDB cache ─► REST API ─► React UI
Currents ──┘                (word-overlap match)     (25 articles / call)
```

1. **Fetch:** `Promise.allSettled` calls both news APIs at once, so if one fails the feed still loads from the other.
2. **Deduplicate:** headlines are compared by word overlap. The threshold is stricter across different outlets (60%) than within the same outlet (40%). Matches are merged into one story that keeps a list of its sources.
3. **Enrich:** articles go to the LLM in batches of 25 with a strict JSON-only prompt. If the AI call fails, articles fall back to "General / Unverified" so the feed never breaks.
4. **Cache:** enriched articles are stored in MongoDB with a text index. Later requests are served from the cache and only hit the external APIs when there aren't enough results, which keeps the app inside free-tier API limits.
5. **Serve:** an Express REST API with controllers, routes, middleware, and models (MVC) feeds the React frontend.

## Tech stack

| Layer    | Tech |
|----------|------|
| Frontend | React 19, React Router 7, Vite, Context API |
| Backend  | Node.js, Express 5, Mongoose |
| Database | MongoDB (with text index) |
| AI       | Llama 3.3 70B via the Groq API |
| Auth     | JWT, bcrypt |
| Deploy   | Vercel (client), Railway (server) |

## Project structure

```
FactOS/
├── client/                 # React frontend (Vite)
│   └── src/
│       ├── api/            # API client
│       ├── components/     # 28 reusable components, grouped by page
│       ├── context/        # AuthContext
│       └── pages/          # Home, Search, Fact-check, Settings, Auth…
└── server/                 # Express backend
    ├── config/             # MongoDB connection
    ├── controllers/        # auth, news, fact-check, user
    ├── middleware/         # JWT auth, error handler
    ├── models/             # User, News
    ├── routes/
    └── services/           # news APIs + AI service
```

## API

| Method | Route | Auth | Description |
|--------|-------|------|-------------|
| POST | `/api/auth/signup` | – | Create an account |
| POST | `/api/auth/login` | – | Log in and get a JWT |
| GET | `/api/news` | – | Feed (`tab`, `category`, `status`, `region`, `country`, `q`) |
| GET | `/api/news/search?q=` | – | Search articles |
| GET | `/api/news/:id` | – | Single article |
| POST | `/api/factcheck` | – | Fact-check a claim |
| GET / PUT | `/api/user/profile` | ✓ | View or update your profile |
| PUT | `/api/user/password` | ✓ | Change your password |

## Run it locally

You need Node 18+, a MongoDB database (the Atlas free tier works), and free API keys from [GNews](https://gnews.io), [Currents](https://currentsapi.services), and [Groq](https://console.groq.com).

```bash
# 1. Backend
cd server
cp .env.example .env      # fill in your keys
npm install
npm start                 # http://localhost:8080

# 2. Frontend (in a second terminal)
cd client
cp .env.example .env
npm install
npm run dev               # http://localhost:5173
```

## What I'd improve next

- Replace word-overlap deduplication with embedding similarity, so differently worded headlines about the same story are matched
- Ground fact-check verdicts in retrieved articles (RAG) instead of the model's own knowledge alone
- Add tests (Jest + Supertest) and a GitHub Actions CI pipeline
- Rate-limit the AI endpoints and move news fetching to a scheduled job
- Migrate to TypeScript

---

Built by **Omar Mousa** · [LinkedIn](https://linkedin.com/in/omarmousa96103) · [GitHub](https://github.com/omarmousa96103)

# CareerLens

**Turn your resume and GitHub into evidence-backed skills, see exactly how you match a job, and get a plan to close the gaps.**

![CareerLens dashboard overview with saved jobs, confirmed skills and skills awaiting review](docs/screenshots/overview.png)

*All screenshots use fictional demo data: the sample resume and GitHub account that ship with the repo, and two made-up job postings.*

## What it does

CareerLens is a career platform for students and early-career software developers.
You upload a resume (PDF or DOCX) and connect a public GitHub username. CareerLens
finds the skills they show, **quoting the exact line or repository each skill came
from**, and asks you to confirm or reject each one. You then save job postings
(pasted or uploaded as PDF), and for each job it shows a match score, the skills you
are missing, and whether you meet entry requirements such as CGPA or graduation
year. A roadmap turns your gaps across several jobs into a day-by-day learning plan.

The rule behind the design: **every number can be checked by hand.** Skill
detection, match scores, gaps and the roadmap schedule are plain, deterministic
Python. AI models only add help on top: a semantic "related evidence" view, written
explanations, a career assistant and a resume tailor. If a model is slow or missing,
the scores do not change.

## Key features

- **Skills with evidence.** Resume text is matched against a curated skill list
  (Python, PostgreSQL, Docker…). Each skill shows the verbatim line it came from and a
  confidence based on *how* it matched: 90% for the exact name, 75% for an alias such
  as `k8s` → Kubernetes, 60% for an ambiguous word in a list.
- **GitHub evidence.** Imports public repositories (no login, no token) and turns
  their languages, topics and READMEs into more skill evidence.
- **You stay in control.** Suggested skills are only counted once you confirm them,
  and later imports never undo your choices.
- **Explainable job match.** Each requirement is classed as required (weight 3),
  preferred (2) or just mentioned (1); the score is the share of weighted points you
  earn. Missing *required* skills are flagged separately.
- **Eligibility check**, kept apart from the skill score: CGPA, Class 10/12 marks,
  degree, branch, graduation year, experience. A blank answer counts as "unknown",
  never as a fail.
- **Semantic relevance.** Finds the resume or GitHub lines that are closest in
  meaning to a job, using sentence embeddings stored in PostgreSQL (pgvector).
- **Learning roadmap.** Ranks gaps (missing required > missing preferred > weak
  evidence) by how many of your top jobs need them, and schedules them into the days
  and hours you have.
- **AI career assistant and resume tailor** (bring your own OpenRouter key). The
  assistant reads your own CareerLens data through tools before answering. The tailor
  rewrites resume bullets for one job, and rejects any draft that adds a skill you
  don't have. Export as Markdown.
- **Secure accounts.** Email and password with bcrypt, short-lived JWT access tokens,
  and rotating refresh tokens in an HttpOnly cookie.

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/job-match.png" alt="A saved job with a 50% match, missing required skills AWS and Kubernetes, skill gaps and semantic evidence"></td>
    <td width="50%"><img src="docs/screenshots/roadmap.png" alt="A four-week learning roadmap starting with AWS and Kubernetes"></td>
  </tr>
  <tr>
    <td><b>Job match:</b> score, matched and missing skills, gaps, eligibility and the closest evidence.</td>
    <td><b>Roadmap:</b> what to work on each week, and why.</td>
  </tr>
</table>

## How it works

```
 Resume (PDF/DOCX) ──┐                         Job posting (text or PDF)
                     ▼                                    │
          ┌────────────────────┐                          ▼
          │ Celery worker       │            ┌───────────────────────────┐
          │ (Redis queue)       │            │ requirement extraction     │
          │ - extract text      │            │ required / preferred /     │
          │ - match skill list  │            │ mentioned, plus eligibility│
          │ - GitHub import     │            └─────────────┬─────────────┘
          └─────────┬──────────┘                           │
                    ▼                                      ▼
     skills + evidence (you confirm) ──────►  match score · gaps · eligibility
                    │                          (deterministic, versioned formulas)
                    ▼                                      │
     embeddings (all-MiniLM-L6-v2, pgvector) ──► semantic relevance (supporting only)
                                                           │
                                                           ▼
                                               roadmap (ranked + scheduled)
                                                           │
                       optional AI layer: explanations (local Ollama model),
                       career assistant + resume tailor (OpenRouter, your key)
```

- **Web app** (Next.js) talks to the **API** (FastAPI) over REST.
- Slow work (reading a resume, importing GitHub) runs in a **Celery worker**, so
  the page never waits on it.
- **PostgreSQL** stores everything, including the embedding vectors (pgvector).
- Each formula has a version name (`skill_match_v1`, `skill_gap_v1`,
  `roadmap_priority_v1`), so a stored score always says how it was computed.
- AI answers are checked before they are shown: explanations and roadmap text are
  rejected if they mention a number, skill or evidence that isn't in the facts they
  were given.

## Tech stack

| Layer | Technology | Why |
|---|---|---|
| Frontend | Next.js 16, React 19, TypeScript, Tailwind CSS | Fast page building with type safety. |
| API | FastAPI, Pydantic, SQLAlchemy (async), Alembic | Typed, async Python API; migrations track every schema change. |
| Database | PostgreSQL 16 + pgvector | One database for app data and embedding vectors. |
| Background jobs | Celery + Redis | Resume reading and GitHub imports run outside the request. |
| Auth | bcrypt, PyJWT, HttpOnly refresh cookie | Passwords are never stored as-is; the refresh token is never visible to JavaScript. |
| Documents | pypdf, python-docx | Read resumes and job PDFs. |
| Embeddings | fastembed (ONNX) running `all-MiniLM-L6-v2` | Same model as the Sentence Transformers package, about 5× smaller to install; runs locally, no API key. |
| Explanations | Ollama with `qwen2.5:7b-instruct` (optional) | Open-weight model on your own machine: free, and no candidate data leaves it. |
| Assistant, tailor | OpenRouter (bring your own key) | Users choose a model; the key stays in their browser. |
| Quality | pytest (1,462 API tests), Vitest, Ruff, mypy, ESLint, Prettier | Run by GitHub Actions on pushes and pull requests. |
| Packaging | Docker Compose (Postgres, Redis), API Dockerfile | Data services in one command; API image built on push to `main`. |

## Run it locally

Needs Docker, Python 3.12 with [uv](https://docs.astral.sh/uv/), and Node.js.

```bash
git clone https://github.com/PramodIRL/careerlens.git
cd careerlens
cp .env.example .env          # local defaults; no real secrets needed
make start                    # Postgres (pgvector) + Redis in Docker
make migrate && make seed-skills
```

Then, in three terminals:

```bash
make start-api      # FastAPI on http://localhost:8000
make start-worker   # Celery worker (reads resumes, imports GitHub)
make start-web      # Next.js on http://localhost:3000
```

**Try it with fictional data** (never a real resume):

```bash
make sample-resumes                                  # writes 4 invented resumes to apps/api/var/samples/
# register ada.sample@example.com in the web app and upload backend-engineer.pdf, then:
make demo-github EMAIL=ada.sample@example.com        # imports a made-up GitHub account, no network
```

Optional extras:
- **Real semantic matching:** set `EMBEDDING_PROVIDER=local` in `.env`, then run
  `make embeddings-backfill` (one-time ~90 MB model download).
- **Written explanations:** install [Ollama](https://ollama.com), run `make llm-pull`,
  and set `EXPLANATION_PROVIDER=ollama`.
- **AI assistant and resume tailor:** paste an OpenRouter key under **Settings** in the app.

Tests: `make test` (API tests need the Postgres container running). More detail,
including troubleshooting: [docs/developer-guide.md](docs/developer-guide.md).

## Results

Semantic retrieval is graded against a **small synthetic benchmark written by the
developer** (12 job phrases, 56 evidence lines), not real hiring data. Checked-in
baseline for `all-MiniLM-L6-v2` (`apps/api/app/evaluation/baseline.json`):

| Metric | @3 | @5 |
|---|---|---|
| NDCG | 0.92 | 0.97 |
| Precision | 0.75 | 0.52 (best possible: 0.52) |
| Recall | 0.90 | 1.00 |

`make evaluate-check` fails if a change drops any of these by more than 0.02.

## Limitations and what's next

| Limitation | What's next |
|---|---|
| Skills are found by matching a curated list, so a skill outside the list is not detected (users can still add one by hand). | Grow the list, and use skills that users add by hand to suggest new entries. |
| Requirement detection reads each clause on its own, so a list like "Required: Python, SQL" is read as just *mentioned*, while "Python is required." is *required*. | Handle list-style requirement headings. |
| The semantic benchmark is small and synthetic. | Build an evaluation set from real, anonymised postings. |
| Without Ollama, explanations and roadmap steps use simple template wording (the screenshot above shows it). | Tune prompts for the local model so fewer answers are rejected by the checker. |
| The assistant and tailor need the user's own OpenRouter key, and send resume text to that provider. | Offer a local-model option for these too. |
| Resume tailor exports Markdown only. | Add PDF export. |
| The auth rate limit is kept in memory, so it only works with one API process. | Move it to Redis before running several instances. |
| No hosted demo yet; the CI builds the API image but does not deploy it. | Deploy the web app and API with a demo account. |

## Project structure

```
careerlens/
├── apps/
│   ├── api/                 # FastAPI backend
│   │   ├── app/
│   │   │   ├── api/v1/      # Routes: auth, resumes, GitHub, saved jobs, roadmap, AI
│   │   │   ├── matching/    # skill_match_v1 score
│   │   │   ├── roadmap/     # Priority, schedule, prompt + validator
│   │   │   ├── embeddings/  # Providers, pgvector store, semantic fit
│   │   │   ├── explanation/ # Mock / Ollama providers + grounding checks
│   │   │   ├── assistant/   # OpenRouter chat agent and resume tailor
│   │   │   └── evaluation/  # Retrieval benchmark and baseline
│   │   ├── migrations/      # Alembic
│   │   └── tests/
│   └── web/                 # Next.js frontend (dashboard, login, register)
├── docs/                    # Developer guide, project brief, decisions, demo scripts
├── infra/postgres/          # Enables pgvector
├── docker-compose.yml       # Postgres + Redis
└── Makefile                 # Shortcuts for every command above
```

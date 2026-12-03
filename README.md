# CareerLens

**Turn your resume and GitHub into evidence-backed skills, see exactly how you match a job, and get a plan to close the gaps.**

### ▶ [Try the live demo](https://careerlens-457x.vercel.app)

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

## Semantic retrieval layer

Keyword matching misses evidence that says the same thing in different words: a
job asks for "container orchestration", and the resume says "deployed services on
Kubernetes". The semantic layer finds that evidence by **meaning**, then shows it
next to the job so a person can read it.

### How it works

1. **Embed ahead of time.** `make embeddings-backfill` turns each piece of skill
   evidence and each saved job description into a 384-number vector with
   `all-MiniLM-L6-v2` (fastembed, running locally). Job descriptions are split into
   chunks of at most 1,000 characters. Vectors are stored in PostgreSQL with
   pgvector (`apps/api/app/embeddings/store.py`). A SHA-256 hash of the text is
   stored too, so rerunning the script skips anything unchanged.
2. **One query per job.** The job's chunk vectors are averaged into a single query
   vector (`semantic_fit.py`). No model runs while a user waits: the request only
   reads stored vectors.
3. **Nearest evidence.** pgvector's cosine distance (`<=>`) ranks the user's
   evidence, closest first; similarity = 1 − distance (`retrieval.py`). Every query
   filters by **user** (no one sees another user's evidence) and by **model** (vectors
   from two models can't be compared).
4. **Keep the top 5 above a floor.** Evidence with similarity below **0.20** is
   dropped. The average similarity of what's left, mapped from 0.20–0.60 onto 0–20,
   gives a coarse band: strong, moderate, weak or none.
5. **Show it, separately.** `GET /api/v1/saved-jobs/{id}/semantic` returns the band
   and the evidence excerpts. It is a separate endpoint from the match score.

**The rule that keeps it safe: semantic results never decide a skill.** The match
score (`skill_match_v1`) and the gap analysis come only from deterministic skill
matching. The semantic result type has no skill id and no "satisfied" field, so
code cannot use a semantic hit to mark a requirement as met, and the score is the
same whether or not the semantic layer runs.

### How it's measured

`apps/api/app/evaluation/` holds a benchmark: 12 job phrases, each with its own pool
of evidence lines (56 in total). Each line has one of four labels:

| Label | Example of the idea | Counts as relevant? |
|---|---|---|
| Relevant paraphrase | Relevant, but shares **no** key word with the job phrase (what semantic search is for) | Yes |
| Relevant lexical | Relevant **and** shares words with it (keyword search would find it too) | Yes |
| Lexical distractor | Shares words but means something else ("pet python", "shipping containers") | No |
| Unrelated | Neither | No |

Results for `all-MiniLM-L6-v2`. Rerunning `make evaluate-retrieval` reproduces the
checked-in baseline (`baseline.json`) exactly:

| Metric | Top 3 | Top 5 | What it means |
|---|---|---|---|
| NDCG | 0.923 | **0.972** | Relevant lines are ranked near the top (1.0 = perfect order). |
| Recall | 0.896 | **1.000** | Share of all relevant lines that appear in the top K. At 5, every relevant line in every case shows up. |
| Precision | 0.750 | 0.517 | Share of the top K that is relevant. At 5 this is the **best possible**: cases have only 2–4 relevant lines, so 5 slots can't all be relevant. |
| Coverage | 12/12 | 12/12 | Cases where something clears the 0.20 floor. |

**Where the 0.20 floor sits.** Similarity scores by label, from the same run:

| Label | Lines | Lowest | Median | Highest | Above 0.20 |
|---|---|---|---|---|---|
| Relevant paraphrase | 19 | 0.232 | 0.358 | 0.613 | 19 / 19 |
| Relevant lexical | 12 | 0.381 | 0.663 | 0.825 | 12 / 12 |
| Lexical distractor | 11 | 0.151 | 0.307 | 0.529 | 9 / 11 |
| Unrelated | 14 | −0.054 | 0.033 | 0.186 | 0 / 14 |

The floor keeps every relevant line and drops every unrelated one. It **cannot**
remove lexical distractors (9 of 11 pass), because they score in the same range as
real paraphrases. Ranking does the work instead: distractors usually sit below the
relevant lines, which is why NDCG@5 is 0.97 and not 1.0. Three top-5 slots across
the 12 cases are lost to near-duplicate evidence (the same project described
twice).

**Guarding against regressions.** `make evaluate-check` reruns the benchmark and
fails if precision, recall or NDCG drops by more than 0.02, or if coverage drops at
all. CI has no model weights, so it checks the other half: the dataset fingerprint,
model name and thresholds in `baseline.json` must match the code.

**What these numbers are not.** The benchmark is small, synthetic and written by
the developer, so the job phrases and the evidence were chosen together. It shows
the layer behaves as intended (no flipped distance sign, a floor that admits the
right things); it is not proof of hiring accuracy. The 0.20 and 0.60 thresholds
were first set from a 7-sentence sample and then checked against this benchmark.

```bash
make evaluate-retrieval   # full report (needs the ~90 MB model download)
make evaluate-check       # compare with the baseline; exits 1 on a regression
```

**In the app.** **Dashboard → Semantic retrieval** shows these results. The page
reads them from `GET /api/v1/evaluation/retrieval`, which serves the checked-in
`baseline.json`, so the app always shows what `make evaluate-check` guards.

![The Semantic retrieval view: how it works, the benchmark metrics, the similarity range of each label around the 0.20 floor, and NDCG@5 for each case](docs/screenshots/semantic-retrieval.png)

## Limitations and what's next

| Limitation | What's next |
|---|---|
| Skills are found by matching a curated list, so a skill outside the list is not detected (users can still add one by hand). | Grow the list, and use skills that users add by hand to suggest new entries. |
| Requirement detection reads each clause on its own, so a list like "Required: Python, SQL" is read as just *mentioned*, while "Python is required." is *required*. | Handle list-style requirement headings. |
| The semantic benchmark is small and synthetic. | Build an evaluation set from real, anonymised postings. |
| New evidence is only embedded when `make embeddings-backfill` runs, not on upload. | Call the embedding step from the resume and GitHub import workers. |
| One averaged query vector per job: a posting that covers several unrelated topics averages into a point that represents none of them well. | Search per chunk and show which part of the job each hit matches. |
| A score threshold cannot filter out lexical distractors (9 of 11 pass the floor). | Add a re-ranking step, for example a cross-encoder, on the top results. |
| Without Ollama, explanations and roadmap steps use simple template wording (the screenshot above shows it). | Tune prompts for the local model so fewer answers are rejected by the checker. |
| The assistant and tailor need the user's own OpenRouter key, and send resume text to that provider. | Offer a local-model option for these too. |
| Resume tailor exports Markdown only. | Add PDF export. |
| The auth rate limit is kept in memory, so it only works with one API process. | Move it to Redis before running several instances. |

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

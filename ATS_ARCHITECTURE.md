# ATS Resume Screening — Architecture & Working Document

## Table of Contents

1. [Overview](#overview)
2. [Tech Stack](#tech-stack)
3. [Project Structure](#project-structure)
4. [Data Models](#data-models)
5. [Architecture Diagram](#architecture-diagram)
6. [4-Agent Processing Pipeline](#4-agent-processing-pipeline)
7. [Services Layer](#services-layer)
   - [AtsService (Keyword Engine)](#atsservice-keyword-engine)
   - [AiScreeningService (Semantic AI Engine)](#aiscreeningservice-semantic-ai-engine)
8. [Zero-Shot Classification](#zero-shot-classification)
9. [Extractive Summarization](#extractive-summarization)
10. [Scoring Algorithm](#scoring-algorithm)
11. [Skill Matching — 3-Tier Strategy](#skill-matching--3-tier-strategy)
12. [Data Flow](#data-flow)
13. [UI Component Breakdown](#ui-component-breakdown)
14. [User Interactions](#user-interactions)
15. [Key Design Decisions](#key-design-decisions)

---

## Overview

The ATS (Applicant Tracking System) is an AI-powered resume screening feature built as part of the Interview Helper Angular application. It allows recruiters to upload resumes (PDF, DOCX, TXT, or ZIP bundles), configure screening criteria, and automatically evaluate candidates using a **dual-engine approach** — keyword-based matching and semantic AI matching — all running **entirely in the browser** with zero external API calls.

The screening process is visualized as a **4-agent pipeline** with real-time progress tracking, giving users full transparency into how each resume is evaluated.

---

## Tech Stack

| Technology | Purpose |
|---|---|
| **Angular 19+** (Standalone Component) | UI framework, `OnPush` change detection |
| **pdfjs-dist** | PDF text extraction with position-aware algorithm |
| **mammoth** | DOCX → raw text conversion |
| **JSZip** | ZIP file extraction and creation (batch upload/download) |
| **@huggingface/transformers** | In-browser transformer models for semantic AI screening |
| **Xenova/all-MiniLM-L6-v2** | Sentence-transformer model (~30MB, 384-dim embeddings) |
| **Xenova/mobilebert-uncased-mnli** | Zero-shot classification model for seniority detection (~100MB) |
| **TypeScript** | Type-safe models, interfaces, and service logic |

---

## Project Structure

```
src/app/
├── models/
│   └── ats.model.ts              # All interfaces, types, defaults
├── services/
│   ├── ats.service.ts             # Keyword screening engine + file utilities
│   └── ai-screening.service.ts   # Semantic AI screening engine (HuggingFace)
├── components/
│   └── ats/
│       ├── ats.ts                 # Component logic, pipeline orchestration
│       ├── ats.html               # Template with agent cards, results, criteria
│       └── ats.scss               # Dark-themed styling, animations
```

---

## Data Models

### Core Interfaces (`ats.model.ts`)

#### ScreeningCriteria
```typescript
interface ScreeningCriteria {
  requiredSkills: string[];      // Skills that must be present
  preferredSkills: string[];     // Bonus skills (nice-to-have)
  minExperienceYears: number;    // Minimum years of experience
  passThreshold: number;         // Score (0-100) needed to pass
}
```

#### ResumeResult
The central data object for each screened resume:
```typescript
interface ResumeResult {
  fileName: string;
  fileData: Uint8Array;           // Original file bytes (for ZIP download)
  candidateName: string;
  extractedText: string;          // Raw extracted text
  cleanedText: string;            // Normalized text
  skillsFound: string[];          // Required skills matched
  skillsMissing: string[];        // Required skills not found
  preferredFound: string[];       // Preferred skills matched
  experienceYears: number;
  score: number;                  // Final score (0-100)
  passed: boolean;
  manualOverride: boolean;        // True if recruiter manually toggled pass/fail
  textQuality: 'good' | 'poor' | 'unknown';
  screeningMode: 'keyword' | 'ai';
  aiSummary?: string;             // Generated candidate brief (AI-enriched or template)
  aiConfidence?: number;
  seniorityLevel?: 'Junior' | 'Mid-Level' | 'Senior' | 'Lead/Architect';  // Zero-shot classified
  seniorityConfidence?: number;   // 0-100 confidence from ZSC model
  decisionReason?: string;        // Full breakdown of the decision
  agents: AgentState[];           // State of each pipeline agent
  status: 'pending' | 'processing' | 'done' | 'error';
  error?: string;
}
```

#### Agent Pipeline Types
```typescript
type AgentId = 'parser' | 'evaluator' | 'summarizer' | 'decision';
type AgentStatus = 'idle' | 'working' | 'done' | 'error';

interface AgentState {
  id: AgentId;
  name: string;
  icon: string;
  status: AgentStatus;
  progress: number;               // 0-100
  logs: AgentLog[];
  result?: string;
}

interface AgentLog {
  timestamp: Date;
  message: string;
  type: 'info' | 'success' | 'warn' | 'error';
}
```

#### Default Criteria
```typescript
const DEFAULT_CRITERIA: ScreeningCriteria = {
  requiredSkills: ['Java', 'Spring Boot', 'Angular', 'REST API', 'SQL'],
  preferredSkills: ['Microservices', 'AWS', 'Azure', 'Docker', 'Kubernetes',
                    'CI/CD', 'Git', 'MongoDB', 'Kafka', 'React'],
  minExperienceYears: 3,
  passThreshold: 60
};
```

---

## Architecture Diagram

```
┌──────────────────────────────────────────────────────────────────────┐
│                        👤 USER INTERFACE                             │
│  ┌──────────────┐ ┌──────────────┐ ┌──────────────┐ ┌────────────┐ │
│  │ File Upload   │ │ AI Toggle    │ │ Criteria     │ │ Results    │ │
│  │ (Drag & Drop) │ │ Switch       │ │ Panel        │ │ Dashboard  │ │
│  │ .pdf .docx    │ │              │ │ Skills, Exp  │ │ Filter,    │ │
│  │ .txt .zip     │ │              │ │ Threshold    │ │ Download   │ │
│  └──────┬───────┘ └──────┬───────┘ └──────┬───────┘ └─────▲──────┘ │
└─────────┼────────────────┼────────────────┼────────────────┼────────┘
          │                │                │                │
          ▼                │                │                │
┌──────────────────────────┼────────────────┼────────────────┼────────┐
│  🧩 ATS COMPONENT        │                │                │        │
│  ┌───────────────────────┼────────────────┼────────────────┘        │
│  │  processFiles()       │                │                         │
│  │  ┌────────────────────┘                │                         │
│  │  │  runAgentPipeline()  ◄──────────────┘                         │
│  │  │                                                                │
│  └──┼────────────────────────────────────────────────────────────────┘
      │
      ▼
┌──────────────────────────────────────────────────────────────────────┐
│              🤖 4-AGENT PROCESSING PIPELINE                          │
│                                                                      │
│  ┌──────────┐    ┌──────────┐    ┌──────────┐    ┌──────────┐      │
│  │ 📄 Parser│───▶│🔍 Eval   │───▶│📝 Summary│───▶│⚖️ Decision│      │
│  │  Agent   │    │  Agent   │    │  Agent   │    │  Agent   │      │
│  └────┬─────┘    └────┬─────┘    └──────────┘    └──────────┘      │
│       │               │                                              │
└───────┼───────────────┼──────────────────────────────────────────────┘
        │               │
        ▼               ▼
┌──────────────────────────────────────────────────────────────────────┐
│                      🔧 SERVICES LAYER                               │
│                                                                      │
│  ┌─────────────────────────┐  ┌────────────────────────────────┐    │
│  │    AtsService            │  │    AiScreeningService           │    │
│  │    (Keyword Engine)      │  │    (Semantic AI Engine)         │    │
│  │                          │  │                                 │    │
│  │  • Text Extraction       │  │  • HuggingFace Transformers    │    │
│  │    (pdfjs / mammoth)     │  │  • Xenova/all-MiniLM-L6-v2    │    │
│  │  • Text Normalization    │  │    (Embeddings + Summarization)│    │
│  │  • 3-Tier Skill Match    │  │  • Xenova/mobilebert-mnli     │    │
│  │  • Regex Exp Extraction  │  │    (Zero-Shot Classification)  │    │
│  │  • ZIP Handling (JSZip)  │  │  • Cosine Similarity ≥ 0.35   │    │
│  │                          │  │  • Extractive Summarization   │    │
│  │                          │  │  • Seniority Classification   │    │
│  └─────────────────────────┘  └────────────────────────────────┘    │
└──────────────────────────────────────────────────────────────────────┘
```

---

## 4-Agent Processing Pipeline

Each resume goes through a sequential pipeline of 4 specialized agents. The UI shows these as animated cards with real-time progress bars and a scrolling log console.

### Agent 1: 📄 Parser Agent
**Purpose:** Extract and prepare text from the uploaded file.

| Step | Action |
|---|---|
| 1 | Detect file type (.pdf / .docx / .txt) |
| 2 | Extract raw text using pdfjs-dist (PDF), mammoth (DOCX), or FileReader (TXT) |
| 3 | Extract candidate name (first 2-4 word alphabetic line, or cleaned filename) |
| 4 | Normalize text (fix ligatures, encoding artifacts, scattered letters) |
| 5 | Assess text quality → `good` / `poor` / `unknown` |

**Output:** `extractedText`, `cleanedText`, `candidateName`, `textQuality`

### Agent 2: 🔍 Evaluator Agent
**Purpose:** Match skills and calculate the screening score.

| Step | Action |
|---|---|
| 1 | Run keyword screening via `AtsService.screenResume()` (always) |
| 2 | If AI enabled → run `AiScreeningService.screenResume()` |
| 3 | Merge results: union of keyword + AI skill findings |
| 4 | Recalculate combined score using the weighted formula |

**Output:** `skillsFound`, `skillsMissing`, `preferredFound`, `experienceYears`, `score`

### Agent 3: 📝 Summarizer Agent
**Purpose:** Classify candidate seniority and generate an AI-enriched candidate brief.

This agent now performs 3 sub-steps when AI mode is enabled:

| Step | Action | Model Used |
|---|---|---|
| 1 | **Zero-Shot Seniority Classification** — Classifies candidate as Junior / Mid-Level / Senior / Lead/Architect using NLI | `Xenova/mobilebert-uncased-mnli` |
| 2 | **Extractive Summarization** — Selects the 5 most relevant sentences from the resume using embedding similarity to screening criteria | `Xenova/all-MiniLM-L6-v2` |
| 3 | **Brief Assembly** — Combines seniority, key highlights, skill coverage, and verdict into a structured summary | Template logic |

**Fallback:** When AI is disabled or unavailable, falls back to a template-based summary (name, experience, skills, verdict).

**Output:** `aiSummary`, `seniorityLevel`, `seniorityConfidence`

### Agent 4: ⚖️ Decision Agent
**Purpose:** Make the final pass/fail decision.

| Step | Action |
|---|---|
| 1 | Compare `score` against `passThreshold` from criteria |
| 2 | Build detailed `decisionReason` with full breakdown |
| 3 | Set `passed = true/false` |

**Output:** `passed`, `decisionReason`

---

## Services Layer

### AtsService (Keyword Engine)

The core text processing and keyword-based screening service.

#### Text Extraction

| Method | Input | Library | Notes |
|---|---|---|---|
| `extractPdfText(file)` | PDF File | pdfjs-dist | Position-aware: tracks X/Y coords and font size to insert proper spaces/newlines |
| `extractDocxText(file)` | DOCX File | mammoth | Converts to raw text |
| `extractTextFromFile(file)` | Any File | — | Routes to correct extractor based on extension |

#### Text Normalization (`normalizeText`)
Fixes common extraction artifacts:
- **Ligatures:** ﬁ → fi, ﬂ → fl, ﬀ → ff
- **Bullets:** •, ◦, ▪ → standard bullet
- **Spaces:** Zero-width, non-breaking → regular space
- **Encoding:** UTF-8 artifacts, control characters
- **Scattered letters:** "J a v a S c r i p t" → "JavaScript"

#### Text Quality Assessment (`assessTextQuality`)
Returns `good`, `poor`, or `unknown` based on:
- Text length (minimum threshold)
- Word count
- Ratio of ASCII-readable words to total

#### Skill Matching (`matchSkill`)
3-tier matching strategy — see [Skill Matching section](#skill-matching--3-tier-strategy).

#### Experience Extraction (`extractExperience`)
Regex patterns for phrases like:
- "5 years of experience"
- "5+ years in software development"
- "over 5 years"
Returns the maximum years found (capped at 1-49 range).

#### ZIP Handling
- `extractFilesFromZip(zipFile)` — Extracts .pdf/.docx/.txt from ZIP (skips `__MACOSX`, hidden files)
- `createPassedZip(results)` — Creates downloadable ZIP with only passed resumes

---

### AiScreeningService (Semantic AI Engine)

Runs a transformer model **entirely in the browser** using WebAssembly/WebGL — zero external API calls.

#### Model Loading

Two models are loaded in parallel when AI mode is toggled on:

| Model | Pipeline | Size | Purpose |
|---|---|---|---|
| `Xenova/all-MiniLM-L6-v2` | `feature-extraction` | ~30MB | Semantic skill matching + extractive summarization |
| `Xenova/mobilebert-uncased-mnli` | `zero-shot-classification` | ~100MB | Seniority classification (Junior/Mid/Senior/Lead) |

- Both lazy-loaded via `@huggingface/transformers` with progress callbacks
- Cached in browser after first download — subsequent loads are instant
- Each has independent status tracking (`modelStatus`, `zscModelStatus`)

#### How Semantic Screening Works

```
Resume Text
    │
    ▼
chunkText()                    Split into ~200-word segments by sentence boundaries
    │
    ▼
getEmbedding() × N chunks     Each chunk → 384-dimensional vector
    │
    ▼
semanticMatch() per skill      For each skill, test 4 phrase variations:
    │                            • "Java"
    │                            • "Experience with Java"
    │                            • "Java development"
    │                            • "Worked on Java"
    │
    ▼
cosineSimilarity()             Compare skill embedding vs. each chunk embedding
    │                          Threshold: ≥ 0.35 → match
    ▼
Score Calculation              Same 60/20/20 weighted formula as keyword engine
```

#### Experience Extraction (AI Service)
Enhanced version with **date-range fallback**:
- Primary: Same regex patterns as AtsService
- Fallback: Parses employment date ranges ("Jan 2015 – Present") and calculates total years

#### Zero-Shot Seniority Classification (`classifySeniority`)
Classifies candidates into experience tiers using natural language inference:
```
Resume text (first ~1500 chars)
    │
    ▼
zero-shot-classification pipeline
    │
    ├── "junior developer with 0 to 2 years experience"
    ├── "mid-level developer with 3 to 5 years experience"
    ├── "senior developer with 6 or more years experience"
    └── "lead engineer or software architect with deep expertise"
    │
    ▼
Highest scoring label → seniorityLevel + confidence %
```

#### Generic Zero-Shot Classification (`classifyText`)
Reusable method that accepts any custom labels:
```typescript
await aiService.classifyText(resumeText, ['frontend', 'backend', 'fullstack', 'devops']);
// Returns: [{ label: 'fullstack', confidence: 72 }, { label: 'backend', confidence: 18 }, ...]
```

#### Extractive Summarization (`generateExtractSummary`)
Selects the most relevant sentences from the resume using embedding similarity:
```
Resume Text
    │
    ▼
extractSentences()            Split into sentences (5-60 words, meaningful content)
    │
    ▼
Build query embedding         Combines: "professional experience summary" +
    │                          required skills + experience requirements
    ▼
Score each sentence           cosine similarity(sentence embedding, query embedding)
    │
    ▼
Top 5 sentences               Re-ordered by original position for readability
    │
    ▼
AiSummaryResult { summary, topSentences }
```
**Key advantage:** Uses the already-loaded embedding model — no extra download required.

#### Template Summary Generation (`generateSummary`)
Fallback that produces a structured brief: experience level, skills coverage, missing gaps, and a Strong/Average/Weak verdict.

---

## Zero-Shot Classification

Zero-shot classification (ZSC) allows the system to classify resume text against **arbitrary labels without any training data**. It works by using a Natural Language Inference (NLI) model that determines if a piece of text "entails" a given hypothesis.

### How It Works

```
Input:  "10+ years building distributed systems, led teams of 8-12 engineers..."
        ×
Labels: ["junior developer", "mid-level developer", "senior developer", "lead engineer"]
        │
        ▼
NLI Model evaluates each (text, label) pair:
  • P(entails "junior developer")      = 0.03
  • P(entails "mid-level developer")   = 0.08
  • P(entails "senior developer")      = 0.31
  • P(entails "lead engineer")         = 0.58  ◄── highest
        │
        ▼
Result: { label: "Lead/Architect", confidence: 58% }
```

### Why NLI beats keyword rules for seniority detection

| Approach | "Led cross-functional teams and designed system architectures" | "5 years of experience" |
|---|---|---|
| **Keyword rules** | Misses — no explicit "senior" or "lead" keyword | Classified by number only → "Mid-Level" |
| **Zero-shot NLI** | Understands leadership + architecture = Lead/Architect ✅ | Considers full resume context, not just one number ✅ |

### Current Labels (Seniority)
| Internal Label | Hypothesis sent to model |
|---|---|
| Junior | "junior developer with 0 to 2 years experience" |
| Mid-Level | "mid-level developer with 3 to 5 years experience" |
| Senior | "senior developer with 6 or more years experience" |
| Lead/Architect | "lead engineer or software architect with deep expertise" |

### Generic Classification
The `classifyText(text, labels)` method is reusable for any classification task:
```typescript
// Classify by role type
await classifyText(resume, ['frontend developer', 'backend developer', 'fullstack developer', 'devops engineer']);

// Classify by domain
await classifyText(resume, ['fintech', 'healthcare', 'e-commerce', 'enterprise SaaS']);
```

---

## Extractive Summarization

Instead of using a large generative model (which would require ~1GB+ download in-browser), the system uses **extractive summarization** — selecting the most informative sentences from the resume based on semantic relevance.

### How It Works

```
1. Build a "query" from screening criteria:
   "professional experience and skills summary.
    experience with Java. experience with Spring Boot.
    experience with Angular. 3 years of software development."

2. Split resume into sentences (filter: 5-60 words, meaningful content)

3. Embed query and all sentences using all-MiniLM-L6-v2

4. Score each sentence: cosine_similarity(sentence_embedding, query_embedding)

5. Select top 5 sentences, re-order by original position

6. Combine with structured data (name, seniority, skills) into final brief
```

### Example Output (AI-Enriched Summary)
```
John Smith is a Senior professional with 8 years of experience.

Key highlights: Designed and implemented microservices architecture handling 10M+
requests daily using Spring Boot and Kafka. Led migration of monolithic application
to cloud-native architecture on AWS EKS. Built real-time analytics dashboard with
Angular and D3.js serving 500+ internal users. Managed cross-functional team of 6
engineers through full SDLC lifecycle.

Matched skills: Java, Spring Boot, Angular, REST API, SQL.
Missing: None.
Bonus: Microservices, AWS, Docker, Kubernetes, Kafka.

Overall: Strong candidate (92%).
```

### Why Extractive > Generative (for browser)

| Factor | Extractive (current) | Generative (e.g., distilbart) |
|---|---|---|
| **Model size** | 0 MB extra (reuses embedding model) | ~600MB additional download |
| **Hallucination risk** | Zero — only uses actual resume text | Can fabricate skills or details |
| **Speed** | Fast (~200ms for 5 sentences) | Slow (~5-10s per resume) |
| **Accuracy** | Always factual | May misrepresent qualifications |
| **Criteria-aware** | Query built from job requirements | Generic summary |

---

## Scoring Algorithm

The final score is a weighted sum of three components:

```
Score = (Required Skills Score × 60%) + (Preferred Skills Score × 20%) + (Experience Score × 20%)
```

### Breakdown

| Component | Weight | Calculation |
|---|---|---|
| **Required Skills** | 60% | `(requiredSkillsFound / totalRequiredSkills) × 60` |
| **Preferred Skills** | 20% | `(preferredSkillsFound / totalPreferredSkills) × 20` |
| **Experience** | 20% | See below |

### Experience Score

| Condition | Points |
|---|---|
| Meets or exceeds `minExperienceYears` | 20 |
| Within 1 year of minimum | 10 |
| Below minimum by more than 1 year | 0 |

### Pass/Fail Decision

```
IF score ≥ passThreshold → PASSED ✅
IF score < passThreshold → FAILED ❌
```

Default threshold: **60%**

### When AI Mode is Enabled (Score Merging)

When both engines run, results are **merged via union**:
1. Keyword engine finds skills → set A
2. AI engine finds skills → set B
3. Final skills found = A ∪ B (union — if either engine found it, it counts)
4. Score is recalculated on the merged skill set

This means AI can catch skills that keyword matching missed (e.g., synonyms, contextual mentions) and vice versa.

---

## Skill Matching — 3-Tier Strategy

### Keyword Engine (AtsService)

The keyword engine uses a progressive 3-tier approach — if Tier 1 misses, it falls through to Tier 2, then Tier 3:

#### Tier 1: Exact Match + Known Variants
Checks the skill name and all known aliases:

```
"SQL" → mysql, postgresql, postgres, oracle, mssql, sql server, pl/sql, t-sql
"AWS" → amazon web services, aws cloud, ec2, s3, lambda, cloudformation
"Docker" → containerization, dockerfile, docker-compose, docker compose
"Angular" → angular2, angularjs, angular.js, angular framework
... (24 skills with variant mappings)
```

#### Tier 2: Fuzzy Match (Space-Stripped)
Handles PDF extraction artifacts where spaces are inserted within words:
```
"Angu lar"     → stripped → "angular"     → match ✅
"Spring B oot" → stripped → "springboot"  → match ✅
```

#### Tier 3: Trigram Similarity
Sliding-window character trigram overlap:
```
"javascript" trigrams: [jav, ava, vas, asc, scr, cri, rip, ipt]
overlap ratio > 0.6 → match ✅
```
This catches typos, OCR errors, and minor formatting differences.

### AI Engine (AiScreeningService)

Uses **cosine similarity** between embedding vectors:
- Each skill is tested in 4 phrase variations
- Each resume chunk produces a 384-dimensional embedding
- Similarity threshold: **≥ 0.35**
- Catches semantic matches (e.g., "cloud infrastructure" matching "AWS")

---

## Data Flow

### Complete Resume Processing Flow

```
1. USER drops files
         │
         ▼
2. processFiles()
         │
         ├── Is it a ZIP? ──YES──▶ extractFilesFromZip() → individual files
         │                                      │
         ◄──────────────────────────────────────┘
         │
         ▼ (for each file)
3. Create placeholder ResumeResult (status: 'pending')
         │
         ▼
4. runAgentPipeline(result)
         │
         ├──▶ PARSER AGENT
         │      ├── extractTextFromFile()     → raw text
         │      ├── extractCandidateName()    → name
         │      ├── normalizeText()           → cleaned text
         │      └── assessTextQuality()       → quality rating
         │
         ├──▶ EVALUATOR AGENT
         │      ├── atsService.screenResume()     → keyword results (always)
         │      ├── aiService.screenResume()      → AI results (if enabled)
         │      ├── Merge skill sets (union)
         │      └── Recalculate combined score
         │
         ├──▶ SUMMARIZER AGENT
         │      ├── classifySeniority()        → Junior/Mid/Senior/Lead (ZSC model)
         │      ├── generateExtractSummary()   → top 5 relevant sentences
         │      └── Build AI-enriched brief    → structured summary
         │
         └──▶ DECISION AGENT
                ├── Compare score vs threshold
                ├── Build decision reason
                └── Set passed = true/false
         │
         ▼
5. Update UI — result card, stats bar, agent pipeline visualization
```

### Recheck Flow
When criteria are modified and "Recheck All" is clicked:
```
Skip Parser (reuse cached text) → Evaluator → Summarizer → Decision
```

---

## UI Component Breakdown

### Layout (Top to Bottom)

#### 1. Header Bar
- Title: "AI Resume Screening Agent"
- AI toggle switch (enables/disables semantic engine)
- Criteria panel toggle button

#### 2. AI Loading Banners
- Embedding model progress bar (~30MB) shown during first download
- Zero-shot classification model progress bar (~100MB) shown during first download
- Both load in parallel when AI is toggled on

#### 3. Criteria Panel (Collapsible)
- **Required Skills** — Tag chips with add (Enter key) / remove (× button)
- **Preferred Skills** — Same tag chip interface
- **Min Experience Years** — Number input
- **Pass Threshold %** — Number input (0-100)
- **Reset to Defaults** button
- **Recheck All** button — Re-evaluates all processed resumes with updated criteria

#### 4. Upload Zone
- Drag-and-drop area with visual feedback
- File picker button
- Accepts: `.pdf`, `.docx`, `.txt`, `.zip`

#### 5. Live Agent Pipeline Panel
Dark-themed horizontal layout:
```
┌──────────┐    ┌──────────┐    ┌──────────┐    ┌──────────┐
│ 📄 Parser │──▶│🔍 Evaluator│──▶│📝 Summarizer│──▶│⚖️ Decision│
│ Progress  │    │ Progress  │    │ Progress  │    │ Progress  │
│ Status    │    │ Status    │    │ Status    │    │ Status    │
└──────────┘    └──────────┘    └──────────┘    └──────────┘
```
- Cards glow/animate when active
- Turn green on completion
- Scrolling log console below with timestamped agent messages

#### 6. Stats Bar
Three counters: **Total** | **Passed** ✅ | **Failed** ❌

#### 7. Results Toolbar
- Filter tabs: **All** / **Passed** / **Failed**
- **Download Passed** button (creates ZIP)
- **Clear All** button

#### 8. Results List
Expandable cards per candidate:

**Collapsed view:**
- Status icon (✅/❌)
- Candidate name
- Filename
- Score (colored by range)
- Experience years
- PASSED/FAILED badge
- Tags: `MANUAL` (if overridden), `🧠 AI+KW` (if AI was used), `🎯 Senior` / `Mid-Level` / etc. (seniority badge)

**Expanded detail:**
- Mini pipeline recap (compact agent results)
- Candidate brief (AI-enriched summary with seniority tag when AI is used)
- Seniority classification badge with confidence percentage
- Decision reason (full breakdown)
- Quality alert (if text quality is poor/unknown)
- Skill grid:
  - Required skills: green (found) / red with strikethrough (missing)
  - Preferred skills: found highlighted
- Action buttons: Toggle Pass/Fail | Show/Hide Extracted Text | Schedule Interview

---

## User Interactions

| Action | Behavior |
|---|---|
| **Toggle AI switch** | First enable lazy-loads both HuggingFace models in parallel (~30MB embedding + ~100MB ZSC); toggles `useAi` flag for future screenings |
| **Edit criteria** | Directly updates criteria object; applies to next file processed |
| **Drop/select files** | Triggers sequential agent pipeline per file with live UI updates (80ms tick intervals) |
| **Click result row** | Expands/collapses the detail panel for that candidate |
| **"Mark as Passed/Failed"** | Flips `passed` boolean, sets `manualOverride = true` |
| **"Recheck All"** | Re-runs Evaluator → Summarizer → Decision on all completed results (skips Parser, reuses cached text) |
| **"Download Passed"** | Creates ZIP from `fileData` of all passed results via JSZip |
| **Filter tabs** | Toggles `filterMode` which filters the displayed results array |
| **Reset Defaults** | Restores criteria to `DEFAULT_CRITERIA` |
| **Clear All** | Removes all results from the list |

---

## Key Design Decisions

### 1. Fully Client-Side Architecture
- **No backend required** — all processing happens in the browser
- **No external API calls** — AI runs via WebAssembly/WebGL
- **Privacy-first** — resumes never leave the user's machine

### 2. Dual-Engine Approach
- Keyword engine is fast and deterministic
- AI engine catches semantic matches but requires model download
- Union merge ensures maximum skill coverage
- User can choose: keyword-only (default) or keyword+AI (toggle)

### 3. Progressive Skill Matching
- 3-tier fallback prevents false negatives from PDF extraction artifacts
- Trigram similarity handles typos and OCR errors
- 24 skills have curated variant lists for domain accuracy

### 4. Agent Pipeline Visualization
- Gives recruiters transparency into the screening process
- Each agent has progress, status, and logs
- Builds trust in automated decisions

### 5. Manual Override
- Recruiters can always flip a pass/fail decision
- Marked with `MANUAL` badge for audit trail
- System score remains visible alongside the override

### 6. OnPush Change Detection
- Angular `OnPush` strategy for performance
- Only re-renders when input references change or events trigger
- Important for handling multiple concurrent file screenings

### 7. Zero-Shot Classification for Seniority
- Uses NLI (Natural Language Inference) rather than hardcoded rules
- Model understands context: a candidate who "designed system architectures" and "led teams" is classified as Senior/Lead without explicit keywords
- Confidence score gives recruiters transparency into classification certainty
- Generic `classifyText()` method allows reuse for any custom classification (e.g., role type, domain expertise)

### 8. Extractive Summarization over Generative
- Uses embedding similarity to **extract** the most relevant existing sentences rather than generating new text
- **Advantages:** No hallucination risk, preserves original wording, no need for large generative model (~1GB+)
- Leverages the already-loaded embedding model — zero additional download
- Query is built dynamically from screening criteria, so the summary is always relevant to the job requirements
- Sentences are re-ordered by original position for natural reading flow

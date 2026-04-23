# Multi-Agent Candidate Lifecycle Management System

## Complete Architecture, Process Flow & Technical Specification

---

## Table of Contents

1. [Executive Summary](#1-executive-summary)
2. [Current State — What We Have Today](#2-current-state--what-we-have-today)
3. [Vision — Full Candidate Lifecycle](#3-vision--full-candidate-lifecycle)
4. [System Architecture Overview](#4-system-architecture-overview)
5. [The 11 Agents — Detailed Breakdown](#5-the-11-agents--detailed-breakdown)
6. [Candidate Lifecycle Flow](#6-candidate-lifecycle-flow)
7. [Agent Communication Patterns](#7-agent-communication-patterns)
8. [Candidate State Machine](#8-candidate-state-machine)
9. [Security Architecture](#9-security-architecture)
10. [Foundation Models — What Goes Where](#10-foundation-models--what-goes-where)
11. [Licensing & Cost Breakdown](#11-licensing--cost-breakdown)
12. [Tech Stack](#12-tech-stack)
13. [Build vs Buy Analysis](#13-build-vs-buy-analysis)
14. [Implementation Roadmap](#14-implementation-roadmap)
15. [Risk Matrix](#15-risk-matrix)

---

## 1. Executive Summary

This document describes the architecture for a **multi-agent AI system** that manages the
complete candidate lifecycle — from resume submission to asset allocation after hiring.

The system uses **11 specialized AI agents**, each responsible for one stage of the hiring
pipeline. Agents communicate through a shared event bus, make decisions using foundation
models (LLMs), and require human approval at critical decision points.

**Key principles:**
- Security is architectural, not bolted on
- PII never touches an LLM
- Human-in-the-loop at every critical decision
- Open-source frameworks, pay only for compute and API tokens
- Each agent is independently deployable and replaceable

---

## 2. Current State — What We Have Today

### 2.1 Existing ATS Module (Built & Functional)

Our current Interview Helper application includes a working ATS (Applicant Tracking System)
that handles the **first stage** of the lifecycle: resume screening.

```
┌─────────────────────────────────────────────────────────────┐
│                CURRENT SYSTEM (Browser-Based)                │
│                                                              │
│   Resume Upload ──▶ 4-Agent Pipeline ──▶ Pass/Fail Result   │
│   (PDF/DOCX/ZIP)     │                    │                  │
│                       ├─ Parser Agent      ├─ Score           │
│                       ├─ Evaluator Agent   ├─ Skills Found    │
│                       ├─ Summarizer Agent  ├─ AI Summary      │
│                       └─ Decision Agent    └─ Verdict + Reason│
│                                                              │
│   ┌──────────────────────────────────────────────────────┐   │
│   │  Dual Engine: Keyword Matching + In-Browser AI       │   │
│   │  Models: all-MiniLM-L6-v2 (30MB) + MobileBERT (100MB)│  │
│   │  Privacy: 100% client-side, zero cloud uploads       │   │
│   └──────────────────────────────────────────────────────┘   │
│                                                              │
│   Post-Screening: Manual override ──▶ Schedule Interview     │
│                   CSV Export ──▶ ZIP Download of passed       │
└─────────────────────────────────────────────────────────────┘
```

### 2.2 Current Tech Stack

| Component | Technology | Status |
|-----------|-----------|--------|
| Frontend | Angular 21, TypeScript, SCSS | Built |
| AI Models | @huggingface/transformers (in-browser) | Built |
| PDF Parsing | pdfjs-dist (position-aware) | Built |
| DOCX Parsing | mammoth | Built |
| ZIP Handling | JSZip | Built |
| Data Storage | Browser localStorage | Built |
| Authentication | Role-based (admin/interviewer) | Built |
| Interview Pipeline | Question bank + candidate management | Built |
| Reports | jsPDF + autotable | Built |

### 2.3 Current Limitations

| Limitation | Impact |
|-----------|--------|
| Browser-only processing | ~50-100 resumes per batch max |
| Single user per tab | No team collaboration |
| No persistent database | Data lost on browser clear |
| English only | Cannot screen multilingual resumes |
| No workflow automation | Manual handoff between screening and interview |
| No Finance/HR integration | Offer and onboarding are fully manual |
| No access provisioning | IT handles asset allocation separately |

---

## 3. Vision — Full Candidate Lifecycle

### 3.1 The Complete Pipeline

```
 STAGE 1          STAGE 2          STAGE 3           STAGE 4
 ────────         ────────         ────────          ────────
 SOURCING         EVALUATION       DECISION          ONBOARDING

 ┌─────────┐     ┌──────────┐     ┌──────────┐     ┌──────────────┐
 │ Resume   │     │Interview │     │ Offer    │     │ Onboarding   │
 │ Received │────▶│Scheduled │────▶│ Released │────▶│ Completed    │
 └────┬────┘     └────┬─────┘     └────┬─────┘     └──────┬───────┘
      │               │                │                    │
      ▼               ▼                ▼                    ▼
 ┌─────────┐     ┌──────────┐     ┌──────────┐     ┌──────────────┐
 │Screening│     │ Feedback │     │Acceptance│     │ Access &     │
 │ & Score │     │Collected │     │ Received │     │ Assets Given │
 └────┬────┘     └────┬─────┘     └──────────┘     └──────────────┘
      │               │
      ▼               ▼
 ┌─────────┐     ┌──────────┐
 │Shortlist│     │Move Fwd /│
 │ Top N   │     │ Reject   │
 └─────────┘     └──────────┘

 ◄──── FINANCE AGENT watches budget at every stage ────►
 ◄──── HR AGENT enforces policy at every stage ────────►
 ◄──── ORCHESTRATOR monitors SLAs and health ──────────►
```

### 3.2 Stakeholders Involved at Each Stage

| Stage | Primary Agent | Human Decision Maker | Supporting Teams |
|-------|--------------|---------------------|-----------------|
| Resume Screening | Screening Agent | — (automated) | Recruiting |
| Shortlisting | Shortlist Agent | Recruiter confirms | Hiring Manager |
| Interview Scheduling | Scheduler Agent | Recruiter confirms | Interviewers |
| Feedback Collection | Feedback Agent | Hiring Manager decides | Interview Panel |
| Rejection | Rejection Agent | HR reviews | Recruiting |
| Offer Generation | Offer Agent | Finance + HR + Manager | Legal, Compensation |
| Offer Negotiation | Offer Agent | Hiring Manager | Finance |
| Onboarding | Onboarding Agent | HR confirms | IT, Facilities, Manager |
| Access & Assets | Access Agent | IT + Manager approve | Security, Procurement |

---

## 4. System Architecture Overview

### 4.1 High-Level Architecture

```
┌──────────────────────────────────────────────────────────────────────────────┐
│                                                                              │
│                         PRESENTATION LAYER                                   │
│                                                                              │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐  ┌───────────────┐   │
│  │  Recruiter   │  │   Hiring     │  │  HR / Finance│  │  IT Admin     │   │
│  │  Dashboard   │  │   Manager    │  │  Dashboard   │  │  Dashboard    │   │
│  │              │  │   Portal     │  │              │  │               │   │
│  └──────┬───────┘  └──────┬───────┘  └──────┬───────┘  └───────┬───────┘   │
│         │                 │                  │                   │           │
│  ┌──────┴─────────────────┴──────────────────┴───────────────────┴────────┐  │
│  │                        API GATEWAY (Kong / Azure APIM)                 │  │
│  │                   Authentication + Rate Limiting + Logging             │  │
│  └────────────────────────────────┬───────────────────────────────────────┘  │
│                                   │                                          │
├───────────────────────────────────┼──────────────────────────────────────────┤
│                                   │                                          │
│                         ORCHESTRATION LAYER                                  │
│                                                                              │
│  ┌────────────────────────────────┴───────────────────────────────────────┐  │
│  │                                                                        │  │
│  │                    ORCHESTRATOR / SUPERVISOR AGENT                      │  │
│  │                                                                        │  │
│  │    - Routes candidates through pipeline stages                         │  │
│  │    - Enforces SLAs (e.g., "offer must go out within 48 hrs")          │  │
│  │    - Detects stuck candidates and escalates                           │  │
│  │    - Resolves conflicts between agents                                │  │
│  │    - Manages retry logic and error recovery                           │  │
│  │                                                                        │  │
│  └────────────────────────────────┬───────────────────────────────────────┘  │
│                                   │                                          │
├───────────────────────────────────┼──────────────────────────────────────────┤
│                                   │                                          │
│                           AGENT LAYER                                        │
│                                                                              │
│  ┌───────────┐ ┌───────────┐ ┌───────────┐ ┌───────────┐ ┌───────────┐    │
│  │ SCREENING │ │ SHORTLIST │ │ INTERVIEW │ │ FEEDBACK  │ │ REJECTION │    │
│  │   AGENT   │ │   AGENT   │ │ SCHEDULER │ │   AGENT   │ │   AGENT   │    │
│  │           │ │           │ │   AGENT   │ │           │ │           │    │
│  └─────┬─────┘ └─────┬─────┘ └─────┬─────┘ └─────┬─────┘ └─────┬─────┘    │
│        │             │             │             │             │            │
│  ┌─────┴─────┐ ┌─────┴─────┐ ┌─────┴─────┐ ┌─────┴─────┐                  │
│  │   OFFER   │ │ONBOARDING │ │  ACCESS &  │ │  FINANCE  │                  │
│  │   AGENT   │ │   AGENT   │ │   ASSET    │ │   AGENT   │                  │
│  │           │ │           │ │   AGENT    │ │           │                  │
│  └─────┬─────┘ └─────┬─────┘ └─────┬─────┘ └─────┬─────┘                  │
│        │             │             │             │                          │
│  ┌─────┴─────┐                                                              │
│  │    HR     │                                                              │
│  │   AGENT   │                                                              │
│  └─────┬─────┘                                                              │
│        │                                                                     │
├────────┼─────────────────────────────────────────────────────────────────────┤
│        │                                                                     │
│                         COMMUNICATION LAYER                                  │
│                                                                              │
│  ┌───────────────────────────────────────────────────────────────────────┐   │
│  │                                                                       │   │
│  │              EVENT BUS (Apache Kafka / Azure Service Bus)             │   │
│  │                                                                       │   │
│  │  Topics:                                                              │   │
│  │    candidate.resume.uploaded     candidate.screened                    │   │
│  │    candidate.shortlisted         candidate.interview.scheduled        │   │
│  │    candidate.interview.completed candidate.feedback.submitted         │   │
│  │    candidate.moved.forward       candidate.rejected                   │   │
│  │    candidate.offer.drafted       candidate.offer.approved             │   │
│  │    candidate.offer.accepted      candidate.onboarding.started         │   │
│  │    candidate.onboarding.completed candidate.access.provisioned        │   │
│  │    finance.budget.check.request  finance.budget.check.response        │   │
│  │    hr.compliance.check.request   hr.compliance.check.response         │   │
│  │    agent.health.heartbeat        agent.error.reported                 │   │
│  │                                                                       │   │
│  └───────────────────────────────────────────────────────────────────────┘   │
│                                                                              │
├──────────────────────────────────────────────────────────────────────────────┤
│                                                                              │
│                           DATA LAYER                                         │
│                                                                              │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐  ┌───────────────┐   │
│  │ PostgreSQL   │  │ Document     │  │ PII Vault    │  │ Redis         │   │
│  │              │  │ Store        │  │              │  │               │   │
│  │ - Candidate  │  │ - Resumes    │  │ - Names      │  │ - Sessions    │   │
│  │   records    │  │ - Offer      │  │ - Emails     │  │ - Cache       │   │
│  │ - Stage      │  │   letters    │  │ - Phone      │  │ - Agent state │   │
│  │   history    │  │ - Onboarding │  │ - SSN        │  │ - Rate limits │   │
│  │ - Approvals  │  │   docs       │  │ - Address    │  │               │   │
│  │ - Audit logs │  │ - Reports    │  │ - Bank info  │  │               │   │
│  │              │  │              │  │              │  │               │   │
│  └──────────────┘  └──────────────┘  └──────────────┘  └───────────────┘   │
│                                                                              │
├──────────────────────────────────────────────────────────────────────────────┤
│                                                                              │
│                       LLM PROVIDER LAYER                                     │
│                                                                              │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐  ┌───────────────┐   │
│  │ Azure OpenAI │  │ AWS Bedrock  │  │ Self-Hosted  │  │ LLM Gateway   │   │
│  │              │  │              │  │              │  │               │   │
│  │ GPT-4o       │  │ Claude       │  │ Llama 3.1    │  │ - Routing     │   │
│  │ GPT-4o-mini  │  │ Sonnet       │  │ 8B / 70B     │  │ - Fallback    │   │
│  │              │  │ Haiku        │  │              │  │ - Cost control│   │
│  └──────────────┘  └──────────────┘  └──────────────┘  └───────────────┘   │
│                                                                              │
└──────────────────────────────────────────────────────────────────────────────┘
```

### 4.2 Deployment Architecture

```
┌──────────────────────────────────────────────────────────────────┐
│                    KUBERNETES CLUSTER (AKS / EKS)                │
│                                                                  │
│  ┌──────────────────────────────────────────────────────────┐   │
│  │  Namespace: hiring-agents                                 │   │
│  │                                                           │   │
│  │  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐      │   │
│  │  │ screening   │  │ shortlist   │  │ scheduler   │      │   │
│  │  │ pod (x2)    │  │ pod (x1)    │  │ pod (x1)    │      │   │
│  │  └─────────────┘  └─────────────┘  └─────────────┘      │   │
│  │                                                           │   │
│  │  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐      │   │
│  │  │ feedback    │  │ offer       │  │ onboarding  │      │   │
│  │  │ pod (x1)    │  │ pod (x1)    │  │ pod (x1)    │      │   │
│  │  └─────────────┘  └─────────────┘  └─────────────┘      │   │
│  │                                                           │   │
│  │  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐      │   │
│  │  │ access      │  │ finance     │  │ hr-agent    │      │   │
│  │  │ pod (x1)    │  │ pod (x1)    │  │ pod (x1)    │      │   │
│  │  └─────────────┘  └─────────────┘  └─────────────┘      │   │
│  │                                                           │   │
│  │  ┌─────────────┐  ┌─────────────┐                        │   │
│  │  │orchestrator │  │ rejection   │                        │   │
│  │  │ pod (x1)    │  │ pod (x1)    │                        │   │
│  │  └─────────────┘  └─────────────┘                        │   │
│  └──────────────────────────────────────────────────────────┘   │
│                                                                  │
│  ┌──────────────────────────────────────────────────────────┐   │
│  │  Namespace: hiring-frontend                               │   │
│  │  ┌─────────────┐  ┌─────────────┐                        │   │
│  │  │ angular-app │  │ api-gateway │                        │   │
│  │  │ pod (x2)    │  │ pod (x2)    │                        │   │
│  │  └─────────────┘  └─────────────┘                        │   │
│  └──────────────────────────────────────────────────────────┘   │
│                                                                  │
│  ┌──────────────────────────────────────────────────────────┐   │
│  │  Namespace: hiring-data                                   │   │
│  │  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐      │   │
│  │  │ postgresql  │  │ redis       │  │ kafka       │      │   │
│  │  │ (primary +  │  │ cluster     │  │ cluster     │      │   │
│  │  │  replica)   │  │ (3 nodes)   │  │ (3 brokers) │      │   │
│  │  └─────────────┘  └─────────────┘  └─────────────┘      │   │
│  └──────────────────────────────────────────────────────────┘   │
│                                                                  │
└──────────────────────────────────────────────────────────────────┘
```

---

## 5. The 11 Agents — Detailed Breakdown

### Agent 1: Screening Agent

```
PURPOSE:    Parse resumes and score against job requirements
INPUT:      Resume files (PDF, DOCX, TXT, ZIP)
OUTPUT:     Candidate record with score, skills, experience, summary
LLM NEED:   Medium (GPT-4o-mini / Claude Haiku / Llama 3.1 8B)
HUMAN GATE: No — bulk automated operation
```

| Capability | Description |
|-----------|-------------|
| File parsing | PDF (position-aware), DOCX (mammoth), TXT, ZIP bundles |
| Text normalization | Fix ligatures, encoding artifacts, scattered letters, OCR errors |
| 3-tier skill matching | Exact + variants → fuzzy (space-stripped) → trigram similarity |
| Experience extraction | Regex for "X years" + date range parsing |
| Name extraction | First alphabetic line, fallback to filename |
| AI semantic matching | Embedding-based cosine similarity for skill understanding |
| Seniority detection | Zero-shot classification (Junior/Mid/Senior/Lead) |
| Extractive summary | Top 5 relevant sentences from resume |
| Quality assessment | Text quality scoring (good/poor/unknown) |

**Events Published:**
- `candidate.screened` — { candidateId, score, skills, experience, verdict }

**Events Consumed:**
- `candidate.resume.uploaded` — trigger for processing

---

### Agent 2: Shortlist Agent

```
PURPOSE:    Rank passed candidates and recommend top N for interviews
INPUT:      All screened candidates for a job requisition
OUTPUT:     Ranked shortlist with justification per candidate
LLM NEED:   Medium (GPT-4o-mini / Claude Haiku)
HUMAN GATE: Yes — recruiter confirms shortlist
```

| Capability | Description |
|-----------|-------------|
| Comparative ranking | Rank candidates against each other, not just threshold |
| Stack ranking | Order by composite score with tiebreaker logic |
| Diversity awareness | Flag if shortlist lacks diversity (without using PII) |
| Justification | AI-generated 2-line reason for each shortlist inclusion |
| Batch processing | Handle 100s of passed candidates per requisition |

**Events Published:**
- `candidate.shortlisted` — { candidateId, rank, reason }

**Events Consumed:**
- `candidate.screened` — accumulates passed candidates

---

### Agent 3: Interview Scheduler Agent

```
PURPOSE:    Schedule interviews by coordinating calendars
INPUT:      Shortlisted candidates + available interviewers
OUTPUT:     Calendar invites sent, interview slots confirmed
LLM NEED:   None — rule-based + calendar API integration
HUMAN GATE: Yes — recruiter confirms schedule
```

| Capability | Description |
|-----------|-------------|
| Calendar integration | Google Calendar / Outlook API for availability |
| Timezone handling | Auto-detect candidate timezone from resume/profile |
| Panel assembly | Match interviewers by skill domain to candidate profile |
| Conflict resolution | Find optimal slots across multiple busy calendars |
| Reminder automation | Send reminders 24hr and 1hr before interview |
| Rescheduling | Handle cancellation and auto-propose alternatives |

**Events Published:**
- `candidate.interview.scheduled` — { candidateId, datetime, interviewers }

**Events Consumed:**
- `candidate.shortlisted` — triggers scheduling

---

### Agent 4: Feedback Agent

```
PURPOSE:    Collect and analyze interviewer feedback, recommend decision
INPUT:      Interview ratings, notes, and scorecard responses
OUTPUT:     Aggregated evaluation with move-forward/reject recommendation
LLM NEED:   High (GPT-4o / Claude Sonnet) — nuanced reasoning needed
HUMAN GATE: Yes — hiring manager makes final call
```

| Capability | Description |
|-----------|-------------|
| Multi-rater aggregation | Combine scores from 2-5 interviewers |
| Conflict detection | Flag when interviewers strongly disagree |
| Sentiment analysis | Analyze free-text feedback for hidden concerns |
| Pattern recognition | "Everyone loves the skills but flags communication" |
| Recommendation engine | Weighted score + qualitative analysis → recommendation |
| Comparison to bar | Compare candidate against historical hire profiles |

**Events Published:**
- `candidate.moved.forward` — { candidateId, aggregateScore, recommendation }
- `candidate.rejected` — { candidateId, reason, feedbackSummary }

**Events Consumed:**
- `candidate.feedback.submitted` — triggered when interviewers submit scores

---

### Agent 5: Rejection Agent

```
PURPOSE:    Handle candidate rejection with empathy and compliance
INPUT:      Rejected candidate record + rejection reason
OUTPUT:     Personalized rejection email + talent pool tagging
LLM NEED:   Medium (GPT-4o-mini / Claude Haiku) — empathetic writing
HUMAN GATE: Yes — HR reviews before sending
```

| Capability | Description |
|-----------|-------------|
| Personalized emails | AI-drafted rejection with specific encouragement |
| Tone calibration | Warm but professional, never generic |
| Talent pool tagging | Tag strong rejects for future opportunities |
| Legal compliance | No discriminatory language, EEOC-safe templates |
| Timing intelligence | Send at appropriate time (not midnight, not Friday 5pm) |
| Future matching | If candidate fits another open role, route to that recruiter |

**Events Published:**
- `candidate.rejection.sent` — { candidateId, emailId, talentPoolTag }

**Events Consumed:**
- `candidate.rejected` — triggers rejection workflow

---

### Agent 6: Offer Agent

```
PURPOSE:    Generate and manage offer letters with compensation compliance
INPUT:      Approved candidate + role details + comp bands
OUTPUT:     Offer letter draft, approval chain, negotiation tracking
LLM NEED:   High (GPT-4o / Claude Sonnet) — comp reasoning + document generation
HUMAN GATE: Yes — Finance + HR + Hiring Manager must all approve
```

| Capability | Description |
|-----------|-------------|
| Comp band lookup | Query Finance Agent for salary range, equity, bonus |
| Offer letter generation | AI-drafted from template with role-specific customization |
| Multi-level approval | Sequential approval chain: Manager → HR → Finance |
| Negotiation tracking | Log counter-offers, maintain history, suggest responses |
| Deadline management | Track offer expiration, send reminders |
| Benchmark comparison | Compare offer to market data (if available) |

**Communication with Finance Agent:**

```
Offer Agent ──── REQUEST ──────────────▶ Finance Agent
    │         {                               │
    │           action: "check_comp_band",     │
    │           role: "Senior Java Developer", │
    │           department: "Engineering",      │
    │           location: "NYC",               │
    │           proposed_salary: 165000        │
    │         }                               │
    │                                          │
    │◀─── RESPONSE ───────────────────────────│
    │     {                                    │
    │       approved: true,                    │
    │       band_min: 140000,                  │
    │       band_max: 180000,                  │
    │       band_midpoint: 160000,             │
    │       equity_range: "5000-8000 RSUs",    │
    │       signing_bonus_max: 20000,          │
    │       headcount_available: true,         │
    │       budget_remaining: 340000,          │
    │       notes: "Within band, 3% above mid" │
    │     }                                    │
```

**Events Published:**
- `candidate.offer.drafted` — { candidateId, offerId, compensation }
- `candidate.offer.approved` — { candidateId, offerId, approvers }
- `candidate.offer.sent` — { candidateId, offerId, expirationDate }
- `candidate.offer.accepted` — { candidateId, startDate }
- `candidate.offer.declined` — { candidateId, reason }

**Events Consumed:**
- `candidate.moved.forward` — triggers offer drafting
- `finance.budget.check.response` — comp band approval

---

### Agent 7: Onboarding Agent

```
PURPOSE:    Manage the complete onboarding process for new hires
INPUT:      Accepted offer + start date + role details
OUTPUT:     Onboarding checklist, Day 1 plan, account requests
LLM NEED:   Medium (GPT-4o-mini) — checklist generation
HUMAN GATE: Yes — HR confirms onboarding plan
```

| Capability | Description |
|-----------|-------------|
| Checklist generation | Role-specific onboarding tasks (engineering vs sales vs ops) |
| Background check trigger | Initiate background/reference checks via API |
| Document collection | Request ID, tax forms, bank details (via secure portal) |
| Day 1 plan creation | Generate first-week schedule with team intros |
| Buddy assignment | Match new hire with an onboarding buddy by team/role |
| Training plan | Map required training courses to the new hire's role |
| Facility requests | Desk, badge, parking — triggered to facilities team |
| Welcome kit | Trigger welcome package procurement |

**Events Published:**
- `candidate.onboarding.started` — { candidateId, checklistId, startDate }
- `candidate.onboarding.completed` — { candidateId, completionDate }
- `candidate.background.check.passed` — { candidateId }

**Events Consumed:**
- `candidate.offer.accepted` — triggers onboarding

---

### Agent 8: Access & Asset Agent

```
PURPOSE:    Provision IT assets and system access for new hires
INPUT:      Onboarding checklist + role + department + manager
OUTPUT:     Laptop assigned, accounts created, access granted
LLM NEED:   None — rule-based role-to-access mapping
HUMAN GATE: Yes — IT Admin + Manager approve
```

| Capability | Description |
|-----------|-------------|
| Role-access mapping | Pre-defined matrices: role → systems, permissions, groups |
| Laptop provisioning | Request from inventory, configure OS image, ship to location |
| Account creation | Email, Slack, Jira, GitHub, VPN, SSO — via APIs |
| Access groups | Add to AD groups, Okta groups, cloud IAM roles |
| Software licenses | Assign IDE, design tools, SaaS seats based on role |
| Badge & physical access | Trigger badge creation, building access zones |
| Asset tracking | Serial number, assignment date, return policy |

**Role-Access Matrix Example:**

```
┌──────────────────┬────────┬───────┬──────┬────────┬───────┬────────┐
│     System       │ Eng    │ QA    │ PM   │ HR     │Finance│ Sales  │
├──────────────────┼────────┼───────┼──────┼────────┼───────┼────────┤
│ GitHub           │   ✓    │   ✓   │  R   │   ✗    │   ✗   │   ✗   │
│ Jira             │   ✓    │   ✓   │  ✓   │   R    │   R   │   ✓   │
│ AWS Console      │   ✓    │   R   │  ✗   │   ✗    │   ✗   │   ✗   │
│ Salesforce       │   ✗    │   ✗   │  R   │   ✗    │   R   │   ✓   │
│ HRIS (Workday)   │   R    │   R   │  R   │   ✓    │   ✓   │   R   │
│ Financial System │   ✗    │   ✗   │  ✗   │   R    │   ✓   │   ✗   │
│ VPN              │   ✓    │   ✓   │  ✓   │   ✓    │   ✓   │   ✓   │
│ Slack            │   ✓    │   ✓   │  ✓   │   ✓    │   ✓   │   ✓   │
└──────────────────┴────────┴───────┴──────┴────────┴───────┴────────┘
  ✓ = Full Access    R = Read Only    ✗ = No Access
```

**Events Published:**
- `candidate.access.provisioned` — { candidateId, systems, assets }
- `candidate.asset.assigned` — { candidateId, assetType, serialNumber }

**Events Consumed:**
- `candidate.onboarding.completed` — triggers provisioning

---

### Agent 9: Finance Agent (Cross-Cutting)

```
PURPOSE:    Budget validation, comp band compliance, headcount tracking
INPUT:      Budget check requests from other agents
OUTPUT:     Approval/denial with financial context
LLM NEED:   High (GPT-4o / Claude Sonnet) — numerical reasoning
HUMAN GATE: Yes — Finance head approves large decisions
```

| Capability | Description |
|-----------|-------------|
| Budget tracking | Real-time remaining budget per department/team |
| Comp band enforcement | Validate salary against market data and internal bands |
| Headcount management | Track approved vs filled positions |
| Cost projection | Project annual cost including benefits, equity, taxes |
| Multi-offer awareness | Flag if multiple offers could exceed department budget |
| Equity pool tracking | Monitor remaining equity pool for grants |

**Events Published:**
- `finance.budget.check.response` — { approved, details }
- `finance.headcount.updated` — { department, filled, remaining }

**Events Consumed:**
- `finance.budget.check.request` — from Offer Agent, Onboarding Agent
- `candidate.offer.accepted` — update headcount

---

### Agent 10: HR Agent (Cross-Cutting)

```
PURPOSE:    Policy compliance, diversity monitoring, legal checks
INPUT:      Compliance check requests from other agents
OUTPUT:     Compliance flags, policy guidance, required actions
LLM NEED:   High (GPT-4o / Claude Sonnet) — policy interpretation
HUMAN GATE: Yes — HR head reviews flagged issues
```

| Capability | Description |
|-----------|-------------|
| Policy enforcement | Validate decisions against company HR policies |
| Diversity monitoring | Track pipeline diversity metrics (without PII bias) |
| Legal compliance | EEOC, ADA, GDPR, local labor law checks |
| Document retention | Enforce data retention/deletion schedules |
| Offer compliance | Verify non-compete, visa sponsorship, relocation eligibility |
| Adverse action notices | Generate required legal notices for rejections |

**Events Published:**
- `hr.compliance.check.response` — { compliant, flags, requiredActions }
- `hr.diversity.report.generated` — periodic reporting

**Events Consumed:**
- `hr.compliance.check.request` — from any agent
- All candidate stage events — for pipeline metrics

---

### Agent 11: Orchestrator / Supervisor Agent

```
PURPOSE:    Monitor pipeline health, enforce SLAs, resolve conflicts
INPUT:      All events from all agents
OUTPUT:     Escalations, health reports, conflict resolutions
LLM NEED:   Medium (GPT-4o-mini) — monitoring and decision logic
HUMAN GATE: No — autonomous with alerting
```

| Capability | Description |
|-----------|-------------|
| SLA enforcement | "Offer must go out within 48 hrs of approval" |
| Stuck detection | Candidate hasn't moved stages in X days → alert |
| Agent health | Monitor heartbeats, detect crashed/slow agents |
| Conflict resolution | Two agents disagree → escalate or apply tiebreaker |
| Pipeline analytics | Funnel metrics, bottleneck detection, throughput |
| Auto-scaling | Request more agent instances during hiring surges |
| Retry logic | Re-queue failed operations with exponential backoff |

**SLA Rules Example:**

```
┌───────────────────────────────────┬─────────────┬──────────────────────┐
│ Stage Transition                  │ SLA Target  │ Escalation Action    │
├───────────────────────────────────┼─────────────┼──────────────────────┤
│ Screened → Shortlisted            │ 24 hours    │ Alert recruiter      │
│ Shortlisted → Interview Scheduled│ 48 hours    │ Alert recruiter+mgr  │
│ Interview → Feedback Submitted   │ 24 hours    │ Alert interviewer    │
│ Feedback → Decision Made         │ 48 hours    │ Alert hiring manager │
│ Decision → Offer Drafted         │ 24 hours    │ Alert HR             │
│ Offer Drafted → Offer Approved   │ 48 hours    │ Alert Finance + HR   │
│ Offer Approved → Offer Sent      │ 4 hours     │ Alert recruiter      │
│ Offer Accepted → Onboarding Start│ 24 hours    │ Alert HR             │
│ Onboarding → Access Provisioned  │ 48 hours    │ Alert IT Admin       │
└───────────────────────────────────┴─────────────┴──────────────────────┘
```

---

## 6. Candidate Lifecycle Flow

### 6.1 Complete Flow Diagram

```
                                    ┌───────────────┐
                                    │   CANDIDATE    │
                                    │ SUBMITS RESUME │
                                    └───────┬───────┘
                                            │
                                            ▼
                            ┌───────────────────────────────┐
                            │      SCREENING AGENT          │
                            │                               │
                            │  • Parse resume               │
                            │  • Extract skills/experience  │
                            │  • Score against requirements │
                            │  • Generate AI summary        │
                            └───────────────┬───────────────┘
                                            │
                                   ┌────────┴────────┐
                                   ▼                 ▼
                            ┌────────────┐    ┌────────────┐
                            │   PASSED   │    │  FAILED    │
                            │  Score ≥   │    │  Score <   │──────┐
                            │  Threshold │    │  Threshold │      │
                            └─────┬──────┘    └────────────┘      │
                                  │                                │
                                  ▼                                │
                    ┌──────────────────────────────┐               │
                    │      SHORTLIST AGENT          │               │
                    │                               │               │
                    │  • Rank all passed candidates │               │
                    │  • Select top N               │               │
                    │  • Generate justifications    │               │
                    └──────────────┬────────────────┘               │
                                   │                                │
                         ┌─────────┴──────────┐                    │
                         ▼                    ▼                    │
                  ┌─────────────┐     ┌─────────────┐             │
                  │ SHORTLISTED │     │ WAITLISTED  │             │
                  │             │     │ (Talent Pool)│─────┐      │
                  └──────┬──────┘     └─────────────┘     │      │
                         │                                 │      │
              ┌──────────┴──────────┐                     │      │
              ▼                     │                      │      │
   [RECRUITER CONFIRMS]            │                      │      │
              │                     │                      │      │
              ▼                     │                      │      │
┌──────────────────────────────┐   │                      │      │
│   INTERVIEW SCHEDULER AGENT  │   │                      │      │
│                               │   │                      │      │
│  • Check calendars           │   │                      │      │
│  • Find optimal slots        │   │                      │      │
│  • Send invites              │   │                      │      │
│  • Handle rescheduling       │   │                      │      │
└──────────────┬────────────────┘   │                      │      │
               │                     │                      │      │
    [INTERVIEWS CONDUCTED]          │                      │      │
               │                     │                      │      │
               ▼                     │                      │      │
┌──────────────────────────────┐   │                      │      │
│      FEEDBACK AGENT          │   │                      │      │
│                               │   │                      │      │
│  • Collect all ratings       │   │                      │      │
│  • Aggregate scores          │   │                      │      │
│  • Detect conflicts          │   │                      │      │
│  • Generate recommendation   │   │                      │      │
└──────────────┬────────────────┘   │                      │      │
               │                     │                      │      │
      ┌────────┴────────┐           │                      │      │
      ▼                 ▼           │                      │      │
┌───────────┐   ┌───────────┐      │                      │      │
│  MOVE     │   │  REJECT   │──────┼──────────────────────┼──┐   │
│  FORWARD  │   │           │      │                      │  │   │
└─────┬─────┘   └───────────┘      │                      │  │   │
      │                             │                      │  │   │
[HIRING MANAGER CONFIRMS]          │                      │  │   │
      │                             │                      │  │   │
      ▼                             │                      │  │   │
┌──────────────────────────────┐   │                      │  │   │
│      OFFER AGENT             │   │                      │  │   │
│                               │   │                      │  │   │
│  • Query Finance Agent       │◄──┤  ┌────────────────┐  │  │   │
│  • Draft offer letter        │   │  │ FINANCE AGENT  │  │  │   │
│  • Route for approvals       │◄──┼──│ • Comp bands   │  │  │   │
│  • Send to candidate         │   │  │ • Budget check │  │  │   │
│  • Track negotiation         │   │  │ • Headcount    │  │  │   │
└──────────────┬────────────────┘   │  └────────────────┘  │  │   │
               │                     │                      │  │   │
      ┌────────┴────────┐           │  ┌────────────────┐  │  │   │
      ▼                 ▼           │  │   HR AGENT     │  │  │   │
┌───────────┐   ┌───────────┐      │  │ • Compliance   │  │  │   │
│ ACCEPTED  │   │ DECLINED  │──────┼──│ • Policy check │  │  │   │
│           │   │           │      │  │ • Diversity    │  │  │   │
└─────┬─────┘   └───────────┘      │  └────────────────┘  │  │   │
      │                             │                      │  │   │
      ▼                             │                      │  │   │
┌──────────────────────────────┐   │                      │  │   │
│    ONBOARDING AGENT          │   │                      │  │   │
│                               │   │                      │  │   │
│  • Background check          │   │                      │  │   │
│  • Document collection       │   │                      │  │   │
│  • Day 1 plan creation       │   │                      │  │   │
│  • Buddy assignment          │   │                      │  │   │
│  • Training plan             │   │                      │  │   │
└──────────────┬────────────────┘   │                      │  │   │
               │                     │                      │  │   │
      [HR CONFIRMS COMPLETION]      │                      │  │   │
               │                     │                      │  │   │
               ▼                     │                      │  │   │
┌──────────────────────────────┐   │                      │  │   │
│    ACCESS & ASSET AGENT      │   │                      │  │   │
│                               │   │                      │  │   │
│  • Laptop provisioned        │   │                      │  │   │
│  • Accounts created          │   │                      │  │   │
│  • Access groups assigned    │   │                      │  │   │
│  • Badge & physical access   │   │                      │  │   │
│  • Software licenses         │   │                      │  │   │
└──────────────┬────────────────┘   │                      │  │   │
               │                     │                      │  │   │
               ▼                     │                      │  ▼   ▼
      ┌─────────────────┐           │              ┌─────────────────┐
      │   CANDIDATE     │           │              │   REJECTION     │
      │   FULLY HIRED   │           │              │   AGENT         │
      │   & ONBOARDED   │           │              │                 │
      └─────────────────┘           │              │  • Personal     │
                                    │              │    rejection    │
                                    │              │    email        │
                                    │              │  • Talent pool  │
                                    │              │    tagging      │
                                    │              │  • Future role  │
                                    │              │    matching     │
                                    │              └─────────────────┘
                                    │
                      ┌─────────────┴──────────────┐
                      │    ORCHESTRATOR AGENT       │
                      │                             │
                      │  Monitors ALL stages above  │
                      │  Enforces SLAs at every     │
                      │  transition                 │
                      │  Escalates stuck candidates │
                      │  Reports pipeline health    │
                      └─────────────────────────────┘
```

### 6.2 Timeline View (Typical Candidate)

```
Day 0        Day 1        Day 2-3      Day 4-7      Day 8        Day 9-10
─────────────────────────────────────────────────────────────────────────────

Resume    ──▶ Screened ──▶ Shortlisted ──▶ Interview ──▶ Feedback ──▶ Decision
Uploaded      (minutes)    (24 hrs)        Scheduled     Collected    Made
                                           (48 hrs)      (24 hrs)    (48 hrs)

Day 10       Day 11       Day 11-14    Day 14-21    Day 21+
─────────────────────────────────────────────────────────────────────────────

Offer     ──▶ Offer    ──▶ Offer     ──▶ Onboarding ──▶ Access &
Drafted      Approved     Accepted      Process        Assets
(24 hrs)     (48 hrs)     (3-7 days)   (1-2 weeks)    Provisioned

TOTAL: Resume to Fully Onboarded = ~3-4 weeks (vs industry avg 4-8 weeks)
```

---

## 7. Agent Communication Patterns

### 7.1 Pattern A: Event-Driven (Asynchronous)

The **primary** communication pattern. Agents are decoupled — they publish events and
subscribe to events they care about.

```
┌──────────────┐                                    ┌──────────────┐
│  SCREENING   │                                    │  SHORTLIST   │
│    AGENT     │                                    │    AGENT     │
│              │                                    │              │
│  Publishes:  │    ┌─────────────────────────┐     │  Subscribes: │
│  candidate   │───▶│    KAFKA EVENT BUS       │───▶│  candidate   │
│  .screened   │    │                         │     │  .screened   │
│              │    │  Topic: candidate.events │     │              │
└──────────────┘    └─────────────────────────┘     └──────────────┘
```

**Event Schema Example:**

```json
{
  "eventId": "evt_20260416_001",
  "eventType": "candidate.screened",
  "timestamp": "2026-04-16T10:30:00Z",
  "version": "1.0",
  "source": "screening-agent",
  "correlationId": "req_abc123",
  "payload": {
    "candidateId": "C-2026-00458",
    "requisitionId": "REQ-2026-0042",
    "score": 87,
    "verdict": "PASS",
    "skillsFound": ["Java", "Spring Boot", "Angular", "SQL"],
    "skillsMissing": ["Kubernetes", "GraphQL"],
    "experience": 8,
    "seniority": "SENIOR",
    "summary": "Strong Java backend developer with 8 years..."
  },
  "metadata": {
    "processingTimeMs": 4200,
    "modelUsed": "gpt-4o-mini",
    "agentVersion": "2.1.0"
  }
}
```

### 7.2 Pattern B: Request-Reply (Synchronous)

Used when an agent **needs** a decision from another agent before proceeding.

```
┌──────────────┐                                    ┌──────────────┐
│    OFFER     │       REQUEST (via bus)             │   FINANCE    │
│    AGENT     │───────────────────────────────────▶│    AGENT     │
│              │    {                                │              │
│  "Can I      │      topic: finance.budget.check   │  "Let me     │
│   offer      │      replyTo: offer.agent.inbox     │   check      │
│   $165K?"    │      payload: { salary: 165000 }   │   the bands" │
│              │    }                                │              │
│              │◀───────────────────────────────────│              │
│              │       RESPONSE                      │              │
│  "Yes, go    │    {                                │  "Approved,  │
│   ahead"     │      approved: true,                │   within     │
│              │      band: [140K, 180K]             │   range"     │
│              │    }                                │              │
└──────────────┘                                    └──────────────┘
```

### 7.3 Pattern C: Shared State (Candidate Record)

All agents read/write to a **single candidate record** — the source of truth.

```json
{
  "candidateId": "C-2026-00458",
  "requisitionId": "REQ-2026-0042",
  "currentStage": "OFFER_PENDING",
  "createdAt": "2026-04-16T09:00:00Z",
  "updatedAt": "2026-04-16T18:30:00Z",

  "stageHistory": [
    {
      "stage": "RESUME_RECEIVED",
      "agent": "system",
      "enteredAt": "2026-04-16T09:00:00Z",
      "exitedAt": "2026-04-16T09:05:00Z",
      "durationMinutes": 5
    },
    {
      "stage": "SCREENED",
      "agent": "screening-agent",
      "enteredAt": "2026-04-16T09:05:00Z",
      "exitedAt": "2026-04-16T09:05:42Z",
      "durationMinutes": 0.7,
      "decision": "PASS",
      "score": 87,
      "details": {
        "skillsFound": ["Java", "Spring Boot", "Angular", "SQL"],
        "skillsMissing": ["Kubernetes", "GraphQL"],
        "experience": 8,
        "seniority": "SENIOR"
      }
    },
    {
      "stage": "SHORTLISTED",
      "agent": "shortlist-agent",
      "enteredAt": "2026-04-16T10:00:00Z",
      "exitedAt": "2026-04-16T10:02:00Z",
      "durationMinutes": 2,
      "decision": "SHORTLISTED",
      "rank": 2,
      "reason": "Strong Java + Spring Boot match, 8 yrs exp, senior level"
    },
    {
      "stage": "INTERVIEW_SCHEDULED",
      "agent": "scheduler-agent",
      "enteredAt": "2026-04-16T14:00:00Z",
      "exitedAt": "2026-04-16T14:05:00Z",
      "decision": "SCHEDULED",
      "details": {
        "interviewDate": "2026-04-18T10:00:00Z",
        "interviewers": ["alice@company.com", "bob@company.com"],
        "type": "TECHNICAL_PANEL"
      }
    },
    {
      "stage": "FEEDBACK_COLLECTED",
      "agent": "feedback-agent",
      "enteredAt": "2026-04-18T11:30:00Z",
      "exitedAt": "2026-04-18T16:00:00Z",
      "decision": "MOVE_FORWARD",
      "details": {
        "averageRating": 4.2,
        "interviewerScores": {
          "alice@company.com": { "technical": 4.5, "communication": 4.0, "overall": 4.3 },
          "bob@company.com": { "technical": 4.0, "communication": 4.5, "overall": 4.2 }
        },
        "recommendation": "Strong hire — excellent system design, good communicator"
      }
    },
    {
      "stage": "OFFER_DRAFTED",
      "agent": "offer-agent",
      "enteredAt": "2026-04-19T09:00:00Z",
      "decision": "PENDING_APPROVAL",
      "details": {
        "baseSalary": 165000,
        "equity": "6000 RSUs",
        "signingBonus": 15000,
        "startDate": "2026-05-15"
      }
    }
  ],

  "approvals": [
    { "stage": "SHORTLIST", "approver": "recruiter@company.com", "status": "APPROVED", "at": "..." },
    { "stage": "OFFER", "approver": "manager@company.com", "role": "HIRING_MANAGER", "status": "APPROVED", "at": "..." },
    { "stage": "OFFER", "approver": "hr@company.com", "role": "HR", "status": "APPROVED", "at": "..." },
    { "stage": "OFFER", "approver": "finance@company.com", "role": "FINANCE", "status": "PENDING" }
  ],

  "documents": {
    "resume": "vault://docs/C-2026-00458/resume.pdf",
    "offerLetter": "vault://docs/C-2026-00458/offer_v1.pdf"
  },

  "piiReference": "vault://pii/C-2026-00458"
}
```

### 7.4 Human Approval Gates

```
┌─────────────────────────────────────────────────────────────────┐
│                    HUMAN APPROVAL FLOW                           │
│                                                                  │
│   Agent completes work                                          │
│        │                                                         │
│        ▼                                                         │
│   ┌─────────────────┐                                           │
│   │ Publish event:  │                                           │
│   │ "approval.      │                                           │
│   │  requested"     │                                           │
│   └────────┬────────┘                                           │
│            │                                                     │
│            ▼                                                     │
│   ┌─────────────────┐     ┌──────────────┐                     │
│   │ Notification    │────▶│  Human gets  │                     │
│   │ Service         │     │  email/Slack/ │                     │
│   │ (email, Slack,  │     │  dashboard   │                     │
│   │  push)          │     │  notification│                     │
│   └─────────────────┘     └──────┬───────┘                     │
│                                   │                              │
│                            Human reviews                        │
│                            & clicks                             │
│                           APPROVE / REJECT                      │
│                                   │                              │
│                                   ▼                              │
│                          ┌─────────────────┐                    │
│                          │ Approval stored │                    │
│                          │ in candidate    │                    │
│                          │ record + event  │                    │
│                          │ published       │                    │
│                          └────────┬────────┘                    │
│                                   │                              │
│                                   ▼                              │
│                          Next agent picks up                    │
│                          and continues pipeline                 │
└─────────────────────────────────────────────────────────────────┘
```

---

## 8. Candidate State Machine

```
                        ┌──────────────────────────────────────────┐
                        │         CANDIDATE STATE MACHINE           │
                        │                                          │
                        │   RESUME_RECEIVED                        │
                        │        │                                  │
                        │        ▼                                  │
                        │   SCREENING_IN_PROGRESS                  │
                        │        │                                  │
                        │   ┌────┴────┐                            │
                        │   ▼         ▼                            │
                        │ SCREENED  SCREEN_FAILED ──▶ REJECTED     │
                        │   │                          ▲  ▲  ▲     │
                        │   ▼                          │  │  │     │
                        │ SHORTLISTING_IN_PROGRESS     │  │  │     │
                        │   │                          │  │  │     │
                        │   ┌────┴────┐                │  │  │     │
                        │   ▼         ▼                │  │  │     │
                        │ SHORTLISTED WAITLISTED       │  │  │     │
                        │   │              │           │  │  │     │
                        │   ▼              └──(future  │  │  │     │
                        │ INTERVIEW_SCHEDULING  role)──┘  │  │     │
                        │   │                             │  │     │
                        │   ▼                             │  │     │
                        │ INTERVIEW_SCHEDULED             │  │     │
                        │   │                             │  │     │
                        │   ▼                             │  │     │
                        │ INTERVIEW_COMPLETED             │  │     │
                        │   │                             │  │     │
                        │   ▼                             │  │     │
                        │ FEEDBACK_IN_REVIEW              │  │     │
                        │   │                             │  │     │
                        │   ┌────┴────┐                   │  │     │
                        │   ▼         ▼                   │  │     │
                        │ MOVED_FWD  REJECTED_POST_INTV──┘  │     │
                        │   │                                │     │
                        │   ▼                                │     │
                        │ OFFER_DRAFTING                     │     │
                        │   │                                │     │
                        │   ▼                                │     │
                        │ OFFER_PENDING_APPROVAL             │     │
                        │   │                                │     │
                        │   ▼                                │     │
                        │ OFFER_APPROVED                     │     │
                        │   │                                │     │
                        │   ▼                                │     │
                        │ OFFER_SENT                         │     │
                        │   │                                │     │
                        │   ┌────┴────┐                      │     │
                        │   ▼         ▼                      │     │
                        │ OFFER     OFFER_DECLINED ─────────┘     │
                        │ ACCEPTED         │                       │
                        │   │         (may re-negotiate)           │
                        │   ▼                                      │
                        │ ONBOARDING_IN_PROGRESS                  │
                        │   │                                      │
                        │   ▼                                      │
                        │ BACKGROUND_CHECK_PENDING                │
                        │   │                                      │
                        │   ┌────┴────┐                            │
                        │   ▼         ▼                            │
                        │ BG_PASSED  BG_FAILED ──▶ OFFER_RESCINDED│
                        │   │                                      │
                        │   ▼                                      │
                        │ ONBOARDING_COMPLETED                    │
                        │   │                                      │
                        │   ▼                                      │
                        │ ACCESS_PROVISIONING                     │
                        │   │                                      │
                        │   ▼                                      │
                        │ ┌────────────────────┐                  │
                        │ │   FULLY_ONBOARDED  │                  │
                        │ │   (Terminal State)  │                  │
                        │ └────────────────────┘                  │
                        │                                          │
                        └──────────────────────────────────────────┘

Total States: 22
Terminal States: FULLY_ONBOARDED, REJECTED, OFFER_RESCINDED
```

---

## 9. Security Architecture

### 9.1 Security Layers

```
┌─────────────────────────────────────────────────────────────────────┐
│                       SECURITY ARCHITECTURE                          │
│                                                                      │
│  LAYER 1: PERIMETER                                                 │
│  ┌───────────────────────────────────────────────────────────────┐  │
│  │  WAF (Web Application Firewall)                               │  │
│  │  DDoS Protection (Azure Front Door / AWS Shield)              │  │
│  │  API Gateway with rate limiting + IP allowlisting             │  │
│  │  TLS 1.3 everywhere — no exceptions                          │  │
│  └───────────────────────────────────────────────────────────────┘  │
│                                                                      │
│  LAYER 2: IDENTITY & ACCESS                                         │
│  ┌───────────────────────────────────────────────────────────────┐  │
│  │  SSO via Azure AD / Okta (SAML 2.0 / OIDC)                   │  │
│  │  MFA enforced for all human users                             │  │
│  │  RBAC with 6 roles:                                           │  │
│  │    ┌─────────────┬──────────────────────────────────────────┐ │  │
│  │    │ Role        │ Access                                   │ │  │
│  │    ├─────────────┼──────────────────────────────────────────┤ │  │
│  │    │ Recruiter   │ Screening, Shortlist, Schedule, Reject   │ │  │
│  │    │ Hiring Mgr  │ Shortlist, Feedback, Offer decisions     │ │  │
│  │    │ Interviewer │ Feedback submission only                 │ │  │
│  │    │ HR          │ All stages, compliance, reporting        │ │  │
│  │    │ Finance     │ Offer approval, budget dashboards        │ │  │
│  │    │ IT Admin    │ Access provisioning, asset management    │ │  │
│  │    │ Sys Admin   │ Agent configuration, system health       │ │  │
│  │    └─────────────┴──────────────────────────────────────────┘ │  │
│  │  Service accounts with scoped permissions per agent           │  │
│  │  JWT tokens with short expiry (15 min) + refresh tokens       │  │
│  └───────────────────────────────────────────────────────────────┘  │
│                                                                      │
│  LAYER 3: DATA PROTECTION                                           │
│  ┌───────────────────────────────────────────────────────────────┐  │
│  │  PII Vault (HashiCorp Vault / Azure Key Vault)                │  │
│  │                                                               │  │
│  │  ┌─────────────────────────────────────────────────────────┐  │  │
│  │  │  What goes in the vault:                                │  │  │
│  │  │    • Candidate names                                    │  │  │
│  │  │    • Email addresses                                    │  │  │
│  │  │    • Phone numbers                                      │  │  │
│  │  │    • Physical addresses                                 │  │  │
│  │  │    • SSN / National ID                                  │  │  │
│  │  │    • Bank account details                               │  │  │
│  │  │    • Resume files (encrypted at rest)                   │  │  │
│  │  │    • Offer letter documents                             │  │  │
│  │  └─────────────────────────────────────────────────────────┘  │  │
│  │                                                               │  │
│  │  Encryption: AES-256 at rest, TLS 1.3 in transit             │  │
│  │  Tokenization: All PII replaced with opaque tokens           │  │
│  │  Key rotation: Automatic every 90 days                       │  │
│  │  Access logging: Every vault read/write is audited           │  │
│  └───────────────────────────────────────────────────────────────┘  │
│                                                                      │
│  LAYER 4: LLM SECURITY                                              │
│  ┌───────────────────────────────────────────────────────────────┐  │
│  │                                                               │  │
│  │  RULE: PII NEVER TOUCHES THE LLM                             │  │
│  │                                                               │  │
│  │  Resume Text                                                  │  │
│  │    "John Smith, john@gmail.com, 8 years Java"                │  │
│  │           │                                                   │  │
│  │           ▼                                                   │  │
│  │    ┌──────────────┐                                          │  │
│  │    │ PII Stripper │──▶ Vault: { T1: "John Smith",           │  │
│  │    │              │            T2: "john@gmail.com" }        │  │
│  │    └──────┬───────┘                                          │  │
│  │           │                                                   │  │
│  │           ▼                                                   │  │
│  │    LLM receives: "CANDIDATE_T1, EMAIL_T2, 8 years Java"     │  │
│  │           │                                                   │  │
│  │           ▼                                                   │  │
│  │    LLM responds: "CANDIDATE_T1 scores 87, strong Java"      │  │
│  │           │                                                   │  │
│  │           ▼                                                   │  │
│  │    ┌────────────────┐                                        │  │
│  │    │ PII Rehydrator │──▶ "John Smith scores 87, strong Java" │  │
│  │    └────────────────┘                                        │  │
│  │                                                               │  │
│  │  Additional LLM safeguards:                                  │  │
│  │    • Prompt injection detection on all inputs                │  │
│  │    • Output validation (reject hallucinated decisions)       │  │
│  │    • Azure OpenAI / Bedrock: contractual guarantee that      │  │
│  │      data is NOT used for model training                     │  │
│  │    • Model output caching to reduce repeated API calls       │  │
│  │    • Content filtering enabled on all model endpoints        │  │
│  └───────────────────────────────────────────────────────────────┘  │
│                                                                      │
│  LAYER 5: AGENT SECURITY                                            │
│  ┌───────────────────────────────────────────────────────────────┐  │
│  │  Zero-trust agent communication:                              │  │
│  │    • mTLS between all agent services                         │  │
│  │    • Each agent has its own X.509 certificate                │  │
│  │    • Agents can ONLY access data for their stage             │  │
│  │    • Message bus topics are ACL-protected                    │  │
│  │                                                               │  │
│  │  Agent isolation:                                            │  │
│  │    • Each agent runs in its own container/pod                │  │
│  │    • Network policies restrict inter-pod communication      │  │
│  │    • Resource limits prevent runaway agents                  │  │
│  │    • Agents cannot modify their own configuration            │  │
│  └───────────────────────────────────────────────────────────────┘  │
│                                                                      │
│  LAYER 6: AUDIT & COMPLIANCE                                        │
│  ┌───────────────────────────────────────────────────────────────┐  │
│  │  Immutable audit log:                                         │  │
│  │    • Every agent decision logged with timestamp               │  │
│  │    • Every human override recorded with identity              │  │
│  │    • Every data access logged (who, what, when, why)         │  │
│  │    • Logs written to append-only storage (tamper-proof)      │  │
│  │                                                               │  │
│  │  Compliance:                                                  │  │
│  │    • GDPR: Right to deletion, data portability               │  │
│  │    • CCPA: Disclosure of automated decision-making           │  │
│  │    • EEOC: Bias monitoring, adverse impact reporting         │  │
│  │    • SOC 2 Type II: Audit-ready logging and controls         │  │
│  │    • Data retention: Auto-purge after configurable period    │  │
│  │    • Consent tracking: Candidate consent for AI processing   │  │
│  └───────────────────────────────────────────────────────────────┘  │
│                                                                      │
└─────────────────────────────────────────────────────────────────────┘
```

### 9.2 Threat Model Summary

| Threat | Mitigation |
|--------|-----------|
| Resume contains prompt injection attack | Input sanitization + prompt injection detection layer |
| LLM provider data breach | PII never sent to LLM — only tokenized text |
| Insider threat (rogue employee) | RBAC + audit logging + MFA + least privilege |
| Agent compromise (hijacked container) | mTLS + network policies + read-only file systems |
| Data exfiltration | DLP rules + encrypted storage + egress filtering |
| Bias in AI decisions | Regular bias audits + diversity reporting + human oversight |
| Service disruption | Multi-AZ deployment + agent health monitoring + auto-restart |
| Candidate data leak | Encryption at rest + in transit + PII vault + access logging |

---

## 10. Foundation Models — What Goes Where

### 10.1 Model Assignment Per Agent

| Agent | Model Tier | Recommended Model | Why This Model |
|-------|-----------|-------------------|---------------|
| Screening | Medium | GPT-4o-mini / Claude Haiku | High volume, needs speed over depth |
| Shortlist | Medium | GPT-4o-mini / Claude Haiku | Ranking logic, moderate reasoning |
| Interview Scheduler | None | Rule-based + Calendar APIs | No NLP needed — pure scheduling logic |
| Feedback | High | GPT-4o / Claude Sonnet | Nuanced interpretation of subjective feedback |
| Rejection | Medium | GPT-4o-mini / Claude Haiku | Empathetic writing, templated structure |
| Offer | High | GPT-4o / Claude Sonnet | Complex reasoning: comp + negotiation + compliance |
| Onboarding | Medium | GPT-4o-mini | Checklist generation, moderate complexity |
| Access & Asset | None | Rule-based lookup tables | Deterministic role-to-access mapping |
| Finance | High | GPT-4o / Claude Sonnet | Numerical reasoning, budget analysis |
| HR | High | GPT-4o / Claude Sonnet | Policy interpretation, legal compliance |
| Orchestrator | Medium | GPT-4o-mini | Monitoring logic, pattern detection |

### 10.2 Model Cost Summary

```
PER 1,000 CANDIDATES PROCESSED:

┌────────────────────────────────────────────────────────────────────┐
│                                                                    │
│   CHEAP MODEL (GPT-4o-mini / Haiku)    $0.15-0.25 per 1M tokens  │
│   ├── Screening:     ~2K tokens × 1000 = 2M tokens  ≈ $0.30-0.50 │
│   ├── Shortlist:     ~1K tokens × 300  = 0.3M tokens ≈ $0.05-0.08│
│   ├── Rejection:     ~0.5K tokens × 700 = 0.35M tokens ≈ $0.05   │
│   ├── Onboarding:    ~1K tokens × 100  = 0.1M tokens ≈ $0.02     │
│   └── Orchestrator:  ~0.5K tokens × 1000 = 0.5M tokens ≈ $0.08   │
│                                                                    │
│   EXPENSIVE MODEL (GPT-4o / Claude Sonnet)  $2.50-3 per 1M tokens│
│   ├── Feedback:      ~2K tokens × 300  = 0.6M tokens ≈ $1.50-1.80│
│   ├── Offer:         ~3K tokens × 100  = 0.3M tokens ≈ $0.75-0.90│
│   ├── Finance:       ~1K tokens × 100  = 0.1M tokens ≈ $0.25-0.30│
│   └── HR:            ~1K tokens × 200  = 0.2M tokens ≈ $0.50-0.60│
│                                                                    │
│   TOTAL LLM COST PER 1,000 CANDIDATES: ≈ $3.50 - $4.30           │
│   TOTAL LLM COST PER CANDIDATE:        ≈ $0.004                   │
│                                                                    │
└────────────────────────────────────────────────────────────────────┘
```

### 10.3 Self-Hosted Option (Maximum Security)

For organizations that **cannot send any data to external APIs**:

```
┌──────────────────────────────────────────────────────────────────┐
│                  SELF-HOSTED MODEL DEPLOYMENT                    │
│                                                                  │
│  ┌──────────────────────────────────────────────────────────┐   │
│  │  GPU Cluster (on-premises or private cloud)              │   │
│  │                                                          │   │
│  │  ┌─────────────────┐  ┌─────────────────┐              │   │
│  │  │ Llama 3.1 8B    │  │ Llama 3.1 70B   │              │   │
│  │  │ (Cheap agents)  │  │ (Complex agents) │              │   │
│  │  │                 │  │                  │              │   │
│  │  │ 1× A100 GPU     │  │ 4× A100 GPUs    │              │   │
│  │  │ ~$1/hr          │  │ ~$4/hr           │              │   │
│  │  └─────────────────┘  └─────────────────┘              │   │
│  │                                                          │   │
│  │  Served via: vLLM or TGI (Text Generation Inference)    │   │
│  │  Same API format as OpenAI — agents don't know the      │   │
│  │  difference                                              │   │
│  └──────────────────────────────────────────────────────────┘   │
│                                                                  │
│  Cost: ~$5/hr × 24 × 30 = ~$3,600/month (always-on)           │
│  Or: Scale-to-zero with spot instances ≈ ~$1,000-2,000/month   │
│                                                                  │
│  Advantage: ZERO data leaves your infrastructure                │
│  Trade-off: Lower quality than GPT-4o for complex reasoning     │
└──────────────────────────────────────────────────────────────────┘
```

---

## 11. Licensing & Cost Breakdown

### 11.1 Software Licensing

| Software | License Type | Cost |
|----------|-------------|------|
| LangGraph / LangChain | MIT (open-source) | Free |
| Microsoft AutoGen | MIT (open-source) | Free |
| Semantic Kernel | MIT (open-source) | Free |
| CrewAI | MIT (open-source) | Free |
| Apache Kafka | Apache 2.0 (open-source) | Free (self-hosted) |
| PostgreSQL | PostgreSQL License (open-source) | Free |
| Redis | BSD-3 (open-source) | Free |
| Angular | MIT (open-source) | Free |
| FastAPI (Python) | MIT (open-source) | Free |
| HashiCorp Vault | BSL (open-source) | Free (OSS) or ~$1/hr (Enterprise) |
| Llama 3.1 | Meta Community License | Free for commercial use |
| pdfjs-dist | Apache 2.0 | Free |
| mammoth | BSD-2 | Free |

**All core frameworks and tools are open-source. No license fees.**

### 11.2 Cloud Infrastructure Cost (Monthly)

| Component | Service | Estimated Monthly Cost |
|-----------|---------|----------------------|
| Kubernetes Cluster | AKS (3-node, D4s_v3) | $400-600 |
| PostgreSQL | Azure Database for PostgreSQL | $100-200 |
| Redis | Azure Cache for Redis (C1) | $80-120 |
| Kafka / Service Bus | Azure Service Bus (Standard) | $100-300 |
| Key Vault / PII Vault | Azure Key Vault | $50-100 |
| Blob Storage | Azure Blob (documents) | $20-50 |
| API Gateway | Azure API Management (Developer) | $50-100 |
| Monitoring | Azure Monitor + Log Analytics | $100-200 |
| Container Registry | Azure Container Registry | $20-50 |
| CDN / Frontend Hosting | Azure Static Web Apps | $0-20 |
| **Infrastructure Total** | | **$920 - $1,740/month** |

### 11.3 LLM API Cost (Monthly)

| Volume | LLM Cost | Infrastructure | Total Monthly | Cost Per Candidate |
|--------|----------|---------------|---------------|-------------------|
| 500 candidates/month | ~$2 | $920 | ~$922 | $1.84 |
| 1,000 candidates/month | ~$4 | $1,000 | ~$1,004 | $1.00 |
| 5,000 candidates/month | ~$22 | $1,200 | ~$1,222 | $0.24 |
| 10,000 candidates/month | ~$43 | $1,500 | ~$1,543 | $0.15 |
| 50,000 candidates/month | ~$215 | $2,500 | ~$2,715 | $0.05 |

**Key insight:** LLM costs are negligible. Infrastructure is the real cost.

### 11.4 Total Cost of Ownership (Year 1)

| Category | Cost |
|----------|------|
| Development (6-person team × 4 months) | $150,000 - $250,000 |
| Cloud infrastructure (12 months) | $12,000 - $21,000 |
| LLM API costs (12 months, ~1000 candidates/month) | $50 - $500 |
| Security audit (SOC 2 prep) | $10,000 - $30,000 |
| **Year 1 Total** | **$172,000 - $301,000** |
| **Year 2+ (operational only)** | **$12,000 - $22,000/year** |

### 11.5 Cost Comparison vs. Commercial ATS

| | Build This System | Greenhouse | Workday Recruiting | iCIMS |
|--|---|---|---|---|
| Year 1 | $172K-301K | $100K-250K | $200K-500K | $80K-200K |
| Year 2+ | $12K-22K/yr | $100K-250K/yr | $200K-500K/yr | $80K-200K/yr |
| 5-year TCO | $220K-389K | $500K-1.25M | $1M-2.5M | $400K-1M |
| AI capability | State-of-the-art | Basic/limited | Basic/limited | Basic/limited |
| Customization | 100% | Limited | Limited | Limited |
| Data ownership | 100% yours | Vendor-held | Vendor-held | Vendor-held |

---

## 12. Tech Stack

### 12.1 Recommended Stack

```
┌─────────────────────────────────────────────────────────────────┐
│                     TECHNOLOGY STACK                              │
│                                                                  │
│  FRONTEND                                                        │
│  ├── Angular 21 (existing application — extend it)              │
│  ├── TypeScript                                                  │
│  ├── SCSS                                                        │
│  ├── WebSocket (real-time agent status updates)                 │
│  └── Role-based UI views (Recruiter / Manager / HR / Finance)   │
│                                                                  │
│  API LAYER                                                       │
│  ├── Kong or Azure API Management (gateway)                     │
│  ├── FastAPI (Python) — agent API endpoints                     │
│  ├── GraphQL (optional — for complex dashboard queries)         │
│  └── WebSocket server (for live pipeline updates)               │
│                                                                  │
│  AGENT ORCHESTRATION                                             │
│  ├── LangGraph — state machine for candidate pipeline           │
│  ├── LangChain — LLM abstraction layer (swap models easily)    │
│  ├── LangSmith — observability, tracing, debugging              │
│  └── Custom agent base class with standard interfaces           │
│                                                                  │
│  LLM PROVIDERS                                                   │
│  ├── Azure OpenAI (primary — GPT-4o, GPT-4o-mini)              │
│  ├── AWS Bedrock (secondary — Claude Sonnet, Haiku)             │
│  ├── Self-hosted Llama 3.1 (fallback / air-gapped)             │
│  └── LLM Gateway — routing, fallback, cost tracking            │
│                                                                  │
│  MESSAGE BUS                                                     │
│  ├── Apache Kafka (event sourcing + agent communication)        │
│  ├── Schema Registry (Avro/Protobuf — typed events)            │
│  └── Dead letter queue for failed events                        │
│                                                                  │
│  DATA STORES                                                     │
│  ├── PostgreSQL — candidate records, approvals, stage history   │
│  ├── Redis — session cache, agent state, rate limiting          │
│  ├── Azure Blob / S3 — document storage (encrypted)            │
│  └── HashiCorp Vault — PII encryption, secrets management      │
│                                                                  │
│  AUTHENTICATION & AUTHORIZATION                                  │
│  ├── Azure AD / Okta — SSO (SAML 2.0 / OIDC)                  │
│  ├── MFA enforcement                                            │
│  ├── RBAC — 7 roles with granular permissions                   │
│  └── JWT tokens (15-min expiry) + refresh tokens                │
│                                                                  │
│  INFRASTRUCTURE                                                  │
│  ├── Kubernetes (AKS or EKS)                                    │
│  ├── Helm charts for agent deployment                           │
│  ├── Terraform — infrastructure as code                         │
│  ├── GitHub Actions — CI/CD pipeline                            │
│  └── Azure Monitor / Grafana — observability                    │
│                                                                  │
│  INTEGRATIONS (Phase 2+)                                         │
│  ├── Google Calendar / Outlook — interview scheduling           │
│  ├── DocuSign — offer letter signing                            │
│  ├── Workday / BambooHR — HRIS sync                            │
│  ├── Active Directory — access provisioning                     │
│  ├── Slack / Teams — notifications                              │
│  └── SMTP / SendGrid — email communications                    │
│                                                                  │
└─────────────────────────────────────────────────────────────────┘
```

---

## 13. Build vs Buy Analysis

| Factor | Build (This System) | Buy (Commercial ATS) |
|--------|-------------------|---------------------|
| **Initial Cost** | Higher ($170K-300K) | Lower ($80K-250K) |
| **Ongoing Cost** | Very low ($12K-22K/yr) | High ($80K-500K/yr) |
| **5-Year TCO** | $220K-389K | $400K-2.5M |
| **AI Capability** | Best-in-class, upgradeable | Vendor-limited, often basic |
| **Customization** | Unlimited | Configuration only |
| **Data Ownership** | 100% yours | Vendor holds data |
| **Security Control** | Full (PII vault, model choice) | Trust the vendor |
| **Integration Flexibility** | Build any integration | Vendor marketplace only |
| **Model Swapping** | Swap anytime (GPT→Claude→Llama) | Locked to vendor AI |
| **Competitive Advantage** | Yes — proprietary workflow | No — same tool as competitors |
| **Time to Market** | 3-6 months | 1-3 months |
| **Maintenance Burden** | Your team maintains | Vendor maintains |
| **Vendor Lock-in** | None | High |
| **Scaling Cost** | Near-linear with compute | Per-seat licensing (expensive) |

**Recommendation:** Build. The Year 1 investment is comparable, but Years 2-5 savings are massive, and the AI capabilities far exceed commercial offerings.

---

## 14. Implementation Roadmap

```
PHASE 1: FOUNDATION (Month 1-2)
═══════════════════════════════════════════════════════════════
  ┌─────────────────────────────────────────────────────────┐
  │  • Set up Kubernetes cluster + Kafka + PostgreSQL       │
  │  • Implement PII vault and security layers              │
  │  • Build agent base class and event schema              │
  │  • Build Orchestrator agent (pipeline engine)           │
  │  • Migrate existing ATS to server-side Screening Agent  │
  │  • Set up CI/CD pipeline                                │
  │  • Authentication (SSO + RBAC)                          │
  └─────────────────────────────────────────────────────────┘
  Deliverable: Screening works server-side with security

PHASE 2: CORE PIPELINE (Month 2-3)
═══════════════════════════════════════════════════════════════
  ┌─────────────────────────────────────────────────────────┐
  │  • Build Shortlist Agent                                │
  │  • Build Interview Scheduler Agent (calendar APIs)      │
  │  • Build Feedback Agent                                 │
  │  • Build Rejection Agent                                │
  │  • Human approval gate UI                               │
  │  • Real-time pipeline dashboard (WebSocket)             │
  │  • Notification service (email + Slack)                 │
  └─────────────────────────────────────────────────────────┘
  Deliverable: Resume → Interview → Feedback → Decision works

PHASE 3: OFFER & ONBOARDING (Month 3-4)
═══════════════════════════════════════════════════════════════
  ┌─────────────────────────────────────────────────────────┐
  │  • Build Finance Agent (comp bands, budget)             │
  │  • Build HR Agent (compliance, policy)                  │
  │  • Build Offer Agent (letter generation, approvals)     │
  │  • Build Onboarding Agent (checklists, Day 1 plan)      │
  │  • Build Access & Asset Agent (provisioning)            │
  │  • DocuSign integration for offer signing               │
  │  • Multi-level approval workflow UI                     │
  └─────────────────────────────────────────────────────────┘
  Deliverable: Full pipeline operational end-to-end

PHASE 4: POLISH & LAUNCH (Month 4-5)
═══════════════════════════════════════════════════════════════
  ┌─────────────────────────────────────────────────────────┐
  │  • Security audit and penetration testing               │
  │  • Performance testing (10K candidates)                 │
  │  • Analytics dashboards (funnel, SLA, diversity)        │
  │  • Admin configuration UI (SLA rules, role presets)     │
  │  • Documentation and training materials                 │
  │  • UAT with HR, Finance, and Recruiting teams           │
  │  • Bug fixes and edge case handling                     │
  └─────────────────────────────────────────────────────────┘
  Deliverable: Production-ready system

PHASE 5: INTEGRATIONS & SCALE (Month 5-6+)
═══════════════════════════════════════════════════════════════
  ┌─────────────────────────────────────────────────────────┐
  │  • HRIS integration (Workday / BambooHR)                │
  │  • Active Directory integration (auto-provisioning)     │
  │  • Advanced analytics (predictive hiring, bottlenecks)  │
  │  • Fine-tuned models on company historical data         │
  │  • Multi-language resume support                        │
  │  • Mobile app for approvals on-the-go                   │
  │  • Candidate self-service portal                        │
  └─────────────────────────────────────────────────────────┘
  Deliverable: Enterprise-grade platform
```

---

## 15. Risk Matrix

| Risk | Probability | Impact | Mitigation |
|------|------------|--------|-----------|
| LLM hallucination leads to wrong hiring decision | Medium | High | Human gates at every critical step; output validation |
| PII data breach | Low | Critical | PII vault, encryption, zero-trust, no PII to LLM |
| Agent cascading failure (one crash kills pipeline) | Medium | Medium | Circuit breakers, dead letter queues, auto-restart |
| LLM provider outage | Medium | Medium | Multi-provider fallback (Azure → AWS → self-hosted) |
| Bias in AI screening | Medium | High | Regular bias audits, diversity reporting, explainable AI |
| Cost overrun on LLM APIs | Low | Low | Budget caps, cost tracking per agent, model tier optimization |
| Resistance from HR/recruiters | Medium | Medium | Gradual rollout, human-in-the-loop design, training |
| Regulatory changes (AI hiring laws) | Medium | High | Modular design — swap agent logic without full rebuild |
| Integration complexity with legacy systems | High | Medium | API-first design, adapter pattern for integrations |
| Development timeline slippage | Medium | Medium | Phase-based delivery with working software at each phase |

---

## Summary

This system transforms hiring from a manual, error-prone process into an **AI-orchestrated pipeline** where:

- **11 specialized agents** each own one stage of the lifecycle
- **Foundation models** provide intelligence where needed (and are absent where not needed)
- **Security is architectural** — PII never reaches an LLM, zero-trust between agents
- **Humans stay in control** at every critical decision point
- **Total cost** is ~$0.15-2.50 per candidate depending on volume
- **5-year TCO** is 50-80% lower than commercial ATS solutions
- **The existing ATS module** is the foundation — Agent #1 is already built

The system is designed to be **incrementally deployable** — each phase delivers working software, and the full pipeline is operational within 4-5 months.
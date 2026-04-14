import { Injectable } from '@angular/core';
import { ScreeningCriteria } from '../models/ats.model';

export interface AiScreeningResult {
  skillsFound: string[];
  skillsMissing: string[];
  preferredFound: string[];
  experienceYears: number | null;
  score: number;
  summary: string;
  textQuality: 'good' | 'poor' | 'unknown';
}

export interface ZeroShotResult {
  label: string;
  confidence: number;
}

export interface AiSummaryResult {
  summary: string;
  topSentences: string[];
}

@Injectable({ providedIn: 'root' })
export class AiScreeningService {
  private embeddingPipeline: any = null;
  private zscPipeline: any = null;
  private loading = false;
  private loadPromise: Promise<void> | null = null;
  private zscLoadPromise: Promise<void> | null = null;

  modelStatus: 'idle' | 'loading' | 'ready' | 'error' = 'idle';
  modelProgress = 0;
  zscModelStatus: 'idle' | 'loading' | 'ready' | 'error' = 'idle';
  zscModelProgress = 0;

  async loadModel(): Promise<void> {
    if (this.embeddingPipeline) return;
    if (this.loadPromise) return this.loadPromise;

    this.loadPromise = this._loadModel();
    return this.loadPromise;
  }

  private async _loadModel(): Promise<void> {
    if (this.loading) return;
    this.loading = true;
    this.modelStatus = 'loading';
    this.modelProgress = 0;

    try {
      const { pipeline, env } = await import('@huggingface/transformers' as any);
      env.allowLocalModels = false;

      this.embeddingPipeline = await pipeline(
        'feature-extraction',
        'Xenova/all-MiniLM-L6-v2',
        {
          progress_callback: (p: any) => {
            if (p.status === 'progress' && p.total) {
              this.modelProgress = Math.round((p.loaded / p.total) * 100);
            }
          }
        }
      );
      this.modelStatus = 'ready';
      this.modelProgress = 100;
    } catch (e) {
      console.error('Failed to load AI model:', e);
      this.modelStatus = 'error';
      this.loading = false;
      this.loadPromise = null;
      throw e;
    }
  }

  /** Load zero-shot classification model (Xenova/mobilebert-uncased-mnli) */
  async loadZscModel(): Promise<void> {
    if (this.zscPipeline) return;
    if (this.zscLoadPromise) return this.zscLoadPromise;

    this.zscLoadPromise = this._loadZscModel();
    return this.zscLoadPromise;
  }

  private async _loadZscModel(): Promise<void> {
    this.zscModelStatus = 'loading';
    this.zscModelProgress = 0;

    try {
      const { pipeline, env } = await import('@huggingface/transformers' as any);
      env.allowLocalModels = false;

      this.zscPipeline = await pipeline(
        'zero-shot-classification',
        'Xenova/mobilebert-uncased-mnli',
        {
          progress_callback: (p: any) => {
            if (p.status === 'progress' && p.total) {
              this.zscModelProgress = Math.round((p.loaded / p.total) * 100);
            }
          }
        }
      );
      this.zscModelStatus = 'ready';
      this.zscModelProgress = 100;
    } catch (e) {
      console.error('Failed to load zero-shot model:', e);
      this.zscModelStatus = 'error';
      this.zscLoadPromise = null;
      throw e;
    }
  }

  async screenResume(text: string, criteria: ScreeningCriteria): Promise<AiScreeningResult> {
    if (!this.embeddingPipeline) throw new Error('Model not loaded');

    const textQuality = this.assessTextQuality(text);

    // Split resume into meaningful chunks for better matching
    const resumeChunks = this.chunkText(text, 200);

    // Get embeddings for all resume chunks at once
    const chunkEmbeddings = await Promise.all(
      resumeChunks.map(chunk => this.getEmbedding(chunk))
    );

    // Check required skills
    const skillsFound: string[] = [];
    const skillsMissing: string[] = [];
    for (const skill of criteria.requiredSkills) {
      const found = await this.semanticMatch(skill, chunkEmbeddings, resumeChunks, 0.35);
      if (found) {
        skillsFound.push(skill);
      } else {
        skillsMissing.push(skill);
      }
    }

    // Check preferred skills
    const preferredFound: string[] = [];
    for (const skill of criteria.preferredSkills) {
      const found = await this.semanticMatch(skill, chunkEmbeddings, resumeChunks, 0.35);
      if (found) {
        preferredFound.push(skill);
      }
    }

    // Extract experience
    const experienceYears = this.extractExperience(text);

    // Calculate score (same weighting as keyword-based)
    const requiredWeight = 60;
    const preferredWeight = 20;
    const experienceWeight = 20;

    const requiredScore = criteria.requiredSkills.length > 0
      ? (skillsFound.length / criteria.requiredSkills.length) * requiredWeight
      : requiredWeight;

    const preferredScore = criteria.preferredSkills.length > 0
      ? (preferredFound.length / criteria.preferredSkills.length) * preferredWeight
      : 0;

    let expScore = 0;
    if (experienceYears !== null) {
      if (experienceYears >= criteria.minExperienceYears) {
        expScore = experienceWeight;
      } else if (experienceYears >= criteria.minExperienceYears - 1) {
        expScore = experienceWeight * 0.5;
      }
    }

    const score = Math.round(requiredScore + preferredScore + expScore);

    // Generate summary
    const summary = this.generateSummary(skillsFound, skillsMissing, preferredFound, experienceYears, score);

    return { skillsFound, skillsMissing, preferredFound, experienceYears, score, summary, textQuality };
  }

  private async getEmbedding(text: string): Promise<number[]> {
    const output = await this.embeddingPipeline(text, { pooling: 'mean', normalize: true });
    return Array.from(output.data as Float32Array).slice(0, 384);
  }

  private async semanticMatch(
    skill: string,
    chunkEmbeddings: number[][],
    _chunks: string[],
    threshold: number
  ): Promise<boolean> {
    // Create skill phrases for better matching
    const skillPhrases = [
      skill,
      `Experience with ${skill}`,
      `${skill} development`,
      `Worked on ${skill}`,
    ];

    for (const phrase of skillPhrases) {
      const skillEmb = await this.getEmbedding(phrase);
      for (const chunkEmb of chunkEmbeddings) {
        const similarity = this.cosineSimilarity(skillEmb, chunkEmb);
        if (similarity >= threshold) return true;
      }
    }
    return false;
  }

  private cosineSimilarity(a: number[], b: number[]): number {
    const len = Math.min(a.length, b.length);
    let dot = 0, normA = 0, normB = 0;
    for (let i = 0; i < len; i++) {
      dot += a[i] * b[i];
      normA += a[i] * a[i];
      normB += b[i] * b[i];
    }
    const denom = Math.sqrt(normA) * Math.sqrt(normB);
    return denom === 0 ? 0 : dot / denom;
  }

  private chunkText(text: string, maxWords: number): string[] {
    const cleaned = text
      .replace(/[\u200B\u200C\u200D\uFEFF]/g, '')
      .replace(/\u00A0/g, ' ')
      .replace(/[•◦▪▸►·●○]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    // Split by sentences or newlines
    const sentences = cleaned.split(/[.\n]+/).filter(s => s.trim().length > 10);
    const chunks: string[] = [];
    let current = '';

    for (const sentence of sentences) {
      const words = (current + ' ' + sentence).trim().split(/\s+/);
      if (words.length > maxWords && current) {
        chunks.push(current.trim());
        current = sentence;
      } else {
        current = (current + ' ' + sentence).trim();
      }
    }
    if (current.trim()) chunks.push(current.trim());

    // If no good chunks, fall back to word-based splitting
    if (chunks.length === 0) {
      const words = cleaned.split(/\s+/);
      for (let i = 0; i < words.length; i += maxWords) {
        chunks.push(words.slice(i, i + maxWords).join(' '));
      }
    }

    return chunks.length > 0 ? chunks : [cleaned.substring(0, 1000)];
  }

  private extractExperience(text: string): number | null {
    const patterns = [
      /(\d+)\+?\s*(?:years?|yrs?)\s*(?:of)?\s*(?:experience|exp)/gi,
      /experience\s*(?:of)?\s*(\d+)\+?\s*(?:years?|yrs?)/gi,
      /(\d+)\+?\s*(?:years?|yrs?)\s*(?:in\s+(?:software|IT|development|programming))/gi,
    ];
    let maxYears = 0;
    let found = false;
    for (const pattern of patterns) {
      let match;
      while ((match = pattern.exec(text)) !== null) {
        const years = parseInt(match[1], 10);
        if (years > 0 && years < 50) {
          maxYears = Math.max(maxYears, years);
          found = true;
        }
      }
    }

    // Try date-range based experience extraction
    if (!found) {
      const dateRanges = text.matchAll(
        /(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s*(\d{4})\s*[-–—to]+\s*(?:(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s*(\d{4})|present|current|now|till\s*date)/gi
      );
      let earliest = 9999, latest = 0;
      for (const m of dateRanges) {
        const startYear = parseInt(m[1], 10);
        const endYear = m[2] ? parseInt(m[2], 10) : new Date().getFullYear();
        if (startYear > 1980 && startYear < 2030) earliest = Math.min(earliest, startYear);
        if (endYear > 1980 && endYear <= 2030) latest = Math.max(latest, endYear);
      }
      if (earliest < 9999 && latest > 0 && latest >= earliest) {
        return latest - earliest;
      }
    }

    return found ? maxYears : null;
  }

  private assessTextQuality(text: string): 'good' | 'poor' | 'unknown' {
    if (text.length < 50) return 'poor';
    const words = text.split(/\s+/).filter(w => w.length > 1);
    if (words.length < 10) return 'poor';
    const readable = words.filter(w => /^[a-zA-Z0-9.,'@/\-+#()]+$/.test(w));
    const ratio = readable.length / words.length;
    if (ratio >= 0.7) return 'good';
    if (ratio >= 0.4) return 'unknown';
    return 'poor';
  }

  private generateSummary(
    skillsFound: string[], skillsMissing: string[], preferredFound: string[],
    experienceYears: number | null, score: number
  ): string {
    const parts: string[] = [];

    if (experienceYears !== null) {
      parts.push(`${experienceYears} years of experience.`);
    }

    if (skillsFound.length > 0) {
      parts.push(`Has ${skillsFound.join(', ')}.`);
    }

    if (skillsMissing.length > 0) {
      parts.push(`Missing ${skillsMissing.join(', ')}.`);
    }

    if (preferredFound.length > 0) {
      parts.push(`Also knows ${preferredFound.join(', ')}.`);
    }

    const verdict = score >= 70 ? 'Strong candidate.' : score >= 50 ? 'Average candidate.' : 'Weak match.';
    parts.push(verdict);

    return parts.join(' ');
  }

  // ─── ZERO-SHOT CLASSIFICATION ───

  /**
   * Classify candidate seniority level using zero-shot classification.
   * Uses the resume text to predict: Junior, Mid-Level, Senior, Lead/Architect.
   */
  async classifySeniority(resumeText: string): Promise<ZeroShotResult> {
    if (!this.zscPipeline) throw new Error('Zero-shot model not loaded');

    // Take a meaningful snippet (first ~1000 chars covers summary/headline + experience)
    const snippet = resumeText.substring(0, 1500).trim();

    const labels = [
      'junior developer with 0 to 2 years experience',
      'mid-level developer with 3 to 5 years experience',
      'senior developer with 6 or more years experience',
      'lead engineer or software architect with deep expertise'
    ];

    const labelMapping: Record<string, 'Junior' | 'Mid-Level' | 'Senior' | 'Lead/Architect'> = {
      [labels[0]]: 'Junior',
      [labels[1]]: 'Mid-Level',
      [labels[2]]: 'Senior',
      [labels[3]]: 'Lead/Architect',
    };

    const result = await this.zscPipeline(snippet, labels);

    const topLabel = result.labels[0];
    const topScore = result.scores[0];

    return {
      label: labelMapping[topLabel] ?? 'Mid-Level',
      confidence: Math.round(topScore * 100),
    };
  }

  /**
   * Classify resume against custom labels (generic zero-shot).
   * E.g. classifyText(text, ['frontend', 'backend', 'fullstack', 'devops'])
   */
  async classifyText(text: string, labels: string[]): Promise<ZeroShotResult[]> {
    if (!this.zscPipeline) throw new Error('Zero-shot model not loaded');

    const snippet = text.substring(0, 1500).trim();
    const result = await this.zscPipeline(snippet, labels);

    return result.labels.map((label: string, i: number) => ({
      label,
      confidence: Math.round(result.scores[i] * 100),
    }));
  }

  // ─── EXTRACTIVE SUMMARIZATION (Embedding-based) ───

  /**
   * Generate an extractive summary by selecting the most relevant sentences
   * from the resume based on semantic similarity to key topics.
   * Uses the already-loaded embedding model — no extra download.
   */
  async generateExtractSummary(
    resumeText: string,
    criteria: ScreeningCriteria,
    maxSentences: number = 5
  ): Promise<AiSummaryResult> {
    if (!this.embeddingPipeline) throw new Error('Model not loaded');

    // Build a query that represents what we're looking for
    const queryParts = [
      'professional experience and skills summary',
      ...criteria.requiredSkills.map(s => `experience with ${s}`),
      `${criteria.minExperienceYears} years of software development`,
    ];
    const query = queryParts.join('. ');

    // Split resume into sentences
    const sentences = this.extractSentences(resumeText);
    if (sentences.length === 0) {
      return { summary: 'No meaningful content could be extracted.', topSentences: [] };
    }

    // Get query embedding
    const queryEmb = await this.getEmbedding(query);

    // Score each sentence by relevance to the query
    const scored: { sentence: string; score: number }[] = [];
    for (const sentence of sentences) {
      const emb = await this.getEmbedding(sentence);
      const sim = this.cosineSimilarity(queryEmb, emb);
      scored.push({ sentence, score: sim });
    }

    // Sort by relevance and pick top N
    scored.sort((a, b) => b.score - a.score);
    const topSentences = scored.slice(0, maxSentences).map(s => s.sentence);

    // Re-order by original position for readability
    const ordered = topSentences.sort((a, b) => {
      return resumeText.indexOf(a) - resumeText.indexOf(b);
    });

    const summary = ordered.join(' ');

    return { summary, topSentences: ordered };
  }

  /**
   * Extract meaningful sentences from resume text.
   */
  private extractSentences(text: string): string[] {
    const cleaned = text
      .replace(/[\u200B\u200C\u200D\uFEFF]/g, '')
      .replace(/\u00A0/g, ' ')
      .replace(/[•◦▪▸►·●○]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    // Split on sentence-ending punctuation or newlines
    return cleaned
      .split(/(?<=[.!?])\s+|\n+/)
      .map(s => s.trim())
      .filter(s => {
        // Keep sentences that are meaningful (more than a few words, not just headers)
        const words = s.split(/\s+/);
        return words.length >= 5 && words.length <= 60 && /[a-zA-Z]/.test(s);
      });
  }
}

import { Injectable } from '@angular/core';
import { AtsService } from './ats.service';
import { AiScreeningService } from './ai-screening.service';
import { ScreeningCriteria } from '../models/ats.model';

export interface JdParseResult {
  jobTitle: string;
  requiredSkills: string[];
  preferredSkills: string[];
  minExperienceYears: number;
  rawText: string;
}

/** Well-known tech skills / tools for keyword extraction */
const KNOWN_SKILLS = [
  // Languages
  'Java', 'Python', 'JavaScript', 'TypeScript', 'C#', 'C++', 'Go', 'Rust', 'Ruby', 'PHP',
  'Scala', 'Kotlin', 'Swift', 'Dart', 'R', 'Perl', 'Bash', 'Shell',
  // Frontend
  'React', 'Angular', 'Vue', 'Next.js', 'Nuxt', 'Svelte', 'HTML', 'CSS', 'SCSS', 'SASS',
  'Tailwind CSS', 'Bootstrap', 'Material UI', 'Redux', 'NgRx', 'RxJS', 'Webpack', 'Vite',
  'jQuery', 'Figma', 'Storybook',
  // Backend
  'Node.js', 'Express', 'Spring Boot', 'Spring', 'Django', 'Flask', 'FastAPI',
  'ASP.NET', '.NET', 'Rails', 'Laravel', 'NestJS', 'Gin', 'Fiber',
  'REST API', 'RESTful', 'GraphQL', 'gRPC', 'WebSocket',
  // Databases
  'SQL', 'MySQL', 'PostgreSQL', 'MongoDB', 'Redis', 'Cassandra', 'DynamoDB',
  'Oracle', 'SQL Server', 'Elasticsearch', 'Neo4j', 'Snowflake', 'BigQuery', 'Redshift',
  'Firebase', 'Supabase', 'CouchDB', 'InfluxDB',
  // Cloud & DevOps
  'AWS', 'Azure', 'GCP', 'Docker', 'Kubernetes', 'Terraform', 'Ansible',
  'Jenkins', 'GitHub Actions', 'GitLab CI', 'CircleCI', 'CI/CD',
  'Helm', 'ArgoCD', 'Prometheus', 'Grafana', 'ELK', 'Datadog', 'New Relic',
  'CloudFormation', 'Serverless', 'Lambda', 'API Gateway',
  // Data & ML
  'Apache Spark', 'Kafka', 'Airflow', 'Hadoop', 'ETL', 'Data Modeling',
  'TensorFlow', 'PyTorch', 'Scikit-learn', 'Pandas', 'NumPy',
  'Databricks', 'dbt', 'Tableau', 'Power BI', 'Looker',
  // Testing
  'Jest', 'Cypress', 'Selenium', 'Playwright', 'JUnit', 'Mockito', 'TestNG',
  'Postman', 'JMeter', 'BDD', 'TDD', 'Test Automation',
  // Architecture & Patterns
  'Microservices', 'Event-Driven', 'CQRS', 'Domain-Driven Design', 'Design Patterns',
  'System Design', 'API Design', 'Cloud Architecture',
  // Tools & Practices
  'Git', 'Linux', 'Agile', 'Scrum', 'Jira', 'Confluence',
  'RabbitMQ', 'ActiveMQ', 'Nginx', 'Apache',
  // Security
  'OAuth', 'JWT', 'OWASP', 'Penetration Testing', 'Security',
  // Mobile
  'React Native', 'Flutter', 'iOS', 'Android', 'Xamarin',
];

@Injectable({ providedIn: 'root' })
export class JdParserService {

  constructor(
    private atsService: AtsService,
    private aiService: AiScreeningService
  ) {}

  /** Extract text from a JD file (pdf, docx, txt, doc, rtf) */
  async extractText(file: File): Promise<string> {
    const ext = file.name.split('.').pop()?.toLowerCase();
    if (['pdf', 'docx', 'txt'].includes(ext ?? '')) {
      return this.atsService.extractTextFromFile(file);
    }
    if (ext === 'doc' || ext === 'rtf') {
      return file.text();
    }
    throw new Error(`Unsupported JD file type: .${ext}`);
  }

  /** Parse a JD file into structured criteria using keyword + optional AI analysis */
  async parseJd(file: File, useAi: boolean): Promise<JdParseResult> {
    const rawText = await this.extractText(file);
    const normalized = rawText.toLowerCase();

    // 1. Extract job title
    const jobTitle = this.extractJobTitle(rawText);

    // 2. Extract experience level
    const minExperienceYears = this.extractExperience(rawText);

    // 3. Extract skills from the JD text
    const allSkills = this.extractSkillsFromText(rawText);

    // 4. Classify skills into required vs preferred
    let requiredSkills: string[];
    let preferredSkills: string[];

    if (useAi && this.aiService.modelStatus === 'ready') {
      const classification = await this.classifySkillsWithAi(rawText, allSkills);
      requiredSkills = classification.required;
      preferredSkills = classification.preferred;
    } else {
      const classification = this.classifySkillsByContext(rawText, allSkills);
      requiredSkills = classification.required;
      preferredSkills = classification.preferred;
    }

    return { jobTitle, requiredSkills, preferredSkills, minExperienceYears, rawText };
  }

  /** Convert parsed JD into screening criteria */
  toCriteria(parsed: JdParseResult): ScreeningCriteria {
    return {
      requiredSkills: [...parsed.requiredSkills],
      preferredSkills: [...parsed.preferredSkills],
      minExperienceYears: parsed.minExperienceYears,
      passThreshold: 60,
    };
  }

  private extractJobTitle(text: string): string {
    const lines = text.split('\n').map(l => l.trim()).filter(l => l.length > 0);

    // Common patterns for job titles
    const titlePatterns = [
      /(?:job\s*title|position|role)\s*[:–—-]\s*(.+)/i,
      /(?:hiring|looking\s+for|seeking)\s+(?:a\s+)?(.+?)(?:\s+to\s+|\s+who\s+|\s*[.!])/i,
    ];

    for (const pattern of titlePatterns) {
      const match = text.match(pattern);
      if (match?.[1]) {
        const title = match[1].trim().replace(/[.!,;]+$/, '');
        if (title.length > 3 && title.length < 80) return title;
      }
    }

    // Fallback: first non-empty short line is often the title
    for (const line of lines.slice(0, 5)) {
      if (line.length > 5 && line.length < 80 && !line.includes(':') && !/^(about|company|overview|description)/i.test(line)) {
        return line;
      }
    }

    return 'Custom JD';
  }

  private extractExperience(text: string): number {
    const patterns = [
      /(\d+)\+?\s*(?:years?|yrs?)\s*(?:of)?\s*(?:experience|exp)/gi,
      /(?:minimum|at\s*least|min)\s*(\d+)\+?\s*(?:years?|yrs?)/gi,
      /(\d+)\s*[-–—]\s*(\d+)\s*(?:years?|yrs?)\s*(?:of)?\s*(?:experience|exp)/gi,
      /experience\s*(?:of)?\s*(\d+)\+?\s*(?:years?|yrs?)/gi,
    ];

    let maxYears = 0;
    for (const pattern of patterns) {
      let match;
      while ((match = pattern.exec(text)) !== null) {
        const years = parseInt(match[1], 10);
        if (years > 0 && years < 30) {
          maxYears = Math.max(maxYears, years);
        }
      }
    }

    return maxYears || 2; // Default to 2 years if not found
  }

  /** Extract skills by matching against known skill list + keyword patterns */
  private extractSkillsFromText(text: string): string[] {
    const normalized = text.toLowerCase();
    const found = new Set<string>();

    for (const skill of KNOWN_SKILLS) {
      const skillLower = skill.toLowerCase();
      // Match whole word or with common separators
      const escaped = skillLower.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(`(?:^|[\\s,;()/|•·\\-])${escaped}(?:[\\s,;()/|•·\\-.]|$)`, 'i');
      if (regex.test(text)) {
        found.add(skill);
      }
    }

    return [...found];
  }

  /** Use contextual keywords to classify skills into required vs preferred */
  private classifySkillsByContext(text: string, skills: string[]): { required: string[]; preferred: string[] } {
    const required: string[] = [];
    const preferred: string[] = [];

    // Split text into sections
    const sections = this.splitIntoSections(text);

    for (const skill of skills) {
      const context = this.getSkillContext(text, skill);
      const isRequired = this.isInRequiredContext(context, sections, skill);
      if (isRequired) {
        required.push(skill);
      } else {
        preferred.push(skill);
      }
    }

    // If we couldn't classify well, take the top half as required
    if (required.length === 0 && skills.length > 0) {
      const half = Math.ceil(skills.length / 2);
      required.push(...skills.slice(0, half));
      preferred.push(...skills.slice(half));
    }

    return { required, preferred };
  }

  private splitIntoSections(text: string): { heading: string; content: string }[] {
    const lines = text.split('\n');
    const sections: { heading: string; content: string }[] = [];
    let currentHeading = '';
    let currentContent: string[] = [];

    for (const line of lines) {
      const trimmed = line.trim();
      // Detect section headings
      if (/^(#{1,3}\s+|[A-Z][A-Z\s&/]{3,}:?\s*$)/.test(trimmed) ||
          /^(requirements?|qualifications?|must\s*have|nice\s*to\s*have|preferred|desired|bonus|mandatory|essential|key\s*skills|responsibilities)/i.test(trimmed)) {
        if (currentHeading || currentContent.length > 0) {
          sections.push({ heading: currentHeading, content: currentContent.join('\n') });
        }
        currentHeading = trimmed.toLowerCase();
        currentContent = [];
      } else {
        currentContent.push(trimmed);
      }
    }
    if (currentHeading || currentContent.length > 0) {
      sections.push({ heading: currentHeading, content: currentContent.join('\n') });
    }

    return sections;
  }

  private getSkillContext(text: string, skill: string): string {
    const idx = text.toLowerCase().indexOf(skill.toLowerCase());
    if (idx === -1) return '';
    const start = Math.max(0, idx - 200);
    const end = Math.min(text.length, idx + skill.length + 200);
    return text.substring(start, end).toLowerCase();
  }

  private isInRequiredContext(context: string, sections: { heading: string; content: string }[], skill: string): boolean {
    // Check if skill appears in a "required" section
    const requiredHeadings = /(?:require|must\s*have|mandatory|essential|key\s*skills|qualifications?\s*(?:required)?|minimum|core)/i;
    const preferredHeadings = /(?:prefer|nice\s*to\s*have|desired|bonus|plus|optional|additional|good\s*to\s*have)/i;

    for (const section of sections) {
      const skillLower = skill.toLowerCase();
      if (section.content.toLowerCase().includes(skillLower)) {
        if (requiredHeadings.test(section.heading)) return true;
        if (preferredHeadings.test(section.heading)) return false;
      }
    }

    // Check inline context for required signals
    const requiredSignals = /(?:must|required|essential|mandatory|need|necessary|strong\s+experience)/i;
    const preferredSignals = /(?:prefer|nice\s*to\s*have|bonus|plus|ideally|advantag|desired|familiarity)/i;

    if (requiredSignals.test(context) && !preferredSignals.test(context)) return true;
    if (preferredSignals.test(context)) return false;

    // Default: treat as required if in the first 60% of the document
    const idx = context.length > 0 ? context.indexOf(skill.toLowerCase()) : -1;
    return true; // Default to required if no clear context
  }

  /** Use AI embeddings to intelligently classify skills */
  private async classifySkillsWithAi(
    jdText: string,
    skills: string[]
  ): Promise<{ required: string[]; preferred: string[] }> {
    const required: string[] = [];
    const preferred: string[] = [];

    // Create reference embeddings for "required" and "preferred" concepts
    const requiredPhrases = [
      'This skill is mandatory and required for this role',
      'Must have experience with this technology',
      'Essential and required qualification',
      'Strong hands-on experience required',
    ];
    const preferredPhrases = [
      'Nice to have but not required',
      'Preferred and desired qualification',
      'Bonus if you have experience with this',
      'Good to have familiarity with this technology',
    ];

    // Get reference embeddings
    const reqEmbeddings = await Promise.all(
      requiredPhrases.map(p => this.getEmbedding(p))
    );
    const prefEmbeddings = await Promise.all(
      preferredPhrases.map(p => this.getEmbedding(p))
    );

    const avgReqEmb = this.averageEmbeddings(reqEmbeddings);
    const avgPrefEmb = this.averageEmbeddings(prefEmbeddings);

    // Also use contextual heuristic first
    const contextResult = this.classifySkillsByContext(jdText, skills);

    for (const skill of skills) {
      // Get the context around the skill mention in the JD
      const context = this.getSkillContext(jdText, skill);
      if (!context) {
        // Not found directly, classify based on context heuristic
        if (contextResult.required.includes(skill)) {
          required.push(skill);
        } else {
          preferred.push(skill);
        }
        continue;
      }

      const contextWithSkill = `${skill}: ${context}`;
      const contextEmb = await this.getEmbedding(contextWithSkill);

      const reqSim = this.cosineSimilarity(contextEmb, avgReqEmb);
      const prefSim = this.cosineSimilarity(contextEmb, avgPrefEmb);

      if (reqSim >= prefSim) {
        required.push(skill);
      } else {
        preferred.push(skill);
      }
    }

    // Ensure we have at least some required skills
    if (required.length === 0 && skills.length > 0) {
      const half = Math.ceil(skills.length / 2);
      return {
        required: skills.slice(0, half),
        preferred: skills.slice(half),
      };
    }

    return { required, preferred };
  }

  private async getEmbedding(text: string): Promise<number[]> {
    const pipeline = (this.aiService as any).embeddingPipeline;
    if (!pipeline) throw new Error('AI model not loaded');
    const output = await pipeline(text, { pooling: 'mean', normalize: true });
    return Array.from(output.data as Float32Array).slice(0, 384);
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

  private averageEmbeddings(embeddings: number[][]): number[] {
    if (embeddings.length === 0) return [];
    const len = embeddings[0].length;
    const avg = new Array(len).fill(0);
    for (const emb of embeddings) {
      for (let i = 0; i < len; i++) avg[i] += emb[i];
    }
    for (let i = 0; i < len; i++) avg[i] /= embeddings.length;
    return avg;
  }
}

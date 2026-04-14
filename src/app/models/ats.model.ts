export interface ScreeningCriteria {
  requiredSkills: string[];
  preferredSkills: string[];
  minExperienceYears: number;
  passThreshold: number; // 0-100 percentage
}

export type ScreeningMode = 'keyword' | 'ai';

export type AgentId = 'parser' | 'evaluator' | 'summarizer' | 'decision';
export type AgentStatus = 'idle' | 'working' | 'done' | 'error';

export interface AgentLog {
  timestamp: number;
  message: string;
  type: 'info' | 'success' | 'warn' | 'error';
}

export interface AgentState {
  id: AgentId;
  name: string;
  icon: string;
  status: AgentStatus;
  progress: number; // 0-100
  logs: AgentLog[];
  result?: string; // brief result text
}

export interface ResumeResult {
  fileName: string;
  fileData: Uint8Array;
  candidateName: string;
  extractedText: string;
  cleanedText: string;
  skillsFound: string[];
  skillsMissing: string[];
  preferredFound: string[];
  experienceYears: number | null;
  score: number; // 0-100
  passed: boolean;
  manualOverride: boolean;
  textQuality: 'good' | 'poor' | 'unknown';
  screeningMode: ScreeningMode;
  aiSummary?: string;
  aiConfidence?: number; // 0-100
  seniorityLevel?: 'Junior' | 'Mid-Level' | 'Senior' | 'Lead/Architect';
  seniorityConfidence?: number; // 0-100
  decisionReason?: string;
  agents: AgentState[];
  status: 'pending' | 'processing' | 'done' | 'error';
  error?: string;
  _showText?: boolean;
}

export function createAgentStates(): AgentState[] {
  return [
    { id: 'parser', name: 'Parser Agent', icon: '📄', status: 'idle', progress: 0, logs: [] },
    { id: 'evaluator', name: 'Evaluator Agent', icon: '🔍', status: 'idle', progress: 0, logs: [] },
    { id: 'summarizer', name: 'Summarizer Agent', icon: '📝', status: 'idle', progress: 0, logs: [] },
    { id: 'decision', name: 'Decision Agent', icon: '⚖️', status: 'idle', progress: 0, logs: [] },
  ];
}

export const DEFAULT_CRITERIA: ScreeningCriteria = {
  requiredSkills: ['Java', 'Spring Boot', 'Angular', 'REST API', 'SQL'],
  preferredSkills: ['Microservices', 'AWS', 'Azure', 'Docker', 'Kubernetes', 'CI/CD', 'Git', 'MongoDB', 'Kafka', 'React'],
  minExperienceYears: 3,
  passThreshold: 60
};

export interface RolePreset {
  name: string;
  icon: string;
  criteria: ScreeningCriteria;
}

export const ROLE_PRESETS: RolePreset[] = [
  {
    name: 'Java Fullstack',
    icon: '☕',
    criteria: {
      requiredSkills: ['Java', 'Spring Boot', 'Angular', 'REST API', 'SQL'],
      preferredSkills: ['Microservices', 'AWS', 'Docker', 'Kubernetes', 'CI/CD', 'Git', 'MongoDB', 'Kafka', 'React'],
      minExperienceYears: 3,
      passThreshold: 60
    }
  },
  {
    name: 'Frontend Developer',
    icon: '🎨',
    criteria: {
      requiredSkills: ['JavaScript', 'TypeScript', 'React', 'HTML', 'CSS'],
      preferredSkills: ['Angular', 'Vue', 'Next.js', 'Redux', 'Tailwind CSS', 'Webpack', 'Jest', 'Cypress', 'GraphQL', 'Figma'],
      minExperienceYears: 2,
      passThreshold: 60
    }
  },
  {
    name: 'Backend Developer',
    icon: '⚙️',
    criteria: {
      requiredSkills: ['Java', 'Spring Boot', 'REST API', 'SQL', 'Microservices'],
      preferredSkills: ['Kafka', 'RabbitMQ', 'Redis', 'Docker', 'Kubernetes', 'AWS', 'MongoDB', 'PostgreSQL', 'CI/CD', 'Git'],
      minExperienceYears: 3,
      passThreshold: 60
    }
  },
  {
    name: 'DevOps Engineer',
    icon: '🚀',
    criteria: {
      requiredSkills: ['Docker', 'Kubernetes', 'CI/CD', 'AWS', 'Linux'],
      preferredSkills: ['Terraform', 'Ansible', 'Jenkins', 'GitHub Actions', 'Prometheus', 'Grafana', 'Helm', 'Azure', 'GCP', 'Python'],
      minExperienceYears: 3,
      passThreshold: 60
    }
  },
  {
    name: 'Data Engineer',
    icon: '📊',
    criteria: {
      requiredSkills: ['Python', 'SQL', 'Apache Spark', 'ETL', 'Data Modeling'],
      preferredSkills: ['Kafka', 'Airflow', 'AWS', 'Snowflake', 'Hadoop', 'Databricks', 'dbt', 'Redshift', 'BigQuery', 'Scala'],
      minExperienceYears: 3,
      passThreshold: 60
    }
  },
  {
    name: 'QA / SDET',
    icon: '🧪',
    criteria: {
      requiredSkills: ['Selenium', 'Java', 'Test Automation', 'API Testing', 'SQL'],
      preferredSkills: ['Cypress', 'Playwright', 'JMeter', 'Postman', 'CI/CD', 'Git', 'Jenkins', 'Docker', 'BDD', 'Jest'],
      minExperienceYears: 2,
      passThreshold: 55
    }
  },
  {
    name: 'Cloud Architect',
    icon: '☁️',
    criteria: {
      requiredSkills: ['AWS', 'Cloud Architecture', 'Microservices', 'Terraform', 'Security'],
      preferredSkills: ['Azure', 'GCP', 'Kubernetes', 'Docker', 'Serverless', 'API Gateway', 'CloudFormation', 'Well-Architected', 'Cost Optimization', 'Compliance'],
      minExperienceYears: 5,
      passThreshold: 65
    }
  },
];

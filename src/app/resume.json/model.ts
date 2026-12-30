// The resume as data, for /resume.json and /resume.txt.
//
// Every value traces to src/data/career.ts, and every choice about which
// rack is the current job, the dates and the bullets mirrors
// src/app/resume/page.tsx, so the JSON and the text say exactly what the
// PDF says. The handful of single-sentence literals copied from MILESTONES
// descriptions are tagged with their milestone year, as on that page; if a
// fact changes, change career.ts first, then re-sync here and there.
//
// No 'use client': route handlers import this at export time.

import {
  IDENTITY,
  RACKS,
  SKILLS,
  STORIES,
  EDUCATION,
  CERTIFICATIONS,
  type Category,
  type RackData,
  type SkillData,
} from '@/data/career';

// -----------------------------------------------------------------------------
// Helpers, the same shapes resume/page.tsx uses
// -----------------------------------------------------------------------------

export function bare(url: string): string {
  return url.replace(/^https?:\/\//, '');
}

function rackById(id: string): RackData {
  const rack = RACKS.find((r) => r.id === id);
  if (!rack) throw new Error(`resume: no rack with id "${id}" in career.ts`);
  return rack;
}

// Leading sentences of a career.ts string, verbatim.
function firstSentences(text: string, count: number): string {
  const head = text.split('. ').slice(0, count).join('. ');
  return head.endsWith('.') ? head : `${head}.`;
}

// career.ts joins a few pairs with a middle dot. Plain punctuation here:
// "a to b" for a range, commas for everything else.
export function range(text: string): string {
  return text.replace(/\s*·\s*/g, ' to ');
}

export function commas(text: string): string {
  return text.replace(/\s*·\s*/g, ', ');
}

function skillsFor(categories: Category[]): SkillData[] {
  return SKILLS.filter((s) => categories.includes(s.category));
}

// -----------------------------------------------------------------------------
// Content assembled from career.ts
// -----------------------------------------------------------------------------

// title + yearsLabel + tagline (IDENTITY), the platform stack (MILESTONES
// '2023' / RACKS 'eventlogic'), the agentic-DevOps toolset (MILESTONES '2026').
export const SUMMARY = [
  `${IDENTITY.title} with ${IDENTITY.yearsLabel.toLowerCase()} of experience.`,
  'Sole platform owner of a Swedish multi-tenant event-management SaaS on AWS: ECS Fargate, Aurora PostgreSQL with schema-per-tenant, ElastiCache Redis, Amazon MQ in eu-north-1.',
  'Building AI agents for ops (MCP, LangGraph, local LLM inference); open to remote senior roles.',
].join(' ');

export interface ResumeJob {
  role: string;
  org: string;
  // What the org does, where the data says it; printed in parentheses.
  note?: string;
  location: string;
  // ISO where the printed resume has a month; a bare year otherwise.
  startDate: string;
  endDate?: string;
  // The period as the PDF prints it.
  period: string;
  bullets: string[];
}

export const JOBS: ResumeJob[] = [
  {
    // MILESTONES '2023': "Joined Threadcode Technologies as DevOps / SRE for
    // EventLogic, a Swedish multi-tenant event-management SaaS."
    role: 'DevOps / SRE Engineer',
    org: 'Threadcode Technologies Pvt. Ltd.',
    note: 'EventLogic, Swedish multi-tenant event-management SaaS',
    location: 'Lalitpur, Nepal',
    startDate: '2023-05',
    period: 'May 2023 to present',
    bullets: [
      // Verbatim from MILESTONES '2023'.
      'Owner of the entire AWS platform end to end: ECS Fargate, Aurora PostgreSQL, ElastiCache Redis, Amazon MQ in eu-north-1.',
      STORIES.aws.body,
      STORIES.aurora.body,
      STORIES.python.body,
      STORIES.kubernetes.body,
      STORIES.terraform.body,
      rackById('aws-finops').description,
      // Verbatim from MILESTONES '2023'.
      'Technical Reviewer for Python for DevOps (Packt).',
    ],
  },
  {
    // MILESTONES '2021': "Joined Cloudyfox Technology in September as DevOps
    // Engineer."
    role: 'DevOps Engineer',
    org: 'Cloudyfox Technology Pvt. Ltd.',
    location: 'Kathmandu, Nepal',
    startDate: '2021-09',
    endDate: '2023-04',
    period: 'Sep 2021 to Apr 2023',
    bullets: [
      // Verbatim from MILESTONES '2022'.
      'Ran Kubernetes for containerized workloads at Cloudyfox. Built CI/CD on GitLab CI and Jenkins for both app and infra deploys.',
      // Verbatim from MILESTONES '2021'.
      'First Terraform / Terragrunt at scale across AWS.',
      // Verbatim from MILESTONES '2022'.
      'SysOps, Linux admin, OpenVPN, centralized logging with CloudWatch, ELK, Grafana.',
    ],
  },
  {
    // MILESTONES '2020': companies, verbatim.
    role: 'AI/ML and Backend Engineer (earlier roles)',
    org: 'VolgAI, Genese Cloud Academy and IBZ Networks',
    location: 'Kathmandu, Nepal',
    startDate: '2020',
    endDate: '2021',
    period: '2020 to 2021',
    bullets: [
      // Verbatim from MILESTONES '2020'.
      'Built AI chatbots with RASA (NLP), backend APIs with Django and Flask, RTSP/FFmpeg pipelines for CCTV image processing.',
      // Verbatim from MILESTONES '2020'.
      'Async work via Celery and RabbitMQ. AWS AI/ML Internship at Genese.',
    ],
  },
];

// Display grouping only; the skills and their categories live in career.ts.
export const SKILL_GROUPS: Array<{ label: string; categories: Category[] }> = [
  { label: 'Cloud & Infrastructure', categories: ['cloud', 'infrastructure'] },
  { label: 'CI/CD', categories: ['cicd'] },
  { label: 'Observability', categories: ['monitoring'] },
  { label: 'Databases', categories: ['database'] },
  { label: 'Languages & Frameworks', categories: ['development'] },
  { label: 'Security', categories: ['security'] },
  { label: 'AI / ML', categories: ['ai-ml'] },
  { label: 'OS & Tooling', categories: ['os', 'misc'] },
];

export interface ResumeSkillGroup {
  name: string;
  keywords: string[];
}

export function skillGroups(): ResumeSkillGroup[] {
  return SKILL_GROUPS.map((group) => ({
    name: group.label,
    keywords: skillsFor(group.categories).map((s) => s.name),
  })).filter((g) => g.keywords.length > 0);
}

export interface ResumeProject {
  name: string;
  // The rack's sublabel, middle dots turned to commas.
  note: string;
  description: string;
  url?: string;
  keywords: string[];
}

// Project entries; `sentences` trims trailing site-voice from descriptions.
const PROJECTS: Array<{ rack: RackData; sentences: number }> = [
  { rack: rackById('hashnode-mcp'), sentences: 2 },
  { rack: rackById('vqgan-clip'), sentences: 1 },
];

export function projects(): ResumeProject[] {
  return PROJECTS.map(({ rack, sentences }) => ({
    name: rack.github ? (bare(rack.github).split('/').pop() ?? rack.label) : rack.label,
    note: commas(rack.sublabel),
    description: firstSentences(rack.description, sentences),
    url: rack.github,
    keywords: rack.tech,
  }));
}

// 'Kathmandu, Nepal' from IDENTITY.location ('Kathmandu, Nepal · open to remote').
export const CITY_COUNTRY = IDENTITY.location.split(' · ')[0];
export const CITY = CITY_COUNTRY.split(',')[0].trim();

export const CONTACT_LINES = [
  `${CITY_COUNTRY} (remote)`,
  IDENTITY.email,
  IDENTITY.links.site,
  IDENTITY.links.github,
  IDENTITY.links.linkedin,
];

// -----------------------------------------------------------------------------
// JSON Resume (https://jsonresume.org/schema)
// -----------------------------------------------------------------------------

function username(url: string): string {
  return bare(url).split('/').filter(Boolean).pop() ?? '';
}

// A JSON Resume date is YYYY, YYYY-MM or YYYY-MM-DD. career.ts has bare
// years and a few "YYYY · YYYY" spans; the first year is the date and the
// span, when there is one, goes into the name so nothing is lost.
function firstYear(label: string): string {
  return label.split('·')[0].trim();
}

export function resumeJson() {
  return {
    $schema: 'https://raw.githubusercontent.com/jsonresume/resume-schema/v1.0.0/schema.json',
    basics: {
      name: IDENTITY.name,
      label: IDENTITY.title,
      email: IDENTITY.email,
      url: IDENTITY.links.site,
      summary: SUMMARY,
      location: {
        city: CITY,
        countryCode: 'NP',
      },
      profiles: [
        { network: 'GitHub', username: username(IDENTITY.links.github), url: IDENTITY.links.github },
        { network: 'LinkedIn', username: username(IDENTITY.links.linkedin), url: IDENTITY.links.linkedin },
      ],
    },
    work: JOBS.map((job) => ({
      name: job.org,
      position: job.role,
      location: job.location,
      ...(job.note ? { description: job.note } : {}),
      startDate: job.startDate,
      ...(job.endDate ? { endDate: job.endDate } : {}),
      summary: job.period,
      highlights: job.bullets,
    })),
    education: EDUCATION.map((edu) => {
      // 'Bachelor in Computer Engineering' -> studyType 'Bachelor', area
      // 'Computer Engineering'. The period is 'YYYY · YYYY'.
      const [studyType, area] = edu.degree.split(' in ');
      const [startDate, endDate] = edu.period.split('·').map((s) => s.trim());
      return {
        institution: `${edu.institution}, ${edu.location}`,
        area: area ?? edu.degree,
        studyType: studyType ?? edu.degree,
        startDate,
        ...(endDate ? { endDate } : {}),
      };
    }),
    certificates: CERTIFICATIONS.map((cert) => ({
      name: cert.year.includes('·') ? `${cert.title} (${range(cert.year)})` : cert.title,
      date: firstYear(cert.year),
      issuer: cert.issuer,
    })),
    skills: skillGroups(),
    projects: projects().map((p) => ({
      name: p.name,
      description: `${p.note}. ${p.description}`,
      ...(p.url ? { url: p.url } : {}),
      keywords: p.keywords,
    })),
    meta: {
      canonical: `${IDENTITY.links.site}/resume.json`,
      version: 'v1.0.0',
    },
  };
}

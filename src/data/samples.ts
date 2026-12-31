import type { ResumeData } from '../types';

export interface SamplePreset {
  id: string;
  label: string;
  roleTag: string;
  jobDescription: string;
  resume: ResumeData;
}

export const SAMPLE_PRESETS: SamplePreset[] = [
  {
    id: 'swe-fullstack',
    label: 'Senior Full-Stack Engineer',
    roleTag: 'Engineering',
    jobDescription: `Senior Full-Stack Software Engineer — Cloud Platform

About the Role:
We are looking for a Senior Full-Stack Engineer to architect and scale our real-time developer analytics platform. You will collaborate closely with Product Management and Design to ship low-latency, resilient web applications.

Required Qualifications:
- 5+ years of production experience with TypeScript, React, and Node.js.
- Deep expertise designing REST APIs and GraphQL services backed by PostgreSQL and Redis.
- Strong background in AWS (ECS, Lambda, S3) and containerization with Docker and Kubernetes.
- Experience implementing CI/CD pipelines (GitHub Actions), automated testing (Playwright, Jest), and observability (OpenTelemetry, Datadog).
- Proven track record optimizing web performance, Core Web Vitals, and database query latency.
- Excellent cross-functional communication, technical mentorship, and system design skills.

Preferred Qualifications:
- Experience with Next.js, Tailwind CSS, and WebSockets / real-time streaming.
- Familiarity with Terraform (Infrastructure as Code) and micro-frontends.
- Background in SOC 2 security best practices and RBAC authorization.`,
    resume: {
      name: 'Jordan Rivera',
      headline: 'Full-Stack Software Engineer',
      email: 'jordan.rivera@email.com',
      phone: '(415) 555-0192',
      location: 'San Francisco, CA',
      links: ['linkedin.com/in/jordanrivera', 'github.com/jrivera-dev'],
      summary:
        'Full-Stack Software Engineer with 5+ years of experience building scalable web applications and cloud services. Passionate about clean architecture, developer experience, and delivering high-impact product features.',
      skills: [
        {
          id: 'sk-1',
          category: 'Languages & Frontend',
          items: ['TypeScript', 'JavaScript', 'React', 'HTML5', 'CSS3'],
        },
        {
          id: 'sk-2',
          category: 'Backend & Databases',
          items: ['Node.js', 'Express', 'PostgreSQL', 'REST APIs'],
        },
        {
          id: 'sk-3',
          category: 'Cloud & Tooling',
          items: ['AWS', 'Docker', 'Git', 'Jest'],
        },
      ],
      experience: [
        {
          id: 'exp-1',
          role: 'Software Engineer II',
          company: 'Veloce Cloud',
          location: 'San Francisco, CA',
          startDate: 'Mar 2023',
          endDate: 'Present',
          bullets: [
            {
              id: 'b-1',
              text: 'Built and maintained customer-facing React and TypeScript dashboards serving 120K+ monthly active users.',
            },
            {
              id: 'b-2',
              text: 'Designed Node.js backend services and PostgreSQL schemas, reducing average API response time by 38%.',
            },
            {
              id: 'b-3',
              text: 'Deployed containerized microservices on AWS and mentored 3 junior engineers through code reviews.',
            },
          ],
        },
        {
          id: 'exp-2',
          role: 'Frontend Engineer',
          company: 'PulseMetrics',
          location: 'Remote',
          startDate: 'Jun 2020',
          endDate: 'Feb 2023',
          bullets: [
            {
              id: 'b-4',
              text: 'Led migration from legacy jQuery views to modular React components, improving page load speed by 45%.',
            },
            {
              id: 'b-5',
              text: 'Partnered with Product and Design teams to ship an interactive reporting workflow with Jest unit test coverage.',
            },
          ],
        },
      ],
      education: [
        {
          id: 'edu-1',
          degree: 'B.S. in Computer Science',
          school: 'University of California, Davis',
          year: '2020',
        },
      ],
      projects: [
        {
          id: 'proj-1',
          name: 'StreamPulse',
          link: 'github.com/jrivera-dev/streampulse',
          description:
            'Open-source lightweight event ingestion dashboard built with React, TypeScript, and Node.js.',
        },
      ],
    },
  },
  {
    id: 'pm-growth',
    label: 'Senior Product Manager',
    roleTag: 'Product',
    jobDescription: `Senior Product Manager — B2B SaaS Growth & Activation

About the Role:
We are seeking a data-driven Senior Product Manager to own our self-serve onboarding, activation, and monetization funnel. You will define the product roadmap and partner with Engineering, Design, and Go-To-Market teams.

Required Qualifications:
- 4+ years of Product Management experience in B2B SaaS or PLG (Product-Led Growth).
- Expertise in A/B testing, experimentation, funnel analytics, and SQL / Amplitude / Mixpanel.
- Proven success increasing user activation, retention, and Net Revenue Retention (NRR).
- Strong user research, customer discovery, and PRD writing skills.
- Experience leading cross-functional Agile squads and prioritizing high-ROI backlogs.

Preferred Qualifications:
- Experience with pricing & packaging experiments and Stripe billing workflows.
- Familiarity with AI-assisted workflows and enterprise SSO adoption.`,
    resume: {
      name: 'Maya Chen',
      headline: 'Product Manager',
      email: 'maya.chen@email.com',
      phone: '(212) 555-0148',
      location: 'New York, NY',
      links: ['linkedin.com/in/mayachen-pm'],
      summary:
        'Product Manager with 5 years of experience shipping SaaS products from discovery to launch. Focused on customer empathy, clear prioritization, and measurable business outcomes.',
      skills: [
        {
          id: 'sk-pm-1',
          category: 'Product & Strategy',
          items: ['Product Roadmap', 'PRDs', 'User Research', 'Agile', 'Prioritization'],
        },
        {
          id: 'sk-pm-2',
          category: 'Analytics & Tools',
          items: ['SQL', 'Figma', 'Jira', 'Google Analytics'],
        },
      ],
      experience: [
        {
          id: 'exp-pm-1',
          role: 'Product Manager',
          company: 'FlowDesk',
          location: 'New York, NY',
          startDate: 'Jan 2022',
          endDate: 'Present',
          bullets: [
            {
              id: 'b-pm-1',
              text: 'Owned the team collaboration workspace roadmap, shipping 14 features that lifted weekly active teams by 28%.',
            },
            {
              id: 'b-pm-2',
              text: 'Conducted 40+ customer discovery interviews and wrote detailed PRDs for engineering and design sprints.',
            },
          ],
        },
        {
          id: 'exp-pm-2',
          role: 'Associate Product Manager',
          company: 'ClearLedger',
          location: 'Boston, MA',
          startDate: 'Jul 2020',
          endDate: 'Dec 2021',
          bullets: [
            {
              id: 'b-pm-3',
              text: 'Analyzed onboarding drop-off using SQL and partnered with UX to redesign the signup flow, cutting drop-off by 19%.',
            },
          ],
        },
      ],
      education: [
        {
          id: 'edu-pm-1',
          degree: 'B.A. in Economics',
          school: 'Boston University',
          year: '2020',
        },
      ],
      projects: [],
    },
  },
  {
    id: 'devops-cloud',
    label: 'Senior Cloud DevOps Engineer',
    roleTag: 'Cloud DevOps',
    jobDescription: `Senior Cloud DevOps Engineer — Multi-Region Infrastructure

About the Role:
We are hiring a Senior Cloud DevOps Engineer to automate our AWS infrastructure, harden CI/CD pipelines, and scale containerized workloads on Kubernetes.

Required Qualifications:
- 4+ years of hands-on experience with AWS, Terraform (Infrastructure as Code), and Linux administration.
- Deep production expertise with Docker, Kubernetes (EKS), Helm, and GitOps (ArgoCD).
- Strong scripting skills in Python and Bash for automation and tooling.
- Experience building secure CI/CD pipelines in GitHub Actions with automated testing and vulnerability scanning.
- Observability stack experience with Prometheus, Grafana, Datadog, and OpenTelemetry.

Preferred Qualifications:
- Experience with SOC 2 compliance, RBAC, and secrets management.
- Familiarity with multi-region failover and cost optimization.`,
    resume: {
      name: 'Devon Patel',
      headline: 'Cloud & DevOps Engineer',
      email: 'devon.patel@email.com',
      phone: '(512) 555-0184',
      location: 'Austin, TX',
      links: ['linkedin.com/in/devonpatel-cloud', 'github.com/dpatel-ops'],
      summary:
        'Cloud DevOps Engineer with 4+ years of experience automating AWS environments, managing containerized workloads, and improving deployment reliability.',
      skills: [
        {
          id: 'sk-do-1',
          category: 'Cloud & IaC',
          items: ['AWS', 'Terraform', 'Linux', 'Bash', 'Python'],
        },
        {
          id: 'sk-do-2',
          category: 'Containers & CI/CD',
          items: ['Docker', 'Kubernetes', 'GitHub Actions', 'CI/CD'],
        },
      ],
      experience: [
        {
          id: 'exp-do-1',
          role: 'DevOps Engineer',
          company: 'SkyBridge Systems',
          location: 'Austin, TX',
          startDate: 'Feb 2022',
          endDate: 'Present',
          bullets: [
            {
              id: 'b-do-1',
              text: 'Provisioned modular AWS infrastructure with Terraform across 3 environments, cutting environment setup time by 70%.',
            },
            {
              id: 'b-do-2',
              text: 'Maintained production Kubernetes clusters and Docker build pipelines, improving deployment success rate to 99.4%.',
            },
          ],
        },
      ],
      education: [
        {
          id: 'edu-do-1',
          degree: 'B.S. in Information Systems',
          school: 'University of Texas at Austin',
          year: '2021',
        },
      ],
      projects: [],
    },
  },
  {
    id: 'platform-sre',
    label: 'Staff Platform / SRE Engineer',
    roleTag: 'Platform & SRE',
    jobDescription: `Staff Site Reliability & Platform Engineer

About the Role:
Join our Platform Engineering group to build golden paths for 150+ product engineers, define SLOs, and drive reliability across high-throughput distributed systems.

Required Qualifications:
- 5+ years in Site Reliability Engineering (SRE) or Platform Engineering on GCP or AWS.
- Expertise in Kubernetes, Helm, ArgoCD, and Terraform for self-service developer platforms.
- Proven track record establishing SLOs, SLIs, error budgets, and Incident Response / postmortem culture.
- Deep experience with OpenTelemetry, Prometheus, Grafana, and Datadog distributed tracing.
- Strong programming ability in Go or Python to build internal developer tools and operators.

Preferred Qualifications:
- Experience with Kafka, Redis, and PostgreSQL high-availability operations.
- Background in Automated Testing and chaos engineering.`,
    resume: {
      name: 'Elena Rostova',
      headline: 'Site Reliability Engineer',
      email: 'elena.rostova@email.com',
      phone: '(206) 555-0139',
      location: 'Seattle, WA',
      links: ['linkedin.com/in/elenarostova-sre'],
      summary:
        'Site Reliability Engineer focused on resilient cloud infrastructure, observability, and developer velocity across high-traffic SaaS platforms.',
      skills: [
        {
          id: 'sk-sre-1',
          category: 'Platform & Cloud',
          items: ['AWS', 'GCP', 'Kubernetes', 'Terraform', 'Go', 'Python'],
        },
        {
          id: 'sk-sre-2',
          category: 'Observability & Reliability',
          items: ['Prometheus', 'Grafana', 'Datadog', 'Incident Response'],
        },
      ],
      experience: [
        {
          id: 'exp-sre-1',
          role: 'Senior SRE',
          company: 'NorthStar Cloud',
          location: 'Seattle, WA',
          startDate: 'Apr 2021',
          endDate: 'Present',
          bullets: [
            {
              id: 'b-sre-1',
              text: 'Led Incident Response and automated alerting with Prometheus and Grafana, reducing MTTR by 46%.',
            },
            {
              id: 'b-sre-2',
              text: 'Built internal Go CLI tooling and Terraform modules adopted by 12 product squads.',
            },
          ],
        },
      ],
      education: [
        {
          id: 'edu-sre-1',
          degree: 'B.S. in Computer Engineering',
          school: 'University of Washington',
          year: '2019',
        },
      ],
      projects: [],
    },
  },
  {
    id: 'data-eng',
    label: 'Senior Data Engineer',
    roleTag: 'Data Engineering',
    jobDescription: `Senior Data Engineer — Analytics & Streaming Platform

About the Role:
We are looking for a Senior Data Engineer to architect scalable batch and real-time data pipelines powering product analytics and machine learning.

Required Qualifications:
- 4+ years building production Data Pipelines (ETL/ELT) with Python and SQL.
- Deep experience with Snowflake or BigQuery, dbt data modeling, and Apache Airflow orchestration.
- Hands-on experience with distributed processing (Apache Spark / PySpark) and streaming (Kafka).
- Strong focus on Data Governance, automated Data Quality testing, and query performance optimization.
- Experience deploying containerized jobs with Docker on AWS or GCP.

Preferred Qualifications:
- Familiarity with Terraform, CI/CD, and Looker/Amplitude metrics layers.`,
    resume: {
      name: 'Carlos Mendez',
      headline: 'Data Engineer',
      email: 'carlos.mendez@email.com',
      phone: '(312) 555-0171',
      location: 'Chicago, IL',
      links: ['linkedin.com/in/carlosmendez-data', 'github.com/cmendez-de'],
      summary:
        'Data Engineer with 4+ years of experience designing reliable ETL pipelines, cloud data warehouses, and analytics models.',
      skills: [
        {
          id: 'sk-de-1',
          category: 'Languages & Processing',
          items: ['Python', 'SQL', 'PostgreSQL', 'Apache Spark'],
        },
        {
          id: 'sk-de-2',
          category: 'Warehouse & Orchestration',
          items: ['Snowflake', 'Airflow', 'Docker', 'AWS'],
        },
      ],
      experience: [
        {
          id: 'exp-de-1',
          role: 'Data Engineer',
          company: 'FinPulse Analytics',
          location: 'Chicago, IL',
          startDate: 'Aug 2021',
          endDate: 'Present',
          bullets: [
            {
              id: 'b-de-1',
              text: 'Built Python and Airflow ETL pipelines ingesting 40M+ daily events into Snowflake with 99.9% SLA compliance.',
            },
            {
              id: 'b-de-2',
              text: 'Optimized Apache Spark transformations and SQL warehouse queries, cutting daily compute costs by 32%.',
            },
          ],
        },
      ],
      education: [
        {
          id: 'edu-de-1',
          degree: 'B.S. in Statistics & CS',
          school: 'University of Illinois Urbana-Champaign',
          year: '2021',
        },
      ],
      projects: [],
    },
  },
  {
    id: 'backend-swe',
    label: 'Senior Backend Engineer',
    roleTag: 'Backend SWE',
    jobDescription: `Senior Backend Software Engineer — Core Distributed Systems

About the Role:
Join our Core Infrastructure team to design high-throughput, low-latency Microservices handling millions of API requests per minute.

Required Qualifications:
- 5+ years of production backend engineering with Go, Java, or Python.
- Strong System Design skills building REST APIs, gRPC services, and event-driven architectures with Kafka.
- Deep expertise in PostgreSQL schema optimization, Redis caching, and distributed locking.
- Experience with Docker, Kubernetes, CI/CD, and OpenTelemetry observability.
- Track record of Technical Mentorship and rigorous automated testing.

Preferred Qualifications:
- Experience with AWS, Terraform, and GraphQL federation.`,
    resume: {
      name: 'Priya Nair',
      headline: 'Backend Software Engineer',
      email: 'priya.nair@email.com',
      phone: '(650) 555-0128',
      location: 'San Jose, CA',
      links: ['linkedin.com/in/priyanair-swe', 'github.com/pnair-go'],
      summary:
        'Backend Software Engineer specializing in Go and Python microservices, relational database performance, and resilient API design.',
      skills: [
        {
          id: 'sk-be-1',
          category: 'Languages & APIs',
          items: ['Go', 'Python', 'REST APIs', 'Microservices'],
        },
        {
          id: 'sk-be-2',
          category: 'Data & Infrastructure',
          items: ['PostgreSQL', 'Redis', 'Docker', 'AWS'],
        },
      ],
      experience: [
        {
          id: 'exp-be-1',
          role: 'Software Engineer II',
          company: 'ScalePay',
          location: 'San Jose, CA',
          startDate: 'Jan 2022',
          endDate: 'Present',
          bullets: [
            {
              id: 'b-be-1',
              text: 'Architected Go microservices and PostgreSQL ledger schemas processing 18K transactions per second.',
            },
            {
              id: 'b-be-2',
              text: 'Introduced Redis read-through caching, reducing p99 API latency from 210ms to 48ms.',
            },
          ],
        },
      ],
      education: [
        {
          id: 'edu-be-1',
          degree: 'M.S. in Computer Science',
          school: 'San Jose State University',
          year: '2021',
        },
      ],
      projects: [],
    },
  },
  {
    id: 'ai-ml-eng',
    label: 'Senior AI / ML Engineer',
    roleTag: 'AI / ML',
    jobDescription: `Senior AI / ML Engineer — Applied LLM & RAG Systems

About the Role:
We are seeking a Senior AI / ML Engineer to build production RAG pipelines, agentic workflows, and model evaluation frameworks.

Required Qualifications:
- 4+ years of production Python engineering with FastAPI, PyTorch, and Docker.
- Deep experience architecting RAG (Retrieval-Augmented Generation) systems backed by Vector Databases (pgvector, Pinecone) and PostgreSQL.
- Hands-on experience with LLM evaluation (evals), prompt engineering, and Fine-tuning open-weight models.
- Strong CI/CD, Kubernetes, and OpenTelemetry observability skills for tracking token latency and quality.

Preferred Qualifications:
- Experience with AWS/GCP GPU workloads and TypeScript frontend integration.`,
    resume: {
      name: 'Liam O’Connor',
      headline: 'Machine Learning Engineer',
      email: 'liam.oconnor@email.com',
      phone: '(617) 555-0163',
      location: 'Boston, MA',
      links: ['linkedin.com/in/liamoconnor-ml', 'github.com/loconnor-ai'],
      summary:
        'Machine Learning Engineer with 4+ years of experience shipping Python/PyTorch models and production FastAPI inference services.',
      skills: [
        {
          id: 'sk-ai-1',
          category: 'ML & Backend',
          items: ['Python', 'PyTorch', 'FastAPI', 'PostgreSQL'],
        },
        {
          id: 'sk-ai-2',
          category: 'Cloud & MLOps',
          items: ['Docker', 'AWS', 'CI/CD', 'Git'],
        },
      ],
      experience: [
        {
          id: 'exp-ai-1',
          role: 'ML Engineer',
          company: 'DocuMind AI',
          location: 'Boston, MA',
          startDate: 'May 2022',
          endDate: 'Present',
          bullets: [
            {
              id: 'b-ai-1',
              text: 'Built Python and FastAPI document-extraction services serving 500K+ daily inference requests with Docker.',
            },
            {
              id: 'b-ai-2',
              text: 'Trained PyTorch classification models improving document routing accuracy from 84% to 95%.',
            },
          ],
        },
      ],
      education: [
        {
          id: 'edu-ai-1',
          degree: 'M.S. in Data Science',
          school: 'Northeastern University',
          year: '2022',
        },
      ],
      projects: [],
    },
  },
];

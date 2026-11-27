// Ready-made job descriptions for quick starts. Each lists explicit must-have / nice-to-have skills.
export const JD_PRESETS = [
  {
    id: "ml_engineer",
    title: "Senior Machine Learning Engineer",
    jd: `Role: Senior Machine Learning Engineer
Experience: 5+ years

We are looking for an engineer to design, train and ship deep learning models for NLP and computer vision products.

Responsibilities:
- Design, train and evaluate deep neural networks with PyTorch.
- Build robust ML inference services, containerised with Docker and deployed on AWS.
- Track experiments with MLflow and own model monitoring and drift detection.
- Write production-quality Python and SQL.

Education: Master's or PhD in Computer Science or a quantitative field.`,
    mustHave: ["Python", "PyTorch", "Machine Learning", "Deep Learning", "SQL", "Docker"],
    niceToHave: ["Kubernetes", "AWS", "FastAPI", "CI/CD", "NLP", "MLflow"],
  },
  {
    id: "frontend_react",
    title: "Frontend Engineer (React)",
    jd: `Role: Frontend Engineer (React)
Experience: 3+ years

You will build fast, accessible and responsive product interfaces.

Responsibilities:
- Build pixel-perfect, responsive layouts with React, TypeScript and Tailwind CSS.
- Manage application state with Redux and reusable UI components.
- Integrate REST and GraphQL APIs and optimise rendering performance.
- Work closely with designers in Figma.`,
    mustHave: ["JavaScript", "React", "TypeScript", "HTML", "CSS", "Tailwind"],
    niceToHave: ["Redux", "GraphQL", "Node.js", "Next.js", "Figma", "Git"],
  },
  {
    id: "backend_java",
    title: "Backend Engineer (Java)",
    jd: `Role: Backend Engineer (Java)
Experience: 3+ years

Join the platform team that builds secure, high-throughput APIs.

Responsibilities:
- Design and build REST APIs with Java and Spring Boot.
- Model data and write efficient SQL on PostgreSQL.
- Ship services in Docker containers through CI/CD pipelines.
- Collaborate in an Agile team and review code.`,
    mustHave: ["Java", "Spring Boot", "SQL", "REST API", "PostgreSQL"],
    niceToHave: ["Docker", "Kubernetes", "AWS", "Microservices", "Kafka", "Agile"],
  },
  {
    id: "data_analyst",
    title: "Data Analyst",
    jd: `Role: Data Analyst
Experience: 2+ years

Turn business questions into clear, reliable analysis.

Responsibilities:
- Query and model data with SQL and Python (Pandas).
- Build dashboards in Tableau or Power BI for stakeholders.
- Run statistical analyses and A/B test readouts.
- Present findings clearly to non-technical audiences.`,
    mustHave: ["SQL", "Python", "Data Analysis", "Excel"],
    niceToHave: ["Pandas", "Tableau", "Power BI", "Statistics", "Communication"],
  },
  {
    id: "marketing",
    title: "Digital Marketing Manager",
    jd: `Role: Digital Marketing Manager
Experience: 4+ years

Own organic and paid growth across our digital channels.

Responsibilities:
- Plan and execute SEO and content marketing strategy.
- Run social media and email marketing campaigns.
- Analyse campaign performance in Google Analytics and report on ROI.
- Write high-converting copy for landing pages and ads.`,
    mustHave: ["SEO", "Content Marketing", "Google Analytics", "Copywriting"],
    niceToHave: ["Social Media Marketing", "Email Marketing", "Excel", "Figma", "HTML"],
  },
];

export const SAMPLE_RESUMES = ["alice_ml_engineer.txt", "bob_java_developer.txt", "charlie_marketing.txt"];

/** Suggest skills that appear in a job description, split into must-have / nice-to-have when the JD says so. */
export function suggestSkillsFromJd(jd, catalog, termRegexFn) {
  const found = (text) => {
    const re = termRegexFn(catalog);
    if (!re || !text) return [];
    const hits = new Map();
    for (const m of text.matchAll(re)) {
      const canonical = catalog.find((c) => c.toLowerCase() === m[1].toLowerCase().replace(/[\s-]+/g, " ")) || m[1];
      hits.set(canonical.toLowerCase(), canonical);
    }
    return [...hits.values()];
  };
  const niceMatch = jd.match(/(nice[\s-]to[\s-]have|preferred|bonus|plus)[^\n]*(?:\n(?!\s*\n)[^\n]*)*/i);
  const niceSection = niceMatch ? niceMatch[0] : "";
  const nice = found(niceSection);
  const all = found(jd);
  const niceSet = new Set(nice.map((s) => s.toLowerCase()));
  return { mustHave: all.filter((s) => !niceSet.has(s.toLowerCase())), niceToHave: nice };
}

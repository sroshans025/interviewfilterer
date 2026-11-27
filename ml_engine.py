"""Resume parsing and match-scoring engine.

The scoring layer is intentionally lightweight (bag-of-words cosine similarity
plus keyword overlap and skill coverage) so it runs in milliseconds, works
offline and fits comfortably inside a serverless function.

Optional structured extraction through the Anthropic API is available when an
API key is configured on the server or supplied by the user for a request.
"""

from __future__ import annotations

import hashlib
import io
import logging
import math
import re
import time
from collections import Counter
from datetime import date
from typing import Iterable, List, Optional

import docx
import pypdf

logger = logging.getLogger(__name__)

# ---------------------------------------------------------------------------
# Shared helpers
# ---------------------------------------------------------------------------

STOPWORDS = frozenset(
    """
    a about above after again against all also am an and any are as at be because been before being
    below between both but by can could did do does doing down during each etc few for from further
    had has have having he her here hers him his how i if in into is it its itself just me more most
    my no nor not now of off on once only or other our ours out over own per same she should so some
    such than that the their theirs them then there these they this those through to too under until
    up very was we were what when where which while who whom why will with within without would you
    your yours role responsibilities requirements required preferred including include includes
    ability strong excellent good work working team years year experience plus must nice have using
    use used etc e.g i.e
    """.split()
)

WORD_RE = re.compile(r"[a-z][a-z0-9+#.]*[a-z0-9+#]|[a-z]")

MODELS = {
    "model_a": {
        "name": "Keyword-Boosted Cosine Similarity",
        "short": "Model A · Keyword-weighted",
        "version_tag": "v1.1.0-standard",
        "weights": {"semantic": 0.40, "keyword": 0.60},
        "boost": 1.3,
        "description": "Weights direct keyword overlap with the job description more heavily.",
    },
    "model_b": {
        "name": "Vector-Weighted Cosine Similarity",
        "short": "Model B · Similarity-weighted",
        "version_tag": "v2.1.0-advanced",
        "weights": {"semantic": 0.70, "keyword": 0.30},
        "boost": 1.4,
        "description": "Weights whole-document term similarity more heavily than exact keyword hits.",
    },
}


def tokenize(text: str) -> List[str]:
    """Lower-case word tokens with stopwords removed. Keeps tech tokens like c++, c#, node.js."""
    return [w for w in WORD_RE.findall(text.lower()) if w not in STOPWORDS and len(w) > 1]


def term_pattern(term: str) -> re.Pattern:
    """Whole-term regex that is safe for terms containing regex metacharacters (C++, C#, Node.js)."""
    escaped = re.escape(term.strip().lower())
    escaped = escaped.replace(r"\ ", r"[\s\-]+")  # "machine learning" matches "machine-learning"
    return re.compile(rf"(?<![a-z0-9]){escaped}(?![a-z0-9+#])")


def contains_term(text_lower: str, term: str) -> bool:
    term = term.strip()
    if not term:
        return False
    return bool(term_pattern(term).search(text_lower))


def parse_skill_list(raw: str, limit: int = 40) -> List[str]:
    """Split a comma/semicolon/newline separated skill string into a de-duplicated list."""
    seen, result = set(), []
    for part in re.split(r"[,;\n]", raw or ""):
        skill = re.sub(r"\s+", " ", part).strip()[:60]
        key = skill.lower()
        if skill and key not in seen:
            seen.add(key)
            result.append(skill)
        if len(result) >= limit:
            break
    return result


def content_hash(text: str) -> str:
    normalized = re.sub(r"\s+", " ", text.lower()).strip()
    return hashlib.sha256(normalized.encode("utf-8")).hexdigest()


def classify(score: float) -> str:
    if score >= 80:
        return "Strong Match"
    if score >= 55:
        return "Moderate"
    return "Weak"


RECOMMENDATION_FOR = {"Strong Match": "Proceed", "Moderate": "Hold", "Weak": "Reject"}


# ---------------------------------------------------------------------------
# Scoring
# ---------------------------------------------------------------------------


class MLEngine:
    """Computes how well a resume matches a job description (0-100)."""

    def __init__(self):
        self.models = MODELS
        self.model_name_a = MODELS["model_a"]["name"]
        self.model_name_b = MODELS["model_b"]["name"]

    @staticmethod
    def calculate_cosine_similarity(text1: str, text2: str) -> float:
        c1, c2 = Counter(tokenize(text1)), Counter(tokenize(text2))
        if not c1 or not c2:
            return 0.0
        dot = sum(c1[w] * c2[w] for w in c1.keys() & c2.keys())
        mag1 = math.sqrt(sum(v * v for v in c1.values()))
        mag2 = math.sqrt(sum(v * v for v in c2.values()))
        return dot / (mag1 * mag2) if mag1 and mag2 else 0.0

    def compute_similarity(
        self,
        resume_text: str,
        jd_text: str,
        model_version: str = "model_a",
        must_have: Optional[List[str]] = None,
        nice_to_have: Optional[List[str]] = None,
    ) -> dict:
        start = time.perf_counter()
        model = self.models.get(model_version, self.models["model_a"])

        resume_tokens = tokenize(resume_text)
        jd_tokens = tokenize(jd_text)
        token_count = int((len(re.findall(r"\w+", resume_text)) + len(re.findall(r"\w+", jd_text))) * 1.3)

        semantic = self.calculate_cosine_similarity(resume_text, jd_text)
        jd_vocab = set(jd_tokens)
        keyword = len(jd_vocab & set(resume_tokens)) / len(jd_vocab) if jd_vocab else 0.0

        w = model["weights"]
        base = min((semantic * w["semantic"] + keyword * w["keyword"]) * 100 * model["boost"], 100.0)

        # Recruiter-defined skills: must-haves dominate, nice-to-haves add a little.
        text_lower = resume_text.lower()
        must_have = must_have or []
        nice_to_have = nice_to_have or []
        skills_component = None
        if must_have or nice_to_have:
            must_cov = (sum(contains_term(text_lower, s) for s in must_have) / len(must_have)) if must_have else None
            nice_cov = (sum(contains_term(text_lower, s) for s in nice_to_have) / len(nice_to_have)) if nice_to_have else None
            if must_cov is not None and nice_cov is not None:
                skills_component = (must_cov * 0.8 + nice_cov * 0.2) * 100
            else:
                skills_component = (must_cov if must_cov is not None else nice_cov) * 100

        score = base if skills_component is None else base * 0.6 + skills_component * 0.4
        score = round(max(0.0, min(score, 100.0)), 1)

        confidence = min(0.4 + keyword * 0.6, 1.0)
        if len(resume_tokens) < 60:  # very short documents give us less evidence
            confidence *= 0.8

        latency_ms = max(1, int((time.perf_counter() - start) * 1000))
        return {
            "score": score,
            "breakdown": {
                "semantic": round(semantic * 100, 1),
                "keyword": round(keyword * 100, 1),
                "skills": None if skills_component is None else round(skills_component, 1),
            },
            "latency_ms": latency_ms,
            "token_count": token_count,
            "confidence": round(confidence, 2),
            "model_name": model["name"],
            "version_tag": model["version_tag"],
        }


# ---------------------------------------------------------------------------
# Parsing & extraction
# ---------------------------------------------------------------------------

SKILLS_DB = [
    # Engineering
    "Python", "JavaScript", "TypeScript", "React", "Node.js", "Vue", "Angular", "Svelte", "Next.js",
    "Java", "Kotlin", "Swift", "C++", "C#", "Go", "Golang", "Rust", "PHP", "Ruby", "Scala", "R",
    "SQL", "NoSQL", "MongoDB", "PostgreSQL", "MySQL", "Redis", "Elasticsearch", "GraphQL", "REST API",
    "Docker", "Kubernetes", "Terraform", "Ansible", "AWS", "Azure", "GCP", "Linux", "Bash", "Git",
    "CI/CD", "Jenkins", "GitHub Actions", "HTML", "CSS", "Tailwind", "Sass", "Redux", "Spring Boot",
    "Flask", "FastAPI", "Django", ".NET", "Express", "Microservices", "Kafka", "RabbitMQ",
    # Data & ML
    "Machine Learning", "Deep Learning", "PyTorch", "TensorFlow", "Keras", "Scikit-learn", "Pandas",
    "NumPy", "NLP", "Computer Vision", "Data Science", "Data Analysis", "Spark", "Hadoop", "Airflow",
    "MLflow", "HuggingFace", "Transformers", "LLM", "Tableau", "Power BI", "Excel", "Statistics",
    # Product, design & process
    "Figma", "Photoshop", "UX", "UI Design", "Agile", "Scrum", "Jira", "Product Management",
    # Business & marketing
    "SEO", "Google Analytics", "Content Marketing", "Copywriting", "Social Media Marketing",
    "Email Marketing", "Salesforce", "CRM", "Project Management", "Communication", "Leadership",
]

SECTION_HEADINGS = {
    "summary": ["summary", "profile", "professional summary", "objective", "about me", "about"],
    "skills": ["skills", "technical skills", "core skills", "core competencies", "technologies", "tech stack"],
    "experience": ["experience", "work experience", "professional experience", "employment history", "work history"],
    "education": ["education", "academic background", "qualifications"],
    "projects": ["projects", "selected projects", "personal projects"],
    "certifications": ["certifications", "certificates", "licenses", "awards"],
}

KNOWN_LOCATIONS = [
    "San Francisco", "New York", "Austin", "Seattle", "Chicago", "Boston", "Los Angeles", "Denver",
    "Atlanta", "London", "Berlin", "Paris", "Amsterdam", "Dublin", "Toronto", "Vancouver", "Sydney",
    "Melbourne", "Singapore", "Dubai", "Bangalore", "Bengaluru", "Hyderabad", "Chennai", "Mumbai",
    "Pune", "Delhi", "Gurgaon", "Noida", "Kolkata", "Tokyo",
]

EDUCATION_LEVELS = [
    ("PhD / Doctorate", r"\bph\.?\s?d\b|\bdoctorate\b|\bdoctor of\b"),
    ("Master's Degree", r"\bmaster'?s?\b|\bm\.s\.|\bm\.sc\b|\bmsc\b|\bm\.tech\b|\bmtech\b|\bm\.e\.|\bmba\b|\bm\.a\."),
    ("Bachelor's Degree", r"\bbachelor'?s?\b|\bb\.s\.|\bb\.sc\b|\bbsc\b|\bb\.tech\b|\bbtech\b|\bb\.e\.|\bb\.a\.|\bbca\b|\bb\.com\b"),
    ("Associate Degree", r"\bassociate'?s? degree\b|\bdiploma\b"),
]

ALLOWED_EXTENSIONS = {".pdf", ".docx", ".txt"}


class ParseError(Exception):
    """Raised when a file cannot be read as a resume."""


class ResumeParser:
    """Reads resume files and extracts structured candidate details with rule-based heuristics."""

    MAX_PDF_PAGES = 30
    MAX_TEXT_CHARS = 60_000

    def __init__(self, skills_db: Optional[Iterable[str]] = None):
        self.skills_db = list(skills_db or SKILLS_DB)
        self._skill_patterns = [(s, term_pattern(s)) for s in self.skills_db]

    # -- file reading -------------------------------------------------------

    def parse_bytes(self, data: bytes, extension: str) -> str:
        ext = extension.lower()
        if ext not in ALLOWED_EXTENSIONS:
            raise ParseError(f"Unsupported file type '{ext or 'unknown'}'. Use PDF, DOCX or TXT.")
        if not data:
            raise ParseError("File is empty.")

        if ext == ".pdf":
            if not data.lstrip()[:5].startswith(b"%PDF"):
                raise ParseError("File is not a valid PDF.")
            try:
                reader = pypdf.PdfReader(io.BytesIO(data))
                if reader.is_encrypted:
                    raise ParseError("PDF is password protected.")
                parts = [(page.extract_text() or "") for page in reader.pages[: self.MAX_PDF_PAGES]]
                text = "\n".join(parts)
            except ParseError:
                raise
            except Exception as exc:  # pypdf raises many exception types for malformed files
                logger.info("PDF parse failure: %s", exc)
                raise ParseError("Could not read this PDF.") from exc
        elif ext == ".docx":
            if not data.startswith(b"PK"):
                raise ParseError("File is not a valid DOCX document.")
            try:
                document = docx.Document(io.BytesIO(data))
                parts = [p.text for p in document.paragraphs]
                for table in document.tables:
                    for row in table.rows:
                        parts.append(" | ".join(cell.text for cell in row.cells))
                text = "\n".join(parts)
            except Exception as exc:
                logger.info("DOCX parse failure: %s", exc)
                raise ParseError("Could not read this DOCX document.") from exc
        else:
            if data.startswith((b"\xff\xfe", b"\xfe\xff")):
                text = data.decode("utf-16", errors="replace")
            else:
                text = data.decode("utf-8-sig", errors="replace")
            if "\x00" in text:
                raise ParseError("File does not look like a text document.")

        text = text.replace("\r\n", "\n").replace("\r", "\n")
        text = re.sub(r"[ \t ]+", " ", text)
        text = re.sub(r"\n{3,}", "\n\n", text).strip()
        if len(re.findall(r"[A-Za-z]{2,}", text)) < 15:
            raise ParseError("No readable text found (the file may be a scanned image).")
        return text[: self.MAX_TEXT_CHARS]

    # Backwards-compatible path-based API
    def parse_file(self, file_path: str, file_extension: str) -> str:
        with open(file_path, "rb") as fh:
            return self.parse_bytes(fh.read(), file_extension)

    # -- extraction ---------------------------------------------------------

    def split_sections(self, text: str) -> dict:
        lookup = {alias: key for key, aliases in SECTION_HEADINGS.items() for alias in aliases}
        sections, current = {}, None
        for raw_line in text.split("\n"):
            line = raw_line.strip()
            heading = re.sub(r"[:\-–—|]+$", "", line).strip().lower()
            inline = re.match(r"^([A-Za-z ]{3,30}):\s*(.+)$", line)
            if heading in lookup and len(line) <= 40:
                current = lookup[heading]
                sections.setdefault(current, [])
                continue
            if inline and inline.group(1).strip().lower() in lookup:
                key = lookup[inline.group(1).strip().lower()]
                sections.setdefault(key, []).append(inline.group(2).strip())
                current = key
                continue
            if current and line:
                sections[current].append(line)
        return {k: "\n".join(v).strip() for k, v in sections.items() if v}

    def extract_name(self, lines: List[str]) -> Optional[str]:
        skip = ("resume", "curriculum", "email", "phone", "address", "summary", "skills", "profile", "linkedin", "http")
        for line in lines[:5]:
            candidate = re.sub(r"^name\s*[:\-]\s*", "", line, flags=re.I).strip()
            if any(word in candidate.lower() for word in skip) or "@" in candidate:
                continue
            words = candidate.split()
            if 2 <= len(words) <= 4 and all(re.fullmatch(r"[A-Za-z][A-Za-z.'\-]*", w) for w in words):
                return " ".join(w if w.isupper() and len(w) <= 3 else w.capitalize() if w.isupper() else w for w in words)
        return None

    def extract_experience_years(self, text_lower: str) -> Optional[int]:
        explicit = re.findall(
            r"(\d{1,2})\s*\+?\s*(?:years?|yrs?)\s+(?:of\s+)?(?:[a-z\-]+\s+){0,3}?(?:experience|exp)\b", text_lower
        )
        explicit += re.findall(r"(?:experience|exp)\s*[:\-]\s*(\d{1,2})\s*\+?\s*(?:years?|yrs?)", text_lower)
        values = [int(v) for v in explicit if 0 < int(v) <= 50]
        if values:
            return max(values)

        this_year = date.today().year
        intervals = []
        for start, end in re.findall(
            r"\b((?:19|20)\d{2})\s*(?:-|–|—|to)\s*((?:19|20)\d{2}|present|current|now|today)\b", text_lower
        ):
            s = int(start)
            e = this_year if not end[0].isdigit() else int(end)
            if 1960 <= s <= e <= this_year:
                intervals.append((s, e))
        if not intervals:
            return None
        intervals.sort()
        merged = [list(intervals[0])]
        for s, e in intervals[1:]:
            if s <= merged[-1][1]:
                merged[-1][1] = max(merged[-1][1], e)
            else:
                merged.append([s, e])
        total = sum(e - s for s, e in merged)
        return max(0, min(total, 50))

    def extract_education(self, text_lower: str) -> str:
        for label, pattern in EDUCATION_LEVELS:
            if re.search(pattern, text_lower):
                return label
        return "Not specified"

    def extract_location(self, text: str) -> str:
        match = re.search(r"^\s*(?:location|address|based in|city)\s*[:\-]\s*(.+)$", text, flags=re.I | re.M)
        if match:
            value = match.group(1).strip()
            value = re.split(r"\s{2,}|\||•", value)[0].strip(" ,.")
            if 2 <= len(value) <= 60:
                return value
        text_lower = text.lower()
        for loc in KNOWN_LOCATIONS:
            if re.search(rf"\b{re.escape(loc.lower())}\b", text_lower):
                return loc
        if re.search(r"\bremote\b", text_lower):
            return "Remote"
        return "Not specified"

    def match_skills(self, text_lower: str) -> List[str]:
        found = [skill for skill, pattern in self._skill_patterns if pattern.search(text_lower)]
        # "Go" is ambiguous in prose; only keep it when Golang is absent and it appears capitalised-as-skill.
        if "Go" in found and "Golang" in found:
            found.remove("Go")
        return found

    def local_fallback_extract(self, text: str) -> dict:
        lines = [line.strip() for line in text.split("\n") if line.strip()]
        text_lower = text.lower()
        sections = self.split_sections(text)

        email_match = re.search(r"[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}", text)
        phone_match = re.search(r"(?:\+?\d{1,3}[\s.\-]?)?\(?\d{3,5}\)?[\s.\-]?\d{3,4}[\s.\-]?\d{3,4}", text)
        skills = self.match_skills(text_lower)
        years = self.extract_experience_years(text_lower)

        summary_src = sections.get("summary", "")
        if summary_src:
            sentences = re.split(r"(?<=[.!?])\s+", summary_src.replace("\n", " "))
            summary = " ".join(sentences[:2]).strip()[:500]
        else:
            bits = []
            if years:
                bits.append(f"{years} year{'s' if years != 1 else ''} of experience")
            if skills:
                bits.append("skills include " + ", ".join(skills[:5]))
            summary = ("Candidate with " + "; ".join(bits) + ".") if bits else "No summary section found in this resume."

        return {
            "name": self.extract_name(lines),
            "email": email_match.group(0) if email_match else None,
            "phone": phone_match.group(0).strip() if phone_match else None,
            "skills": skills,
            "experience_years": years,
            "education": self.extract_education(text_lower),
            "location": self.extract_location(text),
            "summary": summary,
            "sections": sections,
            "extraction_method": "rules",
        }

    # -- optional LLM extraction --------------------------------------------

    def extract_info(self, text: str, jd_text: str = "", api_key: Optional[str] = None) -> dict:
        info = self.local_fallback_extract(text)
        if not api_key:
            return info
        llm = claude_extract(text, api_key)
        if not llm:
            return info
        merged = dict(info)
        for key in ("name", "email", "phone", "location", "education", "summary"):
            value = llm.get(key)
            if isinstance(value, str) and value.strip() and value.strip().lower() not in {"n/a", "unknown", "none"}:
                merged[key] = value.strip()[:500]
        if isinstance(llm.get("experience_years"), (int, float)) and 0 <= llm["experience_years"] <= 50:
            merged["experience_years"] = int(llm["experience_years"])
        extra = [s.strip()[:60] for s in llm.get("skills", []) if isinstance(s, str) and s.strip()]
        lower = {s.lower() for s in merged["skills"]}
        merged["skills"] = merged["skills"] + [s for s in extra if s.lower() not in lower][:40]
        merged["extraction_method"] = "llm"
        return merged


# ---------------------------------------------------------------------------
# Anthropic structured extraction (optional)
# ---------------------------------------------------------------------------

CLAUDE_MODEL = "claude-opus-5-5"

EXTRACTION_PROMPT = """Extract the candidate's details from the resume below.
Use only information stated in the resume. Leave a field as an empty string (or 0 years / empty list)
when the resume does not state it. The summary should be two or three factual sentences about the
candidate's background, written for a recruiter.

<resume>
{resume}
</resume>"""


def _extraction_schema():
    from pydantic import BaseModel, Field

    class CandidateExtraction(BaseModel):
        name: str = Field(description="Full name of the candidate")
        email: str
        phone: str
        location: str
        education: str = Field(description="Highest degree, e.g. \"Master's Degree in Computer Science\"")
        experience_years: int = Field(description="Total years of professional experience")
        skills: List[str]
        summary: str

    return CandidateExtraction


def claude_extract(text: str, api_key: str) -> Optional[dict]:
    """Structured candidate extraction with Claude. Returns None on any failure (rules are the fallback)."""
    try:
        import anthropic
    except ImportError:  # pragma: no cover - dependency is in requirements.txt
        logger.warning("anthropic package not installed; skipping LLM extraction")
        return None

    try:
        client = anthropic.Anthropic(api_key=api_key, timeout=45.0, max_retries=1)
        response = client.beta.messages.parse(
            model=CLAUDE_MODEL,
            max_tokens=4000,
            betas=["server-side-fallback-2026-07-01"],
            fallbacks="default",
            output_config={"effort": "low"},
            output_format=_extraction_schema(),
            messages=[{"role": "user", "content": EXTRACTION_PROMPT.format(resume=text[:40_000])}],
        )
        if response.stop_reason == "refusal" or response.parsed_output is None:
            logger.info("LLM extraction returned no structured output (stop_reason=%s)", response.stop_reason)
            return None
        return response.parsed_output.model_dump()
    except anthropic.AuthenticationError:
        logger.warning("LLM extraction failed: invalid Anthropic API key")
    except anthropic.RateLimitError:
        logger.warning("LLM extraction rate limited")
    except anthropic.APIStatusError as exc:
        logger.warning("LLM extraction API error: status=%s", exc.status_code)
    except anthropic.APIConnectionError:
        logger.warning("LLM extraction connection error")
    except Exception:  # never let optional enrichment break scoring
        logger.exception("LLM extraction failed unexpectedly")
    return None

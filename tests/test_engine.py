import io
from unittest import mock

import docx
import pytest

import ml_engine
from ml_engine import MLEngine, ParseError, ResumeParser, classify, contains_term, parse_skill_list
from tests.conftest import JD, sample


@pytest.fixture
def parser():
    return ResumeParser()


def test_contains_term_handles_regex_characters():
    text = "skilled in c++, c# and node.js; also go-to person for java."
    assert contains_term(text, "C++")
    assert contains_term(text, "C#")
    assert contains_term(text, "Node.js")
    assert contains_term(text, "Java")
    assert not contains_term(text, "JavaScript")
    assert not contains_term("machine learning", "machine learn")
    assert contains_term("built machine-learning pipelines", "Machine Learning")


def test_parse_skill_list_dedupes_and_trims():
    assert parse_skill_list(" Python, python ;SQL\n Docker ,, ") == ["Python", "SQL", "Docker"]


@pytest.mark.parametrize("score,label", [(95, "Strong Match"), (80, "Strong Match"), (79.9, "Moderate"), (55, "Moderate"), (54.9, "Weak")])
def test_classify_thresholds(score, label):
    assert classify(score) == label


def test_extracts_details_from_sample(parser):
    info = parser.local_fallback_extract(sample("alice_ml_engineer.txt").decode())
    assert info["name"] == "Alice Vance"
    assert info["email"] == "alice.vance@email.com"
    assert info["phone"] == "(555) 019-2834"
    assert info["experience_years"] == 6
    assert info["education"] == "Master's Degree"
    assert info["location"] == "San Francisco, CA"
    assert {"Python", "PyTorch", "Docker", "SQL"} <= set(info["skills"])
    assert "summary" in info["sections"] and "experience" in info["sections"]


def test_missing_fields_are_not_invented(parser):
    text = "Some Person\n" + "Worked on many interesting projects across several teams and products. " * 5
    info = parser.local_fallback_extract(text)
    assert info["email"] is None
    assert info["experience_years"] is None
    assert info["education"] == "Not specified"
    assert info["location"] == "Not specified"


def test_experience_from_date_ranges(parser):
    text = "Engineer, Acme (2015 - 2018)\nSenior Engineer, Beta (2018 - 2021)"
    assert parser.extract_experience_years(text.lower()) == 6


def test_parse_txt_and_reject_binary(parser):
    assert "Alice Vance" in parser.parse_bytes(sample("alice_ml_engineer.txt"), ".txt")
    with pytest.raises(ParseError):
        parser.parse_bytes(b"\x00\x01\x02 binary", ".txt")


def test_parse_rejects_fake_pdf_and_unsupported_types(parser):
    with pytest.raises(ParseError, match="not a valid PDF"):
        parser.parse_bytes(b"hello world", ".pdf")
    with pytest.raises(ParseError, match="Unsupported"):
        parser.parse_bytes(b"data", ".doc")
    with pytest.raises(ParseError, match="empty"):
        parser.parse_bytes(b"", ".txt")


def test_parse_docx_including_tables(parser):
    document = docx.Document()
    for line in sample("bob_java_developer.txt").decode().splitlines():
        document.add_paragraph(line)
    table = document.add_table(rows=1, cols=2)
    table.rows[0].cells[0].text = "Kubernetes"
    table.rows[0].cells[1].text = "Terraform"
    buffer = io.BytesIO()
    document.save(buffer)
    text = parser.parse_bytes(buffer.getvalue(), ".docx")
    assert "Bob Jenkins" in text and "Terraform" in text


def test_scoring_ranks_relevant_resume_higher():
    engine = MLEngine()
    must = ["Python", "PyTorch", "Docker"]
    alice = engine.compute_similarity(sample("alice_ml_engineer.txt").decode(), JD, "model_a", must, [])
    charlie = engine.compute_similarity(sample("charlie_marketing.txt").decode(), JD, "model_a", must, [])
    assert alice["score"] > charlie["score"] + 30
    assert 0 <= charlie["score"] <= 100 and 0 <= alice["score"] <= 100
    assert alice["breakdown"]["skills"] == 100.0
    assert alice["version_tag"].startswith("v1")


def test_models_differ_and_unknown_model_falls_back():
    engine = MLEngine()
    text = sample("bob_java_developer.txt").decode()
    a = engine.compute_similarity(text, JD, "model_a")
    b = engine.compute_similarity(text, JD, "model_b")
    assert a["model_name"] != b["model_name"]
    assert engine.compute_similarity(text, JD, "nope")["model_name"] == a["model_name"]


def test_llm_extraction_merges_and_falls_back(parser):
    text = sample("alice_ml_engineer.txt").decode()
    fake = {"name": "Alice V. Vance", "email": "", "phone": "", "location": "SF", "education": "MS Computer Science, Stanford",
            "experience_years": 7, "skills": ["MLflow", "Python"], "summary": "ML engineer."}
    with mock.patch.object(ml_engine, "claude_extract", return_value=fake):
        info = parser.extract_info(text, JD, "sk-ant-test-key-000000000000")
    assert info["extraction_method"] == "llm"
    assert info["name"] == "Alice V. Vance"
    assert info["email"] == "alice.vance@email.com"  # empty LLM value keeps the rule-based one
    assert info["experience_years"] == 7
    assert info["skills"].count("Python") == 1 and "MLflow" in info["skills"]

    with mock.patch.object(ml_engine, "claude_extract", return_value=None):
        assert parser.extract_info(text, JD, "sk-ant-test-key-000000000000")["extraction_method"] == "rules"


def test_claude_extract_handles_api_errors():
    import anthropic

    with mock.patch.object(anthropic, "Anthropic") as client_cls:
        client_cls.return_value.beta.messages.parse.side_effect = anthropic.APIConnectionError(request=mock.Mock())
        assert ml_engine.claude_extract("resume text", "sk-ant-test") is None
        kwargs = client_cls.return_value.beta.messages.parse.call_args.kwargs
        assert kwargs["model"] == ml_engine.CLAUDE_MODEL
        assert kwargs["fallbacks"] == "default"

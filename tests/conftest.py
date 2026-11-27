import io
import os
import sys

import pytest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)

from app import create_app  # noqa: E402

SAMPLES = os.path.join(ROOT, "sample_resumes")

JD = """Role: Senior Machine Learning Engineer
Experience: 5+ years
Responsibilities: design, train and evaluate deep neural networks for NLP with PyTorch.
Build ML inference services containerised with Docker. Write Python and SQL."""


def sample(name):
    with open(os.path.join(SAMPLES, name), "rb") as fh:
        return fh.read()


@pytest.fixture
def app():
    return create_app({"DATABASE_PATH": ":memory:", "TESTING": True, "ATS_WEBHOOK_URL": "", "ADMIN_TOKEN": "", "DATABASE_URL": ""})


@pytest.fixture
def client(app):
    return app.test_client()


@pytest.fixture
def post_resumes(client):
    def _post(files, jd=JD, must="Python, PyTorch, Machine Learning, Deep Learning, SQL, Docker", nice="Kubernetes, AWS, C++", **extra):
        data = {"jd": jd, "must_have_skills": must, "nice_to_have_skills": nice, **extra}
        data["resumes"] = [(io.BytesIO(content), name) for name, content in files]
        return client.post("/api/process", data=data, content_type="multipart/form-data")

    return _post

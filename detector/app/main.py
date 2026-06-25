"""FastAPI detector service. POST /score returns the AI-tell score + issues."""
from enum import Enum
from typing import List, Optional

from fastapi import FastAPI
from pydantic import BaseModel, Field

from app.scorer import score

app = FastAPI(
    title="OPS-51 AI Humanizer Detector",
    description="Heuristic AI-tell detector for the FascinateCopy humanizer loop.",
    version="1.0.0",
)


class Platform(str, Enum):
    reddit = "reddit"
    linkedin = "linkedin"
    outreach = "outreach"
    facebook = "facebook"
    email = "email"


class ScoreRequest(BaseModel):
    text: str = Field(..., min_length=1)
    platform: Platform


class Issue(BaseModel):
    category: str
    tell: str
    severity: int
    location_hint: Optional[str] = None
    suggestion: str = ""


class ScoreResponse(BaseModel):
    score: int
    passed: bool
    threshold: int
    issues: List[Issue]


@app.get("/")
def root():
    return {
        "service": "ops-51-detector",
        "status": "ok",
        "endpoints": {"health": "GET /health", "score": "POST /score"},
    }


@app.get("/health")
def health():
    return {"status": "ok"}


@app.post("/score", response_model=ScoreResponse)
def score_endpoint(req: ScoreRequest):
    return score(req.text, req.platform.value)

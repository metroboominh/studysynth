"""
OpenAI service — centralized wrapper for all OpenAI API calls.
All AI calls use strict JSON output mode via response_format.
"""

import json
from typing import List

from openai import OpenAI

from app.core.config import get_settings

settings = get_settings()

_client = None


def _get_openai_client() -> OpenAI:
    global _client
    if _client is None:
        _client = OpenAI(api_key=settings.OPENAI_API_KEY)
    return _client


# ═══════════════════════════════════════════════════════════
# ENRICHMENT — called per chunk during ingestion
# ═══════════════════════════════════════════════════════════
ENRICHMENT_SYSTEM_PROMPT = """You are an academic content analyzer. Given a text chunk from study material, 
extract a concept_score (1-10, where 10 = extremely important/dense concept) and exactly 3 keywords.

Respond ONLY with valid JSON in this exact schema:
{
  "concept_score": <int 1-10>,
  "keywords": ["<keyword1>", "<keyword2>", "<keyword3>"]
}"""


def enrich_chunk(chunk_text: str) -> dict:
    """
    Call GPT-4o-mini to extract concept_score and keywords from a chunk.
    Returns: {"concept_score": int, "keywords": [str, str, str]}
    """
    client = _get_openai_client()
    response = client.chat.completions.create(
        model="gpt-4o-mini",
        messages=[
            {"role": "system", "content": ENRICHMENT_SYSTEM_PROMPT},
            {"role": "user", "content": chunk_text},
        ],
        response_format={"type": "json_object"},
        temperature=0.2,
        max_tokens=100,
    )
    result = json.loads(response.choices[0].message.content)
    # Clamp concept_score within bounds
    result["concept_score"] = max(1, min(10, int(result.get("concept_score", 5))))
    # Ensure exactly 3 keywords
    keywords = result.get("keywords", [])[:3]
    while len(keywords) < 3:
        keywords.append("general")
    result["keywords"] = keywords
    return result


# ═══════════════════════════════════════════════════════════
# EMBEDDING
# ═══════════════════════════════════════════════════════════
def embed_texts(texts: List[str]) -> List[List[float]]:
    """
    Generate embeddings for a list of texts using text-embedding-3-small.
    Returns a list of embedding vectors.
    """
    client = _get_openai_client()
    response = client.embeddings.create(
        model="text-embedding-3-small",
        input=texts,
    )
    return [item.embedding for item in response.data]


def embed_single(text: str) -> List[float]:
    """Embed a single text string."""
    return embed_texts([text])[0]


# ═══════════════════════════════════════════════════════════
# SUMMARY GENERATION
# ═══════════════════════════════════════════════════════════
SUMMARY_SYSTEM_PROMPT = """You are an expert academic summarizer. Given the full text of study notes, 
create a well-structured summary in Markdown format.

Requirements:
- Use clear headers and bullet points
- Highlight key concepts, formulas, and definitions
- Keep it concise but comprehensive
- Use proper Markdown formatting

Respond ONLY with valid JSON in this exact schema:
{
  "summary": "<markdown summary content>"
}"""


def generate_summary(full_text: str) -> str:
    """
    Generate a structured Markdown summary from full note text.
    Returns the summary as a Markdown string.
    """
    client = _get_openai_client()

    # Truncate if too long to fit in context
    truncated = full_text[:60000] if len(full_text) > 60000 else full_text

    response = client.chat.completions.create(
        model="gpt-4o-mini",
        messages=[
            {"role": "system", "content": SUMMARY_SYSTEM_PROMPT},
            {"role": "user", "content": truncated},
        ],
        response_format={"type": "json_object"},
        temperature=0.3,
        max_tokens=4000,
    )
    result = json.loads(response.choices[0].message.content)
    return result.get("summary", "")


# ═══════════════════════════════════════════════════════════
# QUIZ GENERATION
# ═══════════════════════════════════════════════════════════
QUIZ_SYSTEM_PROMPT = """You are an expert quiz generator for academic study materials.
Given the provided context chunks from study notes, generate quiz questions.

Generate the requested number of Multiple Choice (MCQ) and True/False questions.

Rules:
- MCQ questions should have exactly 4 options labeled A, B, C, D
- True/False questions should have a boolean correct_answer  
- All questions must include a brief explanation
- Focus on important concepts, not trivial details 
- Vary difficulty across questions

Respond ONLY with valid JSON in this exact schema:
{
  "questions": [
    {
      "type": "mcq",
      "question": "<question text>",
      "options": [
        {"label": "A", "text": "<option>"},
        {"label": "B", "text": "<option>"},
        {"label": "C", "text": "<option>"},
        {"label": "D", "text": "<option>"}
      ],
      "correct_answer": "<label>",
      "explanation": "<explanation>"
    },
    {
      "type": "true_false",
      "question": "<statement>",
      "correct_answer": true,
      "explanation": "<explanation>"
    }
  ]
}"""


def generate_quiz(context_chunks: List[str], num_mcq: int = 5, num_tf: int = 3) -> List[dict]:
    """
    Generate quiz questions from context chunks.
    Returns a list of question dicts (mixed MCQ + True/False).
    """
    client = _get_openai_client()
    combined_context = "\n\n---\n\n".join(context_chunks)

    # Truncate context if too long
    if len(combined_context) > 50000:
        combined_context = combined_context[:50000]

    user_prompt = f"""Based on the following study material, generate exactly {num_mcq} Multiple Choice 
questions and {num_tf} True/False questions.

STUDY MATERIAL:
{combined_context}"""

    response = client.chat.completions.create(
        model="gpt-4o-mini",
        messages=[
            {"role": "system", "content": QUIZ_SYSTEM_PROMPT},
            {"role": "user", "content": user_prompt},
        ],
        response_format={"type": "json_object"},
        temperature=0.5,
        max_tokens=6000,
    )
    result = json.loads(response.choices[0].message.content)
    return result.get("questions", [])

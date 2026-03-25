"""
OpenAI service — centralized wrapper for all OpenAI API calls.
All AI calls use strict JSON output mode via response_format.

Provides both sync (for Celery workers) and async (for FastAPI routes) interfaces.
"""

import asyncio
import json
from typing import List, Optional

from openai import OpenAI, AsyncOpenAI

from app.core.config import get_settings

settings = get_settings()

_client = None
_async_client = None


def _get_openai_client() -> OpenAI:
    """Sync client — used by Celery workers."""
    global _client
    if _client is None:
        _client = OpenAI(api_key=settings.OPENAI_API_KEY)
    return _client


def _get_async_openai_client() -> AsyncOpenAI:
    """Async client — used by FastAPI routes."""
    global _async_client
    if _async_client is None:
        _async_client = AsyncOpenAI(api_key=settings.OPENAI_API_KEY)
    return _async_client


# ═══════════════════════════════════════════════════════════
# ENRICHMENT — called per chunk during ingestion (sync, Celery)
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
    """Sync: Generate embeddings using text-embedding-3-small."""
    client = _get_openai_client()
    response = client.embeddings.create(
        model="text-embedding-3-small",
        input=texts,
    )
    return [item.embedding for item in response.data]


def embed_single(text: str) -> List[float]:
    """Sync: Embed a single text string."""
    return embed_texts([text])[0]


async def async_embed_single(text: str) -> List[float]:
    """Async: Embed a single text string without blocking the event loop."""
    client = _get_async_openai_client()
    response = await client.embeddings.create(
        model="text-embedding-3-small",
        input=[text],
    )
    return response.data[0].embedding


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
    """Sync: Generate a structured Markdown summary."""
    client = _get_openai_client()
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


async def async_generate_summary(full_text: str) -> str:
    """Async: Generate a structured Markdown summary without blocking."""
    client = _get_async_openai_client()
    truncated = full_text[:60000] if len(full_text) > 60000 else full_text
    response = await client.chat.completions.create(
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
MCQ_SYSTEM_PROMPT = """You are an expert quiz generator for academic study materials.
Given the provided context chunks, generate Multiple Choice questions.

Rules:
- Each question should have exactly 4 options labeled A, B, C, D
- Include a brief explanation for each answer
- Focus on important concepts, not trivial details
- Vary difficulty across questions
- Assign a short topic label (2-5 words) describing the concept the question tests

Respond ONLY with valid JSON in this exact schema:
{
  "questions": [
    {
      "type": "mcq",
      "topic": "<short topic label>",
      "question": "<question text>",
      "options": [
        {"label": "A", "text": "<option>"},
        {"label": "B", "text": "<option>"},
        {"label": "C", "text": "<option>"},
        {"label": "D", "text": "<option>"}
      ],
      "correct_answer": "<label>",
      "explanation": "<explanation>"
    }
  ]
}"""

TF_SYSTEM_PROMPT = """You are an expert quiz generator for academic study materials.
Given the provided context chunks, generate True/False questions.

Rules:
- Each question should be a clear statement that is definitively true or false
- Include a brief explanation for each answer
- Focus on important concepts, not trivial details
- Vary difficulty across questions
- Assign a short topic label (2-5 words) describing the concept the question tests

Respond ONLY with valid JSON in this exact schema:
{
  "questions": [
    {
      "type": "true_false",
      "topic": "<short topic label>",
      "question": "<statement>",
      "correct_answer": true,
      "explanation": "<explanation>"
    }
  ]
}"""

# Keep the old combined prompt for sync/Celery usage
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
    """Sync: Generate quiz questions (single call). Used by Celery if needed."""
    client = _get_openai_client()
    combined_context = "\n\n---\n\n".join(context_chunks)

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


async def async_generate_quiz(
    context_chunks: List[str],
    num_mcq: int = 5,
    num_tf: int = 3,
    weak_topics: Optional[List[str]] = None,
) -> List[dict]:
    """
    Async: Generate quiz questions using PARALLEL calls.
    MCQ and True/False are generated simultaneously, cutting time nearly in half.
    If weak_topics is provided, the prompt biases question generation toward those topics.
    """
    client = _get_async_openai_client()
    combined_context = "\n\n---\n\n".join(context_chunks)

    if len(combined_context) > 50000:
        combined_context = combined_context[:50000]

    weak_topics_hint = ""
    if weak_topics:
        topics_str = ", ".join(weak_topics)
        weak_topics_hint = (
            f"\n\nIMPORTANT: The student has struggled with these topics: {topics_str}. "
            "If the material covers any of these topics, prioritize generating questions about them."
        )

    # Build both prompts
    mcq_prompt = f"""Based on the following study material, generate exactly {num_mcq} Multiple Choice questions.{weak_topics_hint}

STUDY MATERIAL:
{combined_context}"""

    tf_prompt = f"""Based on the following study material, generate exactly {num_tf} True/False questions.{weak_topics_hint}

STUDY MATERIAL:
{combined_context}"""

    # Fire both API calls in parallel
    mcq_task = client.chat.completions.create(
        model="gpt-4o-mini",
        messages=[
            {"role": "system", "content": MCQ_SYSTEM_PROMPT},
            {"role": "user", "content": mcq_prompt},
        ],
        response_format={"type": "json_object"},
        temperature=0.5,
        max_tokens=4000,
    )

    tf_task = client.chat.completions.create(
        model="gpt-4o-mini",
        messages=[
            {"role": "system", "content": TF_SYSTEM_PROMPT},
            {"role": "user", "content": tf_prompt},
        ],
        response_format={"type": "json_object"},
        temperature=0.5,
        max_tokens=2000,
    )

    # Await both simultaneously
    mcq_response, tf_response = await asyncio.gather(mcq_task, tf_task)

    mcq_result = json.loads(mcq_response.choices[0].message.content)
    tf_result = json.loads(tf_response.choices[0].message.content)

    questions = mcq_result.get("questions", []) + tf_result.get("questions", [])
    return questions

"""
Celery task — Asynchronous Ingestion Pipeline.

Pipeline stages:
  1. Extraction  — PyMuPDF4LLM → structured Markdown
  2. Chunking    — 1000-char chunks with 150-char (15%) overlap
  3. Enrichment  — GPT-4o-mini → concept_score + keywords per chunk
  4. Vectorization — OpenAI text-embedding-3-small
  5. Upsert      — Store in Pinecone with metadata
"""

import logging
import tempfile
import os

import pymupdf4llm

from app.core.celery_app import celery_app
from app.core.database import SyncSessionLocal
from app.models.models import Note, NoteContent, NoteStatus
from app.services.s3_service import download_file_from_s3
from app.services.openai_service import enrich_chunk, embed_texts
from app.services.pinecone_service import upsert_vectors

logger = logging.getLogger(__name__)

# ── Chunking parameters ──────────────────────────────────
CHUNK_SIZE = 1000
CHUNK_OVERLAP = 150  # 15% of 1000


def _chunk_text(text: str, chunk_size: int = CHUNK_SIZE, overlap: int = CHUNK_OVERLAP) -> list[str]:
    """
    Split text into chunks of `chunk_size` characters with `overlap` overlap.
    """
    if not text:
        return []

    chunks = []
    start = 0
    text_len = len(text)

    while start < text_len:
        end = start + chunk_size
        chunk = text[start:end]
        if chunk.strip():  # skip empty chunks
            chunks.append(chunk.strip())
        start += chunk_size - overlap  # advance by (chunk_size - overlap)

    return chunks


@celery_app.task(
    bind=True,
    name="app.tasks.ingestion.process_note",
    max_retries=3,
    default_retry_delay=60,
    acks_late=True,
)
def process_note(self, note_id: int, user_id: int, course_id: int):
    """
    Full ingestion pipeline for a single uploaded note.
    """
    db = SyncSessionLocal()
    try:
        # ── Fetch note ──────────────────────────────────
        note = db.query(Note).filter(Note.id == note_id).first()
        if note is None:
            logger.error(f"Note {note_id} not found")
            return {"status": "error", "message": "Note not found"}

        logger.info(f"[Ingestion] Starting pipeline for note {note_id}")

        # ── Stage 1: Extraction ─────────────────────────
        logger.info(f"[Ingestion] Stage 1: Extracting PDF for note {note_id}")
        pdf_bytes = download_file_from_s3(note.s3_url)

        # Write to temp file for PyMuPDF4LLM
        with tempfile.NamedTemporaryFile(suffix=".pdf", delete=False) as tmp:
            tmp.write(pdf_bytes)
            tmp_path = tmp.name

        try:
            markdown_text = pymupdf4llm.to_markdown(tmp_path)
        finally:
            os.unlink(tmp_path)  # clean up temp file

        # Save full text to NoteContents (vertically partitioned)
        note_content = db.query(NoteContent).filter(NoteContent.note_id == note_id).first()
        if note_content is None:
            note_content = NoteContent(note_id=note_id, full_text_markdown=markdown_text)
            db.add(note_content)
        else:
            note_content.full_text_markdown = markdown_text
        db.commit()

        logger.info(f"[Ingestion] Extracted {len(markdown_text)} chars of markdown")

        # ── Stage 2: Chunking ───────────────────────────
        logger.info(f"[Ingestion] Stage 2: Chunking text for note {note_id}")
        chunks = _chunk_text(markdown_text)
        logger.info(f"[Ingestion] Created {len(chunks)} chunks")

        if not chunks:
            note.status = NoteStatus.READY
            db.commit()
            return {"status": "ready", "chunks": 0}

        # ── Stage 3: Enrichment ─────────────────────────
        logger.info(f"[Ingestion] Stage 3: Enriching {len(chunks)} chunks for note {note_id}")
        enrichments = []
        for i, chunk in enumerate(chunks):
            try:
                enrichment = enrich_chunk(chunk)
                enrichments.append(enrichment)
            except Exception as e:
                logger.warning(f"[Ingestion] Enrichment failed for chunk {i}: {e}")
                enrichments.append({"concept_score": 5, "keywords": ["general", "content", "text"]})

        # ── Stage 4: Vectorization ──────────────────────
        logger.info(f"[Ingestion] Stage 4: Vectorizing {len(chunks)} chunks for note {note_id}")

        # Embed in batches of 50 to stay within API limits
        all_embeddings = []
        batch_size = 50
        for i in range(0, len(chunks), batch_size):
            batch = chunks[i : i + batch_size]
            batch_embeddings = embed_texts(batch)
            all_embeddings.extend(batch_embeddings)

        # ── Stage 5: Upsert to Pinecone ─────────────────
        logger.info(f"[Ingestion] Stage 5: Upserting {len(chunks)} vectors for note {note_id}")
        vectors = []
        for i, (chunk, embedding, enrichment) in enumerate(
            zip(chunks, all_embeddings, enrichments)
        ):
            vector_id = f"note-{note_id}-chunk-{i}"
            vectors.append(
                {
                    "id": vector_id,
                    "values": embedding,
                    "metadata": {
                        "user_id": user_id,
                        "course_id": course_id,
                        "note_id": note_id,
                        "chunk_index": i,
                        "concept_score": enrichment["concept_score"],
                        "keywords": enrichment["keywords"],
                        "text": chunk[:500],  # store truncated text in metadata
                    },
                }
            )

        upsert_vectors(vectors)

        # ── Update note status ──────────────────────────
        note.status = NoteStatus.READY
        db.commit()

        logger.info(f"[Ingestion] ✅ Pipeline complete for note {note_id}: {len(chunks)} chunks processed")
        return {
            "status": "ready",
            "note_id": note_id,
            "chunks_processed": len(chunks),
        }

    except Exception as exc:
        logger.error(f"[Ingestion] ❌ Pipeline failed for note {note_id}: {exc}")
        # Update status to error
        try:
            note = db.query(Note).filter(Note.id == note_id).first()
            if note:
                note.status = NoteStatus.ERROR
                db.commit()
        except Exception:
            pass

        # Retry with exponential backoff
        raise self.retry(exc=exc)

    finally:
        db.close()

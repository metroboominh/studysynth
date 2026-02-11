"""
Pinecone vector database service — upsert and query operations.
"""

import asyncio
import functools
from typing import Dict, List, Optional

from pinecone import Pinecone, ServerlessSpec

from app.core.config import get_settings

settings = get_settings()

_index = None


def _get_index():
    """Lazy-init: create / connect to the Pinecone index."""
    global _index
    if _index is None:
        pc = Pinecone(api_key=settings.PINECONE_API_KEY)
        index_name = settings.PINECONE_INDEX_NAME

        # Create index if it doesn't exist
        existing_indexes = [idx.name for idx in pc.list_indexes()]
        if index_name not in existing_indexes:
            pc.create_index(
                name=index_name,
                dimension=1536,  # text-embedding-3-small dimension
                metric="cosine",
                spec=ServerlessSpec(
                    cloud="aws",
                    region=settings.PINECONE_ENVIRONMENT,
                ),
            )

        _index = pc.Index(index_name)
    return _index


def upsert_vectors(
    vectors: List[dict],
) -> None:
    """
    Upsert a batch of vectors into Pinecone.

    Each vector dict should have:
      - id: str
      - values: List[float]
      - metadata: dict
    """
    index = _get_index()

    # Upsert in batches of 100
    batch_size = 100
    for i in range(0, len(vectors), batch_size):
        batch = vectors[i : i + batch_size]
        index.upsert(vectors=batch)


def query_vectors(
    query_embedding: List[float],
    top_k: int = 20,
    filter_dict: Optional[Dict] = None,
) -> List[dict]:
    """
    Query Pinecone for the most similar vectors.

    Returns a list of matches with id, score, and metadata.
    """
    index = _get_index()

    results = index.query(
        vector=query_embedding,
        top_k=top_k,
        include_metadata=True,
        filter=filter_dict,
    )

    return [
        {
            "id": match.id,
            "score": match.score,
            "metadata": match.metadata,
        }
        for match in results.matches
    ]


def delete_vectors_by_note(note_id: int) -> None:
    """Delete all vectors associated with a specific note."""
    index = _get_index()
    # Use metadata filter to find and delete
    index.delete(filter={"note_id": {"$eq": note_id}})


async def async_query_vectors(
    query_embedding: List[float],
    top_k: int = 20,
    filter_dict: Optional[Dict] = None,
) -> List[dict]:
    """Async wrapper: runs Pinecone query in a thread pool to avoid blocking the event loop."""
    loop = asyncio.get_event_loop()
    return await loop.run_in_executor(
        None,
        functools.partial(
            query_vectors,
            query_embedding=query_embedding,
            top_k=top_k,
            filter_dict=filter_dict,
        ),
    )

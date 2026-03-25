"""
Full reset script — clears S3, Pinecone, and Database.

Usage:
    cd backend
    source venv/bin/activate
    python scripts/reset_all.py
"""

import sys
import os

# Ensure the backend root is in the Python path
sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))


def reset_pinecone():
    print("🌲 Resetting Pinecone...")
    from app.services.pinecone_service import _get_index
    index = _get_index()
    try:
        index.delete(delete_all=True)
        print("   ✅ All vectors deleted")
    except Exception as e:
        if "Namespace not found" in str(e) or "404" in str(e):
            print("   ℹ️  Pinecone index already empty, skipping")
        else:
            raise


def reset_s3():
    print("☁️  Resetting S3 bucket...")
    import boto3
    from app.core.config import get_settings
    settings = get_settings()
    s3 = boto3.resource(
        "s3",
        aws_access_key_id=settings.AWS_ACCESS_KEY_ID,
        aws_secret_access_key=settings.AWS_SECRET_ACCESS_KEY,
        region_name=settings.AWS_S3_REGION,
    )
    bucket = s3.Bucket(settings.AWS_S3_BUCKET_NAME)
    bucket.objects.all().delete()
    print(f"   ✅ All files deleted from {settings.AWS_S3_BUCKET_NAME}")


def reset_database():
    print("🗄️  Resetting database...")
    from app.core.database import sync_engine, Base
    from app.models.models import (  # noqa: F401
        User, Course, UserCourse, Note, NoteContent,
        Quiz, QuizAttempt, QuestionAttempt, Summary, quiz_notes,
    )
    Base.metadata.drop_all(bind=sync_engine)
    Base.metadata.create_all(bind=sync_engine)
    print("   ✅ All tables dropped and recreated")


if __name__ == "__main__":
    print("=" * 50)
    print("  StudySynth — Full Reset")
    print("=" * 50)
    print()

    confirm = input("⚠️  This will delete ALL data from S3, Pinecone, and the database.\n   Type 'yes' to continue: ")

    if confirm.strip().lower() != "yes":
        print("\n❌ Reset cancelled.")
        sys.exit(0)

    print()
    reset_pinecone()
    reset_s3()
    reset_database()

    print()
    print("🎉 Full reset complete!")

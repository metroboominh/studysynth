"""
S3 service — upload files to AWS S3 and return the public URL.
"""

import uuid
from io import BytesIO

import boto3
from botocore.config import Config as BotoConfig

from app.core.config import get_settings

settings = get_settings()

_s3_client = None


def _get_s3_client():
    global _s3_client
    if _s3_client is None:
        _s3_client = boto3.client(
            "s3",
            aws_access_key_id=settings.AWS_ACCESS_KEY_ID,
            aws_secret_access_key=settings.AWS_SECRET_ACCESS_KEY,
            region_name=settings.AWS_S3_REGION,
            config=BotoConfig(signature_version="s3v4"),
        )
    return _s3_client


def upload_file_to_s3(
    file_content: bytes,
    original_filename: str,
    user_id: int,
    course_id: int,
) -> str:
    """
    Upload a file to S3 and return the object URL.
    Files are stored under: uploads/{user_id}/{course_id}/{uuid}_{filename}
    """
    ext = original_filename.rsplit(".", 1)[-1] if "." in original_filename else "pdf"
    key = f"uploads/{user_id}/{course_id}/{uuid.uuid4().hex}.{ext}"

    client = _get_s3_client()
    client.upload_fileobj(
        Fileobj=BytesIO(file_content),
        Bucket=settings.AWS_S3_BUCKET_NAME,
        Key=key,
        ExtraArgs={"ContentType": f"application/{ext}"},
    )

    url = f"https://{settings.AWS_S3_BUCKET_NAME}.s3.{settings.AWS_S3_REGION}.amazonaws.com/{key}"
    return url


def generate_presigned_url(s3_url: str, expires_in: int = 3600) -> str:
    """
    Generate a presigned URL for a private S3 object.
    expires_in: seconds until the URL expires (default 1 hour).
    """
    bucket = settings.AWS_S3_BUCKET_NAME
    prefix = f"https://{bucket}.s3.{settings.AWS_S3_REGION}.amazonaws.com/"
    key = s3_url.replace(prefix, "")

    client = _get_s3_client()
    return client.generate_presigned_url(
        "get_object",
        Params={"Bucket": bucket, "Key": key},
        ExpiresIn=expires_in,
    )


def download_file_from_s3(s3_url: str) -> bytes:
    """
    Download a file from S3 given its full URL.
    Returns the raw bytes.
    """
    # Extract key from URL
    bucket = settings.AWS_S3_BUCKET_NAME
    prefix = f"https://{bucket}.s3.{settings.AWS_S3_REGION}.amazonaws.com/"
    key = s3_url.replace(prefix, "")

    client = _get_s3_client()
    buffer = BytesIO()
    client.download_fileobj(bucket, key, buffer)
    buffer.seek(0)
    return buffer.read()

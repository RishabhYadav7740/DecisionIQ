"""Check configured service access without printing keys, URLs carrying secrets, or user data."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "backend"))
import httpx

from app.ai import gemini
from app.core import settings

if not settings.supabase_url or not settings.gemini_api_key:
    raise SystemExit("Run from backend/ with Supabase and Gemini configured.")

headers = {"apikey": settings.supabase_public_key}
health = httpx.get(settings.supabase_url + "/auth/v1/health", headers=headers, timeout=15)
print("Supabase Auth health HTTP", health.status_code)
private = httpx.get(settings.supabase_url + "/rest/v1/diq_datasets", headers=headers, params={"select": "id"}, timeout=15)
print("Supabase anonymous dataset access HTTP", private.status_code)

try:
    response = gemini().models.generate_content(model=settings.gemini_model, contents="Reply with the word Ready.")
    print("Gemini generation returned text:", bool(response.text))
except Exception as error:
    print("Gemini generation failed:", type(error).__name__, "HTTP", getattr(error, "code", None))

try:
    response = gemini().models.embed_content(model=settings.embedding_model, contents="Inventory planning.")
    print("Gemini embedding returned a vector:", bool(response.embeddings))
except Exception as error:
    print("Gemini embedding failed:", type(error).__name__, "HTTP", getattr(error, "code", None))

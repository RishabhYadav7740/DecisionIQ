from dataclasses import dataclass
from uuid import UUID

import httpx
from fastapi import Header, HTTPException

from .core import settings

client = httpx.Client(timeout=18)


def request(method, path, token, **kwargs):
    if not settings.supabase_url or not settings.supabase_public_key:
        raise HTTPException(503, "Supabase is not configured.")
    headers = {"apikey": settings.supabase_public_key, "Authorization": f"Bearer {token}"}
    headers.update(kwargs.pop("headers", {}))
    try:
        response = client.request(method, f"{settings.supabase_url.rstrip('/')}/{path}", headers=headers, **kwargs)
    except httpx.RequestError:
        raise HTTPException(503, "Supabase is temporarily unreachable.") from None
    if response.status_code in (401, 403):
        raise HTTPException(401, "Your session has expired or access was denied.")
    if response.is_error:
        raise HTTPException(502, "Supabase could not complete the operation.")
    return response.json() if response.content else None


@dataclass(frozen=True)
class User:
    id: str
    token: str

    def rest(self, method, resource, **kwargs):
        return request(method, f"rest/v1/{resource}", self.token, **kwargs)

    def list(self, table, columns):
        return self.rest("GET", table, params={"select": columns, "order": "created_at.desc", "limit": 100})

    def get(self, table, item: UUID, columns="*"):
        rows = self.rest("GET", table, params={"id": f"eq.{item}", "select": columns, "limit": 1})
        if not rows:
            raise HTTPException(404, "This item could not be found.")
        return rows[0]

    def save(self, table, fields):
        return self.rest("POST", table, json={**fields, "owner": self.id},
                         headers={"Prefer": "return=representation"})[0]

    def delete(self, table, item: UUID):
        deleted = self.rest("DELETE", table, params={"id": f"eq.{item}", "select": "id"},
                            headers={"Prefer": "return=representation"})
        if not deleted:
            raise HTTPException(404, "This item could not be found.")


def authenticate(authorization: str | None = Header(default=None)):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(401, "Sign in to access your workspace.")
    token = authorization[7:]
    user = request("GET", "auth/v1/user", token)
    return User(user["id"], token)

import io
import re
from collections import Counter
from pathlib import Path
from zipfile import BadZipFile

from docx import Document
from fastapi import HTTPException
from langchain_text_splitters import RecursiveCharacterTextSplitter
from pypdf import PdfReader

from .ai import embed
from .core import ROOT
from .datasets import guard_zip

SPLITTER = RecursiveCharacterTextSplitter(chunk_size=1000, chunk_overlap=150)
STOP = set("what why when how where the this their are from can and for with my i a of in to do is should".split())


def extract(data, extension):
    try:
        if extension == "pdf":
            pdf = PdfReader(io.BytesIO(data))
            if pdf.is_encrypted or len(pdf.pages) > 60:
                raise ValueError("Encrypted or too many pages")
            sections = [(page.extract_text() or "", i) for i, page in enumerate(pdf.pages, 1)]
        elif extension == "docx":
            guard_zip(data, "word/document.xml")
            doc = Document(io.BytesIO(data))
            tables = [" | ".join(cell.text for cell in row.cells) for table in doc.tables for row in table.rows]
            sections = [("\n".join([*(p.text for p in doc.paragraphs), *tables]), None)]
        else:
            sections = [(data.decode("utf-8-sig"), None)]
    except (Exception,) as error:
        if isinstance(error, HTTPException):
            raise
        raise HTTPException(422, "Could not extract text. Use an unlocked, readable PDF (up to 60 pages), DOCX or UTF-8 TXT.") from None
    if sum(len(content) for content, _ in sections) > 100_000:
        raise HTTPException(413, "This document exceeds 100,000 extracted characters.")
    chunks = [{"content": chunk, "page": page} for content, page in sections
              for chunk in SPLITTER.split_text(content.replace("\x00", "")) if chunk.strip()]
    if not chunks or len(chunks) > 140:
        raise HTTPException(422, "Provide a document with usable text and at most 140 excerpts. Scanned PDFs need OCR first.")
    return chunks


def ingest(user, name, chunks):
    vectors = []
    for index in range(0, len(chunks), 32):
        vectors.extend(embed([chunk["content"] for chunk in chunks[index:index + 32]]))
    return user.rest("POST", "rpc/diq_ingest_document",
                     json={"document_name": name, "parts": [{**chunk, "embedding": vector}
                                                           for chunk, vector in zip(chunks, vectors)]})


def words(value):
    return Counter(word for word in re.findall(r"[a-z]{3,}", value.lower()) if word not in STOP)


def demo_documents():
    return sorted((ROOT / "sample_documents").glob("*.txt"))


def retrieve(query, user=None):
    if user:
        if not user.list("diq_documents", "id"):
            return []
        return user.rest("POST", "rpc/diq_match_documents",
                         json={"query_embedding": embed([query])[0], "minimum_similarity": .45, "match_limit": 4})
    tokens = words(query)
    candidates = []
    for path in demo_documents():
        for index, content in enumerate(SPLITTER.split_text(path.read_text(encoding="utf-8")), 1):
            terms = words(content)
            relevance = sum(min(count, terms[word]) for word, count in tokens.items())
            if relevance:
                candidates.append((relevance, {"name": path.name, "page": None, "position": index, "content": content}))
    return [citation for _, citation in sorted(candidates, key=lambda item: -item[0])[:3]]

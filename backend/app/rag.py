import io
from functools import lru_cache
from pathlib import Path
from zipfile import BadZipFile

from docx import Document
from fastapi import HTTPException
from langchain_text_splitters import RecursiveCharacterTextSplitter
from pypdf import PdfReader
from sklearn.feature_extraction.text import HashingVectorizer

from .core import ROOT
from .datasets import guard_zip

SPLITTER = RecursiveCharacterTextSplitter(chunk_size=850, chunk_overlap=120)
EMBEDDING = HashingVectorizer(n_features=2 ** 16, ngram_range=(1, 2),
                              stop_words="english", alternate_sign=False, norm="l2")


def extract(data, extension):
    try:
        if extension == "pdf":
            pdf = PdfReader(io.BytesIO(data))
            if pdf.is_encrypted or len(pdf.pages) > 30:
                raise ValueError("Encrypted or too many pages")
            sections = [(page.extract_text() or "", i) for i, page in enumerate(pdf.pages, 1)]
        elif extension == "docx":
            guard_zip(data, "word/document.xml")
            doc = Document(io.BytesIO(data))
            tables = [" | ".join(cell.text for cell in row.cells) for table in doc.tables for row in table.rows]
            sections = [("\n".join([*(p.text for p in doc.paragraphs), *tables]), None)]
        else:
            sections = [(data.decode("utf-8-sig"), None)]
    except (ValueError, OSError, BadZipFile, UnicodeError):
        raise HTTPException(422, "Provide a readable TXT, DOCX or unlocked PDF with at most 30 pages.") from None
    except Exception:
        raise HTTPException(422, "Could not extract text from this document.") from None
    chunks = [{"content": chunk, "page": page} for content, page in sections
              for chunk in SPLITTER.split_text(content.replace("\x00", "")) if chunk.strip()]
    if not chunks:
        raise HTTPException(422, "No text was found. Scanned PDFs require OCR first.")
    if len(chunks) > 60:
        raise HTTPException(413, "This document exceeds the 60-passage limit.")
    return chunks


def document(filename, chunks):
    return {"name": Path(filename.replace("\\", "/")).name[:120],
            "chunks": [{**chunk, "position": i} for i, chunk in enumerate(chunks, 1)]}


@lru_cache(maxsize=1)
def samples():
    return [document(path.name, extract(path.read_bytes(), "txt"))
            for path in sorted((ROOT / "sample_documents").glob("*.txt"))]


def retrieve(query, documents, include_samples=True):
    corpus = [*samples(), *documents] if include_samples else documents
    sources = [{"name": item["name"], **chunk} for item in corpus for chunk in item["chunks"]]
    if not sources:
        return []
    matrix = EMBEDDING.transform([source["content"] for source in sources])
    matches = (matrix @ EMBEDDING.transform([query]).T).toarray().ravel()
    ranked = sorted(range(len(matches)), key=lambda index: -matches[index])
    return [{**sources[i], "similarity": round(float(matches[i]), 3)}
            for i in ranked[:4] if matches[i] >= .07]

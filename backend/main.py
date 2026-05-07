import os
import tempfile
import urllib.request
from pathlib import Path
from typing import Optional

import httpx
from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

load_dotenv()

from langchain_text_splitters import RecursiveCharacterTextSplitter
from langchain_community.embeddings import HuggingFaceEmbeddings
from langchain_nvidia_ai_endpoints import ChatNVIDIA
from langchain_core.messages import HumanMessage
import chromadb
from chromadb.config import Settings

app = FastAPI(title="Research Paper Summarizer")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

CHROMA_DIR = Path(tempfile.mkdtemp())
PDF_TEMP_DIR = Path(tempfile.mkdtemp())

embedding_model = HuggingFaceEmbeddings(
    model_name="sentence-transformers/all-MiniLM-L6-v2",
    model_kwargs={"device": "cpu"}
)

client = chromadb.PersistentClient(path=str(CHROMA_DIR))

text_splitter = RecursiveCharacterTextSplitter(
    chunk_size=1000,
    chunk_overlap=200,
    length_function=len,
)

llm = ChatNVIDIA(
    model="meta/llama-3.1-70b-instruct",
    temperature=0.3,
    max_tokens=2048,
    api_key=os.getenv("NVIDIA_API_KEY"),
    base_url="https://integrate.api.nvidia.com/v1"
)


def download_pdf(url: str) -> Path:
    pdf_path = PDF_TEMP_DIR / "input.pdf"
    try:
        with urllib.request.urlopen(url, timeout=30) as response:
            with open(pdf_path, "wb") as f:
                f.write(response.read())
        return pdf_path
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Failed to download PDF: {str(e)}")


def parse_pdf_with_pdfplumber(pdf_path: Path) -> str:
    import pdfplumber
    text_parts = []
    with pdfplumber.open(pdf_path) as pdf:
        for page in pdf.pages:
            text = page.extract_text()
            if text:
                text_parts.append(text)
    return "\n\n".join(text_parts)


def create_chroma_collection(pdf_id: str, chunks: list[str]):
    collection = client.get_or_create_collection(name=pdf_id)
    for i, chunk in enumerate(chunks):
        embedding = embedding_model.embed_query(chunk)
        collection.add(
            documents=[chunk],
            embeddings=[embedding],
            ids=[f"chunk_{i}"]
        )
    return collection


def retrieve_relevant_chunks(collection, query: str, top_k: int = 5):
    query_embedding = embedding_model.embed_query(query)
    results = collection.query(
        query_embeddings=[query_embedding],
        n_results=top_k
    )
    return results["documents"][0] if results["documents"] else []


def generate_summary(chunks: list[str], user_query: str = "Provide a comprehensive summary", conversation_history: Optional[list[dict]] = None) -> str:
    combined_text = "\n\n".join(chunks[:10])

    history_context = ""
    if conversation_history:
        history_context = "\n\n".join([
            f"{msg['role'].upper()}: {msg['content']}"
            for msg in conversation_history[-6:]
        ])
        history_context = f"\n\nPrevious conversation:\n{history_context}\n"

    assistant_prompt = f"""You are a helpful research assistant helping students explore academic topics or complete homework.

Below is content from a research paper. Help the student understand it by:
1. Summarizing the key findings clearly
2. Explaining any technical terms in accessible language
3. If there's previous conversation, build on that context{history_context}

Content:
{combined_text}

User's question: {user_query}

Guidelines (adapt based on what the student needs):
- If explaining concepts, use clear language and brief examples when helpful
- If answering homework-style questions, provide direct, well-structured answers
- If the student is exploring, offer context about why the research matters
- Feel free to use bullet points when they aid clarity
- Don't overuse analogies - use them only when they genuinely help understanding"""

    messages = [HumanMessage(content=assistant_prompt)]
    response = llm.invoke(messages)
    return response.content


class Message(BaseModel):
    role: str
    content: str


class SummarizeRequest(BaseModel):
    pdf_url: str
    user_query: Optional[str] = "Provide a comprehensive summary of this paper"
    conversation_history: Optional[list[Message]] = None


class SummarizeResponse(BaseModel):
    summary: str
    chunks_retrieved: int
    pdf_url: str


@app.post("/summarize", response_model=SummarizeResponse)
async def summarize(request: SummarizeRequest):
    pdf_id = hash(request.pdf_url).__str__()

    try:
        pdf_path = download_pdf(request.pdf_url)
        text = parse_pdf_with_pdfplumber(pdf_path)

        chunks = text_splitter.split_text(text)
        collection = create_chroma_collection(pdf_id, chunks)

        relevant_chunks = retrieve_relevant_chunks(collection, request.user_query)

        history = None
        if request.conversation_history:
            history = [msg.model_dump() for msg in request.conversation_history]

        summary = generate_summary(relevant_chunks, request.user_query, history)

        return SummarizeResponse(
            summary=summary,
            chunks_retrieved=len(relevant_chunks),
            pdf_url=request.pdf_url
        )

    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@app.get("/health")
async def health():
    return {"status": "healthy"}
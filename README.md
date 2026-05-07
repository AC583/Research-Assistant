# Maia

An AI-powered research assistant that lets you chat directly with research papers. Ask questions, get summaries, and explore academic content through a conversational interface.

## Features

- **Conversational PDF Interaction** — Chat with any research paper as if you were discussing it with a knowledgeable tutor
- **Automatic PDF Detection** — Instantly recognizes when you're viewing a research paper (arXiv, Google Scholar, ResearchGate, direct PDF URLs)
- **Context-Aware Responses** — Maintains conversation history to build on previous questions and answers
- **Smart Summarization** — Generates comprehensive, accessible summaries of technical content
- **Real-time Streaming** — Typewriter-style response animation for a smooth, engaging experience

## Tech Stack

- **Backend**: FastAPI, Python
- **AI/ML**: LangChain, NVIDIA Llama 3.1 70B, HuggingFace embeddings
- **Vector Store**: ChromaDB
- **PDF Processing**: pdfplumber
- **Extension**: Chrome Side Panel (Manifest V3)

## Architecture

```
┌─────────────────┐     ┌─────────────────┐     ┌─────────────────┐
│  Chrome          │────▶│  FastAPI        │────▶│  NVIDIA         │
│  Extension       │     │  Backend        │     │  Llama 3.1 70B   │
│  (Side Panel)    │     │  (Python)       │     │  (LLM)          │
└─────────────────┘     └────────┬────────┘     └─────────────────┘
                                │
                       ┌────────▼────────┐
                       │  ChromaDB      │
                       │  (Vector Store) │
                       └─────────────────┘
```

## Getting Started

### Prerequisites

- Python 3.10+
- NVIDIA API Key ([get one here](https://build.nvidia.com/))
- Chrome browser

### Backend Setup

```bash
cd backend
cp .env.example .env
# Add your NVIDIA_API_KEY to .env

# Create and activate virtual environment
python -m venv .venv
source .venv/bin/activate  # or .venv\Scripts\activate on Windows

# Install dependencies
pip install -r requirements.txt

# Start the server
uvicorn main:app --reload
```

### Extension Setup

1. Open `chrome://extensions`
2. Enable **Developer mode**
3. Click **Load unpacked**
4. Select the `extension` folder

### Usage

1. Navigate to any PDF research paper in Chrome
2. Click the Maia icon in your browser toolbar
3. Ask questions like:
   - "Summarize the key findings"
   - "Explain the methodology in simple terms"
   - "What are the main limitations?"

## Project Structure

```
Research_Assistant/
├── backend/
│   ├── main.py           # FastAPI server & AI logic
│   └── requirements.txt  # Python dependencies
└── extension/
    ├── manifest.json    # Chrome extension config
    ├── panel.*          # Side panel UI
    └── background.js   # Service worker
```

## License

MIT
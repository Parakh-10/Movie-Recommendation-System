# Cineverse — Professional Movie Discovery Web App

A full-stack, AI-powered movie discovery and recommendation platform built using the MovieLens dataset, scikit-learn recommendation algorithms, Google Gemini AI, and OMDb API.

## Features

- **Hybrid Recommendation Engine**: Blends content-based filtering (TF-IDF on genres + user tags) and item-based collaborative filtering (user rating patterns) in a 50/50 weighted score.
- **Personalized "For You" Feed**: Automatically updates recommendations based on user ratings stored locally.
- **AI Mood Matcher**: Translates conversational prompts in English, Nepali, and Romanized Nepali into accurate movie recommendations with personalized explanations using Google Gemini 1.5 Flash.
- **OMDb API Integration**: Fetches high-resolution movie posters, plots, and IMDb ratings via IMDb IDs mapped from MovieLens.
- **Model Insights Dashboard**: Interactive Precision@10 evaluation charts comparing Popularity baseline, Content-Based, Collaborative, and Hybrid models.
- **Cinematic Dark Theme**: Crafted with Tailwind CSS, custom fonts (*Anybody* for headings, *Mukta* for body text), and amber-gold accent palette (`#f2b233`).

---

## Tech Stack

- **Backend**: Python 3.10+, FastAPI, Uvicorn, Pandas, Scikit-learn, SciPy
- **Frontend**: React 19, Vite, TypeScript, Tailwind CSS v4, Lucide React, Recharts
- **Dataset**: MovieLens latest-small (100k ratings, 9,700+ movies)
- **External APIs**: OMDb API (posters & metadata), Google Gemini API (mood & conversational search)

---

## Getting Started

### 1. Prerequisites
- Python 3.10+
- Node.js 18+ and npm

### 2. Backend Setup

```bash
cd backend

# Create and activate virtual environment (optional but recommended)
python -m venv venv
# On Windows:
venv\Scripts\activate
# On Linux/macOS:
source venv/bin/activate

# Install dependencies
pip install fastapi uvicorn pandas scikit-learn scipy httpx python-dotenv google-generativeai

# Configure environment variables
# Copy .env.example to .env and insert your API keys:
# GEMINI_API_KEY=your_gemini_api_key
# OMDB_API_KEY=your_omdb_api_key

# Run the backend server
OPENBLAS_NUM_THREADS=1 python -m uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```

The API will be available at: `http://localhost:8000`  
Interactive Swagger docs: `http://localhost:8000/docs`

### 3. Frontend Setup

```bash
cd frontend

# Install dependencies
npm install

# Start development server
npm run dev
```

The application will be accessible at: `http://localhost:3000`

---

## API Endpoints

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/movies/popular` | Top movies by Bayesian weighted average |
| `GET` | `/movies/top-rated` | Critically acclaimed top-rated movies |
| `GET` | `/movies/genre/{genre}` | Top movies in a specific genre |
| `GET` | `/movies/search?query=...` | Search movies by title |
| `GET` | `/movies/{id}` | Detailed movie view with OMDb poster & plot |
| `GET` | `/recommendations/content/{id}` | TF-IDF content-based recommendations |
| `GET` | `/recommendations/hybrid/{id}` | Hybrid content + collaborative recommendations |
| `POST` | `/recommendations/personalized` | Custom recommendations based on user ratings |
| `POST` | `/ai/mood` | Gemini-powered mood matcher with explanations |
| `POST` | `/ai/chat` | Conversational movie assistant |
| `GET` | `/evaluate` | Precision@10 benchmark metrics |

---

## Attributions
- Movie catalog data provided by [MovieLens](https://grouplens.org/datasets/movielens/).
- Movie details and posters fetched via the [OMDb API](http://www.omdbapi.com/).

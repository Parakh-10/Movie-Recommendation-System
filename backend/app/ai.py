import os
import json
from typing import List, Dict, Any, Optional

# Load backend/.env if present
_ENV_PATH = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), ".env")
try:
    from dotenv import load_dotenv
    load_dotenv(_ENV_PATH)
except ImportError:
    if os.path.exists(_ENV_PATH):
        with open(_ENV_PATH, "r", encoding="utf-8") as _f:
            for _line in _f:
                _line = _line.strip()
                if not _line or _line.startswith("#") or "=" not in _line:
                    continue
                _key, _val = _line.split("=", 1)
                os.environ.setdefault(_key.strip(), _val.strip().strip('"').strip("'"))

try:
    import google.generativeai as genai
except ImportError:
    genai = None

# Configure Gemini
GEMINI_API_KEY = os.getenv("GEMINI_API_KEY")
if genai and GEMINI_API_KEY:
    genai.configure(api_key=GEMINI_API_KEY)
    model = genai.GenerativeModel('gemini-1.5-flash')
else:
    model = None

# Shared recommender instance (set by main.py to avoid loading a duplicate copy into memory)
_recommender = None

def set_recommender(recommender) -> None:
    global _recommender
    _recommender = recommender

def get_recommender(recommender=None):
    global _recommender
    if recommender is not None:
        return recommender
    if _recommender is None:
        from .recommender import MovieRecommender
        _recommender = MovieRecommender()
    return _recommender


def get_mood_recommendations(user_query: str, language: str = "auto", recommender: Optional[Any] = None) -> Dict[str, Any]:
    """
    Get AI-powered mood-based movie recommendations.
    Returns structured response with movies and reasons.
    """
    if not model:
        return {
            "error": "Gemini API not configured. Add GEMINI_API_KEY to .env",
            "movies": [],
            "explanation": "Please set up your GEMINI_API_KEY to use AI mood matching."
        }

    # First, get a broad candidate pool from our recommender (popular + some diverse)
    recommender = get_recommender(recommender)
    candidate_movies = recommender.get_popularity_recommendations(top_n=50)

    # Build a simplified catalog for the AI
    catalog = [
        {
            "movieId": m["movieId"],
            "title": m["title"],
            "genres": m["genres"]
        }
        for m in candidate_movies
    ]

    # Language detection hints
    lang_hint = ""
    if language == "nepali" or "नेपाली" in user_query or "नेपाली" in user_query:
        lang_hint = "The user wrote in Nepali (Devanagari script). Respond in Nepali."
    elif language == "romanized_nepali" or any(word in user_query.lower() for word in ["cha", "huncha", "bhayo", "ramro", "naik", "sahas", "romantic", "ma", "ka", "ko", "ke", "la", "le"]):
        lang_hint = "The user wrote in Romanized Nepali. Respond in Romanized Nepali."
    else:
        lang_hint = "The user wrote in English. Respond in English."

    prompt = f"""
You are Cineverse, a sophisticated movie discovery assistant. {lang_hint}

User's mood request: "{user_query}"

Available movie catalog (subset):
{json.dumps(catalog[:30], ensure_ascii=False, indent=2)}

Instructions:
1. Analyze the user's mood/query deeply - understand emotional tone, themes, era preferences, pacing, visual style desires.
2. Select EXACTLY 3-4 movies from the catalog above that BEST match this mood.
3. For each selected movie, provide a ONE-LINE reason explaining WHY it matches their specific mood/query.
4. The reason must be specific to their query, not generic.

Return ONLY valid JSON with this exact structure:
{{
  "movies": [
    {{"movieId": 123, "title": "Movie Title", "reason": "One-line specific reason matching their mood"}},
    ...
  ],
  "explanation": "Brief 1-sentence summary of your selection logic"
}}

Do not include any movies not in the catalog. Do not add extra keys.
"""

    try:
        response = model.generate_content(prompt)
        text = response.text.strip()

        # Extract JSON from response
        start = text.find('{')
        end = text.rfind('}') + 1
        if start >= 0 and end > start:
            result = json.loads(text[start:end])
            # Enrich with full movie data
            enriched_movies = []
            for m in result.get("movies", []):
                full = recommender.get_movie_by_id(m["movieId"])
                if full:
                    enriched_movies.append({**full, "why_this": m["reason"]})
            result["movies"] = enriched_movies
            return result
    except Exception as e:
        return {
            "error": f"AI processing failed: {str(e)}",
            "movies": [],
            "explanation": "Could not process your request."
        }

    return {"movies": [], "explanation": "No matches found."}


def get_chat_response(user_message: str, context: List[Dict] = None) -> str:
    """Get conversational response from Gemini for chat interface."""
    if not model:
        return "AI chat is not configured. Please add GEMINI_API_KEY to your .env file."

    context_str = ""
    if context:
        for msg in context[-4:]:
            role = "User" if msg.get("sender") == "user" else "Assistant"
            context_str += f"{role}: {msg.get('text', '')}\n"

    prompt = f"""
You are Cineverse, a friendly movie expert. Keep responses concise, warm, and film-literate.
{context_str}
User: {user_message}
Assistant:
"""

    try:
        response = model.generate_content(prompt)
        return response.text.strip()
    except Exception as e:
        return f"Sorry, I'm having trouble thinking right now: {str(e)}"

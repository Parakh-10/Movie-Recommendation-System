import os
import re
import json
import threading
from typing import List, Dict, Any, Optional

_EDITORIAL_CACHE_PATH = os.path.join(
    os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
    "data",
    "editorial_cache.json",
)
_editorial_lock = threading.Lock()
_editorial_cache: Dict[str, Dict[str, Any]] = {}
if os.path.exists(_EDITORIAL_CACHE_PATH):
    try:
        with open(_EDITORIAL_CACHE_PATH, "r", encoding="utf-8") as _ef:
            _loaded = json.load(_ef)
            if isinstance(_loaded, dict):
                _editorial_cache = _loaded
    except Exception:
        _editorial_cache = {}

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

GEMINI_API_KEY = os.getenv("GEMINI_API_KEY")
if genai and GEMINI_API_KEY:
    genai.configure(api_key=GEMINI_API_KEY)
    model = genai.GenerativeModel('gemini-3.5-flash-lite')
else:
    model = None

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


def _detect_language_hint(user_query: str, language: str = "auto") -> str:
    q_lower = user_query.lower()
    has_devanagari = any('\u0900' <= ch <= '\u097F' for ch in user_query)
    romanized_nepali_words = [
        "cha", "xa", "huncha", "bhayo", "ramro", "chahiyo", "xaiyo",
        "herne", "kasto", "manparne", "sahas", "dukha", "hasne", "roune",
        "maya", "prem", "dami", "babbal", "khatra", "malai", "yrr", "bhan",
        "bhanana", "chha", "garna", "jasto", "huna",
    ]
    is_romanized_nepali = any(re.search(rf'\b{w}\b', q_lower) for w in romanized_nepali_words)

    if language == "nepali" or has_devanagari:
        return "The user wrote in Nepali (Devanagari script). Respond warmly in Nepali."
    if language == "romanized_nepali" or is_romanized_nepali:
        return "The user wrote in Romanized Nepali. Respond warmly in Romanized Nepali."
    return "The user wrote in English. Respond in clear, engaging English."


def _build_ai_catalog(recommender, region: str = "all") -> tuple[List[Dict[str, Any]], Dict[int, Dict[str, Any]]]:
    pool = recommender.get_all_cached_curated_plus_popular()
    if region and region.lower() not in ("all", "any", ""):
        r_key = region.lower()
        filtered = [m for m in pool if (m.get("region") or "").lower() == r_key]
        if filtered:
            pool = filtered

    pool_by_id = {m["movieId"]: m for m in pool}
    catalog = [
        {
            "movieId": m["movieId"],
            "title": m["title"],
            "year": m.get("year"),
            "region": m.get("region", "global"),
            "genres": m.get("genres", [])[:3],
            "rating": m.get("vote_average"),
            "director": m.get("director"),
        }
        for m in pool
    ]
    return catalog, pool_by_id


def _enrich_selected_movies(recommender, raw_picks: List[Dict[str, Any]], pool_by_id: Dict[int, Dict[str, Any]]) -> List[Dict[str, Any]]:
    enriched = []
    seen = set()
    for m in raw_picks:
        mid = m.get("movieId")
        if mid is None or mid in seen:
            continue
        seen.add(mid)
        full = pool_by_id.get(mid) or recommender.get_movie_by_id(mid)
        if full:
            copy = dict(full)
            if m.get("reason"):
                copy["why_this"] = m["reason"]
            if m.get("match_score") is not None:
                try:
                    copy["match_score"] = max(60, min(99, int(m["match_score"])))
                except (ValueError, TypeError):
                    copy["match_score"] = 90
            enriched.append(copy)
    return enriched


def get_mood_recommendations(
    user_query: str,
    language: str = "auto",
    recommender: Optional[Any] = None,
    region: str = "all",
    occasion: Optional[str] = None,
) -> Dict[str, Any]:
    """Supercharged Gemini Mood Matcher returning 5 picks, vibe badge, match %, and follow-ups."""
    if not model:
        return {
            "error": "Gemini API not configured. Add GEMINI_API_KEY to .env",
            "movies": [],
            "explanation": "Please set up your GEMINI_API_KEY to use AI mood matching.",
            "vibe": None,
            "followups": [],
        }

    recommender = get_recommender(recommender)
    catalog, pool_by_id = _build_ai_catalog(recommender, region=region)
    lang_hint = _detect_language_hint(user_query, language)
    occasion_hint = f"Watching context/occasion: {occasion}." if occasion else ""
    region_hint = f"Strictly prefer region='{region}'." if region and region.lower() not in ("all", "any", "") else "Mix across Nepali, Hindi, South Indian, Korean/Asian, and Global cinema when fitting."

    prompt = f"""
You are Cineverse AI, an elite film curator fluent in Nepali, Hindi (Bollywood), South Indian (Telugu/Tamil/Malayalam), Korean/Japanese/Anime, and Hollywood/Global cinema.
{lang_hint}
{occasion_hint}
{region_hint}

User's request: "{user_query}"

Movie catalog (with movieId, title, year, region, genres, rating, director):
{json.dumps(catalog, ensure_ascii=False)}

Instructions:
1. Deeply understand the emotional mood, genre, pacing, language/region, and viewing occasion.
2. Select EXACTLY 5 distinct movies from the catalog above that BEST match this exact vibe.
3. Give each pick a realistic `match_score` (integer 78–99) and a crisp ONE-LINE `reason` referencing its actual mood, story, or style.
4. Provide a short 2–4 word `vibe` label (e.g., "Emotional Family Drama", "High-Octane Action", "Mind-Bending Thriller").
5. Provide 3 short clickable `followups` prompts the user might ask next (in the same language as the user).

Return ONLY valid JSON:
{{
  "vibe": "Short Vibe Label",
  "explanation": "Warm 1-2 sentence explanation of your curated picks",
  "movies": [
    {{"movieId": 900001, "title": "Purna Bahadur Ko Sarangi", "match_score": 97, "reason": "Specific one-line reason"}}
  ],
  "followups": ["Follow-up prompt 1", "Follow-up prompt 2", "Follow-up prompt 3"]
}}

Only use movieIds that exist in the catalog above.
"""

    try:
        response = model.generate_content(
            prompt,
            generation_config={"response_mime_type": "application/json"},
        )
        text = response.text.strip()
        start = text.find('{')
        end = text.rfind('}') + 1
        if start >= 0 and end > start:
            result = json.loads(text[start:end], strict=False)
            result["movies"] = _enrich_selected_movies(recommender, result.get("movies", []), pool_by_id)
            if not isinstance(result.get("followups"), list):
                result["followups"] = []
            return result
    except Exception as e:
        return {
            "error": f"AI processing failed: {str(e)}",
            "movies": [],
            "explanation": "Could not process your request.",
            "vibe": None,
            "followups": [],
        }

    return {"movies": [], "explanation": "No matches found.", "vibe": None, "followups": []}


def get_chat_response(
    user_message: str,
    context: List[Dict] = None,
    recommender: Optional[Any] = None,
    language: str = "auto",
) -> Dict[str, Any]:
    """Conversational Cineverse AI Film Expert that returns text + real clickable movie cards."""
    if not model:
        return {
            "response": "AI chat is not configured. Please add GEMINI_API_KEY to your .env file.",
            "movies": [],
            "followups": [],
        }

    recommender = get_recommender(recommender)
    catalog, pool_by_id = _build_ai_catalog(recommender, region="all")
    lang_hint = _detect_language_hint(user_message, language)

    context_str = ""
    if context:
        for msg in context[-6:]:
            role = "User" if msg.get("sender") == "user" else "Assistant"
            context_str += f"{role}: {msg.get('text', '')}\n"

    prompt = f"""
You are Cineverse AI, a warm, knowledgeable cinema expert fluent in Nepali, Hindi/Bollywood, South Indian, Korean/Japanese/Anime, and Hollywood/Global cinema.
{lang_hint}

Available movie catalog (use these movieIds when mentioning/recommending movies so the UI can show their poster cards):
{json.dumps(catalog, ensure_ascii=False)}

Recent conversation:
{context_str}
User: {user_message}

Instructions:
1. Answer the user's question concisely (2–4 engaging sentences) — you can compare films, discuss directors/actors, suggest watchlists, or explain why a movie is special.
2. Include 0 to 4 relevant `movies` from the catalog above (if recommending or discussing movies in the catalog).
3. Include 2–3 short clickable `followups` prompts.

Return ONLY valid JSON:
{{
  "response": "Your helpful, film-literate answer",
  "movies": [
    {{"movieId": 900005, "reason": "Short note"}}
  ],
  "followups": ["Next question 1", "Next question 2"]
}}
"""

    try:
        response = model.generate_content(
            prompt,
            generation_config={"response_mime_type": "application/json"},
        )
        text = response.text.strip()
        start = text.find('{')
        end = text.rfind('}') + 1
        if start >= 0 and end > start:
            data = json.loads(text[start:end], strict=False)
            return {
                "response": data.get("response", ""),
                "movies": _enrich_selected_movies(recommender, data.get("movies", []), pool_by_id),
                "followups": data.get("followups", []) if isinstance(data.get("followups"), list) else [],
            }
    except Exception as e:
        return {
            "response": f"Sorry, I hit a snag: {str(e)}",
            "movies": [],
            "followups": [],
        }

    return {"response": "Could not generate a response.", "movies": [], "followups": []}


def get_editorial_description(
    cache_key: str,
    title: str,
    year: Optional[str] = None,
    genres: Optional[List[str]] = None,
    director: Optional[str] = None,
    actors: Optional[List[str]] = None,
    overview: Optional[str] = None,
    language: Optional[str] = None,
) -> Dict[str, Any]:
    """Generate and persistently cache a professional cinema-critic editorial breakdown."""
    with _editorial_lock:
        if cache_key in _editorial_cache:
            return _editorial_cache[cache_key]

    fallback = {
        "tagline": f"A standout {', '.join((genres or ['cinema'])[:2]).lower()} experience{f' from {year}' if year else ''}.",
        "synopsis": overview or f"{title} delivers compelling storytelling, memorable performances, and strong direction.",
        "highlights": [
            f"Directed by {director}" if director else "Distinctive visual storytelling and pacing",
            f"Features {', '.join((actors or [])[:3])}" if actors else "Strong ensemble performances",
            f"Genres: {', '.join(genres[:3])}" if genres else "Rich thematic depth",
        ],
        "mood_tags": (genres or ["Engaging", "Memorable"])[:3],
        "best_for": "Solo Watch / Weekend Cinema",
    }

    if not model:
        return fallback

    prompt = f"""
You are a senior film critic writing an editorial overview for Cineverse (similar to IMDb/Letterboxd/MUBI).

Movie: "{title}" ({year or 'N/A'})
Language: {language or 'N/A'}
Genres: {', '.join(genres or [])}
Director: {director or 'N/A'}
Cast: {', '.join((actors or [])[:5])}
Existing Plot Note: {overview or 'None'}

Write a polished, spoiler-free, professional editorial profile in English.
Return ONLY valid JSON with this exact schema:
{{
  "tagline": "One punchy, evocative 8-14 word editorial hook",
  "synopsis": "Rich, well-written 2-3 sentence spoiler-free narrative overview",
  "highlights": [
    "Why watch point 1 (story/theme)",
    "Why watch point 2 (acting/direction)",
    "Why watch point 3 (craft/emotion/impact)"
  ],
  "mood_tags": ["Tag1", "Tag2", "Tag3", "Tag4"],
  "best_for": "Short 2-4 word recommendation (e.g., Family Movie Night, Late-Night Thriller)"
}}
"""
    try:
        response = model.generate_content(
            prompt,
            generation_config={"response_mime_type": "application/json"},
        )
        text = response.text.strip()
        start = text.find("{")
        end = text.rfind("}") + 1
        if start >= 0 and end > start:
            parsed = json.loads(text[start:end], strict=False)
            result = {
                "tagline": parsed.get("tagline") or fallback["tagline"],
                "synopsis": parsed.get("synopsis") or fallback["synopsis"],
                "highlights": parsed.get("highlights") or fallback["highlights"],
                "mood_tags": parsed.get("mood_tags") or fallback["mood_tags"],
                "best_for": parsed.get("best_for") or fallback["best_for"],
            }
            with _editorial_lock:
                _editorial_cache[cache_key] = result
                try:
                    os.makedirs(os.path.dirname(_EDITORIAL_CACHE_PATH), exist_ok=True)
                    with open(_EDITORIAL_CACHE_PATH, "w", encoding="utf-8") as f:
                        json.dump(_editorial_cache, f, ensure_ascii=False)
                except Exception:
                    pass
            return result
    except Exception:
        pass
    return fallback

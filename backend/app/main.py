from fastapi import FastAPI, Query, HTTPException, Body
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from typing import List, Optional, Dict, Any
from .recommender import MovieRecommender, ALL_REGIONS
from .ai import get_mood_recommendations, get_chat_response, get_editorial_description, set_recommender

app = FastAPI(title="Cineverse Movie Discovery API", version="3.0.0")

# CORS for frontend
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "http://127.0.0.1:3000", "http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

recommender = MovieRecommender()
set_recommender(recommender)


# Models
class Movie(BaseModel):
    movieId: int
    title: str
    year: Optional[str] = None
    genres: List[str] = []
    imdbId: Optional[str] = None
    posterUrl: Optional[str] = None
    region: Optional[str] = "global"
    overview: Optional[str] = None
    release_date: Optional[str] = None
    runtime: Optional[str] = None
    rated: Optional[str] = None
    vote_average: Optional[float] = None
    imdb_votes: Optional[str] = None
    metascore: Optional[str] = None
    director: Optional[str] = None
    writer: Optional[str] = None
    actors: Optional[List[str]] = None
    language: Optional[str] = None
    country: Optional[str] = None
    awards: Optional[str] = None
    box_office: Optional[str] = None
    why_this: Optional[str] = None
    match_score: Optional[int] = None


class MovieDetail(Movie):
    pass


class Recommendation(MovieDetail):
    pass


class UserRating(BaseModel):
    movieId: int
    rating: float = Field(..., ge=0.5, le=5.0)


class SearchResult(Movie):
    pass


# Endpoints
@app.get("/stats")
def get_stats():
    """Get live catalog counts across all regions and genres"""
    return recommender.get_stats()


@app.get("/movies/popular", response_model=List[Movie])
def get_popular(limit: int = Query(12, ge=1, le=30)):
    return recommender.get_popularity_recommendations(top_n=limit)


@app.get("/movies/top-rated", response_model=List[Movie])
def get_top_rated(limit: int = Query(12, ge=1, le=30)):
    return recommender.get_top_rated(top_n=limit)


@app.get("/movies/top10", response_model=List[Movie])
def get_top10(region: str = Query("all")):
    """Get Netflix-style Top 10 ranked movies for any region"""
    return recommender.get_top10_movies(region=region)


@app.get("/movies/discover", response_model=List[Movie])
def discover_movies(
    genre: Optional[str] = Query(None),
    region: Optional[str] = Query(None),
    min_rating: Optional[float] = Query(None, ge=0, le=10),
    sort: str = Query("rating"),
    limit: int = Query(48, ge=1, le=120),
):
    """Multi-filter movie explorer across all cinemas and genres"""
    return recommender.get_discover_movies(
        genre=genre,
        region=region,
        min_rating=min_rating,
        sort=sort,
        limit=limit,
    )


@app.get("/movies/regional/{region}", response_model=List[Movie])
def get_regional(region: str):
    valid = set(ALL_REGIONS) | {"all"}
    if region.lower() not in valid:
        raise HTTPException(status_code=400, detail=f"Region must be one of: {', '.join(sorted(valid))}")
    return recommender.get_regional_movies(region)


@app.get("/movies/genre/{genre}", response_model=List[Movie])
def get_by_genre(genre: str, limit: int = Query(12, ge=1, le=40)):
    return recommender.get_movies_by_genre(genre, limit)


@app.get("/movies/search", response_model=List[SearchResult])
def search(
    query: str = Query(..., min_length=1),
    limit: int = Query(16, ge=1, le=30),
    include_omdb: bool = Query(True),
):
    return recommender.search_movies(query, limit=limit, include_omdb=include_omdb)


@app.get("/movies/imdb/{imdb_id}", response_model=MovieDetail)
def get_movie_by_imdb(imdb_id: str):
    movie = recommender.get_movie_by_imdb_id(imdb_id)
    if not movie:
        raise HTTPException(status_code=404, detail="Movie not found")
    return movie


@app.get("/movies/imdb/{imdb_id}/similar", response_model=List[Recommendation])
def get_similar_by_imdb(imdb_id: str, limit: int = Query(6, ge=1, le=12)):
    movie = recommender.get_movie_by_imdb_id(imdb_id)
    if not movie:
        return []
    return recommender.get_similar_by_genres(movie.get("genres", []), exclude_imdb_id=imdb_id, top_n=limit)


@app.get("/movies/editorial")
def get_movie_editorial(
    movie_id: Optional[int] = Query(None),
    imdb_id: Optional[str] = Query(None),
):
    """Get or generate professional critic tagline, synopsis, highlights & mood tags"""
    movie = None
    if imdb_id:
        movie = recommender.get_movie_by_imdb_id(imdb_id)
    elif movie_id is not None:
        movie = recommender.get_movie_by_id(movie_id)
    if not movie:
        raise HTTPException(status_code=404, detail="Movie not found")
    cache_key = movie.get("imdbId") or f"id_{movie.get('movieId')}"
    return get_editorial_description(
        cache_key=cache_key,
        title=movie.get("title", ""),
        year=movie.get("year"),
        genres=movie.get("genres"),
        director=movie.get("director"),
        actors=movie.get("actors"),
        overview=movie.get("overview"),
        language=movie.get("language"),
    )


@app.get("/movies/{movie_id}", response_model=MovieDetail)
def get_movie(movie_id: int):
    movie = recommender.get_movie_by_id(movie_id)
    if not movie:
        raise HTTPException(status_code=404, detail="Movie not found")
    return movie


@app.get("/recommendations/content/{movie_id}", response_model=List[Recommendation])
def get_content_recs(movie_id: int, limit: int = Query(10, ge=1, le=20)):
    return recommender.get_content_recommendations(movie_id, limit)


@app.get("/recommendations/hybrid/{movie_id}", response_model=List[Recommendation])
def get_hybrid_recs(movie_id: int, limit: int = Query(6, ge=1, le=20)):
    return recommender.get_hybrid_recommendations(movie_id, limit)


class RecommendationRequest(BaseModel):
    ratings: List[UserRating]


@app.post("/recommendations/personalized", response_model=List[Recommendation])
def get_personalized(req: RecommendationRequest = Body(...)):
    return recommender.get_user_personalized_recommendations([r.dict() for r in req.ratings])


@app.get("/genres", response_model=List[str])
def get_genres():
    return recommender.get_available_genres()


@app.get("/evaluate")
def evaluate():
    from .evaluate import get_evaluation_metrics
    return get_evaluation_metrics()


class MoodRequest(BaseModel):
    query: str = Field(..., min_length=2)
    language: Optional[str] = "auto"
    region: Optional[str] = "all"
    occasion: Optional[str] = None


@app.post("/ai/mood", response_model=Dict[str, Any])
def ai_mood_match(req: MoodRequest):
    return get_mood_recommendations(
        req.query,
        req.language,
        recommender=recommender,
        region=req.region or "all",
        occasion=req.occasion,
    )


class ChatMessage(BaseModel):
    sender: str
    text: str
    movies: Optional[List[Dict[str, Any]]] = None


class ChatRequest(BaseModel):
    message: str
    language: Optional[str] = "auto"
    history: Optional[List[ChatMessage]] = None


@app.post("/ai/chat", response_model=Dict[str, Any])
def ai_chat(req: ChatRequest):
    context = [m.dict() for m in req.history] if req.history else []
    return get_chat_response(req.message, context, language=req.language, recommender=recommender)


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("backend.app.main:app", host="0.0.0.0", port=8000, reload=True)

from fastapi import FastAPI, Query, HTTPException, Body
from pydantic import BaseModel, Field
from typing import List, Optional, Dict, Any
from .recommender import MovieRecommender
from .ai import get_mood_recommendations, get_chat_response, set_recommender

app = FastAPI(title="Movie Discovery API", version="1.0.0")
recommender = MovieRecommender()
set_recommender(recommender)

# Models
class Movie(BaseModel):
    movieId: int
    title: str
    genres: List[str]
    tmdbId: int = 0

class MovieDetail(Movie):
    overview: Optional[str] = None
    release_date: Optional[str] = None
    vote_average: Optional[float] = None
    poster_path: Optional[str] = None
    backdrop_path: Optional[str] = None
    why_this: Optional[str] = None

class Recommendation(MovieDetail):
    pass

class UserRating(BaseModel):
    movieId: int
    rating: float = Field(..., ge=0.5, le=5.0)

class SearchResult(BaseModel):
    movieId: int
    title: str
    genres: List[str]

# Endpoints
@app.get("/movies/popular", response_model=List[Movie])
def get_popular():
    """Get most popular movies"""
    return recommender.get_popularity_recommendations()

@app.get("/movies/top-rated", response_model=List[Movie])
def get_top_rated():
    """Get highest rated movies"""
    return recommender.get_top_rated()

@app.get("/movies/genre/{genre}", response_model=List[Movie])
def get_by_genre(genre: str, limit: int = Query(10, ge=1, le=50)):
    """Get movies by genre"""
    return recommender.get_movies_by_genre(genre, limit)

@app.get("/movies/search", response_model=List[SearchResult])
def search(query: str = Query(..., min_length=1), limit: int = Query(10, ge=1, le=50)):
    """Search movies by title"""
    return recommender.search_movies(query, limit)

@app.get("/movies/{movie_id}", response_model=MovieDetail)
def get_movie(movie_id: int):
    """Get movie details by ID"""
    movie = recommender.get_movie_by_id(movie_id)
    if not movie:
        raise HTTPException(status_code=404, detail="Movie not found")
    return movie

@app.get("/recommendations/content/{movie_id}", response_model=List[Recommendation])
def get_content_recs(movie_id: int, limit: int = Query(10, ge=1, le=20)):
    """Get content-based recommendations"""
    return recommender.get_content_recommendations(movie_id, limit)

@app.get("/recommendations/hybrid/{movie_id}", response_model=List[Recommendation])
def get_hybrid_recs(movie_id: int, limit: int = Query(10, ge=1, le=20)):
    """Get hybrid recommendations (content + collaborative)"""
    return recommender.get_hybrid_recommendations(movie_id, limit)

class RecommendationRequest(BaseModel):
    ratings: List[UserRating]

@app.post("/recommendations/personalized", response_model=List[Recommendation])
def get_personalized(req: RecommendationRequest = Body(...)):
    """Get personalized recommendations based on user ratings"""
    return recommender.get_user_personalized_recommendations([r.dict() for r in req.ratings])

@app.get("/genres", response_model=List[str])
def get_genres():
    """Get all available genres"""
    all_genres = set()
    for genre_str in recommender.movies_full['genres']:
        genres = genre_str.split('|')
        all_genres.update(genres)
    return sorted(list(all_genres))

@app.get("/evaluate")
def evaluate():
    """Get model evaluation metrics"""
    from .evaluate import get_evaluation_metrics
    return get_evaluation_metrics()


class MoodRequest(BaseModel):
    query: str = Field(..., min_length=3)
    language: Optional[str] = "auto"


@app.post("/ai/mood", response_model=Dict[str, Any])
def ai_mood_match(req: MoodRequest):
    """Get mood-based recommendations from AI"""
    return get_mood_recommendations(req.query, req.language, recommender=recommender)


class ChatMessage(BaseModel):
    sender: str
    text: str
    movies: Optional[List[Dict[str, Any]]] = None


class ChatRequest(BaseModel):
    message: str
    history: Optional[List[ChatMessage]] = None


@app.post("/ai/chat", response_model=Dict[str, Any])
def ai_chat(req: ChatRequest):
    """Get conversational AI response"""
    context = [m.dict() for m in req.history] if req.history else []
    response = get_chat_response(req.message, context)
    return {"response": response}

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("backend.app.main:app", host="0.0.0.0", port=8000, reload=True)
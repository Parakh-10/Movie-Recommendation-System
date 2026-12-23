from fastapi.testclient import TestClient
from backend.app.main import app

client = TestClient(app)

def test_get_popular():
    response = client.get("/movies/popular")
    assert response.status_code == 200
    data = response.json()
    assert isinstance(data, list)
    assert len(data) > 0
    assert "movieId" in data[0]
    assert "title" in data[0]

def test_search_movies():
    response = client.get("/movies/search?query=Toy")
    assert response.status_code == 200
    data = response.json()
    assert isinstance(data, list)

def test_get_genres():
    response = client.get("/genres")
    assert response.status_code == 200
    data = response.json()
    assert isinstance(data, list)
    assert len(data) > 0

def test_evaluate():
    response = client.get("/evaluate")
    assert response.status_code == 200
    data = response.json()
    assert "precision_at_10" in data

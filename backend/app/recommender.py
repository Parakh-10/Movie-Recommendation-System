import pandas as pd
import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity
from scipy.sparse import csr_matrix
import os

DEFAULT_DATA_PATH = os.path.join(
    os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
    'data',
    'ml-latest-small',
)

class MovieRecommender:
    def __init__(self, data_path=None):
        data_path = data_path or DEFAULT_DATA_PATH
        self.data_path = data_path
        self.movies = pd.read_csv(os.path.join(data_path, 'movies.csv'), dtype={'movieId': np.int32, 'title': 'string', 'genres': 'string'})
        self.ratings = pd.read_csv(os.path.join(data_path, 'ratings.csv'), dtype={'userId': np.int32, 'movieId': np.int32, 'rating': np.float32})
        self.links = pd.read_csv(os.path.join(data_path, 'links.csv'), dtype={'movieId': np.int32, 'tmdbId': 'Int32'})
        self.tags = pd.read_csv(os.path.join(data_path, 'tags.csv'), dtype={'userId': np.int32, 'movieId': np.int32, 'tag': 'string'}) if os.path.exists(os.path.join(data_path, 'tags.csv')) else pd.DataFrame(columns=['userId', 'movieId', 'tag', 'timestamp'])

        # Prepare tmdbId lookup
        self.links['tmdbId'] = self.links['tmdbId'].fillna(0).astype(int)
        self.movies = self.movies.merge(self.links[['movieId', 'tmdbId']], on='movieId', how='left')
        self.movies['tmdbId'] = self.movies['tmdbId'].fillna(0).astype(int)

        # 1. Prepare Content-Based Matrix (Genres + Tags)
        # Aggregate tags per movie
        tags_grouped = self.tags.groupby('movieId')['tag'].apply(lambda x: ' '.join(str(v) for v in x)).reset_index()
        self.movies_full = self.movies.merge(tags_grouped, on='movieId', how='left')
        self.movies_full['tag'] = self.movies_full['tag'].fillna('')

        # Clean genres
        self.movies_full['genres_clean'] = self.movies_full['genres'].str.replace('|', ' ', regex=False)
        self.movies_full['content_soup'] = self.movies_full['genres_clean'] + ' ' + self.movies_full['tag']

        self.tfidf = TfidfVectorizer(stop_words='english', max_features=2000)
        self.tfidf_matrix = self.tfidf.fit_transform(self.movies_full['content_soup'])
        # Don't precompute full cosine_sim matrix (too large). Compute on-demand.

        # Map movieId to index
        self.movieId_to_idx = {movieId: idx for idx, movieId in enumerate(self.movies_full['movieId'])}
        self.idx_to_movieId = {idx: movieId for idx, movieId in enumerate(self.movies_full['movieId'])}

        # 2. Prepare Collaborative Filtering Matrix (User-Item Matrix)
        # Filter movies with at least 10 ratings to reduce matrix size
        rating_counts = self.ratings.groupby('movieId').size()
        valid_movie_ids = rating_counts[rating_counts >= 10].index.tolist()

        user_ids = self.ratings['userId'].unique()
        movie_ids = [m for m in self.movies_full['movieId'].unique() if m in valid_movie_ids]

        self.user2idx = {u: i for i, u in enumerate(user_ids)}
        self.movie2cf_idx = {m: i for i, m in enumerate(movie_ids)}
        self.cf_idx2movie = {i: m for i, m in enumerate(movie_ids)}

        # Filter ratings to existing movies
        valid_ratings = self.ratings[self.ratings['movieId'].isin(self.movie2cf_idx)]

        rows = valid_ratings['userId'].map(self.user2idx)
        cols = valid_ratings['movieId'].map(self.movie2cf_idx)

        self.user_item_matrix = csr_matrix((valid_ratings['rating'], (rows, cols)), shape=(len(user_ids), len(movie_ids)))

        # Item-based Cosine Similarity Matrix - compute on-demand or use reduced approach
        # Don't precompute full item-item similarity (too large: 9742x9742)
        # We'll compute collaborative similarities on-demand instead
        self.item_item_sim = None

    def _format_movies(self, df_subset):
        results = []
        for _, row in df_subset.iterrows():
            results.append({
                "movieId": int(row['movieId']),
                "title": str(row['title']),
                "genres": str(row['genres']).split('|') if isinstance(row['genres'], str) else [],
                "tmdbId": int(row['tmdbId']) if 'tmdbId' in row and not pd.isna(row['tmdbId']) else 0
            })
        return results

    def get_popularity_recommendations(self, top_n=10):
        # Bayesian average or simple rating count * mean
        stats = self.ratings.groupby('movieId').agg(
            count=('rating', 'count'),
            mean=('rating', 'mean')
        )
        C = stats['mean'].mean()
        m = 30 # minimum threshold
        stats['score'] = (stats['count'] / (stats['count'] + m) * stats['mean']) + (m / (stats['count'] + m) * C)

        top_ids = stats.sort_values('score', ascending=False).head(top_n).index
        top_movies = self.movies_full[self.movies_full['movieId'].isin(top_ids)]
        # maintain sort order
        top_movies = top_movies.set_index('movieId').loc[top_ids].reset_index()
        return self._format_movies(top_movies)

    def get_top_rated(self, top_n=10):
        stats = self.ratings.groupby('movieId').agg(
            count=('rating', 'count'),
            mean=('rating', 'mean')
        )
        # Filter at least 50 ratings
        top_ids = stats[stats['count'] >= 50].sort_values('mean', ascending=False).head(top_n).index
        top_movies = self.movies_full[self.movies_full['movieId'].isin(top_ids)]
        top_movies = top_movies.set_index('movieId').loc[top_ids].reset_index()
        return self._format_movies(top_movies)

    def get_movies_by_genre(self, genre, top_n=10):
        stats = self.ratings.groupby('movieId').agg(
            count=('rating', 'count'),
            mean=('rating', 'mean')
        )
        genre_movies = self.movies_full[self.movies_full['genres'].str.contains(genre, case=False, na=False)]
        genre_stats = stats.loc[stats.index.isin(genre_movies['movieId'])]
        top_ids = genre_stats[genre_stats['count'] >= 10].sort_values('mean', ascending=False).head(top_n).index
        top_movies = self.movies_full[self.movies_full['movieId'].isin(top_ids)]
        return self._format_movies(top_movies)

    def get_content_recommendations(self, movie_id, top_n=10):
        if movie_id not in self.movieId_to_idx:
            return []
        idx = self.movieId_to_idx[movie_id]
        # Compute cosine similarity on-demand for this movie only
        sim_scores = list(enumerate(cosine_similarity(self.tfidf_matrix[idx:idx+1], self.tfidf_matrix).ravel()))
        sim_scores = sorted(sim_scores, key=lambda x: x[1], reverse=True)

        # Get target movie details for "Why this?"
        target_movie = self.movies_full.iloc[idx]
        target_genres = set(target_movie['genres_clean'].split())
        target_tags = set(target_movie['tag'].split())

        recs = []
        for i in sim_scores[1:top_n+5]: # Fetch extra to account for exact matches
            m_idx = i[0]
            m_row = self.movies_full.iloc[m_idx]
            if m_row['movieId'] == movie_id:
                continue

            # Generate "Why this?" reason
            m_genres = set(m_row['genres_clean'].split())
            m_tags = set(m_row['tag'].split())
            common_genres = list(target_genres & m_genres)
            common_tags = list(target_tags & m_tags)

            why_parts = []
            if common_genres:
                why_parts.append(f"shared genres ({', '.join(common_genres[:2])})")
            if common_tags:
                why_parts.append(f"similar themes ({', '.join(common_tags[:2])})")

            reason = f"Recommended based on {' and '.join(why_parts)}" if why_parts else "Similar overall content profile"

            rec_obj = self._format_movies(pd.DataFrame([m_row]))[0]
            rec_obj['why_this'] = reason
            recs.append(rec_obj)
            if len(recs) == top_n:
                break

        return recs

    def get_collaborative_recommendations(self, movie_id, top_n=10):
        if movie_id not in self.movie2cf_idx:
            return []
        cf_idx = self.movie2cf_idx[movie_id]

        # Get similarity row - compute on-demand for this movie only
        # Using cosine similarity of the single movie's column against all movies
        movie_vec = self.user_item_matrix[:, cf_idx:cf_idx+1].T
        sim_scores = cosine_similarity(movie_vec, self.user_item_matrix.T, dense_output=False).toarray().ravel()
        similar_indices = np.argsort(-sim_scores)

        recs = []
        for idx in similar_indices:
            m_id = self.cf_idx2movie[idx]
            if m_id == movie_id:
                continue
            m_row = self.movies_full[self.movies_full['movieId'] == m_id].iloc[0]
            rec_obj = self._format_movies(pd.DataFrame([m_row]))[0]
            rec_obj['why_this'] = f"Users who liked the source movie also liked this"
            recs.append(rec_obj)
            if len(recs) == top_n:
                break
        return recs

    def get_hybrid_recommendations(self, movie_id, top_n=10):
        # Combine Content and Item-Collaborative filtering scores
        if movie_id not in self.movieId_to_idx or movie_id not in self.movie2cf_idx:
            return self.get_content_recommendations(movie_id, top_n)

        c_idx = self.movieId_to_idx[movie_id]
        cf_idx = self.movie2cf_idx[movie_id]

        # Compute content similarity on-demand
        content_sim = cosine_similarity(self.tfidf_matrix[c_idx:c_idx+1], self.tfidf_matrix).ravel()

        # Compute collaborative similarity on-demand
        movie_vec = self.user_item_matrix[:, cf_idx:cf_idx+1].T
        cf_sim = cosine_similarity(movie_vec, self.user_item_matrix.T, dense_output=False).toarray().ravel()

        # Normalize and combine
        hybrid_scores = {}
        for m_id, idx in self.movieId_to_idx.items():
            if m_id == movie_id:
                continue
            c_score = content_sim[idx]
            cf_score = cf_sim[self.movie2cf_idx[m_id]] if m_id in self.movie2cf_idx else 0

            # 50/50 weighted combination
            hybrid_scores[m_id] = 0.5 * c_score + 0.5 * cf_score

        sorted_ids = sorted(hybrid_scores.items(), key=lambda x: x[1], reverse=True)[:top_n]
        top_ids = [x[0] for x in sorted_ids]

        top_movies = self.movies_full[self.movies_full['movieId'].isin(top_ids)]
        top_movies = top_movies.set_index('movieId').loc[top_ids].reset_index()

        formatted = self._format_movies(top_movies)
        for f in formatted:
            f['why_this'] = "Blended match based on content similarity and viewer behavior patterns"
        return formatted

    def get_user_personalized_recommendations(self, user_ratings, top_n=10):
        """
        user_ratings: list of dicts [{'movieId': 1, 'rating': 4.5}]
        Generate personalized 'For You' list based on user ratings
        """
        if not user_ratings:
            return self.get_popularity_recommendations(top_n)

        # Get movies rated >= 3.5
        liked_ids = [r['movieId'] for r in user_ratings if r['rating'] >= 3.5]
        if not liked_ids:
            return self.get_popularity_recommendations(top_n)

        # Aggregate recommendations from liked movies
        candidate_scores = {}
        for m_id in liked_ids:
            recs = self.get_hybrid_recommendations(m_id, top_n=5)
            for r in recs:
                rid = r['movieId']
                if rid in liked_ids:
                    continue
                candidate_scores[rid] = candidate_scores.get(rid, 0) + 1

        sorted_ids = sorted(candidate_scores.items(), key=lambda x: x[1], reverse=True)[:top_n]
        if not sorted_ids:
            return self.get_popularity_recommendations(top_n)

        top_ids = [x[0] for x in sorted_ids]
        top_movies = self.movies_full[self.movies_full['movieId'].isin(top_ids)]
        formatted = self._format_movies(top_movies)
        for f in formatted:
            f['why_this'] = "Matched with movies you rated highly"
        return formatted

    def search_movies(self, query, limit=10):
        if not query:
            return []
        matches = self.movies_full[self.movies_full['title'].str.contains(query, case=False, na=False)].head(limit)
        return self._format_movies(matches)

    def get_movie_by_id(self, movie_id):
        m = self.movies_full[self.movies_full['movieId'] == movie_id]
        if m.empty:
            return None
        return self._format_movies(m)[0]

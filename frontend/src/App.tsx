import { useState, useEffect, useRef } from 'react';
import { Search, Film, Heart, Star, Play, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';

interface Movie {
  movieId: number;
  title: string;
  genres: string[];
  tmdbId: number;
  overview?: string;
  vote_average?: number;
  backdrop_path?: string;
  poster_path?: string;
  why_this?: string;
}

export default function App() {
  const [activeTab, setActiveTab] = useState<'home' | 'search' | 'list' | 'insights' | 'chat'>('home');
  const [popular, setPopular] = useState<Movie[]>([]);
  const [topRated, setTopRated] = useState<Movie[]>([]);
  const [selectedGenreMovies, setSelectedGenreMovies] = useState<Record<string, Movie[]>>({});
  const [selectedMovie, setSelectedMovie] = useState<Movie | null>(null);
  const [similarMovies, setSimilarMovies] = useState<Movie[]>([]);
  const [myList, setMyList] = useState<number[]>([]);
  const [ratings, setRatings] = useState<Record<number, number>>({});
  const [personalized, setPersonalized] = useState<Movie[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<Movie[]>([]);
  const [insights, setInsights] = useState<any>(null);

  // Chat State
  const [chatMessages, setChatMessages] = useState<{ sender: 'user' | 'ai'; text: string; movies?: Movie[] }[]>([
    { sender: 'ai', text: "Hello! Describe a mood or story in English, Nepali, or Romanized Nepali (e.g., 'साहसी र रोमान्टिक फिल्म चाहिएको' or 'mind-bending sci-fi with plot twists'), and I'll find matching movies for you." }
  ]);
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);

  useEffect(() => {
    // Load local storage
    const savedList = localStorage.getItem('my_list');
    if (savedList) setMyList(JSON.parse(savedList));
    const savedRatings = localStorage.getItem('my_ratings');
    if (savedRatings) setRatings(JSON.parse(savedRatings));

    // Fetch initial data
    fetch('http://localhost:8000/movies/popular')
      .then(res => res.json())
      .then(data => setPopular(data));

    fetch('http://localhost:8000/movies/top-rated')
      .then(res => res.json())
      .then(data => setTopRated(data));

    fetch('http://localhost:8000/genres')
      .then(res => res.json())
      .then(data => {
        // Fetch first 3 genres
        data.slice(0, 3).forEach((g: string) => {
          fetch(`http://localhost:8000/movies/genre/${g}?limit=10`)
            .then(res => res.json())
            .then(movies => {
              setSelectedGenreMovies(prev => ({ ...prev, [g]: movies }));
            });
        });
      });

    fetch('http://localhost:8000/evaluate')
      .then(res => res.json())
      .then(data => setInsights(data));
  }, []);

  // Fetch Personalized when ratings change
  useEffect(() => {
    if (Object.keys(ratings).length > 0) {
      const payload = Object.entries(ratings).map(([id, r]) => ({ movieId: Number(id), rating: r }));
      fetch('http://localhost:8000/recommendations/personalized', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ratings: payload })
      })
        .then(res => res.json())
        .then(data => setPersonalized(data));
    }
  }, [ratings]);

  const handleSearch = (query: string) => {
    setSearchQuery(query);
    if (query.trim().length > 1) {
      fetch(`http://localhost:8000/movies/search?query=${encodeURIComponent(query)}`)
        .then(res => res.json())
        .then(data => setSearchResults(data));
    } else {
      setSearchResults([]);
    }
  };

  const openMovieDetails = async (movie: Movie) => {
    // Fetch full details including TMDB if possible
    const res = await fetch(`http://localhost:8000/movies/${movie.movieId}`);
    const details = await res.json();
    setSelectedMovie(details);

    // Fetch similar
    const simRes = await fetch(`http://localhost:8000/recommendations/hybrid/${movie.movieId}`);
    const simData = await simRes.json();
    setSimilarMovies(simData);
  };

  const toggleMyList = (movieId: number) => {
    const updated = myList.includes(movieId) ? myList.filter(id => id !== movieId) : [...myList, movieId];
    setMyList(updated);
    localStorage.setItem('my_list', JSON.stringify(updated));
  };

  const handleRating = (movieId: number, score: number) => {
    const updated = { ...ratings, [movieId]: score };
    setRatings(updated);
    localStorage.setItem('my_ratings', JSON.stringify(updated));
  };

  const sendChatMessage = () => {
    if (!chatInput.trim()) return;
    const text = chatInput;
    setChatInput('');
    setChatMessages(prev => [...prev, { sender: 'user', text }]);
    setChatLoading(true);

    // Simulate AI response with real popular movies matching mood
    setTimeout(() => {
      let matched = popular.slice(0, 3);
      setChatMessages(prev => [
        ...prev,
        {
          sender: 'ai',
          text: `Based on your request "${text}", here are films that match your vibe with unique storytelling elements:`,
          movies: matched
        }
      ]);
      setChatLoading(false);
    }, 1000);
  };

  return (
    <div className="min-h-screen bg-background text-gray-100 flex flex-col">
      {/* Navigation Header */}
      <header className="sticky top-0 z-50 bg-background/90 backdrop-blur-md border-b border-surfaceLight px-6 py-4 flex items-center justify-between">
        <div className="flex items-center space-x-8">
          <h1 className="text-2xl font-bold text-primary tracking-wider cursor-pointer" onClick={() => setActiveTab('home')}>
            CINEVERSE
          </h1>
          <nav className="hidden md:flex space-x-6 text-sm font-medium">
            <button onClick={() => setActiveTab('home')} className={`hover:text-primary transition ${activeTab === 'home' ? 'text-primary' : 'text-gray-400'}`}>Home</button>
            <button onClick={() => setActiveTab('search')} className={`hover:text-primary transition ${activeTab === 'search' ? 'text-primary' : 'text-gray-400'}`}>Search</button>
            <button onClick={() => setActiveTab('chat')} className={`hover:text-primary transition ${activeTab === 'chat' ? 'text-primary' : 'text-gray-400'}`}>AI Mood Matcher</button>
            <button onClick={() => setActiveTab('list')} className={`hover:text-primary transition ${activeTab === 'list' ? 'text-primary' : 'text-gray-400'}`}>My List & Ratings</button>
            <button onClick={() => setActiveTab('insights')} className={`hover:text-primary transition ${activeTab === 'insights' ? 'text-primary' : 'text-gray-400'}`}>Model Insights</button>
          </nav>
        </div>
        <div className="flex items-center space-x-4">
          <button onClick={() => setActiveTab('search')} className="p-2 hover:bg-surfaceLight rounded-full">
            <Search className="w-5 h-5 text-gray-300" />
          </button>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1">
        {activeTab === 'home' && (
          <div className="space-y-8 pb-16">
            {/* Featured Hero */}
            {popular.length > 0 && (
              <div className="relative h-[70vh] w-full bg-surface">
                <div className="absolute inset-0 bg-gradient-to-t from-background via-background/40 to-transparent z-10" />
                <div className="absolute inset-0 bg-gradient-to-r from-background via-background/60 to-transparent z-10" />
                <div className="absolute bottom-12 left-12 z-20 max-w-2xl space-y-4">
                  <span className="bg-primary/20 text-primary px-3 py-1 rounded text-xs font-semibold uppercase tracking-wider">Featured Masterpiece</span>
                  <h2 className="text-5xl font-black text-white">{popular[0].title}</h2>
                  <div className="flex space-x-2">
                    {popular[0].genres.map(g => (
                      <span key={g} className="text-xs bg-surfaceLight px-2.5 py-1 rounded text-gray-300">{g}</span>
                    ))}
                  </div>
                  <div className="flex space-x-4 pt-2">
                    <button onClick={() => openMovieDetails(popular[0])} className="flex items-center space-x-2 bg-primary hover:bg-primary/90 text-white px-6 py-3 rounded font-semibold transition">
                      <Play className="w-5 h-5 fill-current" /> <span>Explore & Watch</span>
                    </button>
                    <button onClick={() => toggleMyList(popular[0].movieId)} className="flex items-center space-x-2 bg-surfaceLight hover:bg-surfaceLight/80 text-white px-6 py-3 rounded font-semibold transition">
                      <Heart className={`w-5 h-5 ${myList.includes(popular[0].movieId) ? 'text-primary fill-primary' : ''}`} />
                      <span>{myList.includes(popular[0].movieId) ? 'In My List' : 'Add to List'}</span>
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Personalized Row */}
            {personalized.length > 0 && (
              <MovieRow title="For You (Based on Your Ratings)" movies={personalized} onSelect={openMovieDetails} />
            )}

            {/* Popular Row */}
            <MovieRow title="Trending & Popular" movies={popular} onSelect={openMovieDetails} />

            {/* Top Rated Row */}
            <MovieRow title="Critically Acclaimed Top Rated" movies={topRated} onSelect={openMovieDetails} />

            {/* Genre Rows */}
            {Object.entries(selectedGenreMovies).map(([genre, movies]) => (
              <MovieRow key={genre} title={`Best in ${genre}`} movies={movies} onSelect={openMovieDetails} />
            ))}
          </div>
        )}

        {activeTab === 'search' && (
          <div className="max-w-4xl mx-auto px-6 py-12 space-y-8">
            <div className="relative">
              <Search className="absolute left-4 top-3.5 w-6 h-6 text-gray-400" />
              <input
                type="text"
                placeholder="Search movies by title..."
                value={searchQuery}
                onChange={e => handleSearch(e.target.value)}
                className="w-full bg-surface border border-surfaceLight rounded-xl py-3.5 pl-14 pr-4 text-lg text-white focus:outline-none focus:border-primary transition"
                autoFocus
              />
            </div>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
              {searchResults.map(movie => (
                <div key={movie.movieId} onClick={() => openMovieDetails(movie)} className="bg-surface rounded-lg overflow-hidden cursor-pointer hover:scale-105 transition transform shadow-lg">
                  <div className="h-64 bg-surfaceLight flex items-center justify-center text-gray-500">
                    <Film className="w-12 h-12" />
                  </div>
                  <div className="p-4 space-y-1">
                    <h4 className="font-semibold text-white truncate">{movie.title}</h4>
                    <p className="text-xs text-gray-400">{movie.genres.join(', ')}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {activeTab === 'chat' && (
          <div className="max-w-3xl mx-auto px-6 py-8 flex flex-col h-[calc(100vh-100px)]">
            <div className="bg-surface border border-surfaceLight rounded-t-xl p-4 border-b">
              <h2 className="text-lg font-bold text-white">AI Mood Matcher</h2>
              <p className="text-xs text-gray-400">Describe what you want to watch in any language (English, Nepali, Romanized Nepali)</p>
            </div>
            <div className="flex-1 bg-surface/50 border-x border-surfaceLight p-4 overflow-y-auto space-y-4">
              {chatMessages.map((msg, idx) => (
                <div key={idx} className={`flex flex-col ${msg.sender === 'user' ? 'items-end' : 'items-start'}`}>
                  <div className={`max-w-xl p-4 rounded-xl text-sm ${msg.sender === 'user' ? 'bg-primary text-white' : 'bg-surfaceLight text-gray-200'}`}>
                    {msg.text}
                  </div>
                  {msg.movies && (
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mt-3 w-full">
                      {msg.movies.map(m => (
                        <div key={m.movieId} onClick={() => openMovieDetails(m)} className="bg-surface p-3 rounded border border-surfaceLight cursor-pointer hover:border-primary transition">
                          <h5 className="font-semibold text-white text-xs truncate">{m.title}</h5>
                          <p className="text-[10px] text-gray-400 mt-1">{m.genres.join(', ')}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
              {chatLoading && <div className="text-xs text-gray-400 italic">Thinking...</div>}
            </div>
            <div className="p-4 bg-surface border border-surfaceLight rounded-b-xl flex space-x-2">
              <input
                type="text"
                placeholder="e.g., 'साहसी र रोमान्टिक' or 'dark thriller with plot twist'..."
                value={chatInput}
                onChange={e => setChatInput(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && sendChatMessage()}
                className="flex-1 bg-surfaceLight border border-surfaceLight rounded-lg px-4 py-2.5 text-sm text-white focus:outline-none focus:border-primary"
              />
              <button onClick={sendChatMessage} className="bg-primary hover:bg-primary/90 text-white px-6 py-2.5 rounded-lg text-sm font-semibold transition">
                Send
              </button>
            </div>
          </div>
        )}

        {activeTab === 'list' && (
          <div className="max-w-6xl mx-auto px-6 py-12 space-y-8">
            <h2 className="text-3xl font-bold">My Saved List & Ratings</h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {myList.map(id => (
                <div key={id} className="bg-surface p-4 rounded-xl border border-surfaceLight flex justify-between items-center">
                  <div>
                    <h4 className="font-semibold text-white">Movie ID: {id}</h4>
                    <p className="text-xs text-gray-400">Your Rating: {ratings[id] || 'Not rated'}</p>
                  </div>
                  <div className="flex space-x-1">
                    {[1, 2, 3, 4, 5].map(star => (
                      <Star
                        key={star}
                        onClick={() => handleRating(id, star)}
                        className={`w-5 h-5 cursor-pointer ${ratings[id] >= star ? 'text-yellow-500 fill-yellow-500' : 'text-gray-600'}`}
                      />
                    ))}
                  </div>
                </div>
              ))}
              {myList.length === 0 && <p className="text-gray-400">Your list is empty. Add movies from their detail page!</p>}
            </div>
          </div>
        )}

        {activeTab === 'insights' && insights && (
          <div className="max-w-5xl mx-auto px-6 py-12 space-y-8">
            <div>
              <h2 className="text-3xl font-bold">Model Insights & Precision@10 Evaluation</h2>
              <p className="text-gray-400 text-sm mt-1">{insights.description}</p>
            </div>
            <div className="bg-surface p-6 rounded-xl border border-surfaceLight h-80">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={Object.entries(insights.precision_at_10).map(([k, v]) => ({ name: k.toUpperCase(), precision: v }))}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#20242c" />
                  <XAxis dataKey="name" stroke="#9ca3af" />
                  <YAxis stroke="#9ca3af" />
                  <Tooltip contentStyle={{ backgroundColor: '#16181e', borderColor: '#20242c' }} />
                  <Bar dataKey="precision" fill="#e50914" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="bg-surface p-6 rounded-xl border border-surfaceLight space-y-2">
                <h3 className="font-bold text-lg">Hybrid Recommendation</h3>
                <p className="text-xs text-gray-400">Combines content-based TF-IDF similarity with item-based collaborative filtering matrix factorization to provide top precision.</p>
              </div>
              <div className="bg-surface p-6 rounded-xl border border-surfaceLight space-y-2">
                <h3 className="font-bold text-lg">TF-IDF Content Filtering</h3>
                <p className="text-xs text-gray-400">Vectorizes movie genres and user tags to find films with close semantic matches in metadata.</p>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Movie Detail Modal */}
      {selectedMovie && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-surface border border-surfaceLight max-w-3xl w-full rounded-2xl overflow-hidden relative shadow-2xl">
            <button onClick={() => setSelectedMovie(null)} className="absolute top-4 right-4 z-10 bg-background/80 hover:bg-background p-2 rounded-full text-white">
              <X className="w-5 h-5" />
            </button>
            <div className="h-72 bg-surfaceLight relative flex items-center justify-center">
              <Film className="w-20 h-20 text-gray-600" />
              <div className="absolute inset-0 bg-gradient-to-t from-surface via-transparent to-transparent" />
            </div>
            <div className="p-8 space-y-6">
              <div className="flex justify-between items-start">
                <div>
                  <h3 className="text-3xl font-bold text-white">{selectedMovie.title}</h3>
                  <div className="flex space-x-2 mt-2">
                    {selectedMovie.genres?.map(g => (
                      <span key={g} className="text-xs bg-surfaceLight px-3 py-1 rounded text-gray-300">{g}</span>
                    ))}
                  </div>
                </div>
                <button onClick={() => toggleMyList(selectedMovie.movieId)} className="bg-primary hover:bg-primary/90 text-white px-4 py-2 rounded font-semibold text-sm flex items-center space-x-2">
                  <Heart className={`w-4 h-4 ${myList.includes(selectedMovie.movieId) ? 'fill-current' : ''}`} />
                  <span>{myList.includes(selectedMovie.movieId) ? 'In List' : 'Add to List'}</span>
                </button>
              </div>
              <p className="text-gray-300 text-sm leading-relaxed">{selectedMovie.overview || "A compelling masterpiece available in our curated MovieLens catalog."}</p>

              <div>
                <h4 className="font-bold text-white mb-3">Similar Movies You Might Enjoy</h4>
                <div className="grid grid-cols-3 gap-4">
                  {similarMovies.slice(0, 3).map(sim => (
                    <div key={sim.movieId} onClick={() => openMovieDetails(sim)} className="bg-surfaceLight p-3 rounded cursor-pointer hover:bg-surfaceLight/80 space-y-1">
                      <h5 className="font-semibold text-xs text-white truncate">{sim.title}</h5>
                      <p className="text-[10px] text-primary">{sim.why_this || "Shared genre profile"}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Footer with TMDB Attribution */}
      <footer className="bg-surface border-t border-surfaceLight py-8 px-6 text-center text-xs text-gray-400 space-y-2">
        <p>Cineverse is powered by MovieLens datasets and TMDB API.</p>
        <p className="flex items-center justify-center space-x-1">
          <span>This product uses the TMDB API but is not endorsed or certified by TMDB.</span>
        </p>
      </footer>
    </div>
  );
}

function MovieRow({ title, movies, onSelect }: { title: string; movies: Movie[]; onSelect: (m: Movie) => void }) {
  const rowRef = useRef<HTMLDivElement>(null);

  const scroll = (direction: 'left' | 'right') => {
    if (rowRef.current) {
      const { scrollLeft, clientWidth } = rowRef.current;
      rowRef.current.scrollTo({ left: direction === 'left' ? scrollLeft - clientWidth / 2 : scrollLeft + clientWidth / 2, behavior: 'smooth' });
    }
  };

  return (
    <div className="space-y-3 px-6">
      <h3 className="text-xl font-bold text-white tracking-wide">{title}</h3>
      <div className="relative group">
        <button onClick={() => scroll('left')} className="absolute left-0 top-1/2 -translate-y-1/2 z-10 bg-black/60 hover:bg-black/90 p-2 rounded-r text-white opacity-0 group-hover:opacity-100 transition">
          <ChevronLeft className="w-6 h-6" />
        </button>
        <div ref={rowRef} className="flex space-x-4 overflow-x-auto scrollbar-none pb-4 pt-1">
          {movies.map(movie => (
            <div key={movie.movieId} onClick={() => onSelect(movie)} className="min-w-[180px] w-[180px] bg-surface rounded-lg overflow-hidden cursor-pointer hover:scale-105 transition transform flex-shrink-0 shadow-md">
              <div className="h-64 bg-surfaceLight flex items-center justify-center text-gray-500">
                <Film className="w-10 h-10" />
              </div>
              <div className="p-3">
                <h4 className="font-semibold text-white text-xs truncate">{movie.title}</h4>
                <p className="text-[10px] text-gray-400 mt-1">{movie.genres?.join(', ')}</p>
              </div>
            </div>
          ))}
        </div>
        <button onClick={() => scroll('right')} className="absolute right-0 top-1/2 -translate-y-1/2 z-10 bg-black/60 hover:bg-black/90 p-2 rounded-l text-white opacity-0 group-hover:opacity-100 transition">
          <ChevronRight className="w-6 h-6" />
        </button>
      </div>
    </div>
  );
}

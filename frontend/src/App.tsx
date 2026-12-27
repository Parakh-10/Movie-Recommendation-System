import { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
  Search,
  Film,
  Heart,
  Star,
  Play,
  ChevronLeft,
  ChevronRight,
  X,
  Clock,
  Globe,
  Award,
  Calendar,
  Sparkles,
  ExternalLink,
  Users,
  Clapperboard,
  DollarSign,
  Send,
  Bookmark,
  BarChart2,
  Home,
  Compass,
  Flame,
  MessageCircle,
  SlidersHorizontal,
  Mountain,
  Crown,
  Tv,
  ArrowUpRight,
} from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from 'recharts';

const API_BASE = 'http://localhost:8000';

interface Movie {
  movieId: number;
  title: string;
  year?: string;
  genres: string[];
  imdbId?: string;
  posterUrl?: string;
  region?: string;
  overview?: string;
  release_date?: string;
  runtime?: string;
  rated?: string;
  vote_average?: number;
  imdb_votes?: string;
  metascore?: string;
  director?: string;
  writer?: string;
  actors?: string[];
  language?: string;
  country?: string;
  awards?: string;
  box_office?: string;
  why_this?: string;
  match_score?: number;
}

interface EditorialProfile {
  tagline: string;
  synopsis: string;
  highlights: string[];
  mood_tags: string[];
  best_for: string;
}

interface CatalogStats {
  nepali: number;
  hindi: number;
  south: number;
  asian: number;
  curated_total: number;
  global_catalog: number;
  genres_count: number;
  cached_posters: number;
}

interface ChatMsg {
  sender: 'user' | 'ai';
  text: string;
  vibe?: string;
  movies?: Movie[];
  followups?: string[];
}

const REGION_META: Record<
  string,
  { label: string; short: string; icon: any; iconCls: string; cls: string }
> = {
  nepali: {
    label: 'Nepali Cinema',
    short: 'NP',
    icon: Mountain,
    iconCls: 'bg-rose-500/15 text-rose-400 border-rose-500/25',
    cls: 'bg-rose-500/15 text-rose-300 border border-rose-500/35',
  },
  hindi: {
    label: 'Hindi / Bollywood',
    short: 'HI',
    icon: Crown,
    iconCls: 'bg-amber-500/15 text-amber-400 border-amber-500/25',
    cls: 'bg-amber-500/15 text-amber-300 border border-amber-500/35',
  },
  south: {
    label: 'South Indian',
    short: 'SOUTH',
    icon: Flame,
    iconCls: 'bg-orange-500/15 text-orange-400 border-orange-500/25',
    cls: 'bg-orange-500/15 text-orange-300 border border-orange-500/35',
  },
  asian: {
    label: 'Korean & Anime',
    short: 'ASIA',
    icon: Tv,
    iconCls: 'bg-violet-500/15 text-violet-400 border-violet-500/25',
    cls: 'bg-violet-500/15 text-violet-300 border border-violet-500/35',
  },
  global: {
    label: 'Global Cinema',
    short: 'GL',
    icon: Globe,
    iconCls: 'bg-sky-500/15 text-sky-400 border-sky-500/25',
    cls: 'bg-sky-500/15 text-sky-300 border border-sky-500/35',
  },
};

function RegionBadge({ region, showLabel = true }: { region?: string; showLabel?: boolean }) {
  const meta = region ? REGION_META[region] : null;
  if (!meta) return null;
  const Icon = meta.icon;
  return (
    <span className={`inline-flex items-center space-x-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold backdrop-blur ${meta.cls}`}>
      <Icon className="w-3 h-3" />
      <span>{showLabel ? meta.label : meta.short}</span>
    </span>
  );
}

const QUICK_GENRES = [
  'All',
  'Drama',
  'Action',
  'Comedy',
  'Thriller',
  'Crime',
  'Romance',
  'Sci-Fi',
  'Adventure',
  'Mystery',
  'Horror',
  'Animation',
  'Biography',
  'Fantasy',
  'History',
];

const AI_OCCASIONS = [
  'Solo Night',
  'With Friends',
  'Family Time',
  'Date Night',
  'Late Night Thriller',
  'Feel Good',
  'Cry & Heal',
  'Mind-Bending',
];

function getTrailerUrl(movie: Movie) {
  const q = encodeURIComponent(`${movie.title} ${movie.year || ''} official trailer`);
  return `https://www.youtube.com/results?search_query=${q}`;
}

export default function App() {
  const [activeTab, setActiveTab] = useState<'home' | 'explore' | 'search' | 'ai' | 'list' | 'insights'>('home');
  const [regionFilter, setRegionFilter] = useState<'all' | 'nepali' | 'hindi' | 'south' | 'asian' | 'global'>('all');
  const [top10Region, setTop10Region] = useState<string>('all');

  // Data
  const [nepaliMovies, setNepaliMovies] = useState<Movie[]>([]);
  const [hindiMovies, setHindiMovies] = useState<Movie[]>([]);
  const [southMovies, setSouthMovies] = useState<Movie[]>([]);
  const [asianMovies, setAsianMovies] = useState<Movie[]>([]);
  const [featuredGlobal, setFeaturedGlobal] = useState<Movie[]>([]);
  const [popular, setPopular] = useState<Movie[]>([]);
  const [topRated, setTopRated] = useState<Movie[]>([]);
  const [top10, setTop10] = useState<Movie[]>([]);
  const [stats, setStats] = useState<CatalogStats | null>(null);
  const [loadingHome, setLoadingHome] = useState(true);
  const [heroIndex, setHeroIndex] = useState(0);

  // Explore / Genre Filter state
  const [exploreGenre, setExploreGenre] = useState<string>('All');
  const [exploreRegion, setExploreRegion] = useState<string>('all');
  const [exploreMinRating, setExploreMinRating] = useState<number>(0);
  const [exploreSort, setExploreSort] = useState<'rating' | 'newest' | 'title'>('rating');
  const [exploreMovies, setExploreMovies] = useState<Movie[]>([]);
  const [exploreLoading, setExploreLoading] = useState(false);

  // Modal
  const [selectedMovie, setSelectedMovie] = useState<Movie | null>(null);
  const [modalLoading, setModalLoading] = useState(false);
  const [similarMovies, setSimilarMovies] = useState<Movie[]>([]);
  const [editorial, setEditorial] = useState<EditorialProfile | null>(null);

  // My List & Ratings
  const [myListMovies, setMyListMovies] = useState<Record<number, Movie>>({});
  const [ratings, setRatings] = useState<Record<number, number>>({});
  const [personalized, setPersonalized] = useState<Movie[]>([]);

  // Search
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<Movie[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);

  // Insights
  const [insights, setInsights] = useState<any>(null);

  // AI Studio (Mood Matcher + Conversational Film Chat)
  const [aiMode, setAiMode] = useState<'mood' | 'chat'>('mood');
  const [aiRegion, setAiRegion] = useState<string>('all');
  const [aiOccasion, setAiOccasion] = useState<string>('');
  const [aiInput, setAiInput] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiMessages, setAiMessages] = useState<ChatMsg[]>([
    {
      sender: 'ai',
      text: "Namaste! Ma Cineverse AI hu — Nepali, Hindi/Bollywood, South Indian, Korean/Anime, ra Hollywood cinema expert. Afno mood wa occasion choose garnuhos, English / नेपाली / Romanized Nepali ma j sodhna manxa lekhnuhos!",
      followups: [
        'Best emotional Nepali drama',
        'High-energy South Indian action',
        'Mind-bending Korean & Hollywood thrillers',
        'ramro hasne hindi movie with friends',
      ],
    },
  ]);
  const chatEndRef = useRef<HTMLDivElement>(null);

  // Load saved list & ratings
  useEffect(() => {
    try {
      const savedMovies = localStorage.getItem('cineverse_list_movies');
      if (savedMovies) setMyListMovies(JSON.parse(savedMovies));
      const savedRatings = localStorage.getItem('my_ratings');
      if (savedRatings) setRatings(JSON.parse(savedRatings));
    } catch {
      // ignore corrupted storage
    }
  }, []);

  // Load initial home data in parallel
  useEffect(() => {
    setLoadingHome(true);
    Promise.all([
      fetch(`${API_BASE}/movies/regional/nepali`).then((r) => r.json()).catch(() => []),
      fetch(`${API_BASE}/movies/regional/hindi`).then((r) => r.json()).catch(() => []),
      fetch(`${API_BASE}/movies/regional/south`).then((r) => r.json()).catch(() => []),
      fetch(`${API_BASE}/movies/regional/asian`).then((r) => r.json()).catch(() => []),
      fetch(`${API_BASE}/movies/regional/featured_global`).then((r) => r.json()).catch(() => []),
      fetch(`${API_BASE}/movies/popular?limit=14`).then((r) => r.json()).catch(() => []),
      fetch(`${API_BASE}/movies/top-rated?limit=12`).then((r) => r.json()).catch(() => []),
      fetch(`${API_BASE}/stats`).then((r) => r.json()).catch(() => null),
      fetch(`${API_BASE}/evaluate`).then((r) => r.json()).catch(() => null),
    ])
      .then(([nep, hin, sth, asn, fgl, pop, top, st, ev]) => {
        setNepaliMovies(Array.isArray(nep) ? nep : []);
        setHindiMovies(Array.isArray(hin) ? hin : []);
        setSouthMovies(Array.isArray(sth) ? sth : []);
        setAsianMovies(Array.isArray(asn) ? asn : []);
        setFeaturedGlobal(Array.isArray(fgl) ? fgl : []);
        setPopular(Array.isArray(pop) ? pop : []);
        setTopRated(Array.isArray(top) ? top : []);
        if (st) setStats(st);
        if (ev) setInsights(ev);
      })
      .finally(() => setLoadingHome(false));
  }, []);

  // Fetch Top 10 whenever its region pill changes
  useEffect(() => {
    fetch(`${API_BASE}/movies/top10?region=${encodeURIComponent(top10Region)}`)
      .then((r) => r.json())
      .then((data) => setTop10(Array.isArray(data) ? data : []))
      .catch(() => {});
  }, [top10Region]);

  // Fetch Explore grid whenever filters change
  useEffect(() => {
    if (activeTab !== 'explore') return;
    setExploreLoading(true);
    const params = new URLSearchParams();
    if (exploreGenre !== 'All') params.set('genre', exploreGenre);
    if (exploreRegion !== 'all') params.set('region', exploreRegion);
    if (exploreMinRating > 0) params.set('min_rating', String(exploreMinRating));
    params.set('sort', exploreSort);
    params.set('limit', '60');

    fetch(`${API_BASE}/movies/discover?${params.toString()}`)
      .then((r) => r.json())
      .then((data) => setExploreMovies(Array.isArray(data) ? data : []))
      .catch(() => setExploreMovies([]))
      .finally(() => setExploreLoading(false));
  }, [activeTab, exploreGenre, exploreRegion, exploreMinRating, exploreSort]);

  // Personalized recommendations
  useEffect(() => {
    const entries = Object.entries(ratings).filter(([id]) => Number(id) < 900000);
    if (entries.length > 0) {
      const payload = entries.map(([id, r]) => ({ movieId: Number(id), rating: r }));
      fetch(`${API_BASE}/recommendations/personalized`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ratings: payload }),
      })
        .then((r) => r.json())
        .then((data) => {
          if (Array.isArray(data)) setPersonalized(data);
        })
        .catch(() => {});
    }
  }, [ratings]);

  // Escape key closes modal
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedMovie(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Featured Hero Spotlight mixing all 5 cinemas
  const heroMovies = useMemo(() => {
    const picks: Movie[] = [];
    if (featuredGlobal[0]) picks.push(featuredGlobal[0]); // Interstellar
    if (nepaliMovies[0]) picks.push(nepaliMovies[0]); // Purna Bahadur Ko Sarangi
    if (hindiMovies[0]) picks.push(hindiMovies[0]); // 12th Fail
    if (southMovies[0]) picks.push(southMovies[0]); // RRR
    if (asianMovies[0]) picks.push(asianMovies[0]); // Parasite
    if (popular[0]) picks.push(popular[0]); // Shawshank
    return picks.filter((m) => m && m.title);
  }, [featuredGlobal, nepaliMovies, hindiMovies, southMovies, asianMovies, popular]);

  const activeHero = heroMovies[heroIndex % Math.max(heroMovies.length, 1)];

  useEffect(() => {
    if (activeTab !== 'home' || selectedMovie || heroMovies.length <= 1) return;
    const timer = setInterval(() => {
      setHeroIndex((i) => (i + 1) % heroMovies.length);
    }, 8500);
    return () => clearInterval(timer);
  }, [activeTab, selectedMovie, heroMovies.length]);

  // Debounced live search
  useEffect(() => {
    const q = searchQuery.trim();
    if (q.length < 2) {
      setSearchResults([]);
      setSearchLoading(false);
      return;
    }
    setSearchLoading(true);
    const t = setTimeout(() => {
      fetch(`${API_BASE}/movies/search?query=${encodeURIComponent(q)}&limit=20&include_omdb=true`)
        .then((r) => r.json())
        .then((data) => setSearchResults(Array.isArray(data) ? data : []))
        .catch(() => setSearchResults([]))
        .finally(() => setSearchLoading(false));
    }, 350);
    return () => clearTimeout(t);
  }, [searchQuery]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [aiMessages, aiLoading]);

  const openMovieDetails = useCallback(async (movie: Movie) => {
    setSelectedMovie(movie);
    setSimilarMovies([]);
    setEditorial(null);
    setModalLoading(true);

    try {
      const detailUrl =
        movie.imdbId && movie.movieId >= 950000
          ? `${API_BASE}/movies/imdb/${movie.imdbId}`
          : `${API_BASE}/movies/${movie.movieId}`;

      const simUrl =
        movie.imdbId && movie.movieId >= 900000
          ? `${API_BASE}/movies/imdb/${movie.imdbId}/similar?limit=6`
          : `${API_BASE}/recommendations/hybrid/${movie.movieId}?limit=6`;

      const edUrl = movie.imdbId
        ? `${API_BASE}/movies/editorial?imdb_id=${encodeURIComponent(movie.imdbId)}`
        : `${API_BASE}/movies/editorial?movie_id=${movie.movieId}`;

      const [detailRes, simRes] = await Promise.all([
        fetch(detailUrl).then((r) => (r.ok ? r.json() : movie)).catch(() => movie),
        fetch(simUrl).then((r) => (r.ok ? r.json() : [])).catch(() => []),
      ]);

      setSelectedMovie({ ...movie, ...detailRes });
      setSimilarMovies(Array.isArray(simRes) ? simRes : []);

      // Fetch rich critic tagline, synopsis & highlights cleanly
      fetch(edUrl)
        .then((r) => (r.ok ? r.json() : null))
        .then((ed) => {
          if (ed && ed.synopsis) setEditorial(ed);
        })
        .catch(() => {});
    } finally {
      setModalLoading(false);
    }
  }, []);

  const toggleMyList = (movie: Movie) => {
    setMyListMovies((prev) => {
      const next = { ...prev };
      if (next[movie.movieId]) {
        delete next[movie.movieId];
      } else {
        next[movie.movieId] = movie;
      }
      localStorage.setItem('cineverse_list_movies', JSON.stringify(next));
      return next;
    });
  };

  const isInList = (movieId: number) => Boolean(myListMovies[movieId]);

  const handleRating = (movie: Movie, score: number) => {
    setRatings((prev) => {
      const next = { ...prev, [movie.movieId]: score };
      localStorage.setItem('my_ratings', JSON.stringify(next));
      return next;
    });
    if (!myListMovies[movie.movieId]) {
      toggleMyList(movie);
    }
  };

  const jumpToGenre = (genre: string, region = 'all') => {
    setExploreGenre(genre);
    setExploreRegion(region);
    setActiveTab('explore');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const sendAiPrompt = (overrideText?: string, forceMode?: 'mood' | 'chat') => {
    const mode = forceMode ?? aiMode;
    const text = (overrideText ?? aiInput).trim();
    if (!text) return;
    if (!overrideText) setAiInput('');

    const userMsg: ChatMsg = { sender: 'user', text };
    setAiMessages((prev) => [...prev, userMsg]);
    setAiLoading(true);

    if (mode === 'mood') {
      fetch(`${API_BASE}/ai/mood`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: text,
          language: 'auto',
          region: aiRegion,
          occasion: aiOccasion || undefined,
        }),
      })
        .then((res) => res.json())
        .then((data) => {
          setAiMessages((prev) => [
            ...prev,
            {
              sender: 'ai',
              vibe: data.vibe || undefined,
              text:
                data.error ||
                data.explanation ||
                `Here are my curated picks for "${text}":`,
              movies: Array.isArray(data.movies) ? data.movies : [],
              followups: Array.isArray(data.followups) ? data.followups : [],
            },
          ]);
        })
        .catch(() => {
          setAiMessages((prev) => [
            ...prev,
            {
              sender: 'ai',
              text: 'Backend AI service sanga connect huna sakena. localhost:8000 chalirako xa ki xaina check garnuhos.',
            },
          ]);
        })
        .finally(() => setAiLoading(false));
    } else {
      fetch(`${API_BASE}/ai/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: text,
          language: 'auto',
          history: aiMessages.slice(-6).map((m) => ({
            sender: m.sender,
            text: m.text,
          })),
        }),
      })
        .then((res) => res.json())
        .then((data) => {
          setAiMessages((prev) => [
            ...prev,
            {
              sender: 'ai',
              text: data.response || 'Could not generate a response.',
              movies: Array.isArray(data.movies) ? data.movies : [],
              followups: Array.isArray(data.followups) ? data.followups : [],
            },
          ]);
        })
        .catch(() => {
          setAiMessages((prev) => [
            ...prev,
            { sender: 'ai', text: 'Could not reach the backend AI chat service.' },
          ]);
        })
        .finally(() => setAiLoading(false));
    }
  };

  const askAiAboutMovie = (movie: Movie) => {
    setSelectedMovie(null);
    setAiMode('chat');
    setActiveTab('ai');
    setTimeout(() => {
      sendAiPrompt(
        `Tell me why "${movie.title}" (${movie.year || ''}) is worth watching and recommend 3 similar films.`,
        'chat'
      );
    }, 100);
  };

  const savedListArray = Object.values(myListMovies);

  return (
    <div className="min-h-screen bg-background text-gray-100 flex flex-col">
      {/* Top Navigation */}
      <header className="sticky top-0 z-40 bg-background/85 backdrop-blur-xl border-b border-white/5 px-4 md:px-10 py-3 flex items-center justify-between">
        <div className="flex items-center space-x-6 lg:space-x-8">
          <button
            onClick={() => setActiveTab('home')}
            className="flex items-center space-x-2.5 group cursor-pointer"
          >
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-primary to-amber-600 flex items-center justify-center shadow-lg shadow-primary/25">
              <Film className="w-4 h-4 text-black" />
            </div>
            <span className="text-xl font-black tracking-widest text-white group-hover:text-primary transition">
              CINE<span className="text-primary">VERSE</span>
            </span>
          </button>

          <nav className="hidden lg:flex items-center space-x-1">
            {[
              { id: 'home', label: 'Discover', icon: Home },
              { id: 'explore', label: 'Explore Genres', icon: Compass },
              { id: 'search', label: 'Search', icon: Search },
              { id: 'ai', label: 'AI Studio', icon: Sparkles },
              {
                id: 'list',
                label: `My List${savedListArray.length ? ` (${savedListArray.length})` : ''}`,
                icon: Bookmark,
              },
              { id: 'insights', label: 'Insights', icon: BarChart2 },
            ].map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                onClick={() => setActiveTab(id as typeof activeTab)}
                className={`flex items-center space-x-1.5 px-3.5 py-2 rounded-xl text-sm font-medium transition cursor-pointer ${
                  activeTab === id
                    ? 'bg-primary/15 text-primary border border-primary/25'
                    : 'text-gray-400 hover:text-white hover:bg-white/5 border border-transparent'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{label}</span>
              </button>
            ))}
          </nav>
        </div>

        <button
          onClick={() => setActiveTab('search')}
          className="flex items-center space-x-2 bg-surface border border-white/10 hover:border-primary/50 rounded-full px-4 py-1.5 text-sm text-gray-400 hover:text-white transition cursor-pointer"
        >
          <Search className="w-4 h-4" />
          <span className="hidden sm:inline">Search any movie...</span>
        </button>
      </header>

      {/* Mobile Nav Bar */}
      <nav className="lg:hidden sticky bottom-0 z-40 order-last bg-surface/95 backdrop-blur-xl border-t border-white/10 flex justify-around py-2 px-1">
        {[
          { id: 'home', label: 'Home', icon: Home },
          { id: 'explore', label: 'Genres', icon: Compass },
          { id: 'search', label: 'Search', icon: Search },
          { id: 'ai', label: 'AI', icon: Sparkles },
          { id: 'list', label: 'List', icon: Bookmark },
        ].map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            onClick={() => setActiveTab(id as typeof activeTab)}
            className={`flex flex-col items-center space-y-0.5 px-2.5 py-1 rounded-lg text-[10px] font-semibold ${
              activeTab === id ? 'text-primary' : 'text-gray-400'
            }`}
          >
            <Icon className="w-4 h-4" />
            <span>{label}</span>
          </button>
        ))}
      </nav>

      {/* Main Content */}
      <main className="flex-1">
        {/* ==================== HOME / DISCOVER ==================== */}
        {activeTab === 'home' && (
          <div className="pb-20 space-y-10">
            {/* Hero Spotlight */}
            {loadingHome && !activeHero ? (
              <div className="h-[72vh] w-full skeleton-shimmer" />
            ) : activeHero ? (
              <section className="relative min-h-[540px] md:min-h-[610px] w-full overflow-hidden flex items-center">
                {activeHero.posterUrl && (
                  <img
                    src={activeHero.posterUrl}
                    alt=""
                    aria-hidden="true"
                    className="absolute inset-0 w-full h-full object-cover scale-125 blur-3xl opacity-35 transition-all duration-700"
                  />
                )}
                <div className="absolute inset-0 bg-gradient-to-r from-background via-background/85 to-background/35" />
                <div className="absolute inset-0 bg-gradient-to-t from-background via-transparent to-background/40" />

                <div className="relative z-10 max-w-7xl mx-auto w-full px-6 md:px-10 py-12 grid grid-cols-1 md:grid-cols-12 gap-8 items-center">
                  <div className="md:col-span-8 space-y-5">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="bg-primary text-black px-3 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider flex items-center space-x-1">
                        <Flame className="w-3 h-3 fill-black" />
                        <span>Spotlight</span>
                      </span>
                      <RegionBadge region={activeHero.region} />
                      {activeHero.rated && (
                        <span className="border border-white/20 text-gray-300 px-2.5 py-0.5 rounded text-xs font-medium">
                          {activeHero.rated}
                        </span>
                      )}
                    </div>

                    <h1 className="text-4xl md:text-6xl font-black text-white leading-tight drop-shadow">
                      {activeHero.title}
                    </h1>

                    <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-gray-300">
                      {activeHero.vote_average && (
                        <span className="flex items-center space-x-1.5 text-primary font-bold">
                          <Star className="w-4 h-4 fill-primary" />
                          <span>{activeHero.vote_average.toFixed(1)}/10</span>
                          {activeHero.imdb_votes && (
                            <span className="text-gray-400 font-normal text-xs">
                              ({activeHero.imdb_votes})
                            </span>
                          )}
                        </span>
                      )}
                      {activeHero.year && (
                        <span className="flex items-center space-x-1.5">
                          <Calendar className="w-4 h-4 text-gray-400" />
                          <span>{activeHero.year}</span>
                        </span>
                      )}
                      {activeHero.runtime && (
                        <span className="flex items-center space-x-1.5">
                          <Clock className="w-4 h-4 text-gray-400" />
                          <span>{activeHero.runtime}</span>
                        </span>
                      )}
                      {activeHero.language && (
                        <span className="flex items-center space-x-1.5">
                          <Globe className="w-4 h-4 text-gray-400" />
                          <span>{activeHero.language.split(',')[0]}</span>
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {activeHero.genres.map((g) => (
                        <button
                          key={g}
                          onClick={() => jumpToGenre(g)}
                          className="text-xs bg-white/10 hover:bg-primary/20 hover:text-primary backdrop-blur border border-white/10 px-3 py-1 rounded-full text-gray-200 transition cursor-pointer"
                        >
                          {g}
                        </button>
                      ))}
                    </div>

                    {activeHero.overview && (
                      <p className="text-gray-300 text-base leading-relaxed max-w-2xl line-clamp-3">
                        {activeHero.overview}
                      </p>
                    )}

                    {(activeHero.director || (activeHero.actors && activeHero.actors.length > 0)) && (
                      <div className="text-xs md:text-sm text-gray-400 space-y-1">
                        {activeHero.director && (
                          <p>
                            <span className="text-gray-200 font-semibold">Director:</span>{' '}
                            {activeHero.director}
                          </p>
                        )}
                        {activeHero.actors && activeHero.actors.length > 0 && (
                          <p>
                            <span className="text-gray-200 font-semibold">Starring:</span>{' '}
                            {activeHero.actors.slice(0, 4).join(', ')}
                          </p>
                        )}
                      </div>
                    )}

                    <div className="flex flex-wrap gap-3 pt-2">
                      <button
                        onClick={() => openMovieDetails(activeHero)}
                        className="flex items-center space-x-2 bg-primary hover:bg-amber-400 text-black px-6 py-3 rounded-xl font-bold text-sm transition shadow-lg shadow-primary/25 cursor-pointer"
                      >
                        <Play className="w-4 h-4 fill-current" />
                        <span>View Details & Cast</span>
                      </button>
                      <a
                        href={getTrailerUrl(activeHero)}
                        target="_blank"
                        rel="noreferrer"
                        className="flex items-center space-x-2 bg-white/10 hover:bg-white/20 backdrop-blur text-white border border-white/15 px-5 py-3 rounded-xl font-semibold text-sm transition"
                      >
                        <ExternalLink className="w-4 h-4" />
                        <span>Trailer</span>
                      </a>
                      <button
                        onClick={() => toggleMyList(activeHero)}
                        className="flex items-center space-x-2 bg-surface/80 hover:bg-surfaceLight text-white border border-white/10 px-5 py-3 rounded-xl font-semibold text-sm transition cursor-pointer"
                      >
                        <Heart
                          className={`w-4 h-4 ${
                            isInList(activeHero.movieId) ? 'text-primary fill-primary' : ''
                          }`}
                        />
                        <span>{isInList(activeHero.movieId) ? 'Saved' : 'Save'}</span>
                      </button>
                      <button
                        onClick={() => askAiAboutMovie(activeHero)}
                        className="flex items-center space-x-2 bg-purple-500/20 hover:bg-purple-500/30 text-purple-200 border border-purple-500/30 px-4 py-3 rounded-xl font-semibold text-sm transition cursor-pointer"
                      >
                        <Sparkles className="w-4 h-4" />
                        <span>Ask AI</span>
                      </button>
                    </div>

                    {heroMovies.length > 1 && (
                      <div className="flex items-center space-x-2 pt-3">
                        {heroMovies.map((m, idx) => (
                          <button
                            key={m.movieId}
                            onClick={() => setHeroIndex(idx)}
                            title={m.title}
                            className={`h-1.5 rounded-full transition-all cursor-pointer ${
                              idx === heroIndex % heroMovies.length
                                ? 'w-10 bg-primary'
                                : 'w-4 bg-white/25 hover:bg-white/50'
                            }`}
                          />
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="hidden md:flex md:col-span-4 justify-end">
                    <div
                      onClick={() => openMovieDetails(activeHero)}
                      className="w-64 lg:w-72 aspect-[2/3] rounded-2xl overflow-hidden shadow-2xl shadow-black/80 border border-white/15 cursor-pointer group relative bg-surface"
                    >
                      {activeHero.posterUrl ? (
                        <img
                          src={activeHero.posterUrl}
                          alt={activeHero.title}
                          className="w-full h-full object-cover group-hover:scale-105 transition duration-500"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center">
                          <Film className="w-16 h-16 text-gray-600" />
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </section>
            ) : null}

            {/* Live Catalog Stats Strip */}
            {stats && (
              <div className="max-w-7xl mx-auto px-6 md:px-10">
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
                  {[
                    { label: 'Nepali Cinema', count: `${stats.nepali}`, icon: Mountain, iconCls: REGION_META.nepali.iconCls, region: 'nepali' },
                    { label: 'Hindi / Bollywood', count: `${stats.hindi}`, icon: Crown, iconCls: REGION_META.hindi.iconCls, region: 'hindi' },
                    { label: 'South Indian', count: `${stats.south}`, icon: Flame, iconCls: REGION_META.south.iconCls, region: 'south' },
                    { label: 'Korean & Anime', count: `${stats.asian}`, icon: Tv, iconCls: REGION_META.asian.iconCls, region: 'asian' },
                    { label: 'Global + Genres', count: `${stats.global_catalog.toLocaleString()}+`, icon: Globe, iconCls: REGION_META.global.iconCls, region: 'all' },
                  ].map((s) => {
                    const Icon = s.icon;
                    return (
                      <button
                        key={s.label}
                        onClick={() => {
                          setExploreRegion(s.region);
                          setExploreGenre('All');
                          setActiveTab('explore');
                        }}
                        className="bg-surface/75 backdrop-blur-md hover:bg-surfaceLight/90 border border-white/10 hover:border-primary/40 rounded-2xl p-4 text-left transition-all duration-300 cursor-pointer group relative overflow-hidden"
                      >
                        <div className="flex items-center justify-between">
                          <div className={`w-9 h-9 rounded-xl border flex items-center justify-center ${s.iconCls}`}>
                            <Icon className="w-4 h-4" />
                          </div>
                          <span className="text-2xl font-black text-white group-hover:text-primary transition tabular-nums">
                            {s.count}
                          </span>
                        </div>
                        <div className="flex items-center justify-between mt-3">
                          <p className="text-xs text-gray-400 font-medium group-hover:text-gray-200 transition">
                            {s.label}
                          </p>
                          <ArrowUpRight className="w-3.5 h-3.5 text-gray-600 group-hover:text-primary transition" />
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Quick Genre Pills */}
            <div className="max-w-7xl mx-auto px-6 md:px-10 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold uppercase tracking-wider text-gray-400 flex items-center space-x-2">
                  <Compass className="w-4 h-4 text-primary" />
                  <span>Browse by Genre</span>
                </h3>
                <button
                  onClick={() => setActiveTab('explore')}
                  className="text-xs text-primary hover:underline cursor-pointer"
                >
                  Open Full Explorer →
                </button>
              </div>
              <div className="flex flex-wrap gap-2">
                {QUICK_GENRES.filter((g) => g !== 'All').map((g) => (
                  <button
                    key={g}
                    onClick={() => jumpToGenre(g)}
                    className="px-3.5 py-1.5 rounded-full text-xs font-semibold bg-surface hover:bg-primary hover:text-black border border-white/10 text-gray-300 transition cursor-pointer"
                  >
                    {g}
                  </button>
                ))}
              </div>
            </div>

            {/* Netflix-Style Top 10 Ranked Row */}
            <section className="max-w-7xl mx-auto px-6 md:px-10 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-xl md:text-2xl font-black text-white tracking-wide flex items-center space-x-2">
                    <Flame className="w-5 h-5 text-primary fill-primary" />
                    <span>Top 10 Highest Rated</span>
                  </h3>
                  <p className="text-xs text-gray-400 mt-0.5">Ranked by IMDb rating across Cineverse</p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    { id: 'all', label: 'All' },
                    { id: 'nepali', label: 'Nepali', icon: Mountain },
                    { id: 'hindi', label: 'Hindi', icon: Crown },
                    { id: 'south', label: 'South', icon: Flame },
                    { id: 'asian', label: 'Asian', icon: Tv },
                  ].map((r) => {
                    const RIcon = r.icon;
                    return (
                      <button
                        key={r.id}
                        onClick={() => setTop10Region(r.id)}
                        className={`inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer ${
                          top10Region === r.id
                            ? 'bg-primary text-black shadow-md shadow-primary/20'
                            : 'bg-surface border border-white/10 text-gray-300 hover:border-primary/40 hover:text-white'
                        }`}
                      >
                        {RIcon && <RIcon className="w-3 h-3" />}
                        <span>{r.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex space-x-5 overflow-x-auto scrollbar-none pb-3 pt-1">
                {top10.map((movie, idx) => (
                  <div
                    key={`${movie.movieId}-${movie.imdbId}`}
                    onClick={() => openMovieDetails(movie)}
                    className="flex items-end flex-shrink-0 cursor-pointer group"
                  >
                    <span className="rank-number text-7xl sm:text-8xl -mr-4 z-10 pb-6 transition group-hover:scale-105">
                      {idx + 1}
                    </span>
                    <div className="w-[140px] sm:w-[155px]">
                      <MovieCard movie={movie} onSelect={openMovieDetails} />
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* Cinema Filter Pills for Rows */}
            <div className="max-w-7xl mx-auto px-6 md:px-10">
              <div className="flex flex-wrap items-center gap-2">
                {[
                  { id: 'all', label: 'All Cinema', icon: Sparkles },
                  { id: 'nepali', label: 'Nepali', icon: Mountain },
                  { id: 'hindi', label: 'Hindi / Bollywood', icon: Crown },
                  { id: 'south', label: 'South Indian', icon: Flame },
                  { id: 'asian', label: 'Korean & Anime', icon: Tv },
                  { id: 'global', label: 'Hollywood & Global', icon: Globe },
                ].map((tab) => {
                  const TIcon = tab.icon;
                  return (
                    <button
                      key={tab.id}
                      onClick={() => setRegionFilter(tab.id as typeof regionFilter)}
                      className={`inline-flex items-center space-x-1.5 px-4 py-2 rounded-full text-sm font-semibold transition cursor-pointer ${
                        regionFilter === tab.id
                          ? 'bg-primary text-black shadow-md shadow-primary/20'
                          : 'bg-surface/80 border border-white/10 text-gray-300 hover:border-primary/40 hover:text-white'
                      }`}
                    >
                      <TIcon className="w-3.5 h-3.5" />
                      <span>{tab.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Movie Carousels */}
            <div className="max-w-7xl mx-auto space-y-12">
              {personalized.length > 0 && regionFilter === 'all' && (
                <MovieRow
                  title="For You (Based on Your Ratings)"
                  subtitle="Personalized hybrid recommendations"
                  movies={personalized}
                  onSelect={openMovieDetails}
                />
              )}

              {(regionFilter === 'all' || regionFilter === 'nepali') && (
                <MovieRow
                  title="Nepali Cinema Spotlight"
                  icon={Mountain}
                  subtitle={`${nepaliMovies.length} curated Nepali films — from classics to 2024 blockbusters`}
                  movies={nepaliMovies}
                  loading={loadingHome}
                  onSelect={openMovieDetails}
                />
              )}

              {(regionFilter === 'all' || regionFilter === 'hindi') && (
                <MovieRow
                  title="Hindi & Bollywood Masterpieces"
                  icon={Crown}
                  subtitle={`${hindiMovies.length} highest-rated Hindi dramas, comedies & thrillers`}
                  movies={hindiMovies}
                  loading={loadingHome}
                  onSelect={openMovieDetails}
                />
              )}

              {(regionFilter === 'all' || regionFilter === 'south') && (
                <MovieRow
                  title="South Indian Blockbusters"
                  icon={Flame}
                  subtitle="Telugu, Tamil, Kannada & Malayalam masterpieces"
                  movies={southMovies}
                  loading={loadingHome}
                  onSelect={openMovieDetails}
                />
              )}

              {(regionFilter === 'all' || regionFilter === 'asian') && (
                <MovieRow
                  title="Korean Thrillers & Japanese Anime"
                  icon={Tv}
                  subtitle="Award-winning Asian cinema & Studio Ghibli classics"
                  movies={asianMovies}
                  loading={loadingHome}
                  onSelect={openMovieDetails}
                />
              )}

              {(regionFilter === 'all' || regionFilter === 'global') && (
                <>
                  <MovieRow
                    title="Modern & Popular Hollywood"
                    icon={Globe}
                    subtitle="Fan favorites & modern cinematic icons"
                    movies={[...featuredGlobal, ...popular]}
                    loading={loadingHome}
                    onSelect={openMovieDetails}
                  />
                  <MovieRow
                    title="Critically Acclaimed Top Rated"
                    subtitle="All-time highest rated classics"
                    movies={topRated}
                    loading={loadingHome}
                    onSelect={openMovieDetails}
                  />
                </>
              )}
            </div>
          </div>
        )}

        {/* ==================== EXPLORE GENRES ==================== */}
        {activeTab === 'explore' && (
          <div className="max-w-7xl mx-auto px-6 md:px-10 py-10 space-y-7">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div>
                <h2 className="text-3xl font-black text-white flex items-center space-x-2">
                  <SlidersHorizontal className="w-7 h-7 text-primary" />
                  <span>Explore by Genre & Cinema</span>
                </h2>
                <p className="text-gray-400 text-sm mt-1">
                  Filter Nepali, Hindi, South Indian, Korean/Anime, and Global movies instantly.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={exploreMinRating}
                  onChange={(e) => setExploreMinRating(Number(e.target.value))}
                  className="bg-surface border border-white/10 rounded-xl px-3.5 py-2 text-sm text-gray-200 focus:outline-none focus:border-primary"
                >
                  <option value={0}>Any Rating</option>
                  <option value={7}>IMDb 7.0+</option>
                  <option value={8}>IMDb 8.0+</option>
                  <option value={8.5}>IMDb 8.5+</option>
                </select>
                <select
                  value={exploreSort}
                  onChange={(e) => setExploreSort(e.target.value as typeof exploreSort)}
                  className="bg-surface border border-white/10 rounded-xl px-3.5 py-2 text-sm text-gray-200 focus:outline-none focus:border-primary"
                >
                  <option value="rating">Sort: Top Rated</option>
                  <option value="newest">Sort: Newest</option>
                  <option value="title">Sort: A–Z</option>
                </select>
              </div>
            </div>

            {/* Region Filter */}
            <div className="flex flex-wrap gap-2">
              {[
                { id: 'all', label: 'All Regions', icon: Sparkles },
                { id: 'nepali', label: 'Nepali', icon: Mountain },
                { id: 'hindi', label: 'Hindi', icon: Crown },
                { id: 'south', label: 'South Indian', icon: Flame },
                { id: 'asian', label: 'Korean & Anime', icon: Tv },
                { id: 'global', label: 'Hollywood', icon: Globe },
              ].map((r) => {
                const RIcon = r.icon;
                return (
                  <button
                    key={r.id}
                    onClick={() => setExploreRegion(r.id)}
                    className={`inline-flex items-center space-x-1.5 px-4 py-2 rounded-full text-xs font-bold transition cursor-pointer ${
                      exploreRegion === r.id
                        ? 'bg-primary text-black shadow-md shadow-primary/20'
                        : 'bg-surface border border-white/10 text-gray-300 hover:border-primary/40 hover:text-white'
                    }`}
                  >
                    <RIcon className="w-3.5 h-3.5" />
                    <span>{r.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Genre Filter */}
            <div className="flex flex-wrap gap-2">
              {QUICK_GENRES.map((g) => (
                <button
                  key={g}
                  onClick={() => setExploreGenre(g)}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer ${
                    exploreGenre === g
                      ? 'bg-white text-black'
                      : 'bg-surfaceLight border border-white/5 text-gray-300 hover:bg-primary/20 hover:text-primary'
                  }`}
                >
                  {g}
                </button>
              ))}
            </div>

            {/* Results count */}
            <p className="text-xs text-gray-400">
              Showing <span className="text-primary font-bold">{exploreMovies.length}</span> movies
              {exploreGenre !== 'All' ? ` in ${exploreGenre}` : ''}
              {exploreRegion !== 'all' ? ` • ${REGION_META[exploreRegion]?.label || exploreRegion}` : ''}
            </p>

            {exploreLoading ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-5">
                {Array.from({ length: 12 }).map((_, i) => (
                  <div key={i} className="space-y-2">
                    <div className="aspect-[2/3] rounded-xl skeleton-shimmer" />
                    <div className="h-4 w-3/4 rounded skeleton-shimmer" />
                  </div>
                ))}
              </div>
            ) : exploreMovies.length === 0 ? (
              <div className="bg-surface border border-white/10 rounded-2xl p-12 text-center text-gray-400">
                No movies match these filters. Try lowering the minimum rating or picking "All".
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-5">
                {exploreMovies.map((movie) => (
                  <MovieCard key={`${movie.movieId}-${movie.imdbId}`} movie={movie} onSelect={openMovieDetails} />
                ))}
              </div>
            )}
          </div>
        )}

        {/* ==================== SEARCH ==================== */}
        {activeTab === 'search' && (
          <div className="max-w-7xl mx-auto px-6 md:px-10 py-10 space-y-8">
            <div className="space-y-4 max-w-3xl">
              <h2 className="text-3xl font-black text-white">Search Any Movie Worldwide</h2>
              <p className="text-gray-400 text-sm">
                Instant search across Nepali, Hindi, South Indian, Korean/Anime, MovieLens, & live OMDb.
              </p>
              <div className="relative">
                <Search className="absolute left-4 top-4 w-5 h-5 text-gray-400" />
                <input
                  type="text"
                  placeholder="Try: Purna Bahadur, RRR, Parasite, 12th Fail, Spirited Away, Oppenheimer..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full bg-surface border border-white/10 rounded-2xl py-3.5 pl-12 pr-10 text-base text-white placeholder:text-gray-500 focus:outline-none focus:border-primary transition"
                  autoFocus
                />
                {searchQuery && (
                  <button
                    onClick={() => setSearchQuery('')}
                    className="absolute right-4 top-4 text-gray-400 hover:text-white cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                {['Purna Bahadur', 'Jatrai Jatra', '12th Fail', 'RRR', 'Kantara', 'Parasite', 'Your Name', 'Interstellar'].map(
                  (chip) => (
                    <button
                      key={chip}
                      onClick={() => setSearchQuery(chip)}
                      className="text-xs bg-surfaceLight hover:bg-primary/20 hover:text-primary border border-white/5 px-3 py-1.5 rounded-full text-gray-300 transition cursor-pointer"
                    >
                      {chip}
                    </button>
                  )
                )}
              </div>
            </div>

            {searchLoading ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-5">
                {Array.from({ length: 12 }).map((_, i) => (
                  <div key={i} className="space-y-2">
                    <div className="aspect-[2/3] rounded-xl skeleton-shimmer" />
                    <div className="h-4 w-3/4 rounded skeleton-shimmer" />
                  </div>
                ))}
              </div>
            ) : searchResults.length > 0 ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-5">
                {searchResults.map((movie) => (
                  <MovieCard key={`${movie.movieId}-${movie.imdbId}`} movie={movie} onSelect={openMovieDetails} />
                ))}
              </div>
            ) : searchQuery.trim().length >= 2 ? (
              <div className="text-center py-20 text-gray-400">
                No movies found for "{searchQuery}".
              </div>
            ) : null}
          </div>
        )}

        {/* ==================== AI STUDIO ==================== */}
        {activeTab === 'ai' && (
          <div className="max-w-6xl mx-auto px-4 md:px-6 py-8 flex flex-col space-y-4">
            {/* Header & Mode Switch */}
            <div className="bg-surface border border-white/10 rounded-2xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="flex items-center space-x-3">
                <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-primary to-amber-600 text-black flex items-center justify-center shadow-lg shadow-primary/20">
                  <Sparkles className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-xl font-black text-white">Cineverse AI Studio</h2>
                  <p className="text-xs text-gray-400">
                    Powered by Gemini • Fluent in English, नेपाली & Romanized Nepali across 120+ rich films
                  </p>
                </div>
              </div>
              <div className="flex bg-surfaceLight p-1 rounded-xl border border-white/5">
                <button
                  onClick={() => setAiMode('mood')}
                  className={`flex items-center space-x-1.5 px-4 py-2 rounded-lg text-xs font-bold transition cursor-pointer ${
                    aiMode === 'mood' ? 'bg-primary text-black' : 'text-gray-300 hover:text-white'
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Mood Matcher</span>
                </button>
                <button
                  onClick={() => setAiMode('chat')}
                  className={`flex items-center space-x-1.5 px-4 py-2 rounded-lg text-xs font-bold transition cursor-pointer ${
                    aiMode === 'chat' ? 'bg-primary text-black' : 'text-gray-300 hover:text-white'
                  }`}
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>Film Expert Chat</span>
                </button>
              </div>
            </div>

            {/* Mood Builder Controls (shown in Mood Matcher mode) */}
            {aiMode === 'mood' && (
              <div className="bg-surface/80 border border-white/10 rounded-2xl p-4 space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-gray-400 mr-1">
                    Cinema:
                  </span>
                  {[
                    { id: 'all', label: 'Any Mix', icon: Sparkles },
                    { id: 'nepali', label: 'Nepali', icon: Mountain },
                    { id: 'hindi', label: 'Hindi', icon: Crown },
                    { id: 'south', label: 'South Indian', icon: Flame },
                    { id: 'asian', label: 'Korean/Anime', icon: Tv },
                    { id: 'global', label: 'Hollywood', icon: Globe },
                  ].map((r) => {
                    const RIcon = r.icon;
                    return (
                      <button
                        key={r.id}
                        onClick={() => setAiRegion(r.id)}
                        className={`inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer ${
                          aiRegion === r.id
                            ? 'bg-primary text-black'
                            : 'bg-surfaceLight text-gray-300 hover:bg-white/10'
                        }`}
                      >
                        <RIcon className="w-3 h-3" />
                        <span>{r.label}</span>
                      </button>
                    );
                  })}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-gray-400 mr-1">
                    Vibe / Occasion:
                  </span>
                  {AI_OCCASIONS.map((occ) => (
                    <button
                      key={occ}
                      onClick={() => setAiOccasion(aiOccasion === occ ? '' : occ)}
                      className={`px-3 py-1 rounded-full text-xs font-medium transition cursor-pointer ${
                        aiOccasion === occ
                          ? 'bg-white text-black font-bold'
                          : 'bg-white/5 border border-white/10 text-gray-300 hover:border-primary/40'
                      }`}
                    >
                      {occ}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Chat / Results Stream */}
            <div className="bg-surface/50 border border-white/10 rounded-2xl p-5 space-y-6 min-h-[380px] max-h-[60vh] overflow-y-auto">
              {aiMessages.map((msg, idx) => (
                <div
                  key={idx}
                  className={`flex flex-col ${msg.sender === 'user' ? 'items-end' : 'items-start'}`}
                >
                  {msg.vibe && (
                    <span className="mb-1.5 inline-flex items-center space-x-1 bg-primary/15 border border-primary/35 text-primary text-[11px] font-bold px-3 py-0.5 rounded-full">
                      <Sparkles className="w-3 h-3" />
                      <span>Vibe: {msg.vibe}</span>
                    </span>
                  )}
                  <div
                    className={`max-w-3xl px-4 py-3 rounded-2xl text-sm leading-relaxed ${
                      msg.sender === 'user'
                        ? 'bg-primary text-black font-semibold'
                        : 'bg-surfaceLight text-gray-200 border border-white/5'
                    }`}
                  >
                    {msg.text}
                  </div>

                  {msg.movies && msg.movies.length > 0 && (
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-4 mt-4 w-full">
                      {msg.movies.map((m) => (
                        <div key={`${m.movieId}-${m.imdbId}`} className="space-y-2 relative">
                          <div className="relative">
                            <MovieCard movie={m} onSelect={openMovieDetails} />
                            {m.match_score && (
                              <span className="absolute bottom-14 right-2 bg-emerald-500 text-black text-[10px] font-black px-2 py-0.5 rounded-full shadow-lg">
                                {m.match_score}% Match
                              </span>
                            )}
                          </div>
                          {m.why_this && (
                            <p className="text-[11px] text-amber-200/90 bg-primary/10 border border-primary/20 rounded-xl px-2.5 py-1.5 leading-snug">
                              {m.why_this}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  {msg.followups && msg.followups.length > 0 && (
                    <div className="flex flex-wrap gap-2 mt-3">
                      {msg.followups.map((f) => (
                        <button
                          key={f}
                          onClick={() => sendAiPrompt(f)}
                          className="inline-flex items-center space-x-1.5 text-xs bg-white/5 hover:bg-primary/20 hover:text-primary border border-white/10 px-3 py-1.5 rounded-full text-gray-300 transition cursor-pointer"
                        >
                          <Sparkles className="w-3 h-3 text-primary" />
                          <span>{f}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ))}
              {aiLoading && (
                <div className="flex items-center space-x-2 text-sm text-primary">
                  <Sparkles className="w-4 h-4 animate-spin" />
                  <span>Gemini is curating your perfect movie picks...</span>
                </div>
              )}
              <div ref={chatEndRef} />
            </div>

            {/* Input Bar */}
            <div className="bg-surface border border-white/10 rounded-2xl p-3 flex space-x-3">
              <input
                type="text"
                placeholder={
                  aiMode === 'mood'
                    ? "Describe your mood (e.g., 'sathi sanga herne dami action comedy' or 'cry & heal drama')..."
                    : "Ask anything (e.g., 'Compare Kabaddi vs Jatrai Jatra' or 'Best thriller directors')..."
                }
                value={aiInput}
                onChange={(e) => setAiInput(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && sendAiPrompt()}
                className="flex-1 bg-surfaceLight border border-white/10 rounded-xl px-4 py-3 text-sm text-white placeholder:text-gray-500 focus:outline-none focus:border-primary"
              />
              <button
                onClick={() => sendAiPrompt()}
                disabled={aiLoading}
                className="bg-primary hover:bg-amber-400 disabled:opacity-50 text-black px-6 py-3 rounded-xl text-sm font-bold flex items-center space-x-2 transition cursor-pointer"
              >
                <Send className="w-4 h-4" />
                <span>Send</span>
              </button>
            </div>
          </div>
        )}

        {/* ==================== MY LIST & RATINGS ==================== */}
        {activeTab === 'list' && (
          <div className="max-w-7xl mx-auto px-6 md:px-10 py-10 space-y-8">
            <div>
              <h2 className="text-3xl font-black text-white">My Saved List & Ratings</h2>
              <p className="text-gray-400 text-sm mt-1">
                Movies you save or rate appear here and power your personalized feed.
              </p>
            </div>

            {savedListArray.length === 0 ? (
              <div className="bg-surface border border-white/10 rounded-2xl p-12 text-center space-y-3">
                <Bookmark className="w-10 h-10 text-gray-600 mx-auto" />
                <p className="text-gray-300 font-semibold">Your watchlist is empty</p>
                <p className="text-gray-500 text-sm">
                  Click any movie poster to see cast & plot, then hit Save or rate it.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                {savedListArray.map((m) => (
                  <div
                    key={m.movieId}
                    className="bg-surface border border-white/10 rounded-2xl p-4 flex space-x-4 hover:border-primary/40 transition"
                  >
                    <div
                      onClick={() => openMovieDetails(m)}
                      className="w-20 aspect-[2/3] rounded-lg overflow-hidden bg-surfaceLight flex-shrink-0 cursor-pointer"
                    >
                      {m.posterUrl ? (
                        <img src={m.posterUrl} alt={m.title} className="w-full h-full object-cover" />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center">
                          <Film className="w-6 h-6 text-gray-600" />
                        </div>
                      )}
                    </div>
                    <div className="flex-1 min-w-0 flex flex-col justify-between">
                      <div>
                        <h4
                          onClick={() => openMovieDetails(m)}
                          className="font-bold text-white truncate cursor-pointer hover:text-primary"
                        >
                          {m.title}
                        </h4>
                        <p className="text-xs text-gray-400 mt-0.5 truncate">
                          {[m.year, m.genres?.slice(0, 2).join(', ')].filter(Boolean).join(' • ')}
                        </p>
                      </div>
                      <div className="flex items-center justify-between pt-2">
                        <div className="flex space-x-1">
                          {[1, 2, 3, 4, 5].map((star) => (
                            <Star
                              key={star}
                              onClick={() => handleRating(m, star)}
                              className={`w-4 h-4 cursor-pointer transition ${
                                (ratings[m.movieId] || 0) >= star
                                  ? 'text-primary fill-primary'
                                  : 'text-gray-600 hover:text-primary/60'
                              }`}
                            />
                          ))}
                        </div>
                        <button
                          onClick={() => toggleMyList(m)}
                          className="text-xs text-gray-400 hover:text-red-400 transition cursor-pointer"
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ==================== MODEL INSIGHTS ==================== */}
        {activeTab === 'insights' && insights && (
          <div className="max-w-5xl mx-auto px-6 py-10 space-y-8">
            <div>
              <h2 className="text-3xl font-black text-white">Model Insights & Precision@10</h2>
              <p className="text-gray-400 text-sm mt-1">{insights.description}</p>
            </div>
            <div className="bg-surface p-6 rounded-2xl border border-white/10 h-80">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={Object.entries(insights.precision_at_10).map(([k, v]) => ({
                    name: k.replace('_', ' ').toUpperCase(),
                    precision: v,
                  }))}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#1c2433" />
                  <XAxis dataKey="name" stroke="#9ca3af" />
                  <YAxis stroke="#9ca3af" />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#121722',
                      borderColor: '#2d3748',
                      borderRadius: '12px',
                    }}
                  />
                  <Bar dataKey="precision" fill="#f2b233" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {[
                {
                  title: '5-Cinema Unified Engine',
                  desc: 'Nepali, Hindi/Bollywood, South Indian, Korean/Japanese Anime, and 9,700+ MovieLens global classics.',
                },
                {
                  title: 'Live Poster Fallback',
                  desc: 'Persistent OMDb disk cache + automatic live IMDb suggestion fallback guarantees crisp working posters.',
                },
                {
                  title: 'Gemini AI Studio',
                  desc: 'Dual Mood Matcher & Conversational Film Expert with Match %, Vibe badges, and clickable poster cards.',
                },
              ].map((card) => (
                <div
                  key={card.title}
                  className="bg-surface p-5 rounded-2xl border border-white/10 space-y-2"
                >
                  <h3 className="font-bold text-white">{card.title}</h3>
                  <p className="text-xs text-gray-400 leading-relaxed">{card.desc}</p>
                </div>
              ))}
            </div>
          </div>
        )}
      </main>

      {/* ==================== MOVIE DETAIL MODAL ==================== */}
      {selectedMovie && (
        <div
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-4 md:p-6 overflow-y-auto"
          onClick={() => setSelectedMovie(null)}
        >
          <div
            className="bg-surface border border-white/10 max-w-4xl w-full rounded-3xl overflow-hidden relative shadow-2xl my-auto max-h-[92vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              onClick={() => setSelectedMovie(null)}
              className="absolute top-4 right-4 z-30 bg-black/70 hover:bg-primary hover:text-black p-2 rounded-full text-white transition cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="relative overflow-hidden">
              {selectedMovie.posterUrl && (
                <img
                  src={selectedMovie.posterUrl}
                  alt=""
                  aria-hidden="true"
                  className="absolute inset-0 w-full h-full object-cover scale-125 blur-2xl opacity-35"
                />
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-surface via-surface/80 to-black/50" />

              <div className="relative z-10 p-6 md:p-8 flex flex-col sm:flex-row gap-6 items-start">
                <div className="w-40 sm:w-48 md:w-52 aspect-[2/3] rounded-2xl overflow-hidden shadow-2xl shadow-black/70 border border-white/15 flex-shrink-0 bg-surfaceLight mx-auto sm:mx-0">
                  {selectedMovie.posterUrl ? (
                    <img
                      src={selectedMovie.posterUrl}
                      alt={selectedMovie.title}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center p-4 text-center">
                      <Film className="w-12 h-12 text-gray-500 mb-2" />
                      <span className="text-xs text-gray-400">{selectedMovie.title}</span>
                    </div>
                  )}
                </div>

                <div className="flex-1 space-y-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <RegionBadge region={selectedMovie.region} />
                    {selectedMovie.rated && (
                      <span className="text-[11px] border border-white/25 text-gray-200 px-2 py-0.5 rounded font-medium">
                        {selectedMovie.rated}
                      </span>
                    )}
                  </div>

                  <h3 className="text-2xl md:text-4xl font-black text-white leading-tight pr-8">
                    {selectedMovie.title}
                  </h3>
                  {editorial?.tagline && (
                    <p className="text-sm md:text-base italic text-amber-200/90 font-medium">
                      “{editorial.tagline}”
                    </p>
                  )}

                  <div className="flex flex-wrap items-center gap-3 text-sm">
                    {selectedMovie.vote_average && (
                      <span className="flex items-center space-x-1.5 bg-primary/15 border border-primary/35 text-primary px-3 py-1 rounded-full font-bold">
                        <Star className="w-4 h-4 fill-primary" />
                        <span>{selectedMovie.vote_average.toFixed(1)}/10</span>
                        {selectedMovie.imdb_votes && (
                          <span className="text-xs font-normal text-amber-200/80">
                            ({selectedMovie.imdb_votes})
                          </span>
                        )}
                      </span>
                    )}
                    {selectedMovie.metascore && (
                      <span className="bg-emerald-500/15 border border-emerald-500/35 text-emerald-300 px-2.5 py-1 rounded-full text-xs font-semibold">
                        Metascore {selectedMovie.metascore}
                      </span>
                    )}
                    {selectedMovie.year && (
                      <span className="flex items-center space-x-1 text-gray-300 text-xs">
                        <Calendar className="w-3.5 h-3.5 text-gray-400" />
                        <span>{selectedMovie.year}</span>
                      </span>
                    )}
                    {selectedMovie.runtime && (
                      <span className="flex items-center space-x-1 text-gray-300 text-xs">
                        <Clock className="w-3.5 h-3.5 text-gray-400" />
                        <span>{selectedMovie.runtime}</span>
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {selectedMovie.genres?.map((g) => (
                      <button
                        key={g}
                        onClick={() => {
                          setSelectedMovie(null);
                          jumpToGenre(g);
                        }}
                        className="text-xs bg-white/10 hover:bg-primary/20 hover:text-primary border border-white/10 px-3 py-1 rounded-full text-gray-200 transition cursor-pointer"
                      >
                        {g}
                      </button>
                    ))}
                  </div>

                  <div className="flex flex-wrap gap-2.5 pt-1">
                    <a
                      href={getTrailerUrl(selectedMovie)}
                      target="_blank"
                      rel="noreferrer"
                      className="flex items-center space-x-2 bg-primary hover:bg-amber-400 text-black px-4 py-2 rounded-xl font-bold text-xs md:text-sm transition"
                    >
                      <Play className="w-4 h-4 fill-current" />
                      <span>Watch Trailer</span>
                    </a>
                    <button
                      onClick={() => toggleMyList(selectedMovie)}
                      className="flex items-center space-x-2 bg-surfaceLight hover:bg-white/15 border border-white/10 text-white px-4 py-2 rounded-xl font-semibold text-xs md:text-sm transition cursor-pointer"
                    >
                      <Heart
                        className={`w-4 h-4 ${
                          isInList(selectedMovie.movieId) ? 'text-primary fill-primary' : ''
                        }`}
                      />
                      <span>{isInList(selectedMovie.movieId) ? 'Saved' : 'Add to List'}</span>
                    </button>
                    <button
                      onClick={() => askAiAboutMovie(selectedMovie)}
                      className="flex items-center space-x-1.5 bg-purple-500/20 hover:bg-purple-500/30 border border-purple-500/35 text-purple-200 px-3.5 py-2 rounded-xl font-semibold text-xs md:text-sm transition cursor-pointer"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Ask AI</span>
                    </button>
                    {selectedMovie.imdbId && (
                      <a
                        href={`https://www.imdb.com/title/${selectedMovie.imdbId}/`}
                        target="_blank"
                        rel="noreferrer"
                        className="flex items-center space-x-1.5 bg-white/5 hover:bg-white/15 border border-white/10 text-gray-200 px-3.5 py-2 rounded-xl font-semibold text-xs md:text-sm transition"
                      >
                        <span>IMDb</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    )}
                  </div>

                  <div className="flex items-center space-x-2 pt-1">
                    <span className="text-xs text-gray-400 font-medium">Your Rating:</span>
                    <div className="flex space-x-1">
                      {[1, 2, 3, 4, 5].map((star) => (
                        <Star
                          key={star}
                          onClick={() => handleRating(selectedMovie, star)}
                          className={`w-5 h-5 cursor-pointer transition ${
                            (ratings[selectedMovie.movieId] || 0) >= star
                              ? 'text-primary fill-primary scale-110'
                              : 'text-gray-600 hover:text-primary/60'
                          }`}
                        />
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="p-6 md:p-8 pt-2 space-y-6">
              {modalLoading && (
                <div className="text-xs text-primary flex items-center space-x-2">
                  <Sparkles className="w-3.5 h-3.5 animate-pulse" />
                  <span>Loading full cast, plot & similar movies...</span>
                </div>
              )}

              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-sm font-bold uppercase tracking-wider text-primary">
                    Storyline & Editorial Overview
                  </h4>
                  {editorial?.best_for && (
                    <span className="text-[11px] bg-primary/15 border border-primary/30 text-primary px-3 py-0.5 rounded-full font-semibold">
                      Best For: {editorial.best_for}
                    </span>
                  )}
                </div>
                <p className="text-gray-200 text-sm md:text-base leading-relaxed">
                  {editorial?.synopsis ||
                    selectedMovie.overview ||
                    'Full plot synopsis is not available for this title.'}
                </p>

                {editorial?.highlights && editorial.highlights.length > 0 && (
                  <div className="bg-surfaceLight/60 border border-white/10 rounded-2xl p-4 space-y-2">
                    <p className="text-xs font-bold uppercase tracking-wider text-amber-300 flex items-center space-x-1.5">
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Critic&apos;s Take — Why Watch</span>
                    </p>
                    <ul className="space-y-1.5 text-xs md:text-sm text-gray-200">
                      {editorial.highlights.map((h, i) => (
                        <li key={i} className="flex items-start space-x-2">
                          <Sparkles className="w-3.5 h-3.5 text-primary flex-shrink-0 mt-1" />
                          <span>{h}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {editorial?.mood_tags && editorial.mood_tags.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <span className="text-[11px] text-gray-400 uppercase tracking-wider font-semibold">
                      Vibe Tags:
                    </span>
                    {editorial.mood_tags.map((tag) => (
                      <button
                        key={tag}
                        onClick={() => {
                          setSelectedMovie(null);
                          setAiMode('mood');
                          setActiveTab('ai');
                          setTimeout(() => sendAiPrompt(`${tag} movies like ${selectedMovie.title}`, 'mood'), 100);
                        }}
                        className="text-xs bg-white/5 hover:bg-primary/20 hover:text-primary border border-white/10 px-3 py-1 rounded-full text-gray-300 transition cursor-pointer"
                      >
                        #{tag}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {selectedMovie.actors && selectedMovie.actors.length > 0 && (
                <div className="space-y-2.5">
                  <h4 className="text-sm font-bold uppercase tracking-wider text-primary flex items-center space-x-2">
                    <Users className="w-4 h-4" />
                    <span>Top Cast</span>
                  </h4>
                  <div className="flex flex-wrap gap-2.5">
                    {selectedMovie.actors.map((actor) => (
                      <div
                        key={actor}
                        className="flex items-center space-x-2 bg-surfaceLight border border-white/10 px-3.5 py-2 rounded-xl"
                      >
                        <div className="w-7 h-7 rounded-full bg-primary/20 text-primary flex items-center justify-center text-xs font-bold">
                          {actor
                            .split(' ')
                            .map((n) => n[0])
                            .slice(0, 2)
                            .join('')}
                        </div>
                        <span className="text-sm text-gray-100 font-medium">{actor}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {selectedMovie.director && (
                  <MetaBox icon={Clapperboard} label="Director" value={selectedMovie.director} />
                )}
                {selectedMovie.writer && (
                  <MetaBox icon={Film} label="Writer" value={selectedMovie.writer} />
                )}
                {selectedMovie.language && (
                  <MetaBox icon={Globe} label="Language" value={selectedMovie.language} />
                )}
                {selectedMovie.country && (
                  <MetaBox icon={Globe} label="Country" value={selectedMovie.country} />
                )}
                {selectedMovie.release_date && (
                  <MetaBox icon={Calendar} label="Released" value={selectedMovie.release_date} />
                )}
                {selectedMovie.box_office && (
                  <MetaBox icon={DollarSign} label="Box Office" value={selectedMovie.box_office} />
                )}
              </div>

              {selectedMovie.awards && (
                <div className="bg-primary/10 border border-primary/25 rounded-2xl p-4 flex items-start space-x-3">
                  <Award className="w-5 h-5 text-primary flex-shrink-0 mt-0.5" />
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-primary">
                      Awards & Recognition
                    </p>
                    <p className="text-sm text-amber-100 mt-0.5">{selectedMovie.awards}</p>
                  </div>
                </div>
              )}

              {similarMovies.length > 0 && (
                <div className="space-y-3 pt-2 border-t border-white/10">
                  <h4 className="text-base font-bold text-white">Similar Movies You Might Enjoy</h4>
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-3">
                    {similarMovies.slice(0, 6).map((sim) => (
                      <div key={`${sim.movieId}-${sim.imdbId}`} className="space-y-1">
                        <MovieCard movie={sim} onSelect={openMovieDetails} />
                        {sim.why_this && (
                          <p className="text-[10px] text-gray-400 line-clamp-2 leading-tight">
                            {sim.why_this}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      <footer className="bg-surface border-t border-white/5 py-6 px-6 text-center text-xs text-gray-500">
        <p>Cineverse • Nepali, Hindi, South Indian, Korean/Anime & Global Cinema • Powered by MovieLens, OMDb & Gemini AI</p>
      </footer>
    </div>
  );
}

function MetaBox({ icon: Icon, label, value }: { icon: any; label: string; value: string }) {
  return (
    <div className="bg-surfaceLight/70 border border-white/5 rounded-xl p-3 space-y-1">
      <div className="flex items-center space-x-1.5 text-[11px] font-semibold uppercase tracking-wider text-gray-400">
        <Icon className="w-3.5 h-3.5 text-primary" />
        <span>{label}</span>
      </div>
      <p className="text-xs md:text-sm text-gray-100 leading-snug">{value}</p>
    </div>
  );
}

function MovieCard({ movie, onSelect }: { movie: Movie; onSelect: (m: Movie) => void }) {
  const [imgFailed, setImgFailed] = useState(false);
  const badge = movie.region ? REGION_META[movie.region] : null;
  const showPoster = Boolean(movie.posterUrl && !imgFailed);
  return (
    <div
      onClick={() => onSelect(movie)}
      className="group cursor-pointer flex flex-col space-y-2.5 flex-shrink-0 w-full transition-transform duration-300 hover:-translate-y-1"
    >
      <div className="aspect-[2/3] w-full rounded-xl overflow-hidden bg-surface relative ring-1 ring-white/10 shadow-xl shadow-black/50 group-hover:ring-primary/60 transition">
        {showPoster ? (
          <img
            src={movie.posterUrl}
            alt={movie.title}
            loading="lazy"
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover group-hover:scale-105 transition duration-500"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center p-4 bg-gradient-to-br from-surfaceLight to-surface text-center">
            <Film className="w-10 h-10 text-gray-600 mb-2" />
            <span className="text-xs text-gray-400 line-clamp-2">{movie.title}</span>
          </div>
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/15 to-transparent opacity-0 group-hover:opacity-100 transition duration-300 flex items-end p-3">
          <span className="text-[11px] font-semibold text-primary flex items-center space-x-1">
            <Play className="w-3 h-3 fill-primary" />
            <span>View Details</span>
          </span>
        </div>
        {movie.vote_average && (
          <span className="absolute top-2 left-2 bg-black/75 backdrop-blur-md text-primary text-[11px] font-bold px-2 py-0.5 rounded-md flex items-center space-x-1 ring-1 ring-white/10">
            <Star className="w-3 h-3 fill-primary" />
            <span>{movie.vote_average.toFixed(1)}</span>
          </span>
        )}
        {badge && movie.region !== 'global' && (
          <span
            className={`absolute top-2 right-2 text-[10px] font-bold px-2 py-0.5 rounded-md backdrop-blur-md ${badge.cls}`}
          >
            {badge.short}
          </span>
        )}
      </div>
      <div className="px-0.5">
        <h4 className="font-bold text-white text-sm truncate group-hover:text-primary transition">
          {movie.title}
        </h4>
        <p className="text-[11px] text-gray-400 truncate">
          {[movie.year, movie.genres?.slice(0, 2).join(', ')].filter(Boolean).join(' • ')}
        </p>
      </div>
    </div>
  );
}

function MovieRow({
  title,
  subtitle,
  icon: Icon,
  movies,
  loading,
  onSelect,
}: {
  title: string;
  subtitle?: string;
  icon?: any;
  movies: Movie[];
  loading?: boolean;
  onSelect: (m: Movie) => void;
}) {
  const rowRef = useRef<HTMLDivElement>(null);

  const scroll = (direction: 'left' | 'right') => {
    if (rowRef.current) {
      const { scrollLeft, clientWidth } = rowRef.current;
      rowRef.current.scrollTo({
        left: direction === 'left' ? scrollLeft - clientWidth * 0.75 : scrollLeft + clientWidth * 0.75,
        behavior: 'smooth',
      });
    }
  };

  return (
    <section className="space-y-4 px-6 md:px-10">
      <div className="flex items-center space-x-3">
        <div className="w-1 h-7 rounded-full bg-gradient-to-b from-primary to-amber-600" />
        <div>
          <h3 className="text-xl md:text-2xl font-black text-white tracking-wide flex items-center space-x-2">
            {Icon && <Icon className="w-5 h-5 text-primary" />}
            <span>{title}</span>
          </h3>
          {subtitle && <p className="text-xs text-gray-400 mt-0.5">{subtitle}</p>}
        </div>
      </div>

      <div className="relative group/row">
        <button
          onClick={() => scroll('left')}
          className="hidden md:flex absolute left-2 top-1/3 z-20 bg-black/75 hover:bg-primary hover:text-black p-2.5 rounded-full text-white opacity-0 group-hover/row:opacity-100 transition shadow-xl cursor-pointer"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>

        <div ref={rowRef} className="flex space-x-4 overflow-x-auto scrollbar-none pb-2 pt-1">
          {loading && movies.length === 0
            ? Array.from({ length: 7 }).map((_, i) => (
                <div key={i} className="min-w-[165px] w-[165px] sm:min-w-[185px] sm:w-[185px] flex-shrink-0 space-y-2">
                  <div className="aspect-[2/3] rounded-xl skeleton-shimmer" />
                  <div className="h-4 w-3/4 rounded skeleton-shimmer" />
                </div>
              ))
            : movies.map((movie) => (
                <div
                  key={`${movie.movieId}-${movie.imdbId}`}
                  className="min-w-[165px] w-[165px] sm:min-w-[185px] sm:w-[185px] flex-shrink-0"
                >
                  <MovieCard movie={movie} onSelect={onSelect} />
                </div>
              ))}
        </div>

        <button
          onClick={() => scroll('right')}
          className="hidden md:flex absolute right-2 top-1/3 z-20 bg-black/75 hover:bg-primary hover:text-black p-2.5 rounded-full text-white opacity-0 group-hover/row:opacity-100 transition shadow-xl cursor-pointer"
        >
          <ChevronRight className="w-5 h-5" />
        </button>
      </div>
    </section>
  );
}

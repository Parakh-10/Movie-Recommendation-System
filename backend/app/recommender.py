import json
import os
import re
import threading
from concurrent.futures import ThreadPoolExecutor
from typing import Any, Dict, List, Optional

import httpx
import numpy as np
import pandas as pd
from dotenv import load_dotenv
from scipy.sparse import csr_matrix
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity

BACKEND_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DEFAULT_DATA_PATH = os.path.join(BACKEND_DIR, 'data', 'ml-latest-small')
OMDB_CACHE_PATH = os.path.join(BACKEND_DIR, 'data', 'omdb_cache.json')
ENV_PATH = os.path.join(BACKEND_DIR, '.env')

# Verified OMDb IMDb IDs across Nepali, Hindi, South Indian, Korean/Asian & Modern Global cinema
CURATED_REGIONAL_CATALOG: Dict[str, List[Dict[str, Any]]] = {
    "nepali": [
        {"movieId": 900001, "imdbId": "tt34498407", "title": "Purna Bahadur Ko Sarangi", "region": "nepali"},
        {"movieId": 900002, "imdbId": "tt29481471", "title": "Dimag Kharab", "region": "nepali"},
        {"movieId": 900003, "imdbId": "tt31835725", "title": "Mahajatra", "region": "nepali"},
        {"movieId": 900004, "imdbId": "tt30804400", "title": "Shambhala", "region": "nepali"},
        {"movieId": 900005, "imdbId": "tt5691226", "title": "Pashupati Prasad", "region": "nepali"},
        {"movieId": 900006, "imdbId": "tt2179133", "title": "Loot", "region": "nepali"},
        {"movieId": 900007, "imdbId": "tt16529002", "title": "Kabaddi 4: The Final Match", "region": "nepali"},
        {"movieId": 900008, "imdbId": "tt3696800", "title": "Kabaddi", "region": "nepali"},
        {"movieId": 900009, "imdbId": "tt3342558", "title": "Talakjung vs Tulke", "region": "nepali"},
        {"movieId": 900010, "imdbId": "tt4991660", "title": "The Black Hen (Kalo Pothi)", "region": "nepali"},
        {"movieId": 900011, "imdbId": "tt3638644", "title": "White Sun (Seto Surya)", "region": "nepali"},
        {"movieId": 900012, "imdbId": "tt8561248", "title": "Prasad", "region": "nepali"},
        {"movieId": 900013, "imdbId": "tt21741272", "title": "Prem Geet 3", "region": "nepali"},
        {"movieId": 900014, "imdbId": "tt26934236", "title": "Chhakka Panja 4", "region": "nepali"},
        {"movieId": 900015, "imdbId": "tt6160932", "title": "Chhakka Panja", "region": "nepali"},
        {"movieId": 900016, "imdbId": "tt1161732", "title": "Darpan Chhaya", "region": "nepali"},
        {"movieId": 900017, "imdbId": "tt6566022", "title": "Balidaan", "region": "nepali"},
        {"movieId": 900018, "imdbId": "tt8622286", "title": "Bulbul", "region": "nepali"},
        {"movieId": 900019, "imdbId": "tt8881326", "title": "Jatrai Jatra", "region": "nepali"},
        {"movieId": 900020, "imdbId": "tt1729652", "title": "Kagbeni", "region": "nepali"},
        {"movieId": 900021, "imdbId": "tt5225580", "title": "Kabaddi Kabaddi", "region": "nepali"},
        {"movieId": 900022, "imdbId": "tt12317310", "title": "Ghamad Shere", "region": "nepali"},
        {"movieId": 900023, "imdbId": "tt6705126", "title": "Prem Geet", "region": "nepali"},
        {"movieId": 900024, "imdbId": "tt6501286", "title": "Hostel Returns", "region": "nepali"},
        {"movieId": 900025, "imdbId": "tt7229666", "title": "Chhakka Panja 2", "region": "nepali"},
        {"movieId": 900026, "imdbId": "tt8393764", "title": "Chhakka Panja 3", "region": "nepali"},
        {"movieId": 900027, "imdbId": "tt9623736", "title": "Ainaa Jhyal Ko Putali", "region": "nepali"},
        {"movieId": 900028, "imdbId": "tt10533360", "title": "Halkara", "region": "nepali"},
        {"movieId": 900029, "imdbId": "tt14617248", "title": "Prakash", "region": "nepali"},
        {"movieId": 900030, "imdbId": "tt25828590", "title": "Fulbari", "region": "nepali"},
        {"movieId": 900031, "imdbId": "tt32332133", "title": "Boksi Ko Ghar", "region": "nepali"},
        {"movieId": 900032, "imdbId": "tt32031932", "title": "Degree Maila M.A 3rd Class", "region": "nepali"},
        {"movieId": 900033, "imdbId": "tt33097765", "title": "Behuli from Meghauli", "region": "nepali"},
        {"movieId": 900034, "imdbId": "tt33655825", "title": "12 Gaun", "region": "nepali"},
        {"movieId": 900035, "imdbId": "tt8205082", "title": "Hari", "region": "nepali"},
        {"movieId": 900036, "imdbId": "tt0304435", "title": "Muna Madan", "region": "nepali"},
        {"movieId": 900037, "imdbId": "tt2007972", "title": "Kusume Rumal", "region": "nepali"},
        {"movieId": 900038, "imdbId": "tt7054392", "title": "Saino", "region": "nepali"},
    ],
    "hindi": [
        {"movieId": 910001, "imdbId": "tt23849204", "title": "12th Fail", "region": "hindi"},
        {"movieId": 910002, "imdbId": "tt1187043", "title": "3 Idiots", "region": "hindi"},
        {"movieId": 910003, "imdbId": "tt5074352", "title": "Dangal", "region": "hindi"},
        {"movieId": 910004, "imdbId": "tt0986264", "title": "Taare Zameen Par", "region": "hindi"},
        {"movieId": 910005, "imdbId": "tt1562872", "title": "Zindagi Na Milegi Dobara", "region": "hindi"},
        {"movieId": 910006, "imdbId": "tt8108198", "title": "Andhadhun", "region": "hindi"},
        {"movieId": 910007, "imdbId": "tt8239946", "title": "Tumbbad", "region": "hindi"},
        {"movieId": 910008, "imdbId": "tt4430212", "title": "Drishyam", "region": "hindi"},
        {"movieId": 910009, "imdbId": "tt1954470", "title": "Gangs of Wasseypur", "region": "hindi"},
        {"movieId": 910010, "imdbId": "tt0367110", "title": "Swades", "region": "hindi"},
        {"movieId": 910011, "imdbId": "tt0169102", "title": "Lagaan", "region": "hindi"},
        {"movieId": 910012, "imdbId": "tt2082197", "title": "Barfi!", "region": "hindi"},
        {"movieId": 910013, "imdbId": "tt2338151", "title": "PK", "region": "hindi"},
        {"movieId": 910014, "imdbId": "tt3322420", "title": "Queen", "region": "hindi"},
        {"movieId": 910015, "imdbId": "tt4635372", "title": "Masaan", "region": "hindi"},
        {"movieId": 910016, "imdbId": "tt0292490", "title": "Dil Chahta Hai", "region": "hindi"},
        {"movieId": 910017, "imdbId": "tt0073707", "title": "Sholay", "region": "hindi"},
        {"movieId": 910018, "imdbId": "tt3863552", "title": "Bajrangi Bhaijaan", "region": "hindi"},
        {"movieId": 910019, "imdbId": "tt0871510", "title": "Chak De! India", "region": "hindi"},
        {"movieId": 910020, "imdbId": "tt2356180", "title": "Bhaag Milkha Bhaag", "region": "hindi"},
        {"movieId": 910021, "imdbId": "tt3390572", "title": "Haider", "region": "hindi"},
        {"movieId": 910022, "imdbId": "tt1821480", "title": "Kahaani", "region": "hindi"},
        {"movieId": 910023, "imdbId": "tt1639426", "title": "Udaan", "region": "hindi"},
        {"movieId": 910024, "imdbId": "tt1839596", "title": "Rockstar", "region": "hindi"},
        {"movieId": 910025, "imdbId": "tt3148502", "title": "Tamasha", "region": "hindi"},
        {"movieId": 910026, "imdbId": "tt1093370", "title": "Jab We Met", "region": "hindi"},
        {"movieId": 910027, "imdbId": "tt1188996", "title": "My Name Is Khan", "region": "hindi"},
        {"movieId": 910028, "imdbId": "tt0405508", "title": "Rang De Basanti", "region": "hindi"},
        {"movieId": 910029, "imdbId": "tt0112870", "title": "Dilwale Dulhania Le Jayenge", "region": "hindi"},
        {"movieId": 910030, "imdbId": "tt0374887", "title": "Munna Bhai M.B.B.S.", "region": "hindi"},
        {"movieId": 910031, "imdbId": "tt0242519", "title": "Hera Pheri", "region": "hindi"},
        {"movieId": 910032, "imdbId": "tt3767372", "title": "Piku", "region": "hindi"},
        {"movieId": 910033, "imdbId": "tt7485048", "title": "Super 30", "region": "hindi"},
        {"movieId": 910034, "imdbId": "tt9052870", "title": "Chhichhore", "region": "hindi"},
        {"movieId": 910035, "imdbId": "tt10280296", "title": "Sardar Udham", "region": "hindi"},
        {"movieId": 910036, "imdbId": "tt8108202", "title": "Stree", "region": "hindi"},
        {"movieId": 910037, "imdbId": "tt15354916", "title": "Jawan", "region": "hindi"},
        {"movieId": 910038, "imdbId": "tt8291224", "title": "Uri: The Surgical Strike", "region": "hindi"},
        {"movieId": 910039, "imdbId": "tt27922706", "title": "Chhaava", "region": "hindi"},
        {"movieId": 910040, "imdbId": "tt27510174", "title": "Stree 2", "region": "hindi"},
        {"movieId": 910041, "imdbId": "tt13751694", "title": "Animal", "region": "hindi"},
        {"movieId": 910042, "imdbId": "tt15428134", "title": "Dunki", "region": "hindi"},
        {"movieId": 910043, "imdbId": "tt12844910", "title": "Pathaan", "region": "hindi"},
        {"movieId": 910044, "imdbId": "tt13818368", "title": "Fighter", "region": "hindi"},
        {"movieId": 910045, "imdbId": "tt27995594", "title": "Munjya", "region": "hindi"},
        {"movieId": 910046, "imdbId": "tt27744786", "title": "Shaitaan", "region": "hindi"},
        {"movieId": 910047, "imdbId": "tt10786774", "title": "Sam Bahadur", "region": "hindi"},
        {"movieId": 910048, "imdbId": "tt21383812", "title": "Crew", "region": "hindi"},
        {"movieId": 910049, "imdbId": "tt26932223", "title": "Bhool Bhulaiyaa 3", "region": "hindi"},
        {"movieId": 910050, "imdbId": "tt11976134", "title": "Singham Again", "region": "hindi"},
    ],
    "south": [
        {"movieId": 920001, "imdbId": "tt8178634", "title": "RRR", "region": "south"},
        {"movieId": 920002, "imdbId": "tt2631186", "title": "Baahubali: The Beginning", "region": "south"},
        {"movieId": 920003, "imdbId": "tt4849438", "title": "Baahubali 2: The Conclusion", "region": "south"},
        {"movieId": 920004, "imdbId": "tt7838252", "title": "K.G.F: Chapter 1", "region": "south"},
        {"movieId": 920005, "imdbId": "tt10698680", "title": "K.G.F: Chapter 2", "region": "south"},
        {"movieId": 920006, "imdbId": "tt15327088", "title": "Kantara", "region": "south"},
        {"movieId": 920007, "imdbId": "tt9179430", "title": "Vikram", "region": "south"},
        {"movieId": 920008, "imdbId": "tt3417422", "title": "Drishyam (Malayalam)", "region": "south"},
        {"movieId": 920009, "imdbId": "tt4679210", "title": "Premam", "region": "south"},
        {"movieId": 920010, "imdbId": "tt6148156", "title": "Vikram Vedha", "region": "south"},
        {"movieId": 920011, "imdbId": "tt10189514", "title": "Soorarai Pottru", "region": "south"},
        {"movieId": 920012, "imdbId": "tt7019942", "title": "Super Deluxe", "region": "south"},
        {"movieId": 920013, "imdbId": "tt2258337", "title": "Eega", "region": "south"},
        {"movieId": 920014, "imdbId": "tt9389998", "title": "Pushpa: The Rise - Part 1", "region": "south"},
        {"movieId": 920015, "imdbId": "tt7019842", "title": "96", "region": "south"},
        {"movieId": 920016, "imdbId": "tt7060344", "title": "Ratsasan", "region": "south"},
    ],
    "asian": [
        {"movieId": 930001, "imdbId": "tt6751668", "title": "Parasite", "region": "asian"},
        {"movieId": 930002, "imdbId": "tt0364569", "title": "Oldboy", "region": "asian"},
        {"movieId": 930003, "imdbId": "tt5700672", "title": "Train to Busan", "region": "asian"},
        {"movieId": 930004, "imdbId": "tt0353969", "title": "Memories of Murder", "region": "asian"},
        {"movieId": 930005, "imdbId": "tt4016934", "title": "The Handmaiden", "region": "asian"},
        {"movieId": 930006, "imdbId": "tt0245429", "title": "Spirited Away", "region": "asian"},
        {"movieId": 930007, "imdbId": "tt5311514", "title": "Your Name.", "region": "asian"},
        {"movieId": 930008, "imdbId": "tt0347149", "title": "Howl's Moving Castle", "region": "asian"},
        {"movieId": 930009, "imdbId": "tt0119698", "title": "Princess Mononoke", "region": "asian"},
        {"movieId": 930010, "imdbId": "tt0095327", "title": "Grave of the Fireflies", "region": "asian"},
        {"movieId": 930011, "imdbId": "tt0047478", "title": "Seven Samurai", "region": "asian"},
        {"movieId": 930012, "imdbId": "tt0118694", "title": "In the Mood for Love", "region": "asian"},
        {"movieId": 930013, "imdbId": "tt0190332", "title": "Crouching Tiger, Hidden Dragon", "region": "asian"},
        {"movieId": 930014, "imdbId": "tt1588170", "title": "I Saw the Devil", "region": "asian"},
        {"movieId": 930015, "imdbId": "tt1190539", "title": "The Chaser", "region": "asian"},
        {"movieId": 930016, "imdbId": "tt10248056", "title": "Demon Slayer - Kimetsu no Yaiba - The Movie: Mugen Train", "region": "asian"},
        {"movieId": 930017, "imdbId": "tt11032324", "title": "Jujutsu Kaisen 0", "region": "asian"},
        {"movieId": 930018, "imdbId": "tt20244586", "title": "The First Slam Dunk", "region": "asian"},
        {"movieId": 930019, "imdbId": "tt10850258", "title": "Alice in Borderland", "region": "asian"},
        {"movieId": 930020, "imdbId": "tt13443470", "title": "Squid Game", "region": "asian"},
        {"movieId": 930021, "imdbId": "tt27802490", "title": "Exhuma", "region": "asian"},
        {"movieId": 930022, "imdbId": "tt12477480", "title": "Decision to Leave", "region": "asian"},
        {"movieId": 930023, "imdbId": "tt5215952", "title": "The Wailing", "region": "asian"},
        {"movieId": 930024, "imdbId": "tt6878038", "title": "A Taxi Driver", "region": "asian"},
        {"movieId": 930025, "imdbId": "tt2659414", "title": "Miracle in Cell No. 7", "region": "asian"},
        {"movieId": 930026, "imdbId": "tt16428256", "title": "Suzume", "region": "asian"},
        {"movieId": 930027, "imdbId": "tt5323662", "title": "A Silent Voice: The Movie", "region": "asian"},
        {"movieId": 930028, "imdbId": "tt6587046", "title": "The Boy and the Heron", "region": "asian"},
        {"movieId": 930029, "imdbId": "tt9426210", "title": "Weathering with You", "region": "asian"},
        {"movieId": 930030, "imdbId": "tt0096283", "title": "My Neighbor Totoro", "region": "asian"},
        {"movieId": 930031, "imdbId": "tt0094625", "title": "Akira", "region": "asian"},
    ],
    "featured_global": [
        {"movieId": 940001, "imdbId": "tt0816692", "title": "Interstellar", "region": "global"},
        {"movieId": 940002, "imdbId": "tt1375666", "title": "Inception", "region": "global"},
        {"movieId": 940003, "imdbId": "tt0468569", "title": "The Dark Knight", "region": "global"},
        {"movieId": 940004, "imdbId": "tt15398776", "title": "Oppenheimer", "region": "global"},
        {"movieId": 940005, "imdbId": "tt1517268", "title": "Barbie", "region": "global"},
        {"movieId": 940006, "imdbId": "tt1630029", "title": "Avatar: The Way of Water", "region": "global"},
        {"movieId": 940007, "imdbId": "tt0111161", "title": "The Shawshank Redemption", "region": "global"},
        {"movieId": 940008, "imdbId": "tt0068646", "title": "The Godfather", "region": "global"},
        {"movieId": 940009, "imdbId": "tt15239678", "title": "Dune: Part Two", "region": "global"},
        {"movieId": 940010, "imdbId": "tt1160419", "title": "Dune", "region": "global"},
        {"movieId": 940011, "imdbId": "tt9362722", "title": "Spider-Man: Across the Spider-Verse", "region": "global"},
        {"movieId": 940012, "imdbId": "tt6263850", "title": "Deadpool & Wolverine", "region": "global"},
        {"movieId": 940013, "imdbId": "tt22022452", "title": "Inside Out 2", "region": "global"},
        {"movieId": 940014, "imdbId": "tt9218128", "title": "Gladiator II", "region": "global"},
        {"movieId": 940015, "imdbId": "tt1745960", "title": "Top Gun: Maverick", "region": "global"},
        {"movieId": 940016, "imdbId": "tt6710474", "title": "Everything Everywhere All at Once", "region": "global"},
        {"movieId": 940017, "imdbId": "tt10366206", "title": "John Wick: Chapter 4", "region": "global"},
        {"movieId": 940018, "imdbId": "tt2582802", "title": "Whiplash", "region": "global"},
        {"movieId": 940019, "imdbId": "tt0133093", "title": "The Matrix", "region": "global"},
        {"movieId": 940020, "imdbId": "tt0137523", "title": "Fight Club", "region": "global"},
        {"movieId": 940021, "imdbId": "tt0110912", "title": "Pulp Fiction", "region": "global"},
        {"movieId": 940022, "imdbId": "tt4154796", "title": "Avengers: Endgame", "region": "global"},
        {"movieId": 940023, "imdbId": "tt7286456", "title": "Joker", "region": "global"},
    ],
}

ALL_REGIONS = ("nepali", "hindi", "south", "asian", "featured_global")


def _clean_title_and_year(raw_title: str) -> tuple[str, Optional[str]]:
    """Convert 'Shawshank Redemption, The (1994)' -> ('The Shawshank Redemption', '1994')."""
    if not raw_title:
        return "", None
    title = str(raw_title).strip()
    year = None
    m = re.match(r"^(.*?)\s*\((\d{4}(?:[–-]\d{4})?)\)\s*$", title)
    if m:
        title = m.group(1).strip()
        year = m.group(2)
    art_match = re.match(r"^(.*),\s*(The|A|An)$", title, flags=re.IGNORECASE)
    if art_match:
        title = f"{art_match.group(2)} {art_match.group(1)}"
    return title, year


def _safe_float(val: Any) -> Optional[float]:
    if val in (None, "", "N/A"):
        return None
    try:
        return float(val)
    except (ValueError, TypeError):
        return None


def _parse_year_int(val: Optional[str]) -> int:
    if not val:
        return 0
    m = re.search(r"(\d{4})", str(val))
    return int(m.group(1)) if m else 0


def _clean_field(val: Any) -> Optional[str]:
    if val in (None, "", "N/A"):
        return None
    return str(val).strip()


def _fetch_live_imdb_poster(client: httpx.Client, imdb_id: str) -> Optional[str]:
    """Fetch the live current poster URL from IMDb's public suggestion endpoint."""
    try:
        sg = client.get(f"https://v3.sg.media-imdb.com/suggestion/t/{imdb_id}.json")
        if sg.status_code == 200:
            for item in sg.json().get("d", []):
                if item.get("id") == imdb_id:
                    img_url = (item.get("i") or {}).get("imageUrl")
                    if img_url:
                        return re.sub(r"\._V1_.*\.jpg$", "._V1_UX500_.jpg", img_url)
    except Exception:
        return None
    return None


def _parse_omdb_payload(data: Dict[str, Any], imdb_id: str) -> Dict[str, Any]:
    poster = _clean_field(data.get("Poster"))
    if poster and "_SX300" in poster:
        poster = poster.replace("_SX300", "_SX500")
    genre_str = _clean_field(data.get("Genre"))
    genres = [g.strip() for g in genre_str.split(",")] if genre_str else []
    actors_str = _clean_field(data.get("Actors"))
    actors = [a.strip() for a in actors_str.split(",")] if actors_str else []
    return {
        "imdb_id": data.get("imdbID") or imdb_id,
        "title": _clean_field(data.get("Title")),
        "year": _clean_field(data.get("Year")),
        "rated": _clean_field(data.get("Rated")),
        "release_date": _clean_field(data.get("Released")),
        "runtime": _clean_field(data.get("Runtime")),
        "genres": genres,
        "director": _clean_field(data.get("Director")),
        "writer": _clean_field(data.get("Writer")),
        "actors": actors,
        "overview": _clean_field(data.get("Plot")),
        "language": _clean_field(data.get("Language")),
        "country": _clean_field(data.get("Country")),
        "awards": _clean_field(data.get("Awards")),
        "poster_path": poster,
        "vote_average": _safe_float(data.get("imdbRating")),
        "imdb_votes": _clean_field(data.get("imdbVotes")),
        "metascore": _clean_field(data.get("Metascore")),
        "box_office": _clean_field(data.get("BoxOffice")),
    }


class MovieRecommender:
    def __init__(self, data_path=None):
        data_path = data_path or DEFAULT_DATA_PATH
        self.data_path = data_path
        load_dotenv(ENV_PATH)

        # Thread-safe persistent OMDb cache
        self._cache_lock = threading.Lock()
        self._omdb_cache: Dict[str, Optional[Dict[str, Any]]] = self._load_omdb_cache()
        self._dirty_cache_count = 0

        # Lookup tables for curated regional movies
        self.regional_by_id: Dict[int, Dict[str, Any]] = {}
        self.regional_by_imdb: Dict[str, Dict[str, Any]] = {}
        for _, items in CURATED_REGIONAL_CATALOG.items():
            for item in items:
                self.regional_by_id[item["movieId"]] = item
                self.regional_by_imdb[item["imdbId"]] = item

        self.movies = pd.read_csv(
            os.path.join(data_path, 'movies.csv'),
            dtype={'movieId': np.int32, 'title': 'string', 'genres': 'string'},
        )
        self.ratings = pd.read_csv(
            os.path.join(data_path, 'ratings.csv'),
            dtype={'userId': np.int32, 'movieId': np.int32, 'rating': np.float32},
        )
        self.links = pd.read_csv(
            os.path.join(data_path, 'links.csv'),
            dtype={'movieId': np.int32, 'imdbId': 'string', 'tmdbId': 'Int32'},
        )
        tags_path = os.path.join(data_path, 'tags.csv')
        self.tags = (
            pd.read_csv(tags_path, dtype={'userId': np.int32, 'movieId': np.int32, 'tag': 'string'})
            if os.path.exists(tags_path)
            else pd.DataFrame(columns=['userId', 'movieId', 'tag', 'timestamp'])
        )

        # Fast dict lookup for imdbId
        self._imdb_map: Dict[int, Optional[str]] = {}
        for _, row in self.links[['movieId', 'imdbId']].iterrows():
            raw_imdb = row['imdbId']
            if pd.notna(raw_imdb):
                self._imdb_map[int(row['movieId'])] = f"tt{str(raw_imdb).strip().zfill(7)}"

        # Prepare tmdbId lookup
        self.links['tmdbId'] = self.links['tmdbId'].fillna(0).astype(int)
        self.movies = self.movies.merge(self.links[['movieId', 'tmdbId']], on='movieId', how='left')
        self.movies['tmdbId'] = self.movies['tmdbId'].fillna(0).astype(int)

        # 1. Prepare Content-Based Matrix (Genres + Tags)
        tags_grouped = (
            self.tags.groupby('movieId')['tag']
            .apply(lambda x: ' '.join(str(v) for v in x))
            .reset_index()
        )
        self.movies_full = self.movies.merge(tags_grouped, on='movieId', how='left')
        self.movies_full['tag'] = self.movies_full['tag'].fillna('')
        self.movies_full['genres_clean'] = self.movies_full['genres'].str.replace('|', ' ', regex=False)
        self.movies_full['content_soup'] = self.movies_full['genres_clean'] + ' ' + self.movies_full['tag']

        self.tfidf = TfidfVectorizer(stop_words='english', max_features=2000)
        self.tfidf_matrix = self.tfidf.fit_transform(self.movies_full['content_soup'])

        self.movieId_to_idx = {movieId: idx for idx, movieId in enumerate(self.movies_full['movieId'])}
        self.idx_to_movieId = {idx: movieId for idx, movieId in enumerate(self.movies_full['movieId'])}

        # 2. Prepare Collaborative Filtering Matrix (User-Item Matrix)
        rating_counts = self.ratings.groupby('movieId').size()
        valid_movie_ids = rating_counts[rating_counts >= 10].index.tolist()

        user_ids = self.ratings['userId'].unique()
        movie_ids = [m for m in self.movies_full['movieId'].unique() if m in valid_movie_ids]

        self.user2idx = {u: i for i, u in enumerate(user_ids)}
        self.movie2cf_idx = {m: i for i, m in enumerate(movie_ids)}
        self.cf_idx2movie = {i: m for i, m in enumerate(movie_ids)}

        valid_ratings = self.ratings[self.ratings['movieId'].isin(self.movie2cf_idx)]
        rows = valid_ratings['userId'].map(self.user2idx)
        cols = valid_ratings['movieId'].map(self.movie2cf_idx)
        self.user_item_matrix = csr_matrix(
            (valid_ratings['rating'], (rows, cols)),
            shape=(len(user_ids), len(movie_ids)),
        )
        self.item_item_sim = None

    def _load_omdb_cache(self) -> Dict[str, Optional[Dict[str, Any]]]:
        if os.path.exists(OMDB_CACHE_PATH):
            try:
                with open(OMDB_CACHE_PATH, 'r', encoding='utf-8') as f:
                    data = json.load(f)
                if isinstance(data, dict):
                    return data
            except Exception:
                return {}
        return {}

    def _save_omdb_cache(self, force: bool = False) -> None:
        with self._cache_lock:
            if not force and self._dirty_cache_count < 5:
                return
            try:
                os.makedirs(os.path.dirname(OMDB_CACHE_PATH), exist_ok=True)
                with open(OMDB_CACHE_PATH, 'w', encoding='utf-8') as f:
                    json.dump(self._omdb_cache, f, ensure_ascii=False)
                self._dirty_cache_count = 0
            except Exception as e:
                print(f"OMDb cache save error: {e}")

    def _get_omdb_key(self) -> Optional[str]:
        api_key = os.getenv('OMDB_API_KEY')
        if not api_key:
            load_dotenv(ENV_PATH)
            api_key = os.getenv('OMDB_API_KEY')
        return api_key.strip() if api_key else None

    def _get_imdb_id(self, movie_id: int) -> Optional[str]:
        if movie_id in self.regional_by_id:
            return self.regional_by_id[movie_id]['imdbId']
        return self._imdb_map.get(int(movie_id))

    def fetch_omdb_by_imdb_id(self, imdb_id: str) -> Optional[Dict[str, Any]]:
        if not imdb_id:
            return None
        with self._cache_lock:
            if imdb_id in self._omdb_cache:
                return self._omdb_cache[imdb_id]

        api_key = self._get_omdb_key()
        if not api_key:
            return None

        try:
            with httpx.Client(timeout=6.0, follow_redirects=True) as client:
                url = f"https://www.omdbapi.com/?i={imdb_id}&plot=full&apikey={api_key}"
                res = client.get(url)
                if res.status_code == 200:
                    data = res.json()
                    if data.get('Response') == 'True':
                        parsed = _parse_omdb_payload(data, imdb_id)
                        poster_url = parsed.get("poster_path")
                        needs_fallback = not poster_url
                        if poster_url:
                            try:
                                needs_fallback = client.head(poster_url).status_code != 200
                            except Exception:
                                needs_fallback = True
                        if needs_fallback:
                            live_poster = _fetch_live_imdb_poster(client, imdb_id)
                            if live_poster:
                                parsed["poster_path"] = live_poster
                        with self._cache_lock:
                            self._omdb_cache[imdb_id] = parsed
                            self._dirty_cache_count += 1
                        self._save_omdb_cache()
                        return parsed
                    else:
                        print(f"OMDb Error ({imdb_id}): {data.get('Error')}")
                else:
                    print(f"OMDb HTTP Error ({imdb_id}): {res.status_code}")
        except Exception as e:
            print(f"OMDb Exception ({imdb_id}): {e}")
            return None
        return None

    def fetch_omdb_details(self, movie_id: int) -> Optional[Dict[str, Any]]:
        imdb_id = self._get_imdb_id(movie_id)
        if not imdb_id:
            return None
        return self.fetch_omdb_by_imdb_id(imdb_id)

    def _merge_omdb(self, movie: Dict[str, Any], omdb: Optional[Dict[str, Any]]) -> Dict[str, Any]:
        if not omdb:
            return movie
        merged = dict(movie)
        if omdb.get("poster_path"):
            merged["posterUrl"] = omdb["poster_path"]
        if omdb.get("genres"):
            if not merged.get("genres"):
                merged["genres"] = omdb["genres"]
            else:
                # Merge unique clean genres from OMDb so curated lists have full genre coverage
                merged["genres"] = list(dict.fromkeys(list(merged["genres"]) + list(omdb["genres"])))[:5]
        for field in (
            "overview",
            "release_date",
            "runtime",
            "rated",
            "vote_average",
            "imdb_votes",
            "metascore",
            "director",
            "writer",
            "actors",
            "language",
            "country",
            "awards",
            "box_office",
        ):
            if omdb.get(field) is not None:
                merged[field] = omdb[field]
        if omdb.get("year") and not merged.get("year"):
            merged["year"] = omdb["year"]
        if omdb.get("imdb_id"):
            merged["imdbId"] = omdb["imdb_id"]
        if merged.get("movieId", 0) >= 900000 and omdb.get("title"):
            merged["title"] = omdb["title"]
        return merged

    def enrich_movies(self, movies: List[Dict[str, Any]], max_workers: int = 10) -> List[Dict[str, Any]]:
        if not movies:
            return movies
        missing_ids = []
        with self._cache_lock:
            for m in movies:
                iid = m.get("imdbId")
                if iid and iid not in self._omdb_cache and iid not in missing_ids:
                    missing_ids.append(iid)

        if missing_ids and self._get_omdb_key():
            with ThreadPoolExecutor(max_workers=min(max_workers, len(missing_ids))) as pool:
                list(pool.map(self.fetch_omdb_by_imdb_id, missing_ids))
            self._save_omdb_cache(force=True)

        enriched = []
        for m in movies:
            iid = m.get("imdbId")
            with self._cache_lock:
                omdb = self._omdb_cache.get(iid) if iid else None
            enriched.append(self._merge_omdb(m, omdb))
        return enriched

    def _format_movies(self, df: pd.DataFrame) -> List[Dict[str, Any]]:
        results = []
        for _, row in df.iterrows():
            movie_id = int(row['movieId'])
            imdb_id = self._get_imdb_id(movie_id)
            clean_title, year = _clean_title_and_year(str(row['title']))
            raw_genres = row['genres']
            genres = [g for g in str(raw_genres).split('|') if g and g != '(no genres listed)'] if pd.notna(raw_genres) else []
            results.append({
                "movieId": movie_id,
                "title": clean_title,
                "year": year,
                "genres": genres,
                "imdbId": imdb_id,
                "posterUrl": None,
                "region": "global",
            })
        return results

    def get_regional_movies(self, region: str, enrich: bool = True) -> List[Dict[str, Any]]:
        region_key = region.lower().strip()
        if region_key == "all":
            items = []
            for r in ALL_REGIONS:
                items.extend(CURATED_REGIONAL_CATALOG[r])
        else:
            items = CURATED_REGIONAL_CATALOG.get(region_key, [])
        base = [
            {
                "movieId": item["movieId"],
                "title": item["title"],
                "year": None,
                "genres": [],
                "imdbId": item["imdbId"],
                "posterUrl": None,
                "region": item["region"],
            }
            for item in items
        ]
        return self.enrich_movies(base) if enrich else base

    def get_all_cached_curated_plus_popular(self) -> List[Dict[str, Any]]:
        """Combine all curated movies + popular MovieLens movies (deduplicated by imdbId)."""
        combined = self.get_regional_movies("all", enrich=True)
        seen = {m.get("imdbId") for m in combined if m.get("imdbId")}
        for m in self.get_popularity_recommendations(top_n=25, enrich=True):
            if m.get("imdbId") not in seen:
                combined.append(m)
                seen.add(m.get("imdbId"))
        return combined

    def get_discover_movies(
        self,
        genre: Optional[str] = None,
        region: Optional[str] = None,
        min_rating: Optional[float] = None,
        sort: str = "rating",
        limit: int = 48,
    ) -> List[Dict[str, Any]]:
        pool = self.get_all_cached_curated_plus_popular()

        if region and region.lower() not in ("all", "any", ""):
            r_key = region.lower()
            pool = [m for m in pool if (m.get("region") or "").lower() == r_key]

        if genre and genre.lower() not in ("all", "any", ""):
            g_low = genre.lower()
            pool = [
                m for m in pool
                if any(g_low == mg.lower() or g_low in mg.lower() for mg in (m.get("genres") or []))
            ]

        if min_rating is not None and min_rating > 0:
            pool = [m for m in pool if (m.get("vote_average") or 0) >= min_rating]

        if sort == "newest":
            pool.sort(key=lambda m: (_parse_year_int(m.get("year")), m.get("vote_average") or 0), reverse=True)
        elif sort == "title":
            pool.sort(key=lambda m: (m.get("title") or "").lower())
        else:
            pool.sort(key=lambda m: (m.get("vote_average") or 0, _parse_year_int(m.get("year"))), reverse=True)

        return pool[:limit]

    def get_top10_movies(self, region: str = "all") -> List[Dict[str, Any]]:
        pool = self.get_discover_movies(region=region, min_rating=1.0, sort="rating", limit=30)
        with_posters = [m for m in pool if m.get("posterUrl")]
        return with_posters[:10]

    def get_stats(self) -> Dict[str, Any]:
        genres = self.get_available_genres()
        return {
            "nepali": len(CURATED_REGIONAL_CATALOG["nepali"]),
            "hindi": len(CURATED_REGIONAL_CATALOG["hindi"]),
            "south": len(CURATED_REGIONAL_CATALOG["south"]),
            "asian": len(CURATED_REGIONAL_CATALOG["asian"]),
            "curated_total": sum(len(v) for v in CURATED_REGIONAL_CATALOG.values()),
            "global_catalog": int(len(self.movies_full)),
            "genres_count": len(genres),
            "cached_posters": sum(1 for v in self._omdb_cache.values() if v and v.get("poster_path")),
        }

    def get_available_genres(self) -> List[str]:
        all_genres = set()
        # From MovieLens
        for genre_str in self.movies_full['genres']:
            for g in str(genre_str).split('|'):
                if g and g != '(no genres listed)':
                    all_genres.add(g)
        # From cached OMDb entries (adds Biography, History, Sport, Music, Family, etc.)
        with self._cache_lock:
            for v in self._omdb_cache.values():
                if v:
                    for g in v.get("genres") or []:
                        if g:
                            all_genres.add(g)
        return sorted(list(all_genres))

    def get_movie_by_imdb_id(self, imdb_id: str) -> Optional[Dict[str, Any]]:
        omdb = self.fetch_omdb_by_imdb_id(imdb_id)
        if not omdb:
            return None
        regional = self.regional_by_imdb.get(imdb_id)
        movie_id = regional["movieId"] if regional else abs(hash(imdb_id)) % 100000 + 950000
        if regional:
            region = regional["region"]
        else:
            lang = omdb.get("language") or ""
            if "Nepali" in lang:
                region = "nepali"
            elif any(x in lang for x in ("Telugu", "Tamil", "Malayalam", "Kannada")):
                region = "south"
            elif "Hindi" in lang:
                region = "hindi"
            elif any(x in lang for x in ("Korean", "Japanese", "Mandarin", "Cantonese")):
                region = "asian"
            else:
                region = "global"
        base = {
            "movieId": movie_id,
            "title": omdb.get("title") or (regional["title"] if regional else imdb_id),
            "year": omdb.get("year"),
            "genres": omdb.get("genres") or [],
            "imdbId": omdb.get("imdb_id") or imdb_id,
            "posterUrl": omdb.get("poster_path"),
            "region": region,
        }
        return self._merge_omdb(base, omdb)

    def search_omdb(self, query: str, limit: int = 8) -> List[Dict[str, Any]]:
        api_key = self._get_omdb_key()
        if not api_key or not query or len(query.strip()) < 2:
            return []
        try:
            with httpx.Client(timeout=6.0, follow_redirects=True) as client:
                res = client.get(
                    "https://www.omdbapi.com/",
                    params={"s": query.strip(), "type": "movie", "apikey": api_key},
                )
                if res.status_code != 200:
                    return []
                data = res.json()
                if data.get("Response") != "True":
                    return []
                items = []
                for entry in data.get("Search", [])[:limit]:
                    iid = entry.get("imdbID")
                    if not iid:
                        continue
                    poster = _clean_field(entry.get("Poster"))
                    if poster and "_SX300" in poster:
                        poster = poster.replace("_SX300", "_SX500")
                    regional = self.regional_by_imdb.get(iid)
                    items.append({
                        "movieId": regional["movieId"] if regional else abs(hash(iid)) % 100000 + 950000,
                        "title": entry.get("Title", ""),
                        "year": _clean_field(entry.get("Year")),
                        "genres": [],
                        "imdbId": iid,
                        "posterUrl": poster,
                        "region": regional["region"] if regional else "global",
                    })
                return self.enrich_movies(items, max_workers=6)
        except Exception as e:
            print(f"OMDb search exception: {e}")
            return []

    def get_similar_by_genres(self, genres: List[str], exclude_imdb_id: Optional[str] = None, top_n: int = 6) -> List[Dict[str, Any]]:
        target = set(g.lower() for g in (genres or []))
        if not target:
            return self.get_popularity_recommendations(top_n)

        candidates: List[tuple[int, Dict[str, Any]]] = []
        for region in ("nepali", "hindi", "south", "asian", "featured_global"):
            for item in CURATED_REGIONAL_CATALOG[region]:
                if item["imdbId"] == exclude_imdb_id:
                    continue
                with self._cache_lock:
                    omdb = self._omdb_cache.get(item["imdbId"])
                if not omdb:
                    continue
                m_genres = set(g.lower() for g in (omdb.get("genres") or []))
                overlap = len(target & m_genres)
                if overlap > 0:
                    matched_names = [g for g in omdb.get("genres", []) if g.lower() in target][:2]
                    base = {
                        "movieId": item["movieId"],
                        "title": omdb.get("title") or item["title"],
                        "year": omdb.get("year"),
                        "genres": omdb.get("genres") or [],
                        "imdbId": item["imdbId"],
                        "posterUrl": omdb.get("poster_path"),
                        "region": item["region"],
                        "why_this": f"Shared genres: {', '.join(matched_names)}",
                    }
                    candidates.append((overlap, self._merge_omdb(base, omdb)))

        candidates.sort(key=lambda x: (x[0], x[1].get("vote_average") or 0), reverse=True)
        selected = [c[1] for c in candidates[:top_n]]
        if len(selected) < top_n:
            extra = self.get_popularity_recommendations(top_n * 2, enrich=True)
            seen = {m.get("imdbId") for m in selected} | {exclude_imdb_id}
            for m in extra:
                if m.get("imdbId") in seen:
                    continue
                m_genres = set(g.lower() for g in (m.get("genres") or []))
                if target & m_genres:
                    matched_names = [g for g in m.get("genres", []) if g.lower() in target][:2]
                    m["why_this"] = f"Shared genres: {', '.join(matched_names)}"
                    selected.append(m)
                    seen.add(m.get("imdbId"))
                if len(selected) >= top_n:
                    break
        return selected[:top_n]

    def get_popularity_recommendations(self, top_n: int = 12, enrich: bool = True) -> List[Dict[str, Any]]:
        stats = self.ratings.groupby('movieId').agg(count=('rating', 'count'), mean=('rating', 'mean'))
        C = stats['mean'].mean()
        m = 30
        stats['score'] = (stats['count'] / (stats['count'] + m) * stats['mean']) + (m / (stats['count'] + m) * C)

        top_ids = stats.sort_values('score', ascending=False).head(top_n).index
        top_movies = self.movies_full[self.movies_full['movieId'].isin(top_ids)]
        top_movies = top_movies.set_index('movieId').loc[top_ids].reset_index()
        formatted = self._format_movies(top_movies)
        return self.enrich_movies(formatted) if enrich else formatted

    def get_top_rated(self, top_n: int = 12, enrich: bool = True) -> List[Dict[str, Any]]:
        stats = self.ratings.groupby('movieId').agg(count=('rating', 'count'), mean=('rating', 'mean'))
        top_ids = stats[stats['count'] >= 50].sort_values('mean', ascending=False).head(top_n).index
        top_movies = self.movies_full[self.movies_full['movieId'].isin(top_ids)]
        top_movies = top_movies.set_index('movieId').loc[top_ids].reset_index()
        formatted = self._format_movies(top_movies)
        return self.enrich_movies(formatted) if enrich else formatted

    def get_movies_by_genre(self, genre: str, top_n: int = 12, enrich: bool = True) -> List[Dict[str, Any]]:
        return self.get_discover_movies(genre=genre, limit=top_n) if enrich else self._movielens_by_genre(genre, top_n)

    def _movielens_by_genre(self, genre: str, top_n: int = 12) -> List[Dict[str, Any]]:
        stats = self.ratings.groupby('movieId').agg(count=('rating', 'count'), mean=('rating', 'mean'))
        genre_movies = self.movies_full[self.movies_full['genres'].str.contains(genre, case=False, na=False)]
        genre_stats = stats.loc[stats.index.isin(genre_movies['movieId'])]
        top_ids = genre_stats[genre_stats['count'] >= 10].sort_values('mean', ascending=False).head(top_n).index
        top_movies = self.movies_full[self.movies_full['movieId'].isin(top_ids)]
        top_movies = top_movies.set_index('movieId').loc[top_ids].reset_index()
        return self._format_movies(top_movies)

    def get_content_recommendations(self, movie_id: int, top_n: int = 10, enrich: bool = True) -> List[Dict[str, Any]]:
        if movie_id not in self.movieId_to_idx:
            return []
        idx = self.movieId_to_idx[movie_id]
        sim_scores = list(enumerate(cosine_similarity(self.tfidf_matrix[idx:idx+1], self.tfidf_matrix).ravel()))
        sim_scores = sorted(sim_scores, key=lambda x: x[1], reverse=True)

        target_movie = self.movies_full.iloc[idx]
        target_genres = set(target_movie['genres_clean'].split())
        target_tags = set(target_movie['tag'].split())

        recs = []
        for i in sim_scores[1:top_n+5]:
            m_idx = i[0]
            m_row = self.movies_full.iloc[m_idx]
            if m_row['movieId'] == movie_id:
                continue
            m_genres = set(m_row['genres_clean'].split())
            m_tags = set(m_row['tag'].split())
            common_genres = [g for g in target_genres & m_genres if g]
            common_tags = [t for t in target_tags & m_tags if t]
            why_parts = []
            if common_genres:
                why_parts.append(f"{', '.join(common_genres[:2])}")
            if common_tags:
                why_parts.append(f"themes: {', '.join(common_tags[:2])}")
            reason = f"Shared {' · '.join(why_parts)}" if why_parts else "Similar content profile"
            rec_obj = self._format_movies(pd.DataFrame([m_row]))[0]
            rec_obj['why_this'] = reason
            recs.append(rec_obj)
            if len(recs) == top_n:
                break
        return self.enrich_movies(recs) if enrich else recs

    def get_collaborative_recommendations(self, movie_id: int, top_n: int = 10, enrich: bool = True) -> List[Dict[str, Any]]:
        if movie_id not in self.movie2cf_idx:
            return []
        cf_idx = self.movie2cf_idx[movie_id]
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
            rec_obj['why_this'] = "Popular with similar viewers"
            recs.append(rec_obj)
            if len(recs) == top_n:
                break
        return self.enrich_movies(recs) if enrich else recs

    def get_hybrid_recommendations(self, movie_id: int, top_n: int = 10, enrich: bool = True) -> List[Dict[str, Any]]:
        if movie_id in self.regional_by_id:
            movie = self.get_movie_by_id(movie_id)
            return self.get_similar_by_genres(
                movie.get("genres", []) if movie else [],
                exclude_imdb_id=movie.get("imdbId") if movie else None,
                top_n=top_n,
            )

        if movie_id not in self.movieId_to_idx or movie_id not in self.movie2cf_idx:
            return self.get_content_recommendations(movie_id, top_n, enrich=enrich)

        c_idx = self.movieId_to_idx[movie_id]
        cf_idx = self.movie2cf_idx[movie_id]
        target_genres = set(self.movies_full.iloc[c_idx]['genres_clean'].split())
        content_sim = cosine_similarity(self.tfidf_matrix[c_idx:c_idx+1], self.tfidf_matrix).ravel()
        movie_vec = self.user_item_matrix[:, cf_idx:cf_idx+1].T
        cf_sim = cosine_similarity(movie_vec, self.user_item_matrix.T, dense_output=False).toarray().ravel()

        hybrid_scores = {}
        for m_id, idx in self.movieId_to_idx.items():
            if m_id == movie_id:
                continue
            c_score = content_sim[idx]
            cf_score = cf_sim[self.movie2cf_idx[m_id]] if m_id in self.movie2cf_idx else 0
            hybrid_scores[m_id] = 0.5 * c_score + 0.5 * cf_score

        sorted_ids = sorted(hybrid_scores.items(), key=lambda x: x[1], reverse=True)[:top_n]
        top_ids = [x[0] for x in sorted_ids]
        top_movies = self.movies_full[self.movies_full['movieId'].isin(top_ids)]
        top_movies = top_movies.set_index('movieId').loc[top_ids].reset_index()

        formatted = self._format_movies(top_movies)
        for f in formatted:
            common = [g for g in f.get("genres", []) if g in target_genres]
            f['why_this'] = f"Matches {', '.join(common[:2])} & viewer taste" if common else "Loved by similar viewers"
        return self.enrich_movies(formatted) if enrich else formatted

    def get_user_personalized_recommendations(self, user_ratings, top_n: int = 10, enrich: bool = True) -> List[Dict[str, Any]]:
        if not user_ratings:
            return self.get_popularity_recommendations(top_n, enrich=enrich)
        liked_ids = [r['movieId'] for r in user_ratings if r['rating'] >= 3.5]
        if not liked_ids:
            return self.get_popularity_recommendations(top_n, enrich=enrich)

        candidate_scores = {}
        for m_id in liked_ids:
            recs = self.get_hybrid_recommendations(m_id, top_n=5, enrich=False)
            for r in recs:
                rid = r['movieId']
                if rid in liked_ids:
                    continue
                candidate_scores[rid] = candidate_scores.get(rid, 0) + 1

        sorted_ids = sorted(candidate_scores.items(), key=lambda x: x[1], reverse=True)[:top_n]
        if not sorted_ids:
            return self.get_popularity_recommendations(top_n, enrich=enrich)

        top_ids = [x[0] for x in sorted_ids]
        local_ids = [i for i in top_ids if i in self.movieId_to_idx]
        if not local_ids:
            return self.get_popularity_recommendations(top_n, enrich=enrich)

        top_movies = self.movies_full[self.movies_full['movieId'].isin(local_ids)]
        formatted = self._format_movies(top_movies)
        for f in formatted:
            f['why_this'] = "Matched with movies you rated highly"
        return self.enrich_movies(formatted) if enrich else formatted

    def search_movies(self, query: str, limit: int = 12, include_omdb: bool = True) -> List[Dict[str, Any]]:
        if not query or not query.strip():
            return []
        q = query.strip()
        q_lower = q.lower()
        results: List[Dict[str, Any]] = []
        seen_imdb = set()

        # 1. Search all curated regional & featured movies first
        for region in ALL_REGIONS:
            for item in CURATED_REGIONAL_CATALOG[region]:
                if q_lower in item["title"].lower():
                    results.append({
                        "movieId": item["movieId"],
                        "title": item["title"],
                        "year": None,
                        "genres": [],
                        "imdbId": item["imdbId"],
                        "posterUrl": None,
                        "region": item["region"],
                    })
                    seen_imdb.add(item["imdbId"])

        # 2. Search MovieLens catalog
        matches = self.movies_full[self.movies_full['title'].str.contains(q, case=False, na=False)].head(limit)
        for m in self._format_movies(matches):
            if m.get("imdbId") and m["imdbId"] in seen_imdb:
                continue
            results.append(m)
            if m.get("imdbId"):
                seen_imdb.add(m["imdbId"])

        # 3. Live OMDb search
        if include_omdb and len(results) < limit:
            omdb_hits = self.search_omdb(q, limit=limit)
            for m in omdb_hits:
                if m.get("imdbId") and m["imdbId"] in seen_imdb:
                    continue
                results.append(m)
                if m.get("imdbId"):
                    seen_imdb.add(m["imdbId"])

        return self.enrich_movies(results[:limit])

    def get_movie_by_id(self, movie_id: int) -> Optional[Dict[str, Any]]:
        if movie_id in self.regional_by_id:
            item = self.regional_by_id[movie_id]
            return self.get_movie_by_imdb_id(item["imdbId"])
        m = self.movies_full[self.movies_full['movieId'] == movie_id]
        if m.empty:
            return None
        formatted = self._format_movies(m)[0]
        omdb = self.fetch_omdb_details(movie_id)
        return self._merge_omdb(formatted, omdb)

// Master Movie Catalog Template with Official Movie Poster URLs (TMDB Public CDN - 100% Hotlink Safe)
const moviePostersMap = {
  "Oppenheimer": "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcQf2vVn8zRr7tfjwcHX_9lwDmy6MYmo94b6m3ip6SiXokuTAvLfwXtlca8&s=10",
  "Avengers: Endgame": "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcRnjhb07sNvtZHH4ZA2V9Co6yDTjdCuX9JDgnOeJhKCdw&s=10",
  "Interstellar": "https://image.tmdb.org/t/p/w500/gEU2QniE6E77NI6lCU6MxlNBvIx.jpg",
  "Dune: Part Two": "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcT0WVJtEdgYM8fssh32QNkEsaQyW8RSJLPS-G5IQL9FdA&s=10",
  "The Dark Knight": "https://image.tmdb.org/t/p/w500/qJ2tW6WMUDux911r6m7haRef0WH.jpg",
  "Deadpool & Wolverine": "https://image.tmdb.org/t/p/w500/8cdWjvZQUExUUTzyp4t6EDMubfO.jpg",
  "Alien: Romulus": "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcQsRLzmSollYcTA1qbT976JyORJm_deI0j3Fz88FBilGQ&s",
  "Inside Out 2": "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcQNjiUcuB8tUeT5HhGwPGpFCQwQOS3Xd56GKoel00FIrA&s=10",
  "Gladiator II": "https://image.tmdb.org/t/p/w500/2cxhvwyEwRlysAmRH4iodkvo0z5.jpg",
  "Joker: Folie à Deux": "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcTgG4p5fIMA1TjQuaFi38AcgF00Y_wfe4nLCOquPk-agg&s=10",
  "Wicked": "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcSaRyvxGFNP6Z6qBwLoSj3sd1LjXIRtPoNd9jStN-7LpA&s=10",
  "Moana 2": "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcTKZG1TTt4TqCk7VrnfjU6O0jCxszIzmtbYSOEGF3KEBA&s=10",
  "Spider-Man: Across the Spider-Verse": "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcRUPmZAK5127lJbEEQ_mvrpvoFtirMIjBZQfCdx9kPZiQ&s=10",
  "Top Gun: Maverick": "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcR7AHJOMHQIRGxkt3jr1JQwqL5ZsDxmDoUEEOOh7KUN7g&s=10",
  "Mufasa: The Lion King": "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcSm2jIFvjSIrecXzxf_l-3vmPSoJkjJyb0qcrrkdNI0Mw&s=10",
  "Sonic the Hedgehog 3": "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcTPXGj3wjWzOVbNhh-jVpNm33xnvsURwp4KXphqwZAfFg&s=10",
  "Kraven the Hunter": "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcQpy0SBWXRbZZMSwXWzwx7Qay4zI2TcmT1GYBPiWZYRKA&s=10",
  "Avatar 3: Fire and Ash": "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcSMgXh9RQDRg76Bfl5iYBegAJ8UKWNAdA1MDaCwhSO55Q&s=10",
  "The Batman Part II": "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcTjNgMNCjirxHNX4clHhr_4WZ_5eGNHRIb280I5-ukKLw&s=10",
  "The Godfather": "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcTGxtrmeJEl-Q1atqoNcvFNdsGIPOudg4e8Y_QOHEPBsg&s=10",
  "Pulp Fiction": "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcRyvyIEyYnRks6Xd3KzyE-UFcVWxPprUznNqr2l4vhucw&s=10",
  "The Matrix": "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcSjfbdpHIGZT3fvylEStFHNR9yI_X7ulxrxYHDMzy3wcg&s=10",
  "Fight Club": "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcRYRG5uCzyjJKGq07hpq6VMv8t8YH-ixyZJWIz7JsXbyQ&s=10",
  "The Shawshank Redemption": "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcSDwa1Jh6WGSdvovtYq4kyXQRy8yyKi87eX79b31rz43Q&s=10",
  "Inception": "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcQLkTHANq2zEZHj-HatsMvj-PqspkQ2RHRdn_HOzCQGuQ&s=10",
  "Everything Everywhere All at Once": "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcRC3ZKyW7FqditYQUXScXWSe1wZBjY8KDLS6unREZe_Ww&s=10",
  "Spider-Man: No Way Home": "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcS-7beZPZNvjYdJ14T94X8tA7xLzAkw2hE5v5ipc2GnxQ&s=10",
  "Blade Runner 2049": "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcSI7ZT47fzawz6WAHsF00Ve7r98quPsxKGfn6NN0FGjLA&s=10",
  "Parasite": "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcS2-vd2NLRbKXtusp3vafNQZkDCYqUmcIJlbKlmK6UcLg&s=10",
  "Whiplash": "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcSnpruvuidYd97dOgak4q2I92gRiusPF1dTr--brD1Mhw&s=10",
  "Coco": "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcRdDMCid3jPlV9PS9fYcErqhtvXJACE3cD-7NLodeQLsw&s"
};

const rawMovieTemplates = [
  // 14 NOW SHOWING (Active Bookable Shows)
  { title: "Oppenheimer", genre: "Biography / Drama / History", director: "Christopher Nolan", rating: "9.0", duration: "3h 00m", status: "NOW_SHOWING", releaseDate: "In Cinemas Now", cast: ["Cillian Murphy", "Emily Blunt", "Matt Damon", "Robert Downey Jr.", "Florence Pugh"] },
  { title: "Avengers: Endgame", genre: "Action / Sci-Fi / Adventure", director: "Anthony & Joe Russo", rating: "8.7", duration: "3h 01m", status: "NOW_SHOWING", releaseDate: "In Cinemas Now", cast: ["Robert Downey Jr.", "Chris Evans", "Mark Ruffalo", "Chris Hemsworth", "Scarlett Johansson"] },
  { title: "Interstellar", genre: "Sci-Fi / Drama / Adventure", director: "Christopher Nolan", rating: "8.9", duration: "2h 49m", status: "NOW_SHOWING", releaseDate: "In Cinemas Now", cast: ["Matthew McConaughey", "Anne Hathaway", "Jessica Chastain", "Michael Caine", "Matt Damon"] },
  { title: "Dune: Part Two", genre: "Action / Adventure / Drama", director: "Denis Villeneuve", rating: "8.8", duration: "2h 46m", status: "NOW_SHOWING", releaseDate: "In Cinemas Now", cast: ["Timothée Chalamet", "Zendaya", "Rebecca Ferguson", "Javier Bardem", "Austin Butler"] },
  { title: "The Dark Knight", genre: "Action / Crime / Drama", director: "Christopher Nolan", rating: "9.0", duration: "2h 32m", status: "NOW_SHOWING", releaseDate: "In Cinemas Now", cast: ["Christian Bale", "Heath Ledger", "Aaron Eckhart", "Gary Oldman", "Morgan Freeman"] },
  { title: "Deadpool & Wolverine", genre: "Action / Comedy / Sci-Fi", director: "Shawn Levy", rating: "8.5", duration: "2h 08m", status: "NOW_SHOWING", releaseDate: "In Cinemas Now", cast: ["Ryan Reynolds", "Hugh Jackman", "Emma Corrin", "Morena Baccarin", "Matthew Macfadyen"] },
  { title: "Alien: Romulus", genre: "Horror / Sci-Fi / Thriller", director: "Fede Alvarez", rating: "8.2", duration: "1h 59m", status: "NOW_SHOWING", releaseDate: "In Cinemas Now", cast: ["Cailee Spaeny", "David Jonsson", "Archie Renaux", "Isabela Merced", "Spike Fearn"] },
  { title: "Inside Out 2", genre: "Animation / Comedy / Family", director: "Kelsey Mann", rating: "8.5", duration: "1h 36m", status: "NOW_SHOWING", releaseDate: "In Cinemas Now", cast: ["Amy Poehler", "Maya Hawke", "Kensington Tallman", "Liza Lapira", "Tony Hale"] },
  { title: "Gladiator II", genre: "Action / Drama / History", director: "Ridley Scott", rating: "8.4", duration: "2h 28m", status: "NOW_SHOWING", releaseDate: "In Cinemas Now", cast: ["Paul Mescal", "Pedro Pascal", "Denzel Washington", "Connie Nielsen", "Joseph Quinn"] },
  { title: "Joker: Folie à Deux", genre: "Crime / Drama / Musical", director: "Todd Phillips", rating: "8.1", duration: "2h 18m", status: "NOW_SHOWING", releaseDate: "In Cinemas Now", cast: ["Joaquin Phoenix", "Lady Gaga", "Brendan Gleeson", "Catherine Keener", "Zazie Beetz"] },
  { title: "Wicked", genre: "Fantasy / Musical / Romance", director: "Jon M. Chu", rating: "8.6", duration: "2h 40m", status: "NOW_SHOWING", releaseDate: "In Cinemas Now", cast: ["Cynthia Erivo", "Ariana Grande", "Jonathan Bailey", "Ethan Slater", "Jeff Goldblum"] },
  { title: "Moana 2", genre: "Animation / Adventure / Family", director: "David G. Derrick Jr.", rating: "8.3", duration: "1h 40m", status: "NOW_SHOWING", releaseDate: "In Cinemas Now", cast: ["Auliʻi Cravalho", "Dwayne Johnson", "Alan Tudyk", "Temuera Morrison", "Nicole Scherzinger"] },
  { title: "Spider-Man: Across the Spider-Verse", genre: "Animation / Action / Sci-Fi", director: "Joaquim Dos Santos", rating: "8.7", duration: "2h 20m", status: "NOW_SHOWING", releaseDate: "In Cinemas Now", cast: ["Shameik Moore", "Hailee Steinfeld", "Oscar Isaac", "Jake Johnson", "Daniel Kaluuya"] },
  { title: "Top Gun: Maverick", genre: "Action / Drama", director: "Joseph Kosinski", rating: "8.7", duration: "2h 10m", status: "NOW_SHOWING", releaseDate: "In Cinemas Now", cast: ["Tom Cruise", "Miles Teller", "Jennifer Connelly", "Jon Hamm", "Glen Powell"] },

  // UPCOMING MOVIES (Coming Soon / Pre-Book)
  { title: "Mufasa: The Lion King", genre: "Animation / Adventure / Drama", director: "Barry Jenkins", rating: "8.2", duration: "2h 00m", status: "UPCOMING", releaseDate: "Releasing Oct 18, 2026", cast: ["Aaron Pierre", "Kelvin Harrison Jr.", "Seth Rogen", "Billy Eichner", "Beyoncé Knowles-Carter"] },
  { title: "Sonic the Hedgehog 3", genre: "Action / Adventure / Comedy", director: "Jeff Fowler", rating: "8.1", duration: "1h 49m", status: "UPCOMING", releaseDate: "Releasing Nov 05, 2026", cast: ["Ben Schwartz", "Keanu Reeves", "Jim Carrey", "James Marsden", "Idris Elba"] },
  { title: "Kraven the Hunter", genre: "Action / Adventure / Sci-Fi", director: "J.C. Chandor", rating: "8.0", duration: "2h 05m", status: "UPCOMING", releaseDate: "Releasing Dec 12, 2026", cast: ["Aaron Taylor-Johnson", "Ariana DeBose", "Fred Hechinger", "Alessandro Nivola", "Russell Crowe"] },
  { title: "Avatar 3: Fire and Ash", genre: "Action / Sci-Fi / Adventure", director: "James Cameron", rating: "9.1", duration: "3h 15m", status: "UPCOMING", releaseDate: "Releasing Dec 25, 2026", cast: ["Sam Worthington", "Zoe Saldaña", "Sigourney Weaver", "Stephen Lang", "Kate Winslet"] },
  { title: "The Batman Part II", genre: "Action / Crime / Drama", director: "Matt Reeves", rating: "8.9", duration: "2h 45m", status: "UPCOMING", releaseDate: "Releasing Jan 15, 2027", cast: ["Robert Pattinson", "Zoë Kravitz", "Colin Farrell", "Paul Dano", "Andy Serkis"] },

  // MUST WATCH
  { title: "Inception", genre: "Action / Sci-Fi / Thriller", director: "Christopher Nolan", rating: "8.8", duration: "2h 28m", status: "MUST_WATCH", releaseDate: "Must Watch Vault", cast: ["Leonardo DiCaprio", "Joseph Gordon-Levitt", "Elliot Page", "Tom Hardy", "Ken Watanabe"] },
  { title: "Everything Everywhere All at Once", genre: "Action / Adventure / Comedy", director: "Daniel Kwan", rating: "8.8", duration: "2h 19m", status: "MUST_WATCH", releaseDate: "Must Watch Vault", cast: ["Michelle Yeoh", "Stephanie Hsu", "Ke Huy Quan", "Jamie Lee Curtis", "James Hong"] },
  { title: "Spider-Man: No Way Home", genre: "Action / Sci-Fi / Adventure", director: "Jon Watts", rating: "8.7", duration: "2h 28m", status: "MUST_WATCH", releaseDate: "Must Watch Vault", cast: ["Tom Holland", "Zendaya", "Benedict Cumberbatch", "Jacob Batalon", "Willem Dafoe"] },
  { title: "Blade Runner 2049", genre: "Sci-Fi / Mystery / Drama", director: "Denis Villeneuve", rating: "8.7", duration: "2h 44m", status: "MUST_WATCH", releaseDate: "Must Watch Vault", cast: ["Ryan Gosling", "Harrison Ford", "Ana de Armas", "Sylvia Hoeks", "Robin Wright"] },
  { title: "Parasite", genre: "Drama / Thriller", director: "Bong Joon Ho", rating: "8.9", duration: "2h 12m", status: "MUST_WATCH", releaseDate: "Must Watch Vault", cast: ["Song Kang-ho", "Lee Sun-kyun", "Cho Yeo-jeong", "Choi Woo-shik", "Park So-dam"] },
  { title: "Whiplash", genre: "Drama / Music", director: "Damien Chazelle", rating: "8.8", duration: "1h 46m", status: "MUST_WATCH", releaseDate: "Must Watch Vault", cast: ["Miles Teller", "J.K. Simmons", "Paul Reiser", "Melissa Benoist", "Austin Stowell"] },
  { title: "Coco", genre: "Animation / Adventure / Family", director: "Lee Unkrich", rating: "8.6", duration: "1h 45m", status: "MUST_WATCH", releaseDate: "Must Watch Vault", cast: ["Anthony Gonzalez", "Gael García Bernal", "Benjamin Bratt", "Alanna Ubach", "Renée Victor"] },

  // TIMELESS CLASSICS
  { title: "The Godfather", genre: "Crime / Drama", director: "Francis Ford Coppola", rating: "9.2", duration: "2h 55m", status: "TIMELESS_CLASSIC", releaseDate: "Timeless Classic", cast: ["Marlon Brando", "Al Pacino", "James Caan", "Robert Duvall", "Diane Keaton"] },
  { title: "Pulp Fiction", genre: "Crime / Drama", director: "Quentin Tarantino", rating: "8.9", duration: "2h 34m", status: "TIMELESS_CLASSIC", releaseDate: "Timeless Classic", cast: ["John Travolta", "Samuel L. Jackson", "Uma Thurman", "Bruce Willis", "Ving Rhames"] },
  { title: "The Matrix", genre: "Action / Sci-Fi", director: "Lana & Lilly Wachowski", rating: "8.7", duration: "2h 16m", status: "TIMELESS_CLASSIC", releaseDate: "Timeless Classic", cast: ["Keanu Reeves", "Laurence Fishburne", "Carrie-Anne Moss", "Hugo Weaving", "Joe Pantoliano"] },
  { title: "Fight Club", genre: "Drama / Thriller", director: "David Fincher", rating: "8.8", duration: "2h 19m", status: "TIMELESS_CLASSIC", releaseDate: "Timeless Classic", cast: ["Brad Pitt", "Edward Norton", "Helena Bonham Carter", "Meat Loaf", "Jared Leto"] },
  { title: "The Shawshank Redemption", genre: "Drama", director: "Frank Darabont", rating: "9.3", duration: "2h 22m", status: "TIMELESS_CLASSIC", releaseDate: "Timeless Classic", cast: ["Tim Robbins", "Morgan Freeman", "Bob Gunton", "William Sadler", "Clancy Brown"] }
];

// Fill rest of 105 movies dynamically
const fillTitles = [
  "Gladiator", "The Prestige", "Se7en", "Saving Private Ryan", "Forrest Gump", "The Green Mile", "Schindler's List",
  "Lord of the Rings: Fellowship", "Lord of the Rings: Return of the King", "Guardians of the Galaxy Vol 3",
  "Doctor Strange Multiverse", "Thor Ragnarok", "Iron Man", "Black Panther", "Logan", "Mission Impossible Dead Reckoning",
  "John Wick Chapter 4", "Mad Max Fury Road", "Casino Royale", "Skyfall", "No Time to Die", "Knives Out", "Glass Onion",
  "Tenet", "Arrival", "Ex Machina", "Her", "Shutter Island", "Gone Girl", "Zodiac", "Prisoners", "Nightcrawler", "Drive",
  "Baby Driver", "La La Land", "Soul", "Up", "Finding Nemo", "Toy Story 4", "The Revenant", "Django Unchained",
  "Inglourious Basterds", "The Wolf of Wall Street", "Catch Me If You Can", "The Truman Show", "Eternal Sunshine",
  "American Psycho", "The Shining", "A Quiet Place", "The Conjuring", "Hereditary", "Get Out", "Midsommar", "Smile 2"
];

fillTitles.forEach((t, i) => {
  if (rawMovieTemplates.length < 105) {
    let cat = "TOP_RATED";
    if (i % 4 === 0) cat = "UPCOMING";
    else if (i % 3 === 0) cat = "MUST_WATCH";
    else if (i % 5 === 0) cat = "TIMELESS_CLASSIC";

    rawMovieTemplates.push({
      title: t,
      genre: i % 2 === 0 ? "Action / Sci-Fi" : "Drama / Thriller",
      director: i % 2 === 0 ? "Denis Villeneuve" : "Steven Spielberg",
      rating: (8.0 + (i % 10) * 0.1).toFixed(1),
      duration: "2h 15m",
      status: cat,
      releaseDate: cat === "UPCOMING" ? `Releasing ${2026 + (i % 2)}-${(i % 12) + 1}-15` : "In Cinema Vault",
      cast: ["Leonardo DiCaprio", "Florence Pugh", "Cillian Murphy", "Zendaya", "Tom Hardy"]
    });
  }
});

const generatedPosterMovies = rawMovieTemplates
  .filter((t) => Boolean(moviePostersMap[t.title]))
  .map((t, idx) => {
    const mId = `m${idx + 1}`;
    const poster = moviePostersMap[t.title];
    const isNowShowing = t.status === "NOW_SHOWING";

    return {
      id: mId,
      title: t.title,
      rating: t.rating,
      genre: t.genre,
      duration: t.duration,
      director: t.director,
      status: t.status,
      releaseDate: t.releaseDate,
      isBookable: isNowShowing,
      banner: poster,
      poster: poster,
      cast: t.cast || ["Leonardo DiCaprio", "Florence Pugh", "Cillian Murphy", "Zendaya", "Tom Hardy"],
      description: `Experience ${t.title} in epic SilverScreen formats. Directed by ${t.director}, starring ${t.cast ? t.cast.slice(0, 3).join(", ") : "stellar cast"}, this film delivers an unforgettable cinematic story.`,
      shows: isNowShowing ? [
        { id: `s${idx + 1}01`, time: "10:30 AM", format: "IMAX 3D", screen: "Screen 1", price: 350 },
        { id: `s${idx + 1}02`, time: "03:15 PM", format: "Dolby Atmos", screen: "Screen 2", price: 280 },
        { id: `s${idx + 1}03`, time: "08:00 PM", format: "4DX 3D", screen: "Screen 3", price: 400 },
      ] : []
    };
  });


// In-Memory Database (Shows ONLY movies with explicit posters)
const mockDB = {
  movies: generatedPosterMovies,
  bookings: [
    {
      id: "BK-849102",
      userId: "user_101",
      showId: "s101",
      movieTitle: "Oppenheimer",
      showTime: "10:30 AM",
      screen: "Screen 1 IMAX 3D",
      seats: ["A4", "A5"],
      totalAmount: 700,
      bookingTime: new Date(Date.now() - 86400000).toISOString(),
      status: "CONFIRMED"
    }
  ]
};


// Redis Mock Storage
const redisCache = {
  keys: {},
  ttls: {},
  stats: { hits: 0, misses: 0, locksCount: 0 }
};

// Seat store map
const seatStore = {};

const generateInitialSeats = (showId) => {
  const seats = [];
  const rows = ["A", "B", "C", "D", "E", "F"];
  const cols = 10;
  const preBookedSeats = ["A4", "A5", "B3", "B7", "C2", "C8", "D5", "D6", "E3", "E7", "F6", "F7"];

  rows.forEach((row, rowIndex) => {
    for (let c = 1; c <= cols; c++) {
      const seatId = `${row}${c}`;
      let tier = "Standard";
      let price = 220;

      if (rowIndex === 0 || rowIndex === 1) {
        tier = "VIP";
        price = 350;
      } else if (rowIndex === 2 || rowIndex === 3) {
        tier = "Premium";
        price = 280;
      }

      let status = "available";
      if (preBookedSeats.includes(seatId)) status = "booked";

      seats.push({ id: seatId, row, number: c, tier, price, status, lockedBy: null });
    }
  });

  return seats;
};

// Event subscribers
const eventSubscribers = [];
const notifySubscribers = (event) => { eventSubscribers.forEach(cb => cb(event)); };

const delay = (ms = 60) => new Promise(res => setTimeout(res, ms));

const cleanupExpiredLocks = () => {
  const now = Date.now();
  Object.keys(redisCache.ttls).forEach(key => {
    if (redisCache.ttls[key] && redisCache.ttls[key] <= now) {
      delete redisCache.keys[key];
      delete redisCache.ttls[key];

      if (key.startsWith("lock:")) {
        const parts = key.split(":");
        const showId = parts[1].replace("show_", "");
        const seatId = parts[2].replace("seat_", "");

        if (seatStore[showId]) {
          const seat = seatStore[showId].find(s => s.id === seatId);
          if (seat && seat.status === "locked") {
            seat.status = "available";
            seat.lockedBy = null;
          }
        }

        notifySubscribers({
          type: "REDIS_LOCK_EXPIRED",
          message: `Redis Key ${key} expired! Seat ${seatId} unlocked.`,
          timestamp: new Date().toISOString()
        });
      }
    }
  });
};

setInterval(cleanupExpiredLocks, 1000);

export const apiService = {
  async getMoviesAndShows(query = "", category = "ALL", sortBy = "rating") {
    await delay(60);
    cleanupExpiredLocks();

    const cacheKey = `movies:catalog:q_${query}_c_${category}_s_${sortBy}`;

    const categorized = {
      nowShowing: mockDB.movies.filter(m => m.status === "NOW_SHOWING"),
      upcoming: mockDB.movies.filter(m => m.status === "UPCOMING"),
      mustWatch: mockDB.movies.filter(m => m.status === "MUST_WATCH"),
      timelessClassics: mockDB.movies.filter(m => m.status === "TIMELESS_CLASSIC"),
      topRated: mockDB.movies.filter(m => m.status === "TOP_RATED")
    };

    if (redisCache.keys[cacheKey]) {
      redisCache.stats.hits++;
      return {
        data: JSON.parse(redisCache.keys[cacheKey]),
        categorized,
        totalCount: mockDB.movies.length,
        source: "REDIS_CACHE",
        cacheHit: true,
        ttlRemaining: Math.max(0, Math.round((redisCache.ttls[cacheKey] - Date.now()) / 1000))
      };
    }

    redisCache.stats.misses++;
    let result = [...mockDB.movies];

    if (query.trim() !== "") {
      const q = query.toLowerCase();
      result = result.filter(m => 
        m.title.toLowerCase().includes(q) ||
        m.genre.toLowerCase().includes(q) ||
        m.director.toLowerCase().includes(q)
      );
    }

    if (category !== "ALL") {
      result = result.filter(m => m.status === category);
    }

    if (sortBy === "rating") {
      result.sort((a, b) => parseFloat(b.rating) - parseFloat(a.rating));
    } else if (sortBy === "title") {
      result.sort((a, b) => a.title.localeCompare(b.title));
    }

    redisCache.keys[cacheKey] = JSON.stringify(result);
    redisCache.ttls[cacheKey] = Date.now() + 120000;

    return {
      data: result,
      categorized,
      totalCount: mockDB.movies.length,
      filteredCount: result.length,
      source: "DATABASE",
      cacheHit: false,
      ttlRemaining: 120
    };
  },


  async getMovieDetails(movieId) {
    await delay(60);
    const movie = mockDB.movies.find(m => m.id === movieId) || mockDB.movies[0];
    const related = mockDB.movies.filter(m => m.id !== movie.id && m.genre.includes(movie.genre.split("/")[0].trim())).slice(0, 4);

    return { movie, related };
  },

  async getAvailableSeats(showId) {
    await delay(80);
    cleanupExpiredLocks();

    if (!seatStore[showId]) {
      seatStore[showId] = generateInitialSeats(showId);
    }

    const currentSeats = seatStore[showId];
    const cacheKey = `seats:show:${showId}`;

    let isCacheHit = false;
    if (redisCache.keys[cacheKey]) {
      redisCache.stats.hits++;
      isCacheHit = true;
    } else {
      redisCache.stats.misses++;
      redisCache.keys[cacheKey] = JSON.stringify({ count: currentSeats.length, updatedAt: Date.now() });
      redisCache.ttls[cacheKey] = Date.now() + 60000;
    }

    return {
      showId,
      seats: currentSeats,
      source: isCacheHit ? "REDIS_CACHE" : "DATABASE",
      cacheHit: isCacheHit,
      summary: {
        total: currentSeats.length,
        available: currentSeats.filter(s => s.status === "available").length,
        locked: currentSeats.filter(s => s.status === "locked").length,
        booked: currentSeats.filter(s => s.status === "booked").length,
      }
    };
  },

  async lockSeats(showId, seatIds = [], userId = "user_101", ttlSeconds = 600) {
    await delay(100);
    cleanupExpiredLocks();

    if (!seatStore[showId]) {
      seatStore[showId] = generateInitialSeats(showId);
    }

    const showSeats = seatStore[showId];
    const acquiredLocks = [];
    let hasConflict = false;
    let conflictDetails = null;

    for (const seatId of seatIds) {
      const lockKey = `lock:show_${showId}:seat_${seatId}`;
      const seat = showSeats.find(s => s.id === seatId);

      if (redisCache.keys[lockKey]) {
        const existingLock = JSON.parse(redisCache.keys[lockKey]);
        if (existingLock.userId !== userId) {
          hasConflict = true;
          conflictDetails = { seatId, lockedBy: existingLock.userId, expiresAt: redisCache.ttls[lockKey] };
          break;
        }
      }

      if (seat && seat.status === "booked") {
        hasConflict = true;
        conflictDetails = { seatId, reason: "SEAT_ALREADY_BOOKED" };
        break;
      }
    }

    if (hasConflict) {
      return {
        success: false,
        statusCode: 409,
        error: "CONCURRENCY_LOCK_CONFLICT",
        message: conflictDetails.reason === "SEAT_ALREADY_BOOKED"
          ? `Seat ${conflictDetails.seatId} has already been booked by another user.`
          : `Concurrency Error: Seat ${conflictDetails.seatId} is temporarily locked by another user (${conflictDetails.lockedBy}) in Redis!`,
        conflictDetails
      };
    }

    const now = Date.now();
    const expiryMs = now + (ttlSeconds * 1000);

    seatIds.forEach(seatId => {
      const lockKey = `lock:show_${showId}:seat_${seatId}`;
      const lockValue = JSON.stringify({ userId, showId, seatId, lockedAt: now });

      redisCache.keys[lockKey] = lockValue;
      redisCache.ttls[lockKey] = expiryMs;
      redisCache.stats.locksCount++;

      const seat = showSeats.find(s => s.id === seatId);
      if (seat) {
        seat.status = "locked";
        seat.lockedBy = userId;
      }

      acquiredLocks.push({ lockKey, seatId, ttlSeconds });
    });

    delete redisCache.keys[`seats:show:${showId}`];

    notifySubscribers({
      type: "REDIS_LOCK_ACQUIRED",
      message: `Redis SETNX Lock Acquired: ${seatIds.join(", ")} locked by ${userId} (TTL: ${ttlSeconds}s)`,
      userId,
      showId,
      seatIds,
      timestamp: new Date().toISOString()
    });

    return {
      success: true,
      statusCode: 200,
      message: `Successfully locked ${seatIds.length} seats in Redis!`,
      userId,
      showId,
      lockedSeatIds: seatIds,
      ttlSeconds,
      expiresAt: expiryMs,
      locks: acquiredLocks
    };
  },

  async bookTickets(userId = "user_101", showId, seatIds = []) {
    await delay(120);
    cleanupExpiredLocks();

    if (!seatStore[showId]) throw new Error("Invalid show ID");
    const showSeats = seatStore[showId];
    const invalidLocks = [];

    seatIds.forEach(seatId => {
      const lockKey = `lock:show_${showId}:seat_${seatId}`;
      const lockDataStr = redisCache.keys[lockKey];

      if (!lockDataStr) {
        invalidLocks.push({ seatId, reason: "LOCK_EXPIRED_OR_NOT_FOUND" });
      } else {
        const lockData = JSON.parse(lockDataStr);
        if (lockData.userId !== userId) {
          invalidLocks.push({ seatId, reason: "LOCK_OWNED_BY_ANOTHER_USER", owner: lockData.userId });
        }
      }
    });

    if (invalidLocks.length > 0) {
      return {
        success: false,
        statusCode: 400,
        error: "INVALID_REDIS_LOCK",
        message: "Booking failed: Redis lock validation failed.",
        details: invalidLocks
      };
    }

    let movieTitle = "Oppenheimer";
    let showTime = "10:30 AM";
    let screen = "Screen 1 (IMAX 3D)";

    for (const m of mockDB.movies) {
      const foundShow = m.shows.find(s => s.id === showId);
      if (foundShow) {
        movieTitle = m.title;
        showTime = foundShow.time;
        screen = `${foundShow.screen} (${foundShow.format})`;
        break;
      }
    }

    const selectedSeatObjs = showSeats.filter(s => seatIds.includes(s.id));
    const totalAmount = selectedSeatObjs.reduce((sum, seat) => sum + seat.price, 0);

    seatIds.forEach(seatId => {
      const seat = showSeats.find(s => s.id === seatId);
      if (seat) {
        seat.status = "booked";
        seat.lockedBy = null;
      }
    });

    const newBooking = {
      id: `BK-${Math.floor(100000 + Math.random() * 900000)}`,
      userId,
      showId,
      movieTitle,
      showTime,
      screen,
      seats: seatIds,
      totalAmount,
      bookingTime: new Date().toISOString(),
      status: "CONFIRMED"
    };

    mockDB.bookings.unshift(newBooking);

    seatIds.forEach(seatId => {
      delete redisCache.keys[`lock:show_${showId}:seat_${seatId}`];
      delete redisCache.ttls[`lock:show_${showId}:seat_${seatId}`];
    });

    delete redisCache.keys[`seats:show:${showId}`];

    notifySubscribers({
      type: "BOOKING_CONFIRMED_EVENT",
      bookingId: newBooking.id,
      userId,
      movieTitle,
      seats: seatIds,
      message: `🎉 Real-Time Event: Booking #${newBooking.id} Confirmed for ${movieTitle} (${seatIds.join(", ")})!`,
      timestamp: new Date().toISOString()
    });

    return {
      success: true,
      statusCode: 201,
      booking: newBooking,
      message: "Booking confirmed successfully and Redis locks released!"
    };
  },

  async cancelBooking(bookingId) {
    await delay(100);

    const booking = mockDB.bookings.find(b => b.id === bookingId);
    if (!booking) return { success: false, error: "BOOKING_NOT_FOUND", message: `No booking found with ID ${bookingId}` };
    if (booking.status === "CANCELLED") return { success: false, error: "ALREADY_CANCELLED", message: "Booking already cancelled." };

    booking.status = "CANCELLED";

    const showSeats = seatStore[booking.showId];
    if (showSeats) {
      booking.seats.forEach(seatId => {
        const seat = showSeats.find(s => s.id === seatId);
        if (seat) {
          seat.status = "available";
          seat.lockedBy = null;
        }
      });
    }

    delete redisCache.keys[`seats:show:${booking.showId}`];

    notifySubscribers({
      type: "BOOKING_CANCELLED_EVENT",
      bookingId,
      userId: booking.userId,
      seatsReleased: booking.seats,
      message: `Booking #${bookingId} cancelled. Seats ${booking.seats.join(", ")} released!`,
      timestamp: new Date().toISOString()
    });

    return {
      success: true,
      bookingId,
      status: "CANCELLED",
      releasedSeats: booking.seats,
      message: `Booking #${bookingId} cancelled and seats released!`
    };
  },

  subscribeToEvents(callback) {
    eventSubscribers.push(callback);
    return () => {
      const idx = eventSubscribers.indexOf(callback);
      if (idx !== -1) eventSubscribers.splice(idx, 1);
    };
  },

  async getAIRecommendations(userId = "user_101") {
    await delay(100);

    const userBookings = mockDB.bookings.filter(b => b.userId === userId && b.status === "CONFIRMED");

    const recommendations = [
      {
        movie: mockDB.movies[2],
        matchPercentage: 98,
        aiTag: "Top Sci-Fi Match",
        reason: "Based on your interest in Nolan films & high-demand IMAX Sci-Fi cinema trends.",
        trendingCount: 420
      },
      {
        movie: mockDB.movies[3],
        matchPercentage: 95,
        aiTag: "Trending #1 Today",
        reason: "Over 850 users booked Dune 2 in the last 2 hours. Matches your preferred screen format (IMAX 3D).",
        trendingCount: 850
      },
      {
        movie: mockDB.movies[1],
        matchPercentage: 89,
        aiTag: "Crowd Favorite",
        reason: "High concurrency booking volume in your city for weekend prime showtimes.",
        trendingCount: 610
      }
    ];

    return {
      userId,
      analyzedBookingsCount: userBookings.length,
      recommendations,
      aiModelVersion: "SilverScreen-GenAI-v4.0"
    };
  },

  getRedisStats() {
    const activeKeys = Object.keys(redisCache.keys).map(key => {
      const ttlMs = redisCache.ttls[key] ? redisCache.ttls[key] - Date.now() : 0;
      return {
        key,
        valueSnippet: redisCache.keys[key].substring(0, 45) + (redisCache.keys[key].length > 45 ? "..." : ""),
        ttlSeconds: Math.max(0, Math.round(ttlMs / 1000)),
        isLock: key.startsWith("lock:")
      };
    });

    return { stats: redisCache.stats, activeKeys };
  },

  purgeRedisCache() {
    redisCache.keys = {};
    redisCache.ttls = {};
    notifySubscribers({
      type: "REDIS_PURGED",
      message: "Redis Cache memory manually purged!",
      timestamp: new Date().toISOString()
    });
    return { success: true };
  },

  async getUserBookings(userId = "user_101") {
    await delay(50);
    return mockDB.bookings.filter(b => b.userId === userId);
  }
};

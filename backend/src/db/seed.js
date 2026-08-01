/**
 * Drops, recreates and populates the schema. Run with `npm run db:seed`.
 *
 * The catalog is the one the React frontend used to hardcode
 * (`frontend/src/services/api.js`), ported verbatim in its source shapes —
 * `"2h 49m"`, `"Action / Sci-Fi / Adventure"`, `"8.7"` — and normalised here so
 * the conversion lives in exactly one place.
 *
 * Only NOW_SHOWING titles get shows: the UI treats every other shelf as
 * browse-only and expects `shows: []` for them, and `getBookableMovies()` in the
 * recommender derives its candidate pool from "has an upcoming show", so giving
 * an UPCOMING title a showtime would make it bookable in both places at once.
 *
 * The booking history it generates is not decorative: the recommendation engine
 * scores on co-booking overlap and recency, so the seed deliberately creates
 * users with distinguishable, overlapping taste clusters.
 */
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

import { pool, withTransaction } from '../config/db.js';
import { redis } from '../config/redis.js';

const __dirname = dirname(fileURLToPath(import.meta.url));

/**
 * Poster art, keyed by title — lifted from the frontend's `moviePostersMap`.
 * Titles missing here fall back to a deterministic placeholder so no card in
 * the UI renders with a broken image.
 */
const POSTERS = {
  'Oppenheimer': 'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcQf2vVn8zRr7tfjwcHX_9lwDmy6MYmo94b6m3ip6SiXokuTAvLfwXtlca8&s=10',
  'Avengers: Endgame': 'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcRnjhb07sNvtZHH4ZA2V9Co6yDTjdCuX9JDgnOeJhKCdw&s=10',
  'Interstellar': 'https://image.tmdb.org/t/p/w500/gEU2QniE6E77NI6lCU6MxlNBvIx.jpg',
  'Dune: Part Two': 'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcT0WVJtEdgYM8fssh32QNkEsaQyW8RSJLPS-G5IQL9FdA&s=10',
  'The Dark Knight': 'https://image.tmdb.org/t/p/w500/qJ2tW6WMUDux911r6m7haRef0WH.jpg',
  'Deadpool & Wolverine': 'https://image.tmdb.org/t/p/w500/8cdWjvZQUExUUTzyp4t6EDMubfO.jpg',
  'Alien: Romulus': 'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcQsRLzmSollYcTA1qbT976JyORJm_deI0j3Fz88FBilGQ&s',
  'Inside Out 2': 'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcQNjiUcuB8tUeT5HhGwPGpFCQwQOS3Xd56GKoel00FIrA&s=10',
  'Gladiator II': 'https://image.tmdb.org/t/p/w500/2cxhvwyEwRlysAmRH4iodkvo0z5.jpg',
  'Joker: Folie à Deux': 'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcTgG4p5fIMA1TjQuaFi38AcgF00Y_wfe4nLCOquPk-agg&s=10',
  'Wicked': 'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcSaRyvxGFNP6Z6qBwLoSj3sd1LjXIRtPoNd9jStN-7LpA&s=10',
  'Moana 2': 'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcTKZG1TTt4TqCk7VrnfjU6O0jCxszIzmtbYSOEGF3KEBA&s=10',
  'Spider-Man: Across the Spider-Verse': 'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcRUPmZAK5127lJbEEQ_mvrpvoFtirMIjBZQfCdx9kPZiQ&s=10',
  'Top Gun: Maverick': 'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcR7AHJOMHQIRGxkt3jr1JQwqL5ZsDxmDoUEEOOh7KUN7g&s=10',
  'Mufasa: The Lion King': 'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcSm2jIFvjSIrecXzxf_l-3vmPSoJkjJyb0qcrrkdNI0Mw&s=10',
  'Sonic the Hedgehog 3': 'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcTPXGj3wjWzOVbNhh-jVpNm33xnvsURwp4KXphqwZAfFg&s=10',
  'Kraven the Hunter': 'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcQpy0SBWXRbZZMSwXWzwx7Qay4zI2TcmT1GYBPiWZYRKA&s=10',
  'Avatar 3: Fire and Ash': 'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcSMgXh9RQDRg76Bfl5iYBegAJ8UKWNAdA1MDaCwhSO55Q&s=10',
  'The Batman Part II': 'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcTjNgMNCjirxHNX4clHhr_4WZ_5eGNHRIb280I5-ukKLw&s=10',
  'The Godfather': 'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcTGxtrmeJEl-Q1atqoNcvFNdsGIPOudg4e8Y_QOHEPBsg&s=10',
  'Pulp Fiction': 'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcRyvyIEyYnRks6Xd3KzyE-UFcVWxPprUznNqr2l4vhucw&s=10',
  'The Matrix': 'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcSjfbdpHIGZT3fvylEStFHNR9yI_X7ulxrxYHDMzy3wcg&s=10',
  'Fight Club': 'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcRYRG5uCzyjJKGq07hpq6VMv8t8YH-ixyZJWIz7JsXbyQ&s=10',
  'The Shawshank Redemption': 'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcSDwa1Jh6WGSdvovtYq4kyXQRy8yyKi87eX79b31rz43Q&s=10',
  'Inception': 'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcQLkTHANq2zEZHj-HatsMvj-PqspkQ2RHRdn_HOzCQGuQ&s=10',
  'Everything Everywhere All at Once': 'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcRC3ZKyW7FqditYQUXScXWSe1wZBjY8KDLS6unREZe_Ww&s=10',
  'Spider-Man: No Way Home': 'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcS-7beZPZNvjYdJ14T94X8tA7xLzAkw2hE5v5ipc2GnxQ&s=10',
  'Blade Runner 2049': 'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcSI7ZT47fzawz6WAHsF00Ve7r98quPsxKGfn6NN0FGjLA&s=10',
  'Parasite': 'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcS2-vd2NLRbKXtusp3vafNQZkDCYqUmcIJlbKlmK6UcLg&s=10',
  'Whiplash': 'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcSnpruvuidYd97dOgak4q2I92gRiusPF1dTr--brD1Mhw&s=10',
  'Coco': 'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcRdDMCid3jPlV9PS9fYcErqhtvXJACE3cD-7NLodeQLsw&s',
};

/**
 * The catalog, in the frontend's own field shapes. `release` is a real calendar
 * date rather than the UI's display string ("In Cinemas Now", "Timeless
 * Classic") — that copy is a function of `category`, so the client can render it
 * without the database having to store prose in a DATE column.
 */
const CATALOG = [
  // ---- NOW_SHOWING (14) — the only shelf that gets shows -------------------
  { title: 'Oppenheimer', genre: 'Biography / Drama / History', director: 'Christopher Nolan', rating: '9.0', duration: '3h 00m', category: 'NOW_SHOWING', release: '2026-07-24', language: 'English', cast: ['Cillian Murphy', 'Emily Blunt', 'Matt Damon', 'Robert Downey Jr.', 'Florence Pugh'] },
  { title: 'Avengers: Endgame', genre: 'Action / Sci-Fi / Adventure', director: 'Anthony & Joe Russo', rating: '8.7', duration: '3h 01m', category: 'NOW_SHOWING', release: '2026-07-17', language: 'English', cast: ['Robert Downey Jr.', 'Chris Evans', 'Mark Ruffalo', 'Chris Hemsworth', 'Scarlett Johansson'] },
  { title: 'Interstellar', genre: 'Sci-Fi / Drama / Adventure', director: 'Christopher Nolan', rating: '8.9', duration: '2h 49m', category: 'NOW_SHOWING', release: '2026-07-31', language: 'English', cast: ['Matthew McConaughey', 'Anne Hathaway', 'Jessica Chastain', 'Michael Caine', 'Matt Damon'] },
  { title: 'Dune: Part Two', genre: 'Action / Adventure / Drama', director: 'Denis Villeneuve', rating: '8.8', duration: '2h 46m', category: 'NOW_SHOWING', release: '2026-07-10', language: 'English', cast: ['Timothée Chalamet', 'Zendaya', 'Rebecca Ferguson', 'Javier Bardem', 'Austin Butler'] },
  { title: 'The Dark Knight', genre: 'Action / Crime / Drama', director: 'Christopher Nolan', rating: '9.0', duration: '2h 32m', category: 'NOW_SHOWING', release: '2026-07-03', language: 'English', cast: ['Christian Bale', 'Heath Ledger', 'Aaron Eckhart', 'Gary Oldman', 'Morgan Freeman'] },
  { title: 'Deadpool & Wolverine', genre: 'Action / Comedy / Sci-Fi', director: 'Shawn Levy', rating: '8.5', duration: '2h 08m', category: 'NOW_SHOWING', release: '2026-06-26', language: 'English', cast: ['Ryan Reynolds', 'Hugh Jackman', 'Emma Corrin', 'Morena Baccarin', 'Matthew Macfadyen'] },
  { title: 'Alien: Romulus', genre: 'Horror / Sci-Fi / Thriller', director: 'Fede Alvarez', rating: '8.2', duration: '1h 59m', category: 'NOW_SHOWING', release: '2026-06-19', language: 'English', cast: ['Cailee Spaeny', 'David Jonsson', 'Archie Renaux', 'Isabela Merced', 'Spike Fearn'] },
  { title: 'Inside Out 2', genre: 'Animation / Comedy / Family', director: 'Kelsey Mann', rating: '8.5', duration: '1h 36m', category: 'NOW_SHOWING', release: '2026-06-12', language: 'English', cast: ['Amy Poehler', 'Maya Hawke', 'Kensington Tallman', 'Liza Lapira', 'Tony Hale'] },
  { title: 'Gladiator II', genre: 'Action / Drama / History', director: 'Ridley Scott', rating: '8.4', duration: '2h 28m', category: 'NOW_SHOWING', release: '2026-06-05', language: 'English', cast: ['Paul Mescal', 'Pedro Pascal', 'Denzel Washington', 'Connie Nielsen', 'Joseph Quinn'] },
  { title: 'Joker: Folie à Deux', genre: 'Crime / Drama / Musical', director: 'Todd Phillips', rating: '8.1', duration: '2h 18m', category: 'NOW_SHOWING', release: '2026-07-28', language: 'English', cast: ['Joaquin Phoenix', 'Lady Gaga', 'Brendan Gleeson', 'Catherine Keener', 'Zazie Beetz'] },
  { title: 'Wicked', genre: 'Fantasy / Musical / Romance', director: 'Jon M. Chu', rating: '8.6', duration: '2h 40m', category: 'NOW_SHOWING', release: '2026-07-21', language: 'English', cast: ['Cynthia Erivo', 'Ariana Grande', 'Jonathan Bailey', 'Ethan Slater', 'Jeff Goldblum'] },
  { title: 'Moana 2', genre: 'Animation / Adventure / Family', director: 'David G. Derrick Jr.', rating: '8.3', duration: '1h 40m', category: 'NOW_SHOWING', release: '2026-07-14', language: 'English', cast: ['Auliʻi Cravalho', 'Dwayne Johnson', 'Alan Tudyk', 'Temuera Morrison', 'Nicole Scherzinger'] },
  { title: 'Spider-Man: Across the Spider-Verse', genre: 'Animation / Action / Sci-Fi', director: 'Joaquim Dos Santos', rating: '8.7', duration: '2h 20m', category: 'NOW_SHOWING', release: '2026-07-07', language: 'English', cast: ['Shameik Moore', 'Hailee Steinfeld', 'Oscar Isaac', 'Jake Johnson', 'Daniel Kaluuya'] },
  { title: 'Top Gun: Maverick', genre: 'Action / Drama', director: 'Joseph Kosinski', rating: '8.7', duration: '2h 10m', category: 'NOW_SHOWING', release: '2026-06-30', language: 'English', cast: ['Tom Cruise', 'Miles Teller', 'Jennifer Connelly', 'Jon Hamm', 'Glen Powell'] },

  // ---- UPCOMING (6) — pre-release, no showtimes ---------------------------
  { title: 'Mufasa: The Lion King', genre: 'Animation / Adventure / Drama', director: 'Barry Jenkins', rating: '8.2', duration: '2h 00m', category: 'UPCOMING', release: '2026-10-18', language: 'English', cast: ['Aaron Pierre', 'Kelvin Harrison Jr.', 'Seth Rogen', 'Billy Eichner', 'Beyoncé Knowles-Carter'] },
  { title: 'Sonic the Hedgehog 3', genre: 'Action / Adventure / Comedy', director: 'Jeff Fowler', rating: '8.1', duration: '1h 49m', category: 'UPCOMING', release: '2026-11-05', language: 'English', cast: ['Ben Schwartz', 'Keanu Reeves', 'Jim Carrey', 'James Marsden', 'Idris Elba'] },
  { title: 'Kraven the Hunter', genre: 'Action / Adventure / Sci-Fi', director: 'J.C. Chandor', rating: '8.0', duration: '2h 05m', category: 'UPCOMING', release: '2026-12-12', language: 'English', cast: ['Aaron Taylor-Johnson', 'Ariana DeBose', 'Fred Hechinger', 'Alessandro Nivola', 'Russell Crowe'] },
  { title: 'Avatar 3: Fire and Ash', genre: 'Action / Sci-Fi / Adventure', director: 'James Cameron', rating: '9.1', duration: '3h 15m', category: 'UPCOMING', release: '2026-12-25', language: 'English', cast: ['Sam Worthington', 'Zoe Saldaña', 'Sigourney Weaver', 'Stephen Lang', 'Kate Winslet'] },
  { title: 'The Batman Part II', genre: 'Action / Crime / Drama', director: 'Matt Reeves', rating: '8.9', duration: '2h 45m', category: 'UPCOMING', release: '2027-01-15', language: 'English', cast: ['Robert Pattinson', 'Zoë Kravitz', 'Colin Farrell', 'Paul Dano', 'Andy Serkis'] },
  { title: 'Smile 2', genre: 'Horror / Mystery / Thriller', director: 'Parker Finn', rating: '6.9', duration: '2h 07m', category: 'UPCOMING', release: '2026-10-02', language: 'English', cast: ['Naomi Scott', 'Rosemarie DeWitt', 'Lukas Gage', 'Dylan Gelula', 'Kyle Gallner'] },

  // ---- MUST_WATCH ---------------------------------------------------------
  { title: 'Inception', genre: 'Action / Sci-Fi / Thriller', director: 'Christopher Nolan', rating: '8.8', duration: '2h 28m', category: 'MUST_WATCH', release: '2010-07-16', language: 'English', cast: ['Leonardo DiCaprio', 'Joseph Gordon-Levitt', 'Elliot Page', 'Tom Hardy', 'Ken Watanabe'] },
  { title: 'Everything Everywhere All at Once', genre: 'Action / Adventure / Comedy', director: 'Daniel Kwan', rating: '8.8', duration: '2h 19m', category: 'MUST_WATCH', release: '2022-03-25', language: 'English', cast: ['Michelle Yeoh', 'Stephanie Hsu', 'Ke Huy Quan', 'Jamie Lee Curtis', 'James Hong'] },
  { title: 'Spider-Man: No Way Home', genre: 'Action / Sci-Fi / Adventure', director: 'Jon Watts', rating: '8.7', duration: '2h 28m', category: 'MUST_WATCH', release: '2021-12-17', language: 'English', cast: ['Tom Holland', 'Zendaya', 'Benedict Cumberbatch', 'Jacob Batalon', 'Willem Dafoe'] },
  { title: 'Blade Runner 2049', genre: 'Sci-Fi / Mystery / Drama', director: 'Denis Villeneuve', rating: '8.7', duration: '2h 44m', category: 'MUST_WATCH', release: '2017-10-06', language: 'English', cast: ['Ryan Gosling', 'Harrison Ford', 'Ana de Armas', 'Sylvia Hoeks', 'Robin Wright'] },
  { title: 'Parasite', genre: 'Drama / Thriller', director: 'Bong Joon Ho', rating: '8.9', duration: '2h 12m', category: 'MUST_WATCH', release: '2019-05-30', language: 'Korean', cast: ['Song Kang-ho', 'Lee Sun-kyun', 'Cho Yeo-jeong', 'Choi Woo-shik', 'Park So-dam'] },
  { title: 'Whiplash', genre: 'Drama / Music', director: 'Damien Chazelle', rating: '8.8', duration: '1h 46m', category: 'MUST_WATCH', release: '2014-10-10', language: 'English', cast: ['Miles Teller', 'J.K. Simmons', 'Paul Reiser', 'Melissa Benoist', 'Austin Stowell'] },
  { title: 'Coco', genre: 'Animation / Adventure / Family', director: 'Lee Unkrich', rating: '8.6', duration: '1h 45m', category: 'MUST_WATCH', release: '2017-11-22', language: 'English', cast: ['Anthony Gonzalez', 'Gael García Bernal', 'Benjamin Bratt', 'Alanna Ubach', 'Renée Victor'] },
  { title: 'Guardians of the Galaxy Vol 3', genre: 'Action / Adventure / Comedy', director: 'James Gunn', rating: '8.2', duration: '2h 30m', category: 'MUST_WATCH', release: '2023-05-05', language: 'English', cast: ['Chris Pratt', 'Zoe Saldaña', 'Dave Bautista', 'Karen Gillan', 'Bradley Cooper'] },
  { title: 'Doctor Strange Multiverse', genre: 'Action / Adventure / Fantasy', director: 'Sam Raimi', rating: '7.9', duration: '2h 06m', category: 'MUST_WATCH', release: '2022-05-06', language: 'English', cast: ['Benedict Cumberbatch', 'Elizabeth Olsen', 'Benedict Wong', 'Xochitl Gomez', 'Chiwetel Ejiofor'] },
  { title: 'Thor Ragnarok', genre: 'Action / Adventure / Comedy', director: 'Taika Waititi', rating: '8.1', duration: '2h 10m', category: 'MUST_WATCH', release: '2017-11-03', language: 'English', cast: ['Chris Hemsworth', 'Tom Hiddleston', 'Cate Blanchett', 'Tessa Thompson', 'Mark Ruffalo'] },
  { title: 'Black Panther', genre: 'Action / Adventure / Sci-Fi', director: 'Ryan Coogler', rating: '8.0', duration: '2h 14m', category: 'MUST_WATCH', release: '2018-02-16', language: 'English', cast: ['Chadwick Boseman', 'Michael B. Jordan', "Lupita Nyong'o", 'Danai Gurira', 'Letitia Wright'] },
  { title: 'Logan', genre: 'Action / Drama / Sci-Fi', director: 'James Mangold', rating: '8.5', duration: '2h 17m', category: 'MUST_WATCH', release: '2017-03-03', language: 'English', cast: ['Hugh Jackman', 'Patrick Stewart', 'Dafne Keen', 'Boyd Holbrook', 'Stephen Merchant'] },
  { title: 'Mission Impossible Dead Reckoning', genre: 'Action / Adventure / Thriller', director: 'Christopher McQuarrie', rating: '8.0', duration: '2h 43m', category: 'MUST_WATCH', release: '2023-07-12', language: 'English', cast: ['Tom Cruise', 'Hayley Atwell', 'Ving Rhames', 'Simon Pegg', 'Rebecca Ferguson'] },
  { title: 'John Wick Chapter 4', genre: 'Action / Crime / Thriller', director: 'Chad Stahelski', rating: '8.4', duration: '2h 49m', category: 'MUST_WATCH', release: '2023-03-24', language: 'English', cast: ['Keanu Reeves', 'Donnie Yen', 'Bill Skarsgård', 'Ian McShane', 'Laurence Fishburne'] },
  { title: 'Skyfall', genre: 'Action / Adventure / Thriller', director: 'Sam Mendes', rating: '7.8', duration: '2h 23m', category: 'MUST_WATCH', release: '2012-11-09', language: 'English', cast: ['Daniel Craig', 'Javier Bardem', 'Judi Dench', 'Naomie Harris', 'Ralph Fiennes'] },
  { title: 'No Time to Die', genre: 'Action / Adventure / Thriller', director: 'Cary Joji Fukunaga', rating: '7.3', duration: '2h 43m', category: 'MUST_WATCH', release: '2021-10-08', language: 'English', cast: ['Daniel Craig', 'Rami Malek', 'Léa Seydoux', 'Lashana Lynch', 'Ana de Armas'] },
  { title: 'Knives Out', genre: 'Comedy / Crime / Mystery', director: 'Rian Johnson', rating: '7.9', duration: '2h 10m', category: 'MUST_WATCH', release: '2019-11-27', language: 'English', cast: ['Daniel Craig', 'Chris Evans', 'Ana de Armas', 'Jamie Lee Curtis', 'Michael Shannon'] },
  { title: 'Glass Onion', genre: 'Comedy / Crime / Mystery', director: 'Rian Johnson', rating: '7.1', duration: '2h 19m', category: 'MUST_WATCH', release: '2022-12-23', language: 'English', cast: ['Daniel Craig', 'Edward Norton', 'Janelle Monáe', 'Kathryn Hahn', 'Dave Bautista'] },
  { title: 'Tenet', genre: 'Action / Sci-Fi / Thriller', director: 'Christopher Nolan', rating: '7.3', duration: '2h 30m', category: 'MUST_WATCH', release: '2020-09-03', language: 'English', cast: ['John David Washington', 'Robert Pattinson', 'Elizabeth Debicki', 'Kenneth Branagh', 'Dimple Kapadia'] },
  { title: 'Ex Machina', genre: 'Drama / Sci-Fi / Thriller', director: 'Alex Garland', rating: '7.7', duration: '1h 48m', category: 'MUST_WATCH', release: '2015-04-24', language: 'English', cast: ['Alicia Vikander', 'Domhnall Gleeson', 'Oscar Isaac', 'Sonoya Mizuno', 'Corey Johnson'] },
  { title: 'Shutter Island', genre: 'Mystery / Thriller', director: 'Martin Scorsese', rating: '8.2', duration: '2h 18m', category: 'MUST_WATCH', release: '2010-02-19', language: 'English', cast: ['Leonardo DiCaprio', 'Mark Ruffalo', 'Ben Kingsley', 'Michelle Williams', 'Emily Mortimer'] },
  { title: 'Gone Girl', genre: 'Drama / Mystery / Thriller', director: 'David Fincher', rating: '8.1', duration: '2h 29m', category: 'MUST_WATCH', release: '2014-10-03', language: 'English', cast: ['Ben Affleck', 'Rosamund Pike', 'Neil Patrick Harris', 'Tyler Perry', 'Carrie Coon'] },
  { title: 'Zodiac', genre: 'Crime / Drama / Mystery', director: 'David Fincher', rating: '7.7', duration: '2h 37m', category: 'MUST_WATCH', release: '2007-03-02', language: 'English', cast: ['Jake Gyllenhaal', 'Mark Ruffalo', 'Robert Downey Jr.', 'Anthony Edwards', 'Chloë Sevigny'] },
  { title: 'Prisoners', genre: 'Crime / Drama / Mystery', director: 'Denis Villeneuve', rating: '8.2', duration: '2h 33m', category: 'MUST_WATCH', release: '2013-09-20', language: 'English', cast: ['Hugh Jackman', 'Jake Gyllenhaal', 'Viola Davis', 'Melissa Leo', 'Paul Dano'] },
  { title: 'Nightcrawler', genre: 'Crime / Drama / Thriller', director: 'Dan Gilroy', rating: '7.8', duration: '1h 57m', category: 'MUST_WATCH', release: '2014-10-31', language: 'English', cast: ['Jake Gyllenhaal', 'Rene Russo', 'Riz Ahmed', 'Bill Paxton', 'Ann Cusack'] },
  { title: 'Drive', genre: 'Crime / Drama / Thriller', director: 'Nicolas Winding Refn', rating: '7.8', duration: '1h 40m', category: 'MUST_WATCH', release: '2011-09-16', language: 'English', cast: ['Ryan Gosling', 'Carey Mulligan', 'Bryan Cranston', 'Albert Brooks', 'Oscar Isaac'] },
  { title: 'Baby Driver', genre: 'Action / Crime / Drama', director: 'Edgar Wright', rating: '7.5', duration: '1h 53m', category: 'MUST_WATCH', release: '2017-06-28', language: 'English', cast: ['Ansel Elgort', 'Lily James', 'Jamie Foxx', 'Jon Hamm', 'Eiza González'] },
  { title: 'Soul', genre: 'Animation / Adventure / Comedy', director: 'Pete Docter', rating: '8.0', duration: '1h 40m', category: 'MUST_WATCH', release: '2020-12-25', language: 'English', cast: ['Jamie Foxx', 'Tina Fey', 'Graham Norton', 'Rachel House', 'Angela Bassett'] },
  { title: 'Toy Story 4', genre: 'Animation / Adventure / Comedy', director: 'Josh Cooley', rating: '7.7', duration: '1h 40m', category: 'MUST_WATCH', release: '2019-06-21', language: 'English', cast: ['Tom Hanks', 'Tim Allen', 'Annie Potts', 'Tony Hale', 'Keegan-Michael Key'] },
  { title: 'The Revenant', genre: 'Action / Adventure / Drama', director: 'Alejandro G. Iñárritu', rating: '8.0', duration: '2h 36m', category: 'MUST_WATCH', release: '2016-01-08', language: 'English', cast: ['Leonardo DiCaprio', 'Tom Hardy', 'Domhnall Gleeson', 'Will Poulter', 'Forrest Goodluck'] },
  { title: 'American Psycho', genre: 'Crime / Drama / Horror', director: 'Mary Harron', rating: '7.6', duration: '1h 42m', category: 'MUST_WATCH', release: '2000-04-14', language: 'English', cast: ['Christian Bale', 'Willem Dafoe', 'Jared Leto', 'Reese Witherspoon', 'Chloë Sevigny'] },
  { title: 'A Quiet Place', genre: 'Drama / Horror / Sci-Fi', director: 'John Krasinski', rating: '7.5', duration: '1h 30m', category: 'MUST_WATCH', release: '2018-04-06', language: 'English', cast: ['Emily Blunt', 'John Krasinski', 'Millicent Simmonds', 'Noah Jupe', 'Cade Woodward'] },
  { title: 'The Conjuring', genre: 'Horror / Mystery / Thriller', director: 'James Wan', rating: '7.5', duration: '1h 52m', category: 'MUST_WATCH', release: '2013-07-19', language: 'English', cast: ['Patrick Wilson', 'Vera Farmiga', 'Lili Taylor', 'Ron Livingston', 'Shanley Caswell'] },
  { title: 'Hereditary', genre: 'Drama / Horror / Mystery', director: 'Ari Aster', rating: '7.3', duration: '2h 07m', category: 'MUST_WATCH', release: '2018-06-08', language: 'English', cast: ['Toni Collette', 'Alex Wolff', 'Milly Shapiro', 'Gabriel Byrne', 'Ann Dowd'] },
  { title: 'Get Out', genre: 'Horror / Mystery / Thriller', director: 'Jordan Peele', rating: '7.8', duration: '1h 44m', category: 'MUST_WATCH', release: '2017-02-24', language: 'English', cast: ['Daniel Kaluuya', 'Allison Williams', 'Bradley Whitford', 'Catherine Keener', 'Lil Rel Howery'] },
  { title: 'Midsommar', genre: 'Drama / Horror / Mystery', director: 'Ari Aster', rating: '7.1', duration: '2h 28m', category: 'MUST_WATCH', release: '2019-07-03', language: 'English', cast: ['Florence Pugh', 'Jack Reynor', 'William Jackson Harper', 'Will Poulter', 'Vilhelm Blomgren'] },

  // ---- TIMELESS_CLASSIC ---------------------------------------------------
  { title: 'The Godfather', genre: 'Crime / Drama', director: 'Francis Ford Coppola', rating: '9.2', duration: '2h 55m', category: 'TIMELESS_CLASSIC', release: '1972-03-24', language: 'English', cast: ['Marlon Brando', 'Al Pacino', 'James Caan', 'Robert Duvall', 'Diane Keaton'] },
  { title: 'Pulp Fiction', genre: 'Crime / Drama', director: 'Quentin Tarantino', rating: '8.9', duration: '2h 34m', category: 'TIMELESS_CLASSIC', release: '1994-10-14', language: 'English', cast: ['John Travolta', 'Samuel L. Jackson', 'Uma Thurman', 'Bruce Willis', 'Ving Rhames'] },
  { title: 'The Matrix', genre: 'Action / Sci-Fi', director: 'Lana & Lilly Wachowski', rating: '8.7', duration: '2h 16m', category: 'TIMELESS_CLASSIC', release: '1999-03-31', language: 'English', cast: ['Keanu Reeves', 'Laurence Fishburne', 'Carrie-Anne Moss', 'Hugo Weaving', 'Joe Pantoliano'] },
  { title: 'Fight Club', genre: 'Drama / Thriller', director: 'David Fincher', rating: '8.8', duration: '2h 19m', category: 'TIMELESS_CLASSIC', release: '1999-10-15', language: 'English', cast: ['Brad Pitt', 'Edward Norton', 'Helena Bonham Carter', 'Meat Loaf', 'Jared Leto'] },
  { title: 'The Shawshank Redemption', genre: 'Drama', director: 'Frank Darabont', rating: '9.3', duration: '2h 22m', category: 'TIMELESS_CLASSIC', release: '1994-09-23', language: 'English', cast: ['Tim Robbins', 'Morgan Freeman', 'Bob Gunton', 'William Sadler', 'Clancy Brown'] },
  { title: 'Gladiator', genre: 'Action / Adventure / Drama', director: 'Ridley Scott', rating: '8.5', duration: '2h 35m', category: 'TIMELESS_CLASSIC', release: '2000-05-05', language: 'English', cast: ['Russell Crowe', 'Joaquin Phoenix', 'Connie Nielsen', 'Oliver Reed', 'Richard Harris'] },
  { title: 'The Prestige', genre: 'Drama / Mystery / Sci-Fi', director: 'Christopher Nolan', rating: '8.5', duration: '2h 10m', category: 'TIMELESS_CLASSIC', release: '2006-10-20', language: 'English', cast: ['Hugh Jackman', 'Christian Bale', 'Michael Caine', 'Scarlett Johansson', 'Rebecca Hall'] },
  { title: 'Se7en', genre: 'Crime / Drama / Mystery', director: 'David Fincher', rating: '8.6', duration: '2h 07m', category: 'TIMELESS_CLASSIC', release: '1995-09-22', language: 'English', cast: ['Brad Pitt', 'Morgan Freeman', 'Gwyneth Paltrow', 'Kevin Spacey', 'R. Lee Ermey'] },
  { title: 'Saving Private Ryan', genre: 'Drama / War', director: 'Steven Spielberg', rating: '8.6', duration: '2h 49m', category: 'TIMELESS_CLASSIC', release: '1998-07-24', language: 'English', cast: ['Tom Hanks', 'Matt Damon', 'Tom Sizemore', 'Edward Burns', 'Barry Pepper'] },
  { title: 'Forrest Gump', genre: 'Drama / Romance', director: 'Robert Zemeckis', rating: '8.8', duration: '2h 22m', category: 'TIMELESS_CLASSIC', release: '1994-07-06', language: 'English', cast: ['Tom Hanks', 'Robin Wright', 'Gary Sinise', 'Mykelti Williamson', 'Sally Field'] },
  { title: 'The Green Mile', genre: 'Crime / Drama / Fantasy', director: 'Frank Darabont', rating: '8.6', duration: '3h 09m', category: 'TIMELESS_CLASSIC', release: '1999-12-10', language: 'English', cast: ['Tom Hanks', 'Michael Clarke Duncan', 'David Morse', 'Bonnie Hunt', 'James Cromwell'] },
  { title: "Schindler's List", genre: 'Biography / Drama / History', director: 'Steven Spielberg', rating: '9.0', duration: '3h 15m', category: 'TIMELESS_CLASSIC', release: '1993-12-15', language: 'English', cast: ['Liam Neeson', 'Ben Kingsley', 'Ralph Fiennes', 'Caroline Goodall', 'Embeth Davidtz'] },
  { title: 'Lord of the Rings: Fellowship', genre: 'Adventure / Drama / Fantasy', director: 'Peter Jackson', rating: '8.9', duration: '2h 58m', category: 'TIMELESS_CLASSIC', release: '2001-12-19', language: 'English', cast: ['Elijah Wood', 'Ian McKellen', 'Viggo Mortensen', 'Sean Astin', 'Orlando Bloom'] },
  { title: 'Lord of the Rings: Return of the King', genre: 'Adventure / Drama / Fantasy', director: 'Peter Jackson', rating: '9.0', duration: '3h 21m', category: 'TIMELESS_CLASSIC', release: '2003-12-17', language: 'English', cast: ['Elijah Wood', 'Viggo Mortensen', 'Ian McKellen', 'Sean Astin', 'Andy Serkis'] },
  { title: 'Iron Man', genre: 'Action / Adventure / Sci-Fi', director: 'Jon Favreau', rating: '8.2', duration: '2h 06m', category: 'TIMELESS_CLASSIC', release: '2008-05-02', language: 'English', cast: ['Robert Downey Jr.', 'Gwyneth Paltrow', 'Jeff Bridges', 'Terrence Howard', 'Shaun Toub'] },
  { title: 'Casino Royale', genre: 'Action / Adventure / Thriller', director: 'Martin Campbell', rating: '8.0', duration: '2h 24m', category: 'TIMELESS_CLASSIC', release: '2006-11-17', language: 'English', cast: ['Daniel Craig', 'Eva Green', 'Mads Mikkelsen', 'Judi Dench', 'Jeffrey Wright'] },
  { title: 'Mad Max Fury Road', genre: 'Action / Adventure / Sci-Fi', director: 'George Miller', rating: '8.6', duration: '2h 00m', category: 'TIMELESS_CLASSIC', release: '2015-05-15', language: 'English', cast: ['Tom Hardy', 'Charlize Theron', 'Nicholas Hoult', 'Hugh Keays-Byrne', 'Zoë Kravitz'] },
  { title: 'Arrival', genre: 'Drama / Mystery / Sci-Fi', director: 'Denis Villeneuve', rating: '7.9', duration: '1h 56m', category: 'TIMELESS_CLASSIC', release: '2016-11-11', language: 'English', cast: ['Amy Adams', 'Jeremy Renner', 'Forest Whitaker', 'Michael Stuhlbarg', 'Tzi Ma'] },
  { title: 'Her', genre: 'Drama / Romance / Sci-Fi', director: 'Spike Jonze', rating: '8.0', duration: '2h 06m', category: 'TIMELESS_CLASSIC', release: '2013-12-18', language: 'English', cast: ['Joaquin Phoenix', 'Scarlett Johansson', 'Amy Adams', 'Rooney Mara', 'Olivia Wilde'] },
  { title: 'La La Land', genre: 'Comedy / Drama / Music', director: 'Damien Chazelle', rating: '8.0', duration: '2h 08m', category: 'TIMELESS_CLASSIC', release: '2016-12-09', language: 'English', cast: ['Ryan Gosling', 'Emma Stone', 'John Legend', 'Rosemarie DeWitt', 'J.K. Simmons'] },
  { title: 'Up', genre: 'Animation / Adventure / Comedy', director: 'Pete Docter', rating: '8.3', duration: '1h 36m', category: 'TIMELESS_CLASSIC', release: '2009-05-29', language: 'English', cast: ['Edward Asner', 'Jordan Nagai', 'John Ratzenberger', 'Christopher Plummer', 'Bob Peterson'] },
  { title: 'Finding Nemo', genre: 'Animation / Adventure / Comedy', director: 'Andrew Stanton', rating: '8.2', duration: '1h 40m', category: 'TIMELESS_CLASSIC', release: '2003-05-30', language: 'English', cast: ['Albert Brooks', 'Ellen DeGeneres', 'Alexander Gould', 'Willem Dafoe', 'Geoffrey Rush'] },
  { title: 'Django Unchained', genre: 'Drama / Western', director: 'Quentin Tarantino', rating: '8.5', duration: '2h 45m', category: 'TIMELESS_CLASSIC', release: '2012-12-25', language: 'English', cast: ['Jamie Foxx', 'Christoph Waltz', 'Leonardo DiCaprio', 'Kerry Washington', 'Samuel L. Jackson'] },
  { title: 'Inglourious Basterds', genre: 'Adventure / Drama / War', director: 'Quentin Tarantino', rating: '8.4', duration: '2h 33m', category: 'TIMELESS_CLASSIC', release: '2009-08-21', language: 'English', cast: ['Brad Pitt', 'Christoph Waltz', 'Mélanie Laurent', 'Diane Kruger', 'Michael Fassbender'] },
  { title: 'The Wolf of Wall Street', genre: 'Biography / Comedy / Crime', director: 'Martin Scorsese', rating: '8.2', duration: '3h 00m', category: 'TIMELESS_CLASSIC', release: '2013-12-25', language: 'English', cast: ['Leonardo DiCaprio', 'Jonah Hill', 'Margot Robbie', 'Matthew McConaughey', 'Kyle Chandler'] },
  { title: 'Catch Me If You Can', genre: 'Biography / Crime / Drama', director: 'Steven Spielberg', rating: '8.1', duration: '2h 21m', category: 'TIMELESS_CLASSIC', release: '2002-12-25', language: 'English', cast: ['Leonardo DiCaprio', 'Tom Hanks', 'Christopher Walken', 'Martin Sheen', 'Amy Adams'] },
  { title: 'The Truman Show', genre: 'Comedy / Drama', director: 'Peter Weir', rating: '8.2', duration: '1h 43m', category: 'TIMELESS_CLASSIC', release: '1998-06-05', language: 'English', cast: ['Jim Carrey', 'Laura Linney', 'Ed Harris', 'Noah Emmerich', 'Natascha McElhone'] },
  { title: 'Eternal Sunshine', genre: 'Drama / Romance / Sci-Fi', director: 'Michel Gondry', rating: '8.3', duration: '1h 48m', category: 'TIMELESS_CLASSIC', release: '2004-03-19', language: 'English', cast: ['Jim Carrey', 'Kate Winslet', 'Kirsten Dunst', 'Mark Ruffalo', 'Elijah Wood'] },
  { title: 'The Shining', genre: 'Drama / Horror', director: 'Stanley Kubrick', rating: '8.4', duration: '2h 26m', category: 'TIMELESS_CLASSIC', release: '1980-05-23', language: 'English', cast: ['Jack Nicholson', 'Shelley Duvall', 'Danny Lloyd', 'Scatman Crothers', 'Barry Nelson'] },
];

const USERS = [
  { name: 'Aarav Sharma', email: 'aarav@example.com' },
  { name: 'Diya Patel', email: 'diya@example.com' },
  { name: 'Rohan Mehta', email: 'rohan@example.com' },
  { name: 'Sara Khan', email: 'sara@example.com' },
  { name: 'Vikram Rao', email: 'vikram@example.com' },
  { name: 'Neha Iyer', email: 'neha@example.com' },
];

const THEATERS = [
  { name: 'PVR Phoenix', city: 'Mumbai', screens: ['Audi 1', 'Audi 2'] },
  { name: 'INOX Forum', city: 'Bengaluru', screens: ['Screen A'] },
];

/**
 * Taste clusters — the entire point of the seeded history.
 *
 * Three pairs, each sharing 2 titles, so `getCoBookedMovies` has a real signal:
 * the un-shared third title of each pair is exactly what CF should surface to
 * the partner. Referenced by title rather than index so reordering CATALOG
 * cannot silently repoint a cluster at a different movie.
 *
 *   users 1+2 -> Nolan / hard sci-fi   (share Interstellar + Dune: Part Two)
 *   users 3+4 -> crime / drama         (share The Dark Knight + Joker)
 *   users 5+6 -> animation / family    (share Inside Out 2 + Moana 2)
 *
 * Users 1 and 3 each carry one extra solo title, which gives those movies trend
 * weight without a collaborative signal — that contrast is what makes the two
 * components of the score distinguishable when eyeballing API 7's output.
 *
 * Every title here MUST be NOW_SHOWING; nothing else has shows to book.
 */
const BOOKING_PLAN = [
  { user: 0, titles: ['Interstellar', 'Dune: Part Two', 'Oppenheimer', 'Top Gun: Maverick'] },
  { user: 1, titles: ['Interstellar', 'Dune: Part Two', 'Alien: Romulus'] },
  { user: 2, titles: ['The Dark Knight', 'Joker: Folie à Deux', 'Gladiator II', 'Avengers: Endgame'] },
  { user: 3, titles: ['The Dark Knight', 'Joker: Folie à Deux'] },
  { user: 4, titles: ['Inside Out 2', 'Moana 2', 'Spider-Man: Across the Spider-Verse'] },
  { user: 5, titles: ['Inside Out 2', 'Moana 2', 'Wicked'] },
];

const ROWS = ['A', 'B', 'C', 'D', 'E'];
const SEATS_PER_ROW = 10;
const SHOW_DAYS = 7;
const SLOT_HOURS = [11, 15, 20];

function seatTypeFor(row) {
  if (row === 'A' || row === 'B') return 'premium';
  if (row === 'E') return 'recliner';
  return 'regular';
}

function multiplierFor(type) {
  return type === 'premium' ? 1.5 : type === 'recliner' ? 2.0 : 1.0;
}

/** `"2h 49m"` / `"1h 36m"` -> minutes. Throws rather than seeding a bad row. */
function toMinutes(duration) {
  const match = /^(?:(\d+)h)?\s*(?:(\d+)m)?$/.exec(String(duration).trim());
  const minutes = match ? Number(match[1] ?? 0) * 60 + Number(match[2] ?? 0) : 0;
  if (!Number.isInteger(minutes) || minutes <= 0) {
    throw new Error(`unparseable duration: ${duration}`);
  }
  return minutes;
}

/** `"Biography / Drama / History"` -> `['Biography','Drama','History']`. */
function toGenres(genre) {
  return String(genre)
    .split('/')
    .map((g) => g.trim())
    .filter(Boolean);
}

function posterFor(title) {
  return POSTERS[title] ?? `https://picsum.photos/seed/${encodeURIComponent(title)}/300/450`;
}

/** Matches the blurb the frontend used to synthesise, so the copy is unchanged. */
function describe({ title, director, cast }) {
  return (
    `Experience ${title} in epic SilverScreen formats. Directed by ${director}, ` +
    `starring ${cast.slice(0, 3).join(', ')}, this film delivers an unforgettable cinematic story.`
  );
}

async function seed() {
  const schemaSql = await readFile(join(__dirname, 'schema.sql'), 'utf8');

  await withTransaction(async (client) => {
    console.log('[seed] applying schema...');
    await client.query(schemaSql);

    // Users. Insertion order is the contract: the frontend maps its demo
    // identities user_101 -> 1 and user_102 -> 2, so these two come first.
    const userIds = [];
    for (const u of USERS) {
      const { rows } = await client.query(
        'INSERT INTO users (name, email) VALUES ($1, $2) RETURNING id',
        [u.name, u.email],
      );
      userIds.push(rows[0].id);
    }

    // Movies. genres/cast_members are handed to node-pg as plain JS arrays; the
    // driver renders the TEXT[] literal, so nothing here builds one by hand.
    const movieIdByTitle = new Map();
    const bookableMovieIds = [];
    for (const m of CATALOG) {
      const { rows } = await client.query(
        `INSERT INTO movies
           (title, description, genres, language, duration_min, rating, poster_url,
            release_date, director, cast_members, category)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
         RETURNING id`,
        [
          m.title,
          describe(m),
          toGenres(m.genre),
          m.language,
          toMinutes(m.duration),
          Number(m.rating),
          posterFor(m.title),
          m.release,
          m.director,
          m.cast,
          m.category,
        ],
      );
      movieIdByTitle.set(m.title, rows[0].id);
      if (m.category === 'NOW_SHOWING') bookableMovieIds.push(rows[0].id);
    }

    // Theaters -> screens -> physical seats
    const screenIds = [];
    for (const t of THEATERS) {
      const { rows: tRows } = await client.query(
        'INSERT INTO theaters (name, city) VALUES ($1, $2) RETURNING id',
        [t.name, t.city],
      );
      for (const screenName of t.screens) {
        const { rows: sRows } = await client.query(
          'INSERT INTO screens (theater_id, name) VALUES ($1, $2) RETURNING id',
          [tRows[0].id, screenName],
        );
        const screenId = sRows[0].id;
        screenIds.push(screenId);

        for (const row of ROWS) {
          for (let n = 1; n <= SEATS_PER_ROW; n += 1) {
            const type = seatTypeFor(row);
            await client.query(
              `INSERT INTO seats (screen_id, row_label, seat_number, seat_type, price_multiplier)
               VALUES ($1, $2, $3, $4, $5)`,
              [screenId, row, n, type, multiplierFor(type)],
            );
          }
        }
      }
    }

    // Shows: next 7 days x 3 slots, round-robining the NOW_SHOWING movies across
    // screens. Only that shelf is bookable, so only it appears here.
    const showIdsByMovie = new Map();
    let cursor = 0;

    for (let day = 1; day <= SHOW_DAYS; day += 1) {
      for (const hour of SLOT_HOURS) {
        for (const screenId of screenIds) {
          const movieId = bookableMovieIds[cursor % bookableMovieIds.length];
          cursor += 1;
          const basePrice = 180 + (cursor % 4) * 40;

          const { rows } = await client.query(
            `INSERT INTO shows (movie_id, screen_id, starts_at, base_price)
             VALUES ($1, $2, (now()::date + $3::int) + ($4::text)::interval, $5)
             ON CONFLICT (screen_id, starts_at) DO NOTHING
             RETURNING id`,
            [movieId, screenId, day, `${hour} hours`, basePrice],
          );
          if (rows.length === 0) continue;

          const showId = rows[0].id;
          if (!showIdsByMovie.has(movieId)) showIdsByMovie.set(movieId, []);
          showIdsByMovie.get(movieId).push(showId);

          // Materialise per-show seats with type-adjusted pricing.
          await client.query(
            `INSERT INTO show_seats (show_id, seat_id, price)
             SELECT $1, s.id, ROUND($2::numeric * s.price_multiplier, 2)
             FROM seats s WHERE s.screen_id = $3`,
            [showId, basePrice, screenId],
          );
        }
      }
    }

    // Historical bookings, spread over the last 20 days so the recency weights
    // in the trend query have something to differentiate.
    let bookingSeq = 0;
    for (const plan of BOOKING_PLAN) {
      const userId = userIds[plan.user];
      for (const title of plan.titles) {
        const movieId = movieIdByTitle.get(title);
        if (!movieId) throw new Error(`BOOKING_PLAN references unknown title: ${title}`);

        const shows = showIdsByMovie.get(movieId);
        // A non-NOW_SHOWING title would land here with no shows at all, which
        // would silently drop the booking and hollow out the cluster.
        if (!shows || shows.length === 0) {
          throw new Error(`BOOKING_PLAN title has no shows (is it NOW_SHOWING?): ${title}`);
        }

        const showId = shows[bookingSeq % shows.length];
        const seatCount = 1 + (bookingSeq % 3);
        const daysAgo = (bookingSeq * 3) % 20;
        bookingSeq += 1;

        const { rows: seatRows } = await client.query(
          `SELECT id, price FROM show_seats
           WHERE show_id = $1 AND status = 'available'
           ORDER BY id LIMIT $2`,
          [showId, seatCount],
        );
        if (seatRows.length === 0) continue;

        const total = seatRows.reduce((sum, r) => sum + Number(r.price), 0);
        const reference = `MBS-SEED-${String(bookingSeq).padStart(4, '0')}`;

        const { rows: bRows } = await client.query(
          `INSERT INTO bookings (reference, user_id, show_id, total_amount, created_at)
           VALUES ($1, $2, $3, $4, now() - ($5::text)::interval)
           RETURNING id`,
          [reference, userId, showId, total, `${daysAgo} days`],
        );
        const bookingId = bRows[0].id;

        for (const seat of seatRows) {
          await client.query(
            'INSERT INTO booking_seats (booking_id, show_seat_id, price) VALUES ($1, $2, $3)',
            [bookingId, seat.id, seat.price],
          );
        }
        await client.query(
          `UPDATE show_seats SET status = 'booked' WHERE id = ANY($1::int[])`,
          [seatRows.map((s) => s.id)],
        );
      }
    }

    const counts = await client.query(`
      SELECT
        (SELECT COUNT(*) FROM movies) AS movies,
        (SELECT COUNT(*) FROM shows) AS shows,
        (SELECT COUNT(*) FROM show_seats) AS show_seats,
        (SELECT COUNT(*) FROM bookings) AS bookings,
        (SELECT COUNT(*) FROM users) AS users
    `);
    console.log('[seed] done:', counts.rows[0]);

    const byCategory = await client.query(
      'SELECT category, COUNT(*)::int AS movies FROM movies GROUP BY category ORDER BY category',
    );
    console.log('[seed] catalog by category:', byCategory.rows);
  });

  // Stale cache from a previous dataset would be actively wrong now.
  try {
    const stale = await redis.keys('cache:*');
    if (stale.length) await redis.del(...stale);
    const locks = await redis.keys('lock*');
    if (locks.length) await redis.del(...locks);
    console.log(`[seed] cleared ${stale.length + locks.length} redis keys`);
  } catch (err) {
    console.warn('[seed] could not clear redis (is it running?):', err.message);
  }
}

seed()
  .then(async () => {
    await pool.end();
    await redis.quit().catch(() => {});
    process.exit(0);
  })
  .catch(async (err) => {
    console.error('[seed] failed:', err);
    await pool.end().catch(() => {});
    await redis.quit().catch(() => {});
    process.exit(1);
  });

// Actor Profile Bio & Initials Service
export function getActorInitials(name) {
  if (!name) return "A";
  const parts = name.trim().split(" ");
  if (parts.length >= 2) {
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }
  return name.slice(0, 2).toUpperCase();
}

const actorDataMap = {
  "Cillian Murphy": {
    role: "Lead Actor",
    birth: "May 25, 1976 (Ireland)",
    accolades: "Oscar Winner (Best Actor)",
    bio: "Academy Award-winning Irish actor renowned for his intense, captivating performances in Oppenheimer, Peaky Blinders, Inception, and 28 Days Later.",
    topMovies: ["Oppenheimer", "Peaky Blinders", "Inception", "Dunkirk"]
  },
  "Emily Blunt": {
    role: "Lead Actress",
    birth: "Feb 23, 1983 (United Kingdom)",
    accolades: "Golden Globe & SAG Award Winner",
    bio: "Acclaimed British actress known for her versatility across drama, thriller, and action genres in Oppenheimer, A Quiet Place, Edge of Tomorrow, and Sicario.",
    topMovies: ["Oppenheimer", "A Quiet Place", "Edge of Tomorrow", "Sicario"]
  },
  "Matt Damon": {
    role: "Lead Actor",
    birth: "Oct 8, 1970 (USA)",
    accolades: "Academy Award Winner (Screenplay)",
    bio: "Iconic American actor and screenwriter starring in blockbuster hits including Good Will Hunting, The Bourne Identity, The Martian, and Oppenheimer.",
    topMovies: ["Oppenheimer", "The Martian", "Good Will Hunting", "The Bourne Identity"]
  },
  "Robert Downey Jr.": {
    role: "Lead Actor",
    birth: "Apr 4, 1965 (USA)",
    accolades: "Oscar Winner (Best Supporting Actor)",
    bio: "Charismatic Hollywood superstar world-famous for portraying Iron Man / Tony Stark in the MCU and his Oscar-winning role as Lewis Strauss in Oppenheimer.",
    topMovies: ["Oppenheimer", "Avengers: Endgame", "Iron Man", "Sherlock Holmes"]
  },
  "Florence Pugh": {
    role: "Lead Actress",
    birth: "Jan 3, 1996 (United Kingdom)",
    accolades: "Oscar Nominee",
    bio: "Celebrated English actress praised for her powerhouse performances in Oppenheimer, Midsommar, Dune: Part Two, and Little Women.",
    topMovies: ["Oppenheimer", "Dune: Part Two", "Midsommar", "Little Women"]
  },
  "Ryan Reynolds": {
    role: "Lead Actor",
    birth: "Oct 23, 1976 (Canada)",
    accolades: "People's Choice & Golden Globe Nominee",
    bio: "Global fan-favorite Canadian actor and producer iconic for bringing Deadpool to life, Free Guy, The Proposal, and Red Notice.",
    topMovies: ["Deadpool & Wolverine", "Deadpool", "Free Guy", "The Proposal"]
  },
  "Hugh Jackman": {
    role: "Lead Actor",
    birth: "Oct 12, 1968 (Australia)",
    accolades: "Tony, Emmy & Golden Globe Winner",
    bio: "Legendary Australian actor famous for his record-breaking 24-year portrayal of Wolverine / Logan in X-Men and Les Misérables.",
    topMovies: ["Deadpool & Wolverine", "Logan", "The Greatest Showman", "Les Misérables"]
  },
  "Timothée Chalamet": {
    role: "Lead Actor",
    birth: "Dec 27, 1995 (USA)",
    accolades: "Oscar Nominee",
    bio: "Leading Hollywood actor of his generation starring as Paul Atreides in Denis Villeneuve's Dune franchise, Wonka, and Call Me by Your Name.",
    topMovies: ["Dune: Part Two", "Wonka", "Call Me by Your Name", "Interstellar"]
  },
  "Zendaya": {
    role: "Lead Actress",
    birth: "Sep 1, 1996 (USA)",
    accolades: "2x Primetime Emmy & Golden Globe Winner",
    bio: "Global icon and Emmy-winning actress starring in Dune: Part Two, Spider-Man: No Way Home, Euphoria, and The Greatest Showman.",
    topMovies: ["Dune: Part Two", "Spider-Man: No Way Home", "Euphoria", "Challengers"]
  },
  "Christian Bale": {
    role: "Lead Actor",
    birth: "Jan 30, 1974 (United Kingdom)",
    accolades: "Oscar Winner (Best Supporting Actor)",
    bio: "Master of physical transformation and method acting, famed for playing Batman in Christopher Nolan's The Dark Knight Trilogy, American Psycho, and The Fighter.",
    topMovies: ["The Dark Knight", "American Psycho", "The Prestige", "The Fighter"]
  },
  "Tom Cruise": {
    role: "Lead Actor",
    birth: "Jul 3, 1962 (USA)",
    accolades: "3x Golden Globe Winner & Honorary Palme d'Or",
    bio: "One of the highest-grossing box office legends of all time, famous for doing his own extreme stunts in Top Gun: Maverick and Mission: Impossible.",
    topMovies: ["Top Gun: Maverick", "Mission: Impossible - Fallout", "Minority Report", "Jerry Maguire"]
  },
  "Joaquin Phoenix": {
    role: "Lead Actor",
    birth: "Oct 28, 1974 (USA)",
    accolades: "Oscar Winner (Best Actor)",
    bio: "Intensely expressive Oscar-winning actor acclaimed for his extraordinary performances in Joker, Gladiator, Her, and Walk the Line.",
    topMovies: ["Joker: Folie à Deux", "Joker", "Gladiator", "Her"]
  },
  "Lady Gaga": {
    role: "Lead Actress / Musician",
    birth: "Mar 28, 1986 (USA)",
    accolades: "Oscar & 13x Grammy Award Winner",
    bio: "Grammy and Academy Award-winning superstar starring as Harley Quinn in Joker: Folie à Deux, A Star Is Born, and House of Gucci.",
    topMovies: ["Joker: Folie à Deux", "A Star Is Born", "House of Gucci"]
  },
  "Keanu Reeves": {
    role: "Lead Actor",
    birth: "Sep 2, 1964 (Canada)",
    accolades: "Cinema Icon & Bambi Award Winner",
    bio: "Beloved action superstar famous for portraying Neo in The Matrix saga and John Wick across four blockbuster chapters.",
    topMovies: ["The Matrix", "John Wick", "Speed", "Sonic the Hedgehog 3"]
  },
  "Leonardo DiCaprio": {
    role: "Lead Actor",
    birth: "Nov 11, 1974 (USA)",
    accolades: "Oscar Winner (Best Actor)",
    bio: "One of cinema's greatest leading men, famed for Titanic, Inception, The Wolf of Wall Street, The Revenant, and Shutter Island.",
    topMovies: ["Inception", "Titanic", "The Wolf of Wall Street", "The Revenant"]
  }
};

export function getActorBio(actorName) {
  if (actorDataMap[actorName]) {
    return actorDataMap[actorName];
  }
  return {
    role: "Lead Actor / Star",
    birth: "Hollywood Star",
    accolades: "Critically Acclaimed Performer",
    bio: `${actorName} is a celebrated actor starring in high-profile feature films across global cinema formats.`,
    topMovies: ["SilverScreen Blockbuster"]
  };
}

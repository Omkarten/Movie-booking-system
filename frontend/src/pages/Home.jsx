import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import Navbar from "../components/Navbar";
import MovieCard from "../components/MovieCard";
import RedisMonitorDrawer from "../components/RedisMonitorDrawer";
import EventToastContainer from "../components/EventToastContainer";
import ActorBioModal from "../components/ActorBioModal";
import { apiService } from "../services/api";
import { getActorInitials } from "../utils/actorPhotos";
import { motion, AnimatePresence } from "framer-motion";

import { FaTicketAlt, FaStar, FaFire, FaRobot, FaSearch, FaBolt, FaFilter, FaFilm, FaCalendarAlt, FaCrown, FaCheckCircle, FaPlay } from "react-icons/fa";


function Home() {
  const [categorizedMovies, setCategorizedMovies] = useState({
    nowShowing: [],
    upcoming: [],
    mustWatch: [],
    timelessClassics: [],
    topRated: []
  });
  const [loading, setLoading] = useState(true);
  const [cacheTelemetry, setCacheTelemetry] = useState(null);
  const [activeHeroIndex, setActiveHeroIndex] = useState(0);

  // Active Category tab selector
  const [activeTab, setActiveTab] = useState("ALL");
  const [selectedActor, setSelectedActor] = useState(null);

  useEffect(() => {
    const fetchMovies = async () => {
      setLoading(true);
      const res = await apiService.getMoviesAndShows("", "ALL", "rating");
      if (res.categorized) {
        setCategorizedMovies(res.categorized);
      }
      setCacheTelemetry({
        source: res.source,
        cacheHit: res.cacheHit,
        ttlRemaining: res.ttlRemaining,
        totalCount: res.totalCount
      });
      setLoading(false);
    };

    fetchMovies();
  }, []);

  const heroMovies = categorizedMovies.nowShowing.length > 0 ? categorizedMovies.nowShowing : categorizedMovies.topRated;

  // Auto-flip Hero movie every 3.5 seconds
  useEffect(() => {
    if (!heroMovies || heroMovies.length === 0) return;
    const interval = setInterval(() => {
      setActiveHeroIndex((prev) => (prev + 1) % heroMovies.length);
    }, 3500);

    return () => clearInterval(interval);
  }, [heroMovies]);

  const heroMovie = heroMovies[activeHeroIndex] || heroMovies[0];

  return (
    <div className="min-h-screen bg-black text-zinc-100 flex flex-col relative overflow-hidden selection:bg-white selection:text-black">
      <Navbar />
      <RedisMonitorDrawer />
      <EventToastContainer />
      <ActorBioModal actorName={selectedActor} onClose={() => setSelectedActor(null)} />

      {/* Hero Banner with Animated Poster & Auto-flipping Every 3.5 Seconds */}
      {heroMovie && (
        <section className="relative min-h-[520px] flex items-center px-6 md:px-12 py-10 overflow-hidden border-b border-zinc-800 bg-zinc-950">
          {/* Ambient Backdrop Image */}
          <AnimatePresence mode="wait">
            <motion.div
              key={heroMovie.id + "-bg"}
              initial={{ opacity: 0 }}
              animate={{ opacity: 0.35 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.7 }}
              className="absolute inset-0 z-0 pointer-events-none"
            >
              <img
                src={heroMovie.poster}
                alt={heroMovie.title}
                className="w-full h-full object-cover scale-105 filter blur-md"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black via-black/80 to-transparent" />
              <div className="absolute inset-0 bg-gradient-to-r from-black via-black/90 to-transparent" />
            </motion.div>
          </AnimatePresence>

          {/* 2-Column Hero Grid (Text Details on Left, Flipping Movie Poster on Right) */}
          <div className="relative z-10 max-w-7xl mx-auto w-full grid grid-cols-1 lg:grid-cols-3 gap-8 items-center py-4">
            
            {/* Left Column: Details */}
            <div className="lg:col-span-2 space-y-5">
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full glass-panel border border-emerald-500/40 text-emerald-300 text-xs font-bold shadow-lg">
                <FaTicketAlt className="text-emerald-400 animate-pulse" />
                <span>NOW SHOWING • FEATURED MOVIES (3.5s ROTATION)</span>
              </div>



              <AnimatePresence mode="wait">
                <motion.div
                  key={heroMovie.id + "-info"}
                  initial={{ opacity: 0, y: 15 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -15 }}
                  transition={{ duration: 0.4 }}
                  className="space-y-3"
                >
                  <h1 className="text-4xl sm:text-6xl font-black text-white tracking-tight leading-none drop-shadow-lg">
                    {heroMovie.title}
                  </h1>

                  <div className="flex flex-wrap items-center gap-3 text-xs font-medium text-zinc-300">
                    <span className="flex items-center gap-1 text-amber-400 font-bold text-sm bg-amber-500/10 px-2.5 py-0.5 rounded-md border border-amber-500/30">
                      <FaStar /> {heroMovie.rating} IMDb
                    </span>
                    <span>•</span>
                    <span className="text-zinc-200 font-semibold">{heroMovie.genre}</span>
                    <span>•</span>
                    <span className="text-zinc-400 font-mono">{heroMovie.duration}</span>
                    <span>•</span>
                    <span className="text-zinc-300 font-mono">Dir. {heroMovie.director}</span>
                  </div>

                  {heroMovie.cast && (
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <span className="text-zinc-400 uppercase tracking-widest text-[10px] font-mono font-bold bg-zinc-800/80 px-2 py-1 rounded border border-zinc-700">
                        Starring (Click Bio):
                      </span>
                      <div className="flex flex-wrap items-center gap-2">
                        {heroMovie.cast.slice(0, 4).map((actor, idx) => (
                          <button
                            key={idx}
                            onClick={() => setSelectedActor(actor)}
                            className="flex items-center gap-1.5 bg-zinc-900/90 border border-zinc-700/80 hover:border-emerald-400 hover:scale-105 px-2.5 py-1 rounded-full text-xs font-bold text-white shadow-md cursor-pointer transition-all duration-200 focus:outline-none"
                          >
                            <span className="w-5 h-5 rounded-full bg-gradient-to-br from-zinc-700 to-zinc-900 border border-emerald-400 flex items-center justify-center text-[9px] font-black text-emerald-400 font-mono">
                              {getActorInitials(actor)}
                            </span>
                            <span>{actor}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}




                  <p className="text-zinc-300 text-sm leading-relaxed line-clamp-3 max-w-2xl">
                    {heroMovie.description}
                  </p>

                </motion.div>
              </AnimatePresence>

              <div className="flex items-center gap-4 pt-2">
                <Link
                  to={`/shows?movie=${heroMovie.id}`}
                  className="flex items-center gap-2.5 px-7 py-3.5 rounded-2xl bg-gradient-to-r from-zinc-100 via-zinc-200 to-zinc-400 hover:from-white hover:to-zinc-300 text-black font-black text-sm shadow-xl shadow-white/10 hover:scale-105 transition-all duration-300"
                >
                  <FaTicketAlt className="text-base" />
                  <span>Book Tickets for {heroMovie.title} →</span>
                </Link>

                <Link
                  to={`/movie/${heroMovie.id}`}
                  className="flex items-center gap-2 px-5 py-3.5 rounded-2xl glass-panel border border-zinc-700 hover:border-white text-zinc-200 hover:text-white font-bold text-xs transition-all duration-300"
                >
                  <FaPlay className="text-xs" />
                  <span>View Details</span>
                </Link>
              </div>

              {/* Movie Carousel Indicator Dots */}
              <div className="flex items-center gap-2 pt-2">
                {heroMovies.slice(0, 10).map((m, idx) => (
                  <button
                    key={m.id}
                    onClick={() => setActiveHeroIndex(idx)}
                    className={`h-2 rounded-full transition-all duration-300 ${
                      idx === activeHeroIndex ? "w-8 bg-white" : "w-2 bg-zinc-700 hover:bg-zinc-500"
                    }`}
                  />
                ))}
              </div>
            </div>

            {/* Right Column: 3D Poster Card Flipping Every 2 Seconds */}
            <div className="lg:col-span-1 flex justify-center lg:justify-end">
              <AnimatePresence mode="wait">
                <motion.div
                  key={heroMovie.id + "-poster"}
                  initial={{ opacity: 0, rotateY: 90, scale: 0.85 }}
                  animate={{ opacity: 1, rotateY: 0, scale: 1 }}
                  exit={{ opacity: 0, rotateY: -90, scale: 0.85 }}
                  transition={{ duration: 0.5, ease: "easeInOut" }}
                  className="relative group cursor-pointer"
                  style={{ perspective: "1000px" }}
                >
                  <Link to={`/movie/${heroMovie.id}`} className="block relative">
                    {/* Glowing Shadow Frame */}
                    <div className="absolute -inset-1 bg-gradient-to-r from-zinc-400 via-white to-zinc-600 rounded-3xl blur-md opacity-40 group-hover:opacity-75 transition duration-500" />

                    {/* Poster Image Frame */}
                    <div className="relative w-64 sm:w-72 aspect-[2/3] rounded-2xl overflow-hidden border-2 border-white/20 shadow-2xl bg-zinc-900">
                      <img
                        src={heroMovie.poster}
                        alt={heroMovie.title}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black via-transparent to-transparent opacity-80" />

                      {/* Poster Overlay Details */}
                      <div className="absolute bottom-4 left-4 right-4 text-white space-y-1">
                        <span className="px-2.5 py-0.5 rounded-full bg-emerald-500 text-black text-[10px] font-extrabold uppercase tracking-wider inline-block">
                          BOOKABLE NOW
                        </span>
                        <h3 className="font-black text-lg line-clamp-1 text-white">{heroMovie.title}</h3>
                        <p className="text-[11px] text-zinc-300 font-mono">Click to view showtimes</p>
                      </div>
                    </div>
                  </Link>
                </motion.div>
              </AnimatePresence>
            </div>

          </div>
        </section>
      )}

      {/* Backend Telemetry Bar (API #1 Redis Cache Indicator) */}
      {cacheTelemetry && (
        <div className="px-6 md:px-12 py-3 bg-zinc-900/80 border-b border-zinc-800 backdrop-blur-md flex flex-wrap items-center justify-between gap-4 text-xs font-mono">
          <div className="flex items-center gap-3">
            <span className="flex items-center gap-1.5 text-zinc-200 font-bold">
              <FaBolt /> API #1 TELEMETRY:
            </span>
            <span className={`px-2.5 py-0.5 rounded-full font-extrabold ${cacheTelemetry.cacheHit ? "bg-zinc-800 text-zinc-200 border border-zinc-700" : "bg-amber-500/20 text-amber-300 border border-amber-500/30"}`}>
              {cacheTelemetry.cacheHit ? "⚡ REDIS CACHE HIT" : "💾 DATABASE FETCH (CACHE MISS)"}
            </span>
            <span className="text-zinc-400">Featured Catalog: <strong className="text-white">{categorizedMovies.nowShowing.length + categorizedMovies.upcoming.length + categorizedMovies.mustWatch.length + categorizedMovies.timelessClassics.length} Movies</strong></span>
          </div>
          <div className="text-zinc-400">
            Available to Book: <span className="text-emerald-400 font-bold">{categorizedMovies.nowShowing.length} Movies</span> | Redis TTL: <span className="text-amber-300">{cacheTelemetry.ttlRemaining}s</span>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-6 md:px-12 py-10 space-y-12">
        {/* Genre Pill Filter Bar */}
        <div className="flex items-center justify-between flex-wrap gap-4 border-b border-zinc-800 pb-4">
          <div className="flex items-center gap-2 overflow-x-auto py-1">
            {["ALL", "NOW_SHOWING", "UPCOMING", "MUST_WATCH", "TIMELESS_CLASSIC"].map((category) => {
              const label = category === "ALL" ? "All Movies" : category.replace("_", " ");
              const isActive = activeTab === category;

              return (
                <button
                  key={category}
                  onClick={() => setActiveTab(category)}
                  className={`px-4 py-2 rounded-xl text-xs font-bold capitalize transition-all duration-300 whitespace-nowrap ${
                    isActive
                      ? "bg-white text-black font-black shadow-lg shadow-white/10"
                      : "glass-panel text-zinc-400 hover:text-white border-zinc-800 hover:border-zinc-700"
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>

          <Link
            to="/shows"
            className="text-xs font-bold text-zinc-400 hover:text-white flex items-center gap-1 transition-colors"
          >
            <span>View All Shows & Timings</span> →
          </Link>
        </div>

        {/* Section 1: Now Showing Movies with Heavy Glassy Backdrop Panel */}
        {(activeTab === "ALL" || activeTab === "NOW_SHOWING") && (
          <section className="glass-panel p-6 sm:p-8 rounded-3xl border border-emerald-500/30 bg-zinc-900/60 backdrop-blur-2xl shadow-[0_16px_50px_rgba(0,0,0,0.8)] space-y-6 relative overflow-hidden">
            {/* Ambient Background Blur Glow */}
            <div className="absolute top-0 right-0 w-96 h-96 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none" />

            <div className="flex items-center justify-between border-b border-zinc-800/80 pb-4 relative z-10">
              <div>
                <h2 className="text-xl font-black text-white flex items-center gap-2">
                  <FaTicketAlt className="text-emerald-400" /> Now Showing (Active Bookable Shows)
                </h2>
                <p className="text-xs text-zinc-400">Available to book seats right now with Redis concurrency lock</p>
              </div>
              <span className="text-xs font-mono font-bold text-emerald-300 bg-emerald-500/20 px-3 py-1 rounded-full border border-emerald-500/40 shadow-inner">
                {categorizedMovies.nowShowing.length} Movies Available
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6 relative z-10">
              {categorizedMovies.nowShowing.map((movie, idx) => (
                <MovieCard key={movie.id} movie={movie} index={idx} />
              ))}
            </div>
          </section>
        )}


        {/* Section 2: Upcoming Releases */}
        {(activeTab === "ALL" || activeTab === "UPCOMING") && (
          <section className="space-y-6 pt-4">
            <div className="flex items-center justify-between border-b border-zinc-800/80 pb-3">
              <div>
                <h2 className="text-xl font-black text-white flex items-center gap-2">
                  <FaCalendarAlt className="text-purple-400" /> Upcoming Releases (Pre-Book Coming Soon)
                </h2>
                <p className="text-xs text-zinc-400">Get notified & pre-book tickets for anticipated blockbusters</p>
              </div>
              <span className="text-xs font-mono font-bold text-purple-400 bg-purple-500/10 px-2.5 py-1 rounded-full border border-purple-500/20">
                {categorizedMovies.upcoming.length} Upcoming
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
              {categorizedMovies.upcoming.map((movie, idx) => (
                <MovieCard key={movie.id} movie={movie} index={idx} />
              ))}
            </div>
          </section>
        )}

        {/* Section 3: Must Watch Movies */}
        {(activeTab === "ALL" || activeTab === "MUST_WATCH") && (
          <section className="space-y-6 pt-4">
            <div className="flex items-center justify-between border-b border-zinc-800/80 pb-3">
              <div>
                <h2 className="text-xl font-black text-white flex items-center gap-2">
                  <FaFire className="text-orange-400" /> Must Watch Cinema Vault
                </h2>
                <p className="text-xs text-zinc-400">Handpicked masterpieces & critically acclaimed cinema</p>
              </div>
              <span className="text-xs font-mono font-bold text-orange-400 bg-orange-500/10 px-2.5 py-1 rounded-full border border-orange-500/20">
                {categorizedMovies.mustWatch.length} Must Watch
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
              {categorizedMovies.mustWatch.map((movie, idx) => (
                <MovieCard key={movie.id} movie={movie} index={idx} />
              ))}
            </div>
          </section>
        )}

        {/* Section 4: Timeless Classics */}
        {(activeTab === "ALL" || activeTab === "TIMELESS_CLASSIC") && (
          <section className="space-y-6 pt-4">
            <div className="flex items-center justify-between border-b border-zinc-800/80 pb-3">
              <div>
                <h2 className="text-xl font-black text-white flex items-center gap-2">
                  <FaCrown className="text-amber-400" /> Timeless Classics
                </h2>
                <p className="text-xs text-zinc-400">All-time legendary films re-released on SilverScreen IMAX</p>
              </div>
              <span className="text-xs font-mono font-bold text-amber-400 bg-amber-500/10 px-2.5 py-1 rounded-full border border-amber-500/20">
                {categorizedMovies.timelessClassics.length} Classics
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
              {categorizedMovies.timelessClassics.map((movie, idx) => (
                <MovieCard key={movie.id} movie={movie} index={idx} />
              ))}
            </div>
          </section>
        )}
      </main>
    </div>
  );
}

export default Home;
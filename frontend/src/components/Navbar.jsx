import React, { useState, useEffect, useRef } from "react";
import { Link, useNavigate } from "react-router-dom";
import { FaServer, FaTicketAlt, FaRobot, FaUserCircle, FaSearch, FaTimes, FaStar, FaFilm } from "react-icons/fa";
import { useBooking } from "../context/BookingContext";
import { apiService } from "../services/api";
import { motion, AnimatePresence } from "framer-motion";
import { SilverScreenLogo } from "./SilverScreenLogo";

function Navbar() {
  const navigate = useNavigate();
  const {
    currentUser,
    setCurrentUser,
    setIsRedisDrawerOpen,
    userBookings,
    redisStats
  } = useBooking();

  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState([]);
  const [isSearching, setIsSearching] = useState(false);
  const [showDropdown, setShowDropdown] = useState(false);
  const searchRef = useRef(null);

  const activeBookingsCount = userBookings.filter(b => b.status === "CONFIRMED").length;

  // Real-time search effect
  useEffect(() => {
    if (searchQuery.trim() === "") {
      setSearchResults([]);
      setShowDropdown(false);
      return;
    }

    const delaySearch = setTimeout(async () => {
      setIsSearching(true);
      const res = await apiService.getMoviesAndShows(searchQuery, "All", "rating");
      setSearchResults(res.data.slice(0, 6)); // Top 6 instant matches
      setIsSearching(false);
      setShowDropdown(true);
    }, 150);

    return () => clearTimeout(delaySearch);
  }, [searchQuery]);

  // Close dropdown on click outside
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (searchRef.current && !searchRef.current.contains(e.target)) {
        setShowDropdown(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleSelectMovie = (movieId) => {
    setShowDropdown(false);
    setSearchQuery("");
    navigate(`/shows?movie=${movieId}`);
  };

  return (
    <motion.nav 
      initial={{ y: -20, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      className="sticky top-0 z-40 glass-panel px-6 py-3 flex flex-wrap items-center justify-between border-b border-white/10 gap-4"
    >
      {/* SilverScreen Metallic Logo */}
      <Link to="/">
        <SilverScreenLogo showTagline={true} />
      </Link>

      {/* Global Interactive Search Bar */}
      <div ref={searchRef} className="relative flex-1 max-w-md hidden md:block">
        <div className="relative">
          <FaSearch className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 text-sm" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onFocus={() => searchQuery.trim() !== "" && setShowDropdown(true)}
            placeholder="Search 105+ movies, format (IMAX, 4DX), director..."
            className="w-full glass-input pl-10 pr-10 py-2 rounded-full text-xs placeholder-slate-400 border border-white/10 focus:border-blue-500 transition-all duration-300"
          />
          {searchQuery && (
            <button
              onClick={() => { setSearchQuery(""); setShowDropdown(false); }}
              className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
            >
              <FaTimes className="text-xs" />
            </button>
          )}
        </div>

        {/* Real-time Search Results Dropdown Panel */}
        <AnimatePresence>
          {showDropdown && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 10 }}
              className="absolute top-full left-0 right-0 mt-2 glass-panel rounded-2xl border border-white/15 shadow-2xl overflow-hidden z-50 p-2 space-y-1"
            >
              {isSearching ? (
                <div className="p-4 text-center text-xs text-slate-400 font-mono">
                  Searching 105+ movies...
                </div>
              ) : searchResults.length === 0 ? (
                <div className="p-4 text-center text-xs text-slate-400 font-mono">
                  No movies found for "{searchQuery}"
                </div>
              ) : (
                <>
                  <div className="px-3 py-1.5 text-[10px] uppercase font-mono font-bold text-slate-400 border-b border-white/5 flex justify-between">
                    <span>Search Results ({searchResults.length})</span>
                    <span>Click to book showtime</span>
                  </div>
                  {searchResults.map((movie) => (
                    <button
                      key={movie.id}
                      onClick={() => handleSelectMovie(movie.id)}
                      className="w-full p-2 rounded-xl glass-card hover:bg-blue-600/30 flex items-center justify-between gap-3 text-left transition-colors group"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <img
                          src={movie.poster}
                          alt={movie.title}
                          className="w-8 h-10 object-cover rounded-lg shrink-0"
                        />
                        <div className="min-w-0">
                          <h4 className="text-xs font-bold text-white group-hover:text-blue-300 truncate">
                            {movie.title}
                          </h4>
                          <p className="text-[10px] text-slate-400 truncate">
                            {movie.genre} • Dir. {movie.director}
                          </p>
                        </div>
                      </div>
                      <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 text-[10px] font-bold shrink-0 flex items-center gap-1">
                        <FaStar className="text-[9px]" /> {movie.rating}
                      </span>
                    </button>
                  ))}
                </>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Navigation & Telemetry Controls */}
      <div className="flex items-center gap-3">
        {/* Redis Monitor Drawer Toggle */}
        <button
          onClick={() => setIsRedisDrawerOpen(true)}
          className="flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold bg-slate-900/80 hover:bg-slate-800 text-emerald-400 border border-emerald-500/30 hover:border-emerald-500/60 shadow-lg shadow-emerald-950/40 transition-all duration-300 group"
          title="Open Redis Concurrency Monitor"
        >
          <FaServer className="text-emerald-400 group-hover:rotate-12 transition-transform" />
          <span>Redis Telemetry</span>
          <span className="ml-1 px-1.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 font-mono text-[10px]">
            H:{redisStats?.stats?.hits || 0}
          </span>
        </button>

        {/* AI Recommendations CTA */}
        <Link
          to="/recommendations"
          className="flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold bg-gradient-to-r from-purple-600/30 to-indigo-600/30 hover:from-purple-600/50 hover:to-indigo-600/50 text-purple-200 border border-purple-500/30 hover:border-purple-500/60 transition-all duration-300"
        >
          <FaRobot className="text-purple-400 text-sm" />
          <span className="hidden sm:inline">AI Picks</span>
        </Link>

        {/* My Bookings CTA */}
        <Link
          to="/my-bookings"
          className="relative flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold bg-slate-800/80 hover:bg-slate-700/80 text-slate-200 border border-white/10 transition-all duration-300"
        >
          <FaTicketAlt className="text-blue-400" />
          <span className="hidden sm:inline">My Tickets</span>
          {activeBookingsCount > 0 && (
            <span className="w-5 h-5 rounded-full bg-blue-600 text-white font-bold text-[10px] flex items-center justify-center animate-bounce">
              {activeBookingsCount}
            </span>
          )}
        </Link>

        {/* User Switcher (For Concurrency Testing) */}
        <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl glass-card border border-white/10 text-xs">
          <FaUserCircle className="text-blue-400 text-base" />
          <select
            value={currentUser}
            onChange={(e) => setCurrentUser(e.target.value)}
            className="bg-transparent text-white font-medium text-xs focus:outline-none cursor-pointer"
            title="Switch user session to test Redis lock contention"
          >
            <option value="user_101" className="bg-slate-900 text-white">User 1 (Primary)</option>
            <option value="user_102" className="bg-slate-900 text-white">User 2 (Concurrent)</option>
          </select>
        </div>
      </div>
    </motion.nav>
  );
}

export default Navbar;
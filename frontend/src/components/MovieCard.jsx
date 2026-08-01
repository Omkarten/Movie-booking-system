import React from "react";
import { Link, useNavigate } from "react-router-dom";
import { FaStar, FaTicketAlt, FaClock, FaCalendarAlt, FaCrown, FaFire } from "react-icons/fa";
import { motion } from "framer-motion";

function MovieCard({ movie, index = 0 }) {
  const navigate = useNavigate();

  const isBookable = movie.isBookable || movie.status === "NOW_SHOWING";
  const isUpcoming = movie.status === "UPCOMING";
  const isClassic = movie.status === "TIMELESS_CLASSIC";
  const isMustWatch = movie.status === "MUST_WATCH";

  // Category Badge Text & Style
  let badgeText = movie.shows?.[0]?.format || "IMAX 3D";
  let badgeStyle = "bg-blue-900/80 text-blue-200 border-blue-400/30";

  if (isUpcoming) {
    badgeText = movie.releaseDate || "Coming Soon";
    badgeStyle = "bg-amber-950/90 text-amber-300 border-amber-500/40";
  } else if (isClassic) {
    badgeText = "Timeless Classic";
    badgeStyle = "bg-purple-950/90 text-purple-300 border-purple-500/40";
  } else if (isMustWatch) {
    badgeText = "Must Watch";
    badgeStyle = "bg-rose-950/90 text-rose-300 border-rose-500/40";
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 30 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, delay: index * 0.08 }}
      whileHover={{ y: -8, scale: 1.02 }}
      className="glass-card rounded-2xl overflow-hidden flex flex-col justify-between group border border-white/10 hover:border-blue-500/40 relative"
    >
      {/* Rating Pill Badge */}
      <div className="absolute top-3 right-3 z-10 px-2.5 py-1 rounded-full glass-panel border border-amber-500/40 flex items-center gap-1.5 text-xs font-bold text-amber-300 shadow-lg">
        <FaStar className="text-amber-400 text-xs" />
        <span>{movie.rating}</span>
      </div>

      {/* Category Pill Badge */}
      <div className={`absolute top-3 left-3 z-10 px-2.5 py-1 rounded-full backdrop-blur-md border text-[10px] font-extrabold uppercase tracking-wider ${badgeStyle}`}>
        {badgeText}
      </div>

      {/* Poster Image Container */}
      <Link to={`/movie/${movie.id}`} className="relative aspect-[3/4] overflow-hidden bg-slate-900 block">
        <img
          src={movie.poster}
          alt={movie.title}
          className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500"
          loading="lazy"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/20 to-transparent opacity-80 group-hover:opacity-60 transition-opacity" />
      </Link>



      {/* Content */}
      <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
        <div>
          <Link to={`/movie/${movie.id}`}>
            <h3 className="text-base font-bold text-white group-hover:text-blue-400 transition-colors line-clamp-1">
              {movie.title}
            </h3>
          </Link>
          <p className="text-xs text-slate-400 mt-1 line-clamp-1">{movie.genre}</p>
          <div className="flex items-center gap-2 text-[11px] text-slate-400 mt-2 font-mono">
            <FaClock className="text-slate-500" />
            <span>{movie.duration}</span>
            <span>•</span>
            <span className="truncate">Dir. {movie.director}</span>
          </div>
        </div>

        {/* Action Button */}
        <div className="pt-3 border-t border-white/10 flex items-center justify-between gap-2">
          {isBookable ? (
            <>
              <div className="text-xs font-mono text-slate-300">
                From <span className="text-sm font-bold text-white">₹{movie.shows?.[0]?.price || 280}</span>
              </div>
              <Link
                to={`/shows?movie=${movie.id}`}
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white shadow-lg shadow-blue-600/30 hover:shadow-blue-500/50 transition-all duration-300 group/btn"
              >
                <FaTicketAlt className="group-hover/btn:rotate-12 transition-transform" />
                <span>Book Seats</span>
              </Link>
            </>
          ) : (
            <Link
              to={`/movie/${movie.id}`}
              className="w-full text-center py-2 rounded-xl text-xs font-bold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-white/10 transition-colors"
            >
              View Movie Details →
            </Link>
          )}
        </div>
      </div>
    </motion.div>
  );
}

export default MovieCard;
import React, { useEffect, useState } from "react";
import { useSearchParams, useNavigate, Link } from "react-router-dom";
import Navbar from "../components/Navbar";
import RedisMonitorDrawer from "../components/RedisMonitorDrawer";
import EventToastContainer from "../components/EventToastContainer";
import { apiService } from "../services/api";
import { motion } from "framer-motion";
import { FaClock, FaTv, FaCalendarDay, FaArrowLeft, FaStar, FaTicketAlt } from "react-icons/fa";

function Shows() {
  const [searchParams] = useSearchParams();
  const movieId = searchParams.get("movie") || "m1";
  const navigate = useNavigate();

  const [movie, setMovie] = useState(null);
  const [loading, setLoading] = useState(true);
  const [selectedDate, setSelectedDate] = useState("Today, 31 July");

  useEffect(() => {
    const fetchMovie = async () => {
      setLoading(true);
      const res = await apiService.getMoviesAndShows();
      const found = res.data.find((m) => m.id === movieId) || res.data[0];
      setMovie(found);
      setLoading(false);
    };

    fetchMovie();
  }, [movieId]);

  if (loading || !movie) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center">
        <div className="animate-spin text-blue-500 text-3xl">⌛</div>
      </div>
    );
  }

  const dates = ["Today, 31 July", "Tomorrow, 1 Aug", "Sat, 2 Aug", "Sun, 3 Aug"];

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      <Navbar />
      <RedisMonitorDrawer />
      <EventToastContainer />

      {/* Header Banner */}
      <div className="relative py-12 px-6 md:px-12 bg-gradient-to-b from-slate-900 via-slate-950 to-slate-950 border-b border-white/10 overflow-hidden">
        <div className="absolute inset-0 opacity-20">
          <img src={movie.banner} alt={movie.title} className="w-full h-full object-cover filter blur-md" />
        </div>

        <div className="relative z-10 max-w-5xl mx-auto space-y-4">
          <Link to="/" className="inline-flex items-center gap-2 text-xs font-semibold text-slate-400 hover:text-white transition-colors">
            <FaArrowLeft /> Back to Movies Catalog
          </Link>

          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div>
              <div className="flex items-center gap-3">
                <h1 className="text-3xl sm:text-4xl font-black text-white">{movie.title}</h1>
                <span className="px-3 py-1 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30 text-xs font-bold flex items-center gap-1">
                  <FaStar /> {movie.rating}
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-2">{movie.genre} • {movie.duration} • Dir. {movie.director}</p>
            </div>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <main className="flex-1 max-w-5xl w-full mx-auto px-6 py-8 space-y-8">
        {/* Date Selector Pills */}
        <div>
          <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-400 mb-3 flex items-center gap-2">
            <FaCalendarDay className="text-blue-400" /> Select Date
          </h2>
          <div className="flex flex-wrap gap-3">
            {dates.map((date) => (
              <button
                key={date}
                onClick={() => setSelectedDate(date)}
                className={`px-5 py-3 rounded-2xl text-xs font-bold transition-all duration-300 border ${
                  selectedDate === date
                    ? "bg-blue-600 text-white border-blue-400 shadow-lg shadow-blue-600/30 scale-105"
                    : "glass-card text-slate-300 border-white/10 hover:border-slate-500"
                }`}
              >
                {date}
              </button>
            ))}
          </div>
        </div>

        {/* Shows & Screen Format List */}
        <div>
          <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-400 mb-4 flex items-center gap-2">
            <FaTv className="text-purple-400" /> Available Showtimes & Cinema Screens
          </h2>

          <div className="space-y-4">
            {movie.shows.map((show, idx) => (
              <motion.div
                key={show.id}
                initial={{ opacity: 0, y: 15 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: idx * 0.1 }}
                className="glass-panel p-6 rounded-2xl border border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-6 hover:border-blue-500/40 transition-all duration-300"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-3">
                    <span className="px-3 py-1 rounded-full bg-purple-950/80 text-purple-300 border border-purple-500/30 text-xs font-mono font-bold">
                      {show.format}
                    </span>
                    <span className="text-sm font-bold text-white">{show.screen}</span>
                  </div>
                  <p className="text-xs text-slate-400">PVR Directors Cut • 4K Laser Projection • Dolby Atmos 7.1</p>
                </div>

                <div className="flex items-center justify-between sm:justify-end gap-6">
                  <div className="text-right">
                    <span className="text-xs text-slate-400 block font-mono">Starting From</span>
                    <span className="text-lg font-black text-emerald-400">₹{show.price}</span>
                  </div>

                  <button
                    onClick={() => navigate(`/seats?show=${show.id}`)}
                    className="flex items-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white text-xs font-bold shadow-lg shadow-blue-600/30 hover:scale-105 transition-all duration-300"
                  >
                    <FaClock />
                    <span>{show.time} - Book Seats</span>
                  </button>
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      </main>
    </div>
  );
}

export default Shows;
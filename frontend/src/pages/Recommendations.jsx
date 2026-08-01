import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import Navbar from "../components/Navbar";
import RedisMonitorDrawer from "../components/RedisMonitorDrawer";
import EventToastContainer from "../components/EventToastContainer";
import { apiService } from "../services/api";
import { useBooking } from "../context/BookingContext";
import { motion } from "framer-motion";
import { FaRobot, FaStar, FaFire, FaTicketAlt, FaBrain, FaChartLine } from "react-icons/fa";

function Recommendations() {
  const { currentUser } = useBooking();
  const [recommendations, setRecommendations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [aiMetadata, setAiMetadata] = useState(null);

  useEffect(() => {
    const fetchAIRecommendations = async () => {
      setLoading(true);
      const res = await apiService.getAIRecommendations(currentUser);
      setRecommendations(res.recommendations);
      setAiMetadata({
        analyzedBookingsCount: res.analyzedBookingsCount,
        modelVersion: res.aiModelVersion
      });
      setLoading(false);
    };

    fetchAIRecommendations();
  }, [currentUser]);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      <Navbar />
      <RedisMonitorDrawer />
      <EventToastContainer />

      {/* AI Engine Hero Header */}
      <div className="relative py-12 px-6 md:px-12 bg-gradient-to-b from-purple-950/40 via-slate-950 to-slate-950 border-b border-purple-500/20 overflow-hidden">
        <div className="max-w-5xl mx-auto space-y-4 relative z-10">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full glass-panel border border-purple-500/30 text-purple-300 text-xs font-mono font-bold">
            <FaBrain className="text-purple-400 animate-pulse" />
            <span>API #7: AI MOVIE RECOMMENDATION ENGINE</span>
          </div>

          <h1 className="text-3xl sm:text-5xl font-black text-white tracking-tight">
            Personalized AI Picks
          </h1>
          <p className="text-xs sm:text-sm text-slate-300 max-w-2xl leading-relaxed">
            Powered by <span className="text-purple-400 font-bold font-mono">{aiMetadata?.modelVersion || "MovieBook-GenAI-v3.4"}</span>. Analyzed {aiMetadata?.analyzedBookingsCount || 1} past bookings and real-time theater demand trends for session <strong className="text-white font-mono">{currentUser}</strong>.
          </p>
        </div>
      </div>

      {/* Main Content */}
      <main className="flex-1 max-w-5xl w-full mx-auto px-6 py-10 space-y-8">
        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {[1, 2, 3].map(n => (
              <div key={n} className="h-80 glass-card rounded-3xl animate-pulse" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {recommendations.map((item, index) => {
              const movie = item.movie;

              return (
                <motion.div
                  key={movie.id}
                  initial={{ opacity: 0, y: 30 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: index * 0.15 }}
                  whileHover={{ y: -8, scale: 1.02 }}
                  className="glass-card rounded-3xl border border-purple-500/30 overflow-hidden flex flex-col justify-between group relative shadow-xl"
                >
                  {/* AI Match % Badge */}
                  <div className="absolute top-4 right-4 z-10 px-3 py-1 rounded-full bg-purple-950/90 backdrop-blur-md border border-purple-400/50 text-xs font-extrabold text-purple-200 shadow-lg flex items-center gap-1.5 font-mono">
                    <FaRobot className="text-purple-400" />
                    <span>{item.matchPercentage}% Match</span>
                  </div>

                  {/* Poster Image */}
                  <div className="relative aspect-[4/3] overflow-hidden bg-slate-900">
                    <img
                      src={movie.banner || movie.poster}
                      alt={movie.title}
                      className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/40 to-transparent" />
                  </div>

                  {/* Content */}
                  <div className="p-6 space-y-4 flex-1 flex flex-col justify-between">
                    <div className="space-y-2">
                      <span className="text-[10px] font-mono font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-blue-500/20 text-blue-300 border border-blue-500/30">
                        {item.aiTag}
                      </span>

                      <h3 className="text-xl font-bold text-white group-hover:text-purple-300 transition-colors">
                        {movie.title}
                      </h3>

                      <div className="flex items-center gap-2 text-xs text-amber-300 font-bold">
                        <FaStar /> {movie.rating} IMDb • {movie.genre}
                      </div>

                      <p className="text-xs text-slate-300 leading-relaxed bg-slate-900/60 p-3 rounded-2xl border border-white/5">
                        "{item.reason}"
                      </p>
                    </div>

                    <div className="pt-4 border-t border-white/10 flex items-center justify-between">
                      <div className="text-xs font-mono text-slate-400 flex items-center gap-1">
                        <FaChartLine className="text-emerald-400" />
                        <span>{item.trendingCount} booked today</span>
                      </div>

                      <Link
                        to={`/shows?movie=${movie.id}`}
                        className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white text-xs font-bold shadow-lg shadow-purple-600/30 flex items-center gap-1.5 transition-all duration-300"
                      >
                        <FaTicketAlt />
                        <span>Book Now</span>
                      </Link>
                    </div>
                  </div>
                </motion.div>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}

export default Recommendations;
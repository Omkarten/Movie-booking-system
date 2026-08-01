import React, { useEffect, useState } from "react";
import { useParams, Link, useNavigate } from "react-router-dom";
import Navbar from "../components/Navbar";
import RedisMonitorDrawer from "../components/RedisMonitorDrawer";
import EventToastContainer from "../components/EventToastContainer";
import MovieCard from "../components/MovieCard";
import AmbientFrostedBackdrop from "../components/AmbientFrostedBackdrop";
import ActorBioModal from "../components/ActorBioModal";
import { getActorInitials } from "../utils/actorPhotos";
import { apiService } from "../services/api";

import { useBooking } from "../context/BookingContext";
import { motion } from "framer-motion";
import { FaStar, FaClock, FaCalendarAlt, FaTicketAlt, FaPlay, FaArrowLeft, FaUser, FaCheck, FaBell } from "react-icons/fa";


function MovieDetails() {
  const { movieId } = useParams();
  const navigate = useNavigate();
  const { addToast } = useBooking();

  const [movie, setMovie] = useState(null);
  const [related, setRelated] = useState([]);
  const [loading, setLoading] = useState(true);
  const [notified, setNotified] = useState(false);
  const [selectedActor, setSelectedActor] = useState(null);

  useEffect(() => {
    const fetchDetails = async () => {
      setLoading(true);
      const res = await apiService.getMovieDetails(movieId || "m1");
      setMovie(res.movie);
      setRelated(res.related);
      setLoading(false);
    };

    fetchDetails();
  }, [movieId]);

  if (loading || !movie) {
    return (
      <div className="min-h-screen bg-black text-zinc-100 flex items-center justify-center">
        <div className="animate-spin text-white text-3xl">⌛</div>
      </div>
    );
  }

  const isBookable = movie.status === "NOW_SHOWING";
  const isUpcoming = movie.status === "UPCOMING";

  const handleNotifyMe = () => {
    setNotified(true);
    addToast("success", "Pre-Book Alert Saved", `You will be notified as soon as showtimes open for ${movie.title}!`);
  };

  return (
    <div className="min-h-screen bg-black text-zinc-100 flex flex-col relative">
      <AmbientFrostedBackdrop movieTitle={movie.title} posterUrl={movie.poster} />
      <Navbar />
      <RedisMonitorDrawer />
      <EventToastContainer />
      <ActorBioModal actorName={selectedActor} onClose={() => setSelectedActor(null)} />


      {/* Backdrop Hero Header */}
      <div className="relative min-h-[420px] flex items-end px-6 md:px-12 pb-12 overflow-hidden border-b border-white/10">
        {/* Backdrop Image */}
        <div className="absolute inset-0 z-0">
          <img src={movie.banner || movie.poster} alt={movie.title} className="w-full h-full object-cover opacity-35 filter blur-sm scale-105" />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/70 to-transparent" />
          <div className="absolute inset-0 bg-gradient-to-r from-slate-950 via-slate-950/80 to-transparent" />
        </div>

        {/* Header Content */}
        <div className="relative z-10 max-w-6xl w-full mx-auto flex flex-col md:flex-row items-start md:items-end justify-between gap-8">
          <div className="flex flex-col sm:flex-row items-start sm:items-end gap-6">
            <Link to="/" className="inline-flex md:hidden items-center gap-2 text-xs text-slate-400 mb-2">
              <FaArrowLeft /> Back to Catalog
            </Link>

            {/* Poster Thumbnail */}
            <img
              src={movie.poster}
              alt={movie.title}
              className="w-36 sm:w-48 aspect-[3/4] object-cover rounded-2xl border-2 border-white/20 shadow-2xl shrink-0"
            />

            <div className="space-y-3">
              <span className={`text-[10px] font-extrabold uppercase tracking-widest px-3 py-1 rounded-full border ${
                isBookable
                  ? "bg-emerald-500/20 text-emerald-300 border-emerald-500/40"
                  : isUpcoming
                  ? "bg-amber-950/80 text-amber-300 border-amber-500/40"
                  : "bg-purple-950/80 text-purple-300 border-purple-500/40"
              }`}>
                {isBookable ? "NOW SHOWING IN CINEMAS" : movie.releaseDate}
              </span>

              <h1 className="text-3xl sm:text-5xl font-black text-white tracking-tight">{movie.title}</h1>

              <div className="flex flex-wrap items-center gap-4 text-xs font-medium text-slate-300">
                <span className="flex items-center gap-1.5 text-amber-300 font-bold text-sm">
                  <FaStar /> {movie.rating} IMDb
                </span>
                <span>•</span>
                <span>{movie.genre}</span>
                <span>•</span>
                <span>{movie.duration}</span>
                <span>•</span>
                <span className="text-blue-400 font-mono">Dir. {movie.director}</span>
              </div>
            </div>
          </div>

          {/* Action CTAs */}
          <div className="shrink-0 space-y-3 w-full sm:w-auto">
            {isBookable ? (
              <Link
                to={`/shows?movie=${movie.id}`}
                className="w-full sm:w-auto flex items-center justify-center gap-2.5 px-8 py-4 rounded-2xl bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-600 hover:from-blue-500 hover:to-purple-500 text-white font-bold text-sm shadow-xl shadow-blue-600/40 hover:scale-105 transition-all duration-300"
              >
                <FaTicketAlt className="text-lg" />
                <span>Book Showtimes & Seats</span>
              </Link>
            ) : isUpcoming ? (
              <button
                onClick={handleNotifyMe}
                className={`w-full sm:w-auto flex items-center justify-center gap-2 px-8 py-4 rounded-2xl border font-bold text-sm transition-all duration-300 ${
                  notified
                    ? "bg-emerald-950/80 text-emerald-300 border-emerald-500/50"
                    : "bg-amber-600 hover:bg-amber-500 text-white border-amber-400 shadow-lg shadow-amber-600/30"
                }`}
              >
                {notified ? <FaCheck /> : <FaBell />}
                <span>{notified ? "Pre-Book Alert Set!" : "Notify Me When Booking Opens"}</span>
              </button>
            ) : (
              <div className="p-4 rounded-2xl glass-panel border border-white/10 text-xs text-slate-400 text-center font-mono">
                Classic Vault Movie • View Details Below
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Main Details Body */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-6 py-10 space-y-12">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Left Column: Synopsis & Star Cast */}
          <div className="lg:col-span-2 space-y-8">
            {/* Synopsis */}
            <div className="glass-panel p-8 rounded-3xl border border-white/10 space-y-4">
              <h2 className="text-lg font-bold text-white">Movie Synopsis</h2>
              <p className="text-sm text-slate-300 leading-relaxed">{movie.description}</p>
            </div>

            {/* Star Cast */}
            <div className="glass-panel p-8 rounded-3xl border border-white/10 space-y-4">
              <h2 className="text-lg font-bold text-white flex items-center gap-2">
                <FaUser className="text-emerald-400 text-sm" /> Lead Star Cast (Click for Bio)
              </h2>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                {movie.cast.map((actor, idx) => (
                  <button
                    key={idx}
                    onClick={() => setSelectedActor(actor)}
                    className="glass-card p-4 rounded-2xl border border-white/5 text-center space-y-2.5 hover:border-emerald-500/60 hover:scale-105 transition-all duration-200 cursor-pointer focus:outline-none"
                  >
                    <div className="w-14 h-14 rounded-full border-2 border-emerald-500/50 bg-gradient-to-br from-zinc-800 to-black mx-auto shadow-lg flex items-center justify-center text-emerald-400 font-black text-base font-mono tracking-wider">
                      {getActorInitials(actor)}
                    </div>
                    <div>
                      <span className="text-xs font-bold text-white block truncate">{actor}</span>
                      <span className="text-[10px] text-zinc-400 block font-mono">View Bio ➔</span>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>



          {/* Right Column: Available Showtimes (if Now Showing) or Specs */}
          <div className="space-y-6">
            {isBookable && movie.shows.length > 0 && (
              <div className="glass-panel p-6 rounded-3xl border border-blue-500/30 space-y-4">
                <h3 className="text-sm font-extrabold uppercase tracking-wider text-slate-300 flex items-center gap-2">
                  <FaClock className="text-blue-400" /> Today's Showtimes
                </h3>

                <div className="space-y-3">
                  {movie.shows.map((show) => (
                    <div
                      key={show.id}
                      className="p-4 rounded-2xl glass-card border border-white/10 flex items-center justify-between gap-3 hover:border-blue-400 transition-all duration-300"
                    >
                      <div>
                        <span className="text-xs font-bold text-white block">{show.time}</span>
                        <span className="text-[10px] text-slate-400">{show.screen} ({show.format})</span>
                      </div>
                      <button
                        onClick={() => navigate(`/seats?show=${show.id}`)}
                        className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold shadow-md shadow-blue-600/30"
                      >
                        Select Seats
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Specifications Card */}
            <div className="glass-panel p-6 rounded-3xl border border-white/10 space-y-3 text-xs">
              <h3 className="font-bold text-white text-sm border-b border-white/10 pb-2">Cinema Tech Specs</h3>
              <div className="flex justify-between text-slate-300">
                <span>Audio Output</span>
                <span className="font-mono text-white">Dolby Atmos 7.1 / DTS-X</span>
              </div>
              <div className="flex justify-between text-slate-300">
                <span>Projection</span>
                <span className="font-mono text-white">4K Dual Laser 70mm</span>
              </div>
              <div className="flex justify-between text-slate-300">
                <span>Seat Concurrency</span>
                <span className="font-mono text-emerald-400">Redis Lock SETNX Active</span>
              </div>
            </div>
          </div>
        </div>

        {/* Related Movies */}
        {related.length > 0 && (
          <div className="space-y-6 pt-6">
            <h2 className="text-2xl font-black text-white">More Movies in {movie.genre.split("/")[0]}</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
              {related.map((m, idx) => (
                <MovieCard key={m.id} movie={m} index={idx} />
              ))}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

export default MovieDetails;

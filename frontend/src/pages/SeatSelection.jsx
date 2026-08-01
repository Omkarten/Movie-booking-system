import React, { useEffect, useState } from "react";
import { useSearchParams, useNavigate } from "react-router-dom";
import Navbar from "../components/Navbar";
import Seat from "../components/Seat";
import RedisMonitorDrawer from "../components/RedisMonitorDrawer";
import EventToastContainer from "../components/EventToastContainer";
import AmbientFrostedBackdrop from "../components/AmbientFrostedBackdrop";
import { apiService } from "../services/api";
import { useBooking } from "../context/BookingContext";
import { motion } from "framer-motion";
import { FaLock, FaClock, FaShieldAlt, FaTicketAlt, FaBolt } from "react-icons/fa";

function SeatSelection() {
  const [searchParams] = useSearchParams();
  const showId = searchParams.get("show") || "s101";
  const navigate = useNavigate();

  const {
    currentUser,
    selectedSeats,
    setSelectedSeats,
    lockedSeats,
    lockTimeRemaining,
    lockSelectedSeats,
    simulateConflict,
    addToast
  } = useBooking();

  const [seats, setSeats] = useState([]);
  const [loading, setLoading] = useState(true);
  const [seatSummary, setSeatSummary] = useState(null);
  const [telemetrySource, setTelemetrySource] = useState("DATABASE");
  const [isLocking, setIsLocking] = useState(false);
  const [movieTitle, setMovieTitle] = useState("Oppenheimer");

  // Fetch Available Seats (API #2)
  const fetchSeatData = async () => {
    setLoading(true);
    const res = await apiService.getAvailableSeats(showId);
    setSeats(res.seats);
    setSeatSummary(res.summary);
    setTelemetrySource(res.source);
    setLoading(false);
  };

  useEffect(() => {
    fetchSeatData();
    setSelectedSeats([]);
  }, [showId, currentUser]);

  const handleToggleSeat = (seat) => {
    if (seat.status === "booked" || (seat.status === "locked" && seat.lockedBy !== currentUser)) {
      addToast("warning", "Seat Already Booked", `Seat ${seat.id} is already reserved by another moviegoer.`);
      return;
    }

    if (selectedSeats.includes(seat.id)) {
      setSelectedSeats(selectedSeats.filter((id) => id !== seat.id));
    } else {
      setSelectedSeats([...selectedSeats, seat.id]);
    }
  };

  // Lock Seats in Redis (API #3)
  const handleLockSeats = async () => {
    if (selectedSeats.length === 0) return;

    setIsLocking(true);
    const res = await lockSelectedSeats(showId, selectedSeats);
    setIsLocking(false);

    if (res.success) {
      fetchSeatData();
    }
  };

  // Simulate Conflict
  const handleSimulateConflict = async () => {
    if (selectedSeats.length === 0) {
      addToast("info", "Select Seats First", "Select at least 1 seat to test concurrency conflict.");
      return;
    }

    const testSeat = selectedSeats[0];
    const res = await simulateConflict(showId, testSeat);
    if (!res.success) {
      addToast("error", "Simulated Concurrency Conflict (409)", res.message);
    } else {
      addToast("warning", "Conflict Simulation", `User 2 locked seat ${testSeat} in Redis!`);
      fetchSeatData();
    }
  };

  const selectedSeatObjects = seats.filter((s) => selectedSeats.includes(s.id));
  const totalAmount = selectedSeatObjects.reduce((sum, s) => sum + s.price, 0);

  const rows = ["A", "B", "C", "D", "E", "F"];

  return (
    <div className="min-h-screen bg-black text-zinc-100 flex flex-col relative selection:bg-white selection:text-black">
      <AmbientFrostedBackdrop movieTitle={movieTitle} />
      <Navbar />
      <RedisMonitorDrawer />
      <EventToastContainer />


      {/* Header Bar */}
      <div className="bg-zinc-900/80 border-b border-zinc-800 px-6 py-4 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-black text-white flex items-center gap-2">
            SilverScreen Seat Selection (Show ID: <span className="text-zinc-400 font-mono">{showId}</span>)
          </h1>
          <p className="text-xs text-zinc-400">IMAX 3D Laser Projection • Screen 1</p>
        </div>

        {/* API #2 Redis Telemetry Badge */}
        <div className="flex items-center gap-3 text-xs font-mono">
          <span className="text-zinc-200 font-bold flex items-center gap-1">
            <FaBolt /> API #2:
          </span>
          <span className="px-2.5 py-1 rounded-full bg-zinc-800 text-zinc-200 border border-zinc-700">
            Source: {telemetrySource}
          </span>
          {seatSummary && (
            <span className="text-zinc-400">
              Available: <span className="text-white font-bold">{seatSummary.available}</span> | Booked: <span className="text-red-400 font-bold">{seatSummary.booked}</span> | Locked: <span className="text-amber-400 font-bold">{seatSummary.locked}</span>
            </span>
          )}
        </div>
      </div>

      {/* Main Seat Selection Layout */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-6 py-8 grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Left Column: Curved Screen Projection & Flat Seat Grid */}
        <div className="lg:col-span-2 space-y-8 flex flex-col items-center">
          
          {/* Cinema Screen Arc */}
          <div className="w-full max-w-2xl space-y-3 text-center relative">
            <div className="w-full h-3 bg-gradient-to-r from-zinc-600 via-white to-zinc-600 rounded-full shadow-[0_0_25px_rgba(255,255,255,0.5)] border-t border-white" />
            <span className="text-[10px] uppercase font-mono tracking-[0.3em] text-zinc-300 font-black block">
              SILVERSCREEN CINEMA SCREEN
            </span>
          </div>

          {/* Seat Status Legend Bar */}
          <div className="w-full max-w-2xl glass-panel p-4 rounded-2xl border border-zinc-800 flex flex-wrap items-center justify-around gap-4 text-xs font-bold text-zinc-200">
            <div className="flex items-center gap-2.5">
              <div className="w-4 h-4 rounded bg-white text-black border border-white flex items-center justify-center font-bold text-[10px]" />
              <span>White = Available Seat</span>
            </div>

            <div className="flex items-center gap-2.5">
              <div className="w-4 h-4 rounded bg-emerald-500 border border-emerald-400 shadow-[0_0_8px_rgba(16,185,129,0.7)]" />
              <span>Green = Selected (By You)</span>
            </div>

            <div className="flex items-center gap-2.5">
              <div className="w-4 h-4 rounded bg-red-600 border border-red-500 shadow-[0_0_8px_rgba(239,68,68,0.7)]" />
              <span>Red = Already Booked (By Others)</span>
            </div>

            <div className="flex items-center gap-2.5">
              <div className="w-4 h-4 rounded bg-amber-500 border border-amber-400 shadow-[0_0_8px_rgba(245,158,11,0.7)]" />
              <span>Amber = Locked (10m TTL)</span>
            </div>
          </div>

          {/* Seat Matrix Container */}
          {loading ? (
            <div className="py-20 text-center text-zinc-500 font-mono text-xs">
              Loading seat matrix from database & Redis cache...
            </div>
          ) : (
            <div className="w-full max-w-2xl bg-zinc-950/90 border border-zinc-800 p-6 sm:p-8 rounded-3xl backdrop-blur-2xl shadow-[0_16px_50px_rgba(0,0,0,0.9)] overflow-x-auto flex flex-col items-center relative z-10">
              <div className="space-y-3.5">
                {rows.map((row) => {
                  const rowSeats = seats.filter((s) => s.row === row);

                  return (
                    <div key={row} className="flex items-center justify-center gap-3">
                      {/* Row Label */}
                      <span className="w-6 text-xs font-mono font-black text-zinc-400 text-right">
                        {row}
                      </span>

                      {/* 2D Flat Seat Grid */}
                      <div className="flex gap-2 sm:gap-2.5">
                        {rowSeats.map((seat) => (
                          <Seat
                            key={seat.id}
                            seat={seat}
                            isSelected={selectedSeats.includes(seat.id)}
                            onToggle={handleToggleSeat}
                            currentUser={currentUser}
                          />
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

        </div>

        {/* Right Column: Redis Lock Panel & Order Checkout Summary */}
        <div className="space-y-6">
          {/* Active Redis Seat Lock Timer Widget (API #3) */}
          {lockTimeRemaining > 0 && (
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              className="p-5 rounded-2xl glass-panel border border-amber-500/40 bg-amber-950/20 shadow-xl space-y-3"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-amber-300 flex items-center gap-2">
                  <FaClock className="animate-spin text-amber-400" /> Redis Lock TTL Active
                </span>
                <span className="font-mono font-black text-lg text-amber-200">
                  {Math.floor(lockTimeRemaining / 60)}:{(lockTimeRemaining % 60).toString().padStart(2, "0")}
                </span>
              </div>
              <p className="text-xs text-amber-300/80">
                Seats <span className="font-bold font-mono">{lockedSeats.join(", ")}</span> are temporarily locked in Redis. Proceed to checkout before TTL expires.
              </p>
            </motion.div>
          )}

          {/* Checkout & Lock Controls Card */}
          <div className="glass-panel p-6 rounded-3xl border border-zinc-800 space-y-6">
            <h2 className="text-lg font-bold text-white flex items-center gap-2">
              <FaTicketAlt className="text-zinc-300" /> Booking Summary
            </h2>

            <div className="space-y-3 text-xs border-y border-zinc-800 py-4">
              <div className="flex justify-between text-zinc-300">
                <span>Selected Seats ({selectedSeats.length})</span>
                <span className="font-mono font-bold text-white">
                  {selectedSeats.length > 0 ? selectedSeats.join(", ") : "None"}
                </span>
              </div>
              <div className="flex justify-between text-zinc-300">
                <span>Ticket Price</span>
                <span className="font-mono text-white">₹{totalAmount}</span>
              </div>
              <div className="flex justify-between text-zinc-300">
                <span>Convenience Fee</span>
                <span className="font-mono text-white">₹{selectedSeats.length > 0 ? 30 : 0}</span>
              </div>
              <div className="flex justify-between text-sm font-bold text-emerald-400 pt-2 border-t border-zinc-800">
                <span>Total Amount</span>
                <span className="font-mono text-lg">₹{selectedSeats.length > 0 ? totalAmount + 30 : 0}</span>
              </div>
            </div>

            {/* Redis SETNX Lock Action (API #3) */}
            <div className="space-y-3">
              <button
                disabled={selectedSeats.length === 0 || isLocking}
                onClick={handleLockSeats}
                className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-amber-600 via-orange-600 to-amber-700 hover:from-amber-500 hover:to-orange-500 disabled:opacity-50 text-white font-bold text-xs shadow-lg shadow-amber-600/30 flex items-center justify-center gap-2 transition-all duration-300"
              >
                <FaLock className="text-sm" />
                <span>{isLocking ? "Acquiring Redis Lock..." : "Lock Seats in Redis (10m TTL) - API #3"}</span>
              </button>

              {/* Concurrency Conflict Simulator Test Button */}
              <button
                onClick={handleSimulateConflict}
                className="w-full py-2.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-zinc-300 border border-zinc-700 text-[11px] font-mono font-semibold flex items-center justify-center gap-2 transition-all duration-300"
                title="Test how backend handles simultaneous lock requests from another user"
              >
                <FaShieldAlt className="text-zinc-400" />
                <span>Simulate Concurrency Conflict (User 2 Attempt)</span>
              </button>

              {/* Continue to Checkout Button */}
              <button
                disabled={selectedSeats.length === 0}
                onClick={() => navigate(`/booking?show=${showId}&seats=${selectedSeats.join(",")}`)}
                className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-zinc-100 via-zinc-200 to-zinc-400 hover:from-white hover:to-zinc-300 disabled:opacity-50 text-black font-black text-sm shadow-xl shadow-white/10 transition-all duration-300"
              >
                Proceed to Checkout →
              </button>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}

export default SeatSelection;
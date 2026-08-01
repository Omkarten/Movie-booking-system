import React from "react";
import { motion, AnimatePresence } from "framer-motion";
import { FaTimes, FaQrcode, FaCheckCircle, FaBan, FaCalendarAlt, FaClock, FaTicketAlt, FaTv } from "react-icons/fa";
import { useBooking } from "../context/BookingContext";
import { apiService } from "../services/api";

function TicketPassModal({ booking, onClose }) {
  const { refreshUserData, addToast } = useBooking();

  if (!booking) return null;

  const isCancelled = booking.status === "CANCELLED";

  const handleCancelBooking = async () => {
    if (window.confirm(`Are you sure you want to cancel booking #${booking.id}? Seats will be released instantly.`)) {
      const res = await apiService.cancelBooking(booking.id);
      if (res.success) {
        refreshUserData();
        addToast("warning", "Booking Cancelled (API #5)", res.message);
        onClose();
      } else {
        addToast("error", "Cancellation Failed", res.message);
      }
    }
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
        {/* Dark Backdrop */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="absolute inset-0 bg-black/80 backdrop-blur-xl"
        />

        {/* 3D Ticket Pass Card */}
        <motion.div
          initial={{ opacity: 0, scale: 0.85, rotateX: 25 }}
          animate={{ opacity: 1, scale: 1, rotateX: 0 }}
          exit={{ opacity: 0, scale: 0.85 }}
          transition={{ type: "spring", stiffness: 300, damping: 25 }}
          className="relative z-10 w-full max-w-md glass-panel rounded-3xl border border-white/20 shadow-2xl overflow-hidden"
        >
          {/* Header */}
          <div className={`p-6 border-b ${isCancelled ? "bg-red-950/50 border-red-500/30" : "bg-gradient-to-r from-blue-900/60 to-purple-900/60 border-white/10"} flex items-center justify-between`}>
            <div>
              <span className={`text-[10px] font-extrabold uppercase tracking-widest px-2.5 py-1 rounded-full border ${isCancelled ? "bg-red-900/60 text-red-300 border-red-500/50" : "bg-emerald-500/20 text-emerald-300 border-emerald-500/40"}`}>
                {isCancelled ? "CANCELLED" : "CONFIRMED TICKET PASS"}
              </span>
              <h2 className="text-xl font-black text-white mt-2 flex items-center gap-2">
                {booking.movieTitle}
              </h2>
            </div>
            <button
              onClick={onClose}
              className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
            >
              <FaTimes />
            </button>
          </div>

          {/* Ticket Details */}
          <div className="p-6 space-y-4">
            <div className="grid grid-cols-2 gap-4 text-xs">
              <div className="glass-card p-3 rounded-xl border border-white/5">
                <span className="text-slate-400 flex items-center gap-1.5 font-medium">
                  <FaClock className="text-blue-400" /> Showtime
                </span>
                <span className="text-white font-bold text-sm mt-1 block">{booking.showTime}</span>
              </div>
              <div className="glass-card p-3 rounded-xl border border-white/5">
                <span className="text-slate-400 flex items-center gap-1.5 font-medium">
                  <FaTv className="text-purple-400" /> Screen Format
                </span>
                <span className="text-white font-bold text-sm mt-1 block truncate">{booking.screen}</span>
              </div>
            </div>

            <div className="glass-card p-4 rounded-xl border border-white/10 flex items-center justify-between">
              <div>
                <span className="text-xs text-slate-400 font-medium">Seats Assigned</span>
                <div className="flex gap-1.5 mt-1">
                  {booking.seats.map(seat => (
                    <span key={seat} className="px-2.5 py-1 rounded-lg bg-blue-600/30 border border-blue-400/40 text-blue-200 font-mono font-bold text-sm">
                      {seat}
                    </span>
                  ))}
                </div>
              </div>
              <div className="text-right">
                <span className="text-xs text-slate-400 font-medium">Total Paid</span>
                <div className="text-lg font-black text-emerald-400">₹{booking.totalAmount}</div>
              </div>
            </div>

            {/* Simulated Animated QR Scanner Code */}
            {!isCancelled && (
              <div className="glass-card p-4 rounded-2xl border border-white/10 text-center relative overflow-hidden">
                <div className="absolute inset-0 bg-blue-500/5 animate-scanline pointer-events-none" />
                <FaQrcode className="text-6xl text-white mx-auto my-2 opacity-90" />
                <div className="font-mono text-xs text-slate-400 mt-1">Booking ID: {booking.id}</div>
                <div className="text-[10px] text-emerald-400 font-mono mt-0.5">Verified on Redis & DB Engine</div>
              </div>
            )}

            {/* Actions */}
            <div className="flex gap-3 pt-2">
              {!isCancelled ? (
                <button
                  onClick={handleCancelBooking}
                  className="flex-1 py-3 rounded-xl bg-red-950/60 hover:bg-red-900/80 text-red-300 border border-red-500/40 font-bold text-xs flex items-center justify-center gap-2 transition-all duration-300"
                >
                  <FaBan />
                  <span>Cancel Booking (API #5)</span>
                </button>
              ) : (
                <div className="w-full text-center p-3 rounded-xl bg-red-950/40 text-red-400 text-xs font-semibold border border-red-500/20">
                  This booking has been cancelled and seats released.
                </div>
              )}
            </div>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}

export default TicketPassModal;

import React, { useState } from "react";
import { useSearchParams, useNavigate } from "react-router-dom";
import Navbar from "../components/Navbar";
import RedisMonitorDrawer from "../components/RedisMonitorDrawer";
import EventToastContainer from "../components/EventToastContainer";
import TicketPassModal from "../components/TicketPassModal";
import { apiService } from "../services/api";
import { useBooking } from "../context/BookingContext";
import { motion } from "framer-motion";
import { FaCreditCard, FaShieldAlt } from "react-icons/fa";

function Booking() {
  const [searchParams] = useSearchParams();
  const showId = searchParams.get("show") || "s101";
  const seatsParam = searchParams.get("seats") || "A4,A5";
  const seatIds = seatsParam ? seatsParam.split(",") : [];

  const navigate = useNavigate();
  const { currentUser, refreshUserData, addToast } = useBooking();

  const [bookingState, setBookingState] = useState("IDLE"); // IDLE, PROCESSING, SUCCESS, FAILED
  const [confirmedBooking, setConfirmedBooking] = useState(null);
  const [showTicketModal, setShowTicketModal] = useState(false);


  const ticketPricePerSeat = 280;
  const subtotal = seatIds.length * ticketPricePerSeat;
  const convenienceFee = 30;
  const tax = Math.round(subtotal * 0.18);
  const grandTotal = subtotal + convenienceFee + tax;

  // Confirm & Book Tickets (API #4)
  const handleConfirmBooking = async () => {
    setBookingState("PROCESSING");
    const res = await apiService.bookTickets(currentUser, showId, seatIds);

    if (res.success) {
      setConfirmedBooking(res.booking);
      setBookingState("SUCCESS");
      setShowTicketModal(true);
      refreshUserData();
    } else {
      setBookingState("FAILED");
      addToast("error", "Booking Failed (Lock Validation)", res.message);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      <Navbar />
      <RedisMonitorDrawer />
      <EventToastContainer />

      {/* Ticket Modal on Success */}
      {showTicketModal && (
        <TicketPassModal booking={confirmedBooking} onClose={() => navigate("/my-bookings")} />
      )}

      <main className="flex-1 max-w-2xl w-full mx-auto px-6 py-12 space-y-8">
        <div className="text-center space-y-2">
          <span className="px-3.5 py-1 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 text-xs font-mono font-bold">
            API #4: BOOK TICKETS & RELEASE LOCKS
          </span>
          <h1 className="text-3xl font-black text-white">Confirm Booking</h1>
          <p className="text-xs text-slate-400">Validate active Redis seat locks and finalize ticket purchase</p>
        </div>

        {/* Order Summary Glass Card */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="glass-panel p-8 rounded-3xl border border-white/10 space-y-6 shadow-2xl"
        >
          {/* Lock Validation Badge */}
          <div className="flex items-center justify-between p-3.5 rounded-2xl bg-emerald-950/40 border border-emerald-500/30 text-xs text-emerald-300">
            <span className="flex items-center gap-2 font-bold">
              <FaShieldAlt className="text-emerald-400" /> Redis Seat Locks Verified
            </span>
            <span className="font-mono text-[11px] bg-emerald-500/20 px-2 py-0.5 rounded-full">
              User: {currentUser}
            </span>
          </div>

          {/* Show Info */}
          <div className="space-y-3 pb-6 border-b border-white/10">
            <div className="flex justify-between items-center text-sm">
              <span className="text-slate-400">Movie</span>
              <span className="font-bold text-white">Oppenheimer</span>
            </div>
            <div className="flex justify-between items-center text-sm">
              <span className="text-slate-400">Showtime & Screen</span>
              <span className="font-mono text-white">10:30 AM • Screen 1 (IMAX 3D)</span>
            </div>
            <div className="flex justify-between items-center text-sm">
              <span className="text-slate-400">Seats Reserved</span>
              <div className="flex gap-1.5">
                {seatIds.map(s => (
                  <span key={s} className="px-2.5 py-0.5 rounded-md bg-blue-600/30 border border-blue-400/40 text-blue-200 font-mono font-bold text-xs">
                    {s}
                  </span>
                ))}
              </div>
            </div>
          </div>

          {/* Price Breakdown */}
          <div className="space-y-3 text-xs text-slate-300">
            <div className="flex justify-between">
              <span>Tickets ({seatIds.length} x ₹{ticketPricePerSeat})</span>
              <span className="font-mono text-white">₹{subtotal}</span>
            </div>
            <div className="flex justify-between">
              <span>Convenience Fee</span>
              <span className="font-mono text-white">₹{convenienceFee}</span>
            </div>
            <div className="flex justify-between">
              <span>GST & Taxes (18%)</span>
              <span className="font-mono text-white">₹{tax}</span>
            </div>
            <div className="flex justify-between text-base font-black text-emerald-400 pt-3 border-t border-white/10">
              <span>Grand Total</span>
              <span className="font-mono text-xl">₹{grandTotal}</span>
            </div>
          </div>

          {/* Action CTA */}
          <button
            disabled={bookingState === "PROCESSING"}
            onClick={handleConfirmBooking}
            className="w-full py-4 rounded-2xl bg-gradient-to-r from-emerald-600 via-teal-600 to-emerald-700 hover:from-emerald-500 hover:to-teal-500 text-white font-bold text-sm shadow-xl shadow-emerald-600/30 flex items-center justify-center gap-2 transition-all duration-300"
          >
            {bookingState === "PROCESSING" ? (
              <span>Validating Redis Locks & Confirming...</span>
            ) : (
              <>
                <FaCreditCard />
                <span>Pay ₹{grandTotal} & Confirm Booking (API #4)</span>
              </>
            )}
          </button>
        </motion.div>
      </main>
    </div>
  );
}

export default Booking;
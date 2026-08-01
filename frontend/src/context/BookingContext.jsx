import React, { createContext, useContext, useState, useEffect } from "react";
import { apiService } from "../services/api";

const BookingContext = createContext();

export const BookingProvider = ({ children }) => {
  const [currentUser, setCurrentUser] = useState("user_101");
  const [isRedisDrawerOpen, setIsRedisDrawerOpen] = useState(false);
  const [toasts, setToasts] = useState([]);
  const [userBookings, setUserBookings] = useState([]);
  const [redisStats, setRedisStats] = useState({ stats: { hits: 0, misses: 0 }, activeKeys: [] });
  const [selectedMovie, setSelectedMovie] = useState(null);
  const [selectedShow, setSelectedShow] = useState(null);
  const [selectedSeats, setSelectedSeats] = useState([]);
  const [lockedSeats, setLockedSeats] = useState([]);
  const [lockTimeRemaining, setLockTimeRemaining] = useState(0); // in seconds

  // Toast Helper
  const addToast = (type, title, message) => {
    const id = Date.now() + Math.random();
    setToasts(prev => [...prev, { id, type, title, message, timestamp: new Date().toLocaleTimeString() }]);
    setTimeout(() => {
      setToasts(prev => prev.filter(t => t.id !== id));
    }, 5000);
  };

  const removeToast = (id) => {
    setToasts(prev => prev.filter(t => t.id !== id));
  };

  // Refresh User Bookings & Redis Stats
  const refreshUserData = async () => {
    const bookings = await apiService.getUserBookings(currentUser);
    setUserBookings(bookings);
    setRedisStats(apiService.getRedisStats());
  };

  useEffect(() => {
    refreshUserData();
  }, [currentUser]);

  // Subscribe to API Real-Time Events (API #6)
  useEffect(() => {
    const unsubscribe = apiService.subscribeToEvents((event) => {
      if (event.type === "BOOKING_CONFIRMED_EVENT") {
        addToast("success", "Real-Time Booking Event (API #6)", event.message);
      } else if (event.type === "BOOKING_CANCELLED_EVENT") {
        addToast("warning", "Booking Cancelled (API #5)", event.message);
      } else if (event.type === "REDIS_LOCK_ACQUIRED") {
        addToast("info", "Redis SETNX Lock (API #3)", event.message);
      } else if (event.type === "REDIS_LOCK_EXPIRED") {
        addToast("error", "Redis Lock Expired", event.message);
      }
      setRedisStats(apiService.getRedisStats());
    });

    return () => unsubscribe();
  }, []);

  // Lock TTL Countdown timer interval
  useEffect(() => {
    let interval = null;
    if (lockTimeRemaining > 0) {
      interval = setInterval(() => {
        setLockTimeRemaining(prev => {
          if (prev <= 1) {
            setLockedSeats([]);
            addToast("warning", "Redis Lock Expired", "Your seat locks have expired in Redis!");
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [lockTimeRemaining]);

  // Lock Seats Helper (API #3)
  const lockSelectedSeats = async (showId, seatsToLock) => {
    const response = await apiService.lockSeats(showId, seatsToLock, currentUser, 600);
    if (response.success) {
      setLockedSeats(seatsToLock);
      setLockTimeRemaining(response.ttlSeconds);
      setRedisStats(apiService.getRedisStats());
      return { success: true };
    } else {
      addToast("error", "Concurrency Lock Conflict (409)", response.message);
      return { success: false, error: response.message, conflictDetails: response.conflictDetails };
    }
  };

  // Simulate Conflict Helper (Another user tries to steal the locked seat)
  const simulateConflict = async (showId, seatId) => {
    const otherUser = currentUser === "user_101" ? "user_102" : "user_101";
    const res = await apiService.lockSeats(showId, [seatId], otherUser, 600);
    setRedisStats(apiService.getRedisStats());
    return res;
  };

  return (
    <BookingContext.Provider
      value={{
        currentUser,
        setCurrentUser,
        isRedisDrawerOpen,
        setIsRedisDrawerOpen,
        toasts,
        addToast,
        removeToast,
        userBookings,
        refreshUserData,
        redisStats,
        selectedMovie,
        setSelectedMovie,
        selectedShow,
        setSelectedShow,
        selectedSeats,
        setSelectedSeats,
        lockedSeats,
        setLockedSeats,
        lockTimeRemaining,
        setLockTimeRemaining,
        lockSelectedSeats,
        simulateConflict
      }}
    >
      {children}
    </BookingContext.Provider>
  );
};

export const useBooking = () => useContext(BookingContext);

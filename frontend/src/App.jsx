import React, { useState } from "react";
import { Routes, Route } from "react-router-dom";
import { BookingProvider } from "./context/BookingContext";
import SplashScreen from "./components/SplashScreen";
import Home from "./pages/Home";
import Shows from "./pages/Shows";
import SeatSelection from "./pages/SeatSelection";
import Booking from "./pages/Booking";
import MyBookings from "./pages/MyBookings";
import Recommendations from "./pages/Recommendations";
import MovieDetails from "./pages/MovieDetails";

function App() {
  const [showSplash, setShowSplash] = useState(true);

  return (
    <BookingProvider>
      {showSplash && <SplashScreen onComplete={() => setShowSplash(false)} />}
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/shows" element={<Shows />} />
        <Route path="/movie/:movieId" element={<MovieDetails />} />
        <Route path="/seats" element={<SeatSelection />} />
        <Route path="/booking" element={<Booking />} />
        <Route path="/my-bookings" element={<MyBookings />} />
        <Route path="/recommendations" element={<Recommendations />} />
      </Routes>
    </BookingProvider>
  );
}

export default App;
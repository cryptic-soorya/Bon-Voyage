import React from 'react';
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import CursorTrail from './components/CursorTrail';

// Assuming these are your components, make sure the paths are correct!
import Landing from './pages/Landing';
import MissionControl from './pages/MissionControl';
import HolographicWorld from './pages/HolographicWorld';
import RiskDashboard from './components/RiskDashboard';
import DashboardPage from './pages/Dashboard';
import WeatherRouteAdvisor from './components/WeatherRouteAdvisor'; 


export default function App() {
  return (
    <Router>
      <div className="relative w-screen h-screen bg-black overflow-hidden">

        {/* Subtle Noise Texture overlay */}
        <div
          className="absolute inset-0 opacity-[0.2] pointer-events-none z-0"
          style={{ backgroundImage: 'url("https://www.transparenttextures.com/patterns/stardust.png")' }}
        ></div>

        {/* Your cool cursor trail */}
        <div className="z-50 relative pointer-events-none">
          <CursorTrail />
        </div>

        {/* Your actual Pages and Routes */}
        <div className="relative z-10 w-full h-full">
          <Routes>
            {/* Your Main UI is back here! */}
            <Route path="/" element={<Landing />} />

            {/* Other pages */}
            <Route path="/control" element={<MissionControl />} />
            <Route path="/dashboard" element={<DashboardPage />} />
            <Route path="/dashboard" element={<DashboardPage />} />

            {/* Your working WebSocket Dashboard */}
            <Route path="/dashboard" element={<RiskDashboard />} />
            <Route path="/weather" element={<WeatherRouteAdvisor />} />
          </Routes>
        </div>

      </div>
    </Router>
  );
}
import { BrowserRouter as Router, Routes, Route, useLocation } from 'react-router-dom';
import { AnimatePresence } from 'framer-motion';
import CursorTrail from './components/CursorTrail';
import Landing from './pages/Landing';
import MissionControl from './pages/MissionControl';
import HolographicWorld from './pages/HolographicWorld';

function AnimatedRoutes() {
  const location = useLocation();
  return (
    <AnimatePresence mode="wait">
      <Routes location={location} key={location.pathname}>
        <Route path="/" element={<Landing />} />
        <Route path="/control" element={<MissionControl />} />
        <Route path="/world" element={<HolographicWorld />} />
      </Routes>
    </AnimatePresence>
  );
}

export default function App() {
  return (
    <Router>
      <div className="relative w-screen h-screen bg-nautica-900">
        {/* Subtle Noise Texture overlay */}
        <div className="absolute inset-0 opacity-[0.03] pointer-events-none" style={{ backgroundImage: 'url("https://www.transparenttextures.com/patterns/stardust.png")' }}></div>
        <CursorTrail />
        <AnimatedRoutes />
      </div>
    </Router>
  );
}
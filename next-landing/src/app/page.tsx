import ShipScroll from "@/components/ShipScroll";
import ThreeDashboard from "@/components/ThreeDashboard";

export default function Home() {
  return (
    <main className="bg-[#050505] min-h-screen text-white font-sans selection:bg-cyan-900 selection:text-white">

      {/* Cinematic 400vh Scroll Sequence */}
      <ShipScroll />

      {/* 
        The Mapbox/Leaflet interactive RiskDashboard rendered naturally below the scrollytelling section.
      */}
      <div className="min-h-screen relative overflow-hidden">
        <ThreeDashboard />
      </div>

    </main>
  );
}

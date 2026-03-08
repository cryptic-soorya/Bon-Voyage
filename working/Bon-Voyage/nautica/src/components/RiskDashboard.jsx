import React, { useEffect, useState } from 'react';

const RiskDashboard = () => {
    const [data, setData] = useState(null);
    const [status, setStatus] = useState("CONNECTING...");
    const [error, setError] = useState(null);

    useEffect(() => {
        let isMounted = true; // Tracks if component is active
        const ws = new WebSocket("ws://127.0.0.1:8000/ws");

        ws.onopen = () => {
            if (!isMounted) return;
            console.log("✅ WS OPENED");
            setStatus("CONNECTED");
            setError(null);
        };

        ws.onmessage = (event) => {
            if (!isMounted) return;
            console.log("📩 MSG RECEIVED:", event.data);
            try {
                const parsed = JSON.parse(event.data);
                setData(parsed);
            } catch (e) {
                console.error("❌ JSON PARSE ERROR:", e);
                setError("Invalid JSON received");
            }
        };

        ws.onerror = (e) => {
            if (!isMounted) return;
            console.error("❌ WS ERROR:", e);
            setError("Connection Error (Check Console)");
            setStatus("ERROR");
        };

        ws.onclose = () => {
            if (!isMounted) return;
            console.log("⚠️ WS CLOSED");
            setStatus("DISCONNECTED");
        };

        // 3. Cleanup on Unmount (THE FIX IS HERE)
        return () => {
            isMounted = false;

            if (ws.readyState === WebSocket.OPEN) {
                ws.close();
            } else if (ws.readyState === WebSocket.CONNECTING) {
                // If React unmounts while STILL connecting, wait for it to open, THEN close it.
                // This stops the browser from throwing the "closed before established" error.
                ws.onopen = () => ws.close();
            }
        };
    }, []);

    return (
        <div className="min-h-screen bg-black text-green-400 font-mono p-10">
            <h1 className="text-4xl font-bold mb-5 border-b border-green-700 pb-2">NAUTICA DEBUGGER v2</h1>

            {/* STATUS BAR */}
            <div className="mb-10 text-white flex gap-4">
                <span>Status: <b className={status === "CONNECTED" ? "text-green-500" : "text-red-500"}>{status}</b></span>
                {error && <span className="text-red-500 bg-red-900/20 px-2">Error: {error}</span>}
            </div>

            {/* DATA DISPLAY */}
            {data ? (
                <div className="grid grid-cols-2 gap-10">
                    <div className="p-5 border border-green-500 rounded">
                        <h2 className="text-xl text-gray-400">ENGINE MODE</h2>
                        <p className="text-3xl text-white">{data.engine_mode || "N/A"}</p>
                    </div>

                    <div className="p-5 border border-green-500 rounded">
                        <h2 className="text-xl text-gray-400">SPEED</h2>
                        <p className="text-3xl text-white">{data.speed} kn</p>
                    </div>

                    <div className={`p-5 border rounded ${data.risk_score > 50 ? 'bg-red-900 border-red-500 text-red-200' : 'border-green-500'}`}>
                        <h2 className="text-xl opacity-70">RISK SCORE</h2>
                        <p className="text-6xl font-bold">{data.risk_score}</p>
                    </div>

                    <div className={`p-5 border rounded ${data.is_anomaly ? 'bg-red-600 text-white animate-pulse' : 'border-green-500'}`}>
                        <h2 className="text-xl opacity-70">ALERT LOG</h2>
                        <p className="text-3xl font-bold">{data.message || "NOMINAL"}</p>
                    </div>

                    {/* RAW JSON FOR DEBUGGING */}
                    <div className="col-span-2 mt-4 p-4 bg-gray-900 text-xs text-gray-300 font-mono overflow-auto h-32">
                        <pre>{JSON.stringify(data, null, 2)}</pre>
                    </div>

                </div>
            ) : (
                <div className="p-10 border border-dashed border-gray-700 text-center animate-pulse">
                    Waiting for data stream... <br />
                    (Check Backend Terminal for logs)
                </div>
            )}
        </div>
    );
};

export default RiskDashboard;
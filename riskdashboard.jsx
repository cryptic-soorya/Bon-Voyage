<div className="w-80">
    <h3 className="text-xs text-gray-500 mb-2">AI DIAGNOSIS (SHAP VALUES)</h3>

    {/* The Alert Box */}
    <div className={`p-4 border-l-4 rounded backdrop-blur-md transition-all duration-300 ${data.is_ghost
        ? 'bg-red-900/50 border-red-500 text-red-200 animate-pulse'
        : 'bg-cyan-900/30 border-cyan-500 text-cyan-200'
        }`}>
        <div className="flex items-center gap-2 mb-1">
            {data.is_ghost ? <EyeOff size={18} /> : <Activity size={18} />}
            <span className="font-bold">
                {data.is_ghost ? "ANOMALY DETECTED" : "RISK FACTOR"}
            </span>
        </div>

        {/* The Explainable AI Text */}
        <div className="text-xl font-mono tracking-tighter">
            {data.alert} {/* <-- This comes from Python SHAP Logic */}
        </div>

        <div className="mt-2 text-xs opacity-70">
            Distance to War Zone: {data.dist_to_war} km
        </div>
    </div>
</div>

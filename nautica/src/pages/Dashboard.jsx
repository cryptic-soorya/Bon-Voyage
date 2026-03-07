import { useState, useEffect, useRef } from "react";
import { useLocation } from "react-router-dom";
import * as THREE from "three";

/* ─── DESIGN TOKENS ──────────────────────────────────────────────── */
const T = {
    panelBg: "rgba(4,14,32,0.93)", panelBord: "rgba(48,120,180,0.28)",
    rowDiv: "rgba(48,100,155,0.22)", heading: "#e8f4ff", body: "#a8cce0",
    label: "#5ba8cc", dim: "#3d7090", cyan: "#38c8f0", green: "#00e890",
    amber: "#f0b840", red: "#ff4455", xs: 11, sm: 12, md: 13, lg: 15, xl: 18,
};

/* ─── DATA ───────────────────────────────────────────────────────── */
const VESSELS = [
    { id: "v1", name: "MSC Celestia", type: "Container", flag: "Panama", imo: "9811000", dwt: "220,000 DWT" },
];
const PORTS = [
    { id: "p1", name: "Shanghai", country: "China", lat: 31.2, lon: 121.5 },
    { id: "p2", name: "Rotterdam", country: "Netherlands", lat: 51.9, lon: 4.5 },
    { id: "p3", name: "Houston", country: "USA", lat: 29.7, lon: -95.3 },
    { id: "p4", name: "Singapore", country: "Singapore", lat: 1.3, lon: 103.8 },
    { id: "p5", name: "Los Angeles", country: "USA", lat: 33.7, lon: -118.2 },
];
const CARGO = ["Electronics"];
const RISK_ZONES = [
    { id: "rz1", name: "Gulf of Aden", lat: 12.5, lon: 48.0, type: "Piracy", sev: 0.95, r: 255, g: 28, b: 28 },
    { id: "rz2", name: "Strait of Malacca", lat: 3.0, lon: 101.5, type: "Congestion", sev: 0.60, r: 255, g: 155, b: 0 },
    { id: "rz3", name: "N. Atlantic Storms", lat: 51.0, lon: -28.0, type: "Weather", sev: 0.72, r: 175, g: 40, b: 255 },
    { id: "rz4", name: "Suez Canal Approach", lat: 30.5, lon: 32.5, type: "Geopolitical", sev: 0.82, r: 255, g: 95, b: 0 },
    { id: "rz5", name: "South China Sea", lat: 14.0, lon: 114.0, type: "Geopolitical", sev: 0.75, r: 255, g: 45, b: 0 },
    { id: "rz6", name: "Horn of Africa", lat: 11.0, lon: 51.5, type: "Piracy", sev: 0.90, r: 255, g: 18, b: 18 },
    { id: "rz7", name: "Persian Gulf", lat: 26.5, lon: 53.0, type: "Geopolitical", sev: 0.65, r: 255, g: 115, b: 0 },
    { id: "rz8", name: "Black Sea Corridor", lat: 43.0, lon: 34.0, type: "Geopolitical", sev: 0.85, r: 255, g: 55, b: 10 },
];

/* ─── GEO HELPERS ────────────────────────────────────────────────── */
function ll2v(lat, lon, r = 1) {
    const phi = (90 - lat) * (Math.PI / 180), tht = (lon + 180) * (Math.PI / 180);
    return new THREE.Vector3(-r * Math.sin(phi) * Math.cos(tht), r * Math.cos(phi), r * Math.sin(phi) * Math.sin(tht));
}
function arc(lat1, lon1, lat2, lon2, segs = 130, lift = 0.07) {
    const a = ll2v(lat1, lon1), b = ll2v(lat2, lon2), pts = [];
    for (let i = 0; i <= segs; i++) { const t = i / segs; pts.push(new THREE.Vector3().lerpVectors(a, b, t).normalize().multiplyScalar(1.013 + Math.sin(Math.PI * t) * lift)); }
    return pts;
}

const NODES = {
    SUEZ_S: [29.9, 32.5], SUEZ_N: [31.2, 32.3],
    MALACCA_W: [6.0, 95.0], MALACCA_E: [1.3, 103.8],
    GIBRALTAR: [36.0, -5.3], ENGLISH_CH: [50.0, -2.0],
    FLORIDA: [25.0, -79.0], YUCATAN: [21.5, -85.5],
    PANAMA_A: [9.3, -79.9], PANAMA_P: [8.9, -79.5],
    CAPE_GOOD_HOPE: [-34.5, 18.5], CAPE_HORN: [-55.9, -67.3],
    INDIA_S: [6.0, 78.0], RED_SEA_S: [12.8, 43.3],
    GULF_MEXICO_OUT: [24.0, -83.0],
    ATLANTIC_MID: [40.0, -45.0],
    PACIFIC_N: [45.0, -160.0], PACIFIC_S: [5.0, -150.0],
    PACIFIC_HOU_SHA: [[20, -140], [25, 160], [30, 130]],
};

function getRoutePath(o, d, type = "main") {
    let waypoints = [[o.lat, o.lon]];
    const oName = o.name, dName = d.name;

    const isAsia = (n) => ["Shanghai", "Singapore"].includes(n);
    const isEurope = (n) => ["Rotterdam"].includes(n);
    const isUS_Gulf = (n) => ["Houston"].includes(n);
    const isUS_West = (n) => ["Los Angeles"].includes(n);

    // 1. ASIA <-> EUROPE
    if (isAsia(oName) && isEurope(dName)) {
        if (type === "main") {
            if (oName === "Shanghai") waypoints.push(NODES.MALACCA_W);
            waypoints.push(NODES.INDIA_S, NODES.RED_SEA_S, NODES.SUEZ_S, NODES.SUEZ_N, NODES.GIBRALTAR, NODES.ENGLISH_CH);
        } else {
            if (oName === "Shanghai") waypoints.push(NODES.MALACCA_W);
            waypoints.push(NODES.INDIA_S, NODES.CAPE_GOOD_HOPE, NODES.GIBRALTAR, NODES.ENGLISH_CH);
        }
    }
    // 2. ASIA <-> US GULF
    else if (isAsia(oName) && isUS_Gulf(dName)) {
        if (type === "main") {
            if (oName === "Singapore") waypoints.push(NODES.INDIA_S, NODES.RED_SEA_S, NODES.SUEZ_S, NODES.SUEZ_N, NODES.GIBRALTAR, NODES.ATLANTIC_MID);
            else waypoints.push(NODES.PACIFIC_S, NODES.PANAMA_P, NODES.PANAMA_A);
        } else {
            if (oName === "Singapore") waypoints.push(NODES.MALACCA_W, NODES.CAPE_GOOD_HOPE, NODES.ATLANTIC_MID);
            else waypoints.push(NODES.MALACCA_W, NODES.INDIA_S, NODES.CAPE_GOOD_HOPE, NODES.ATLANTIC_MID, NODES.GULF_MEXICO_OUT);
        }
    }
    // 3. ASIA <-> US WEST
    else if (isAsia(oName) && isUS_West(dName)) {
        if (type === "main") waypoints.push(NODES.PACIFIC_N);
        else waypoints.push(NODES.PACIFIC_S);
    }
    // 4. US GULF <-> EUROPE
    else if (isUS_Gulf(oName) && isEurope(dName)) {
        if (type === "main") waypoints.push(NODES.GULF_MEXICO_OUT, NODES.FLORIDA, NODES.ATLANTIC_MID, NODES.ENGLISH_CH);
        else waypoints.push(NODES.YUCATAN, [15, -70], [30, -40], NODES.GIBRALTAR, NODES.ENGLISH_CH);
    }
    // 5. US WEST <-> EUROPE
    else if (isUS_West(oName) && isEurope(dName)) {
        if (type === "main") waypoints.push(NODES.PANAMA_P, NODES.PANAMA_A, NODES.ATLANTIC_MID, NODES.ENGLISH_CH);
        else waypoints.push(NODES.CAPE_HORN, [0, -30], NODES.GIBRALTAR, NODES.ENGLISH_CH);
    }
    // 6. US WEST <-> US GULF
    else if (isUS_West(oName) && isUS_Gulf(dName)) {
        if (type === "main") waypoints.push(NODES.PANAMA_P, NODES.PANAMA_A, NODES.YUCATAN);
        else waypoints.push(NODES.CAPE_HORN, [0, -40], NODES.GULF_MEXICO_OUT);
    }
    // 7. ASIA INTERNAL (SHA <-> SIN)
    else if (isAsia(oName) && isAsia(dName)) {
        if (type === "main") waypoints.push([20, 120], [10, 110]);
        else waypoints.push([15, 115]);
    }

    // Reverse if needed
    const isBackwards = ["Rotterdam", "Houston", "Los Angeles"].includes(oName) && isAsia(dName);
    if (waypoints.length === 1) return arc(o.lat, o.lon, d.lat, d.lon, 140, 0.05);

    waypoints.push([d.lat, d.lon]);

    const pts = [];
    for (let i = 0; i < waypoints.length - 1; i++) {
        const a = waypoints[i], b = waypoints[i + 1];
        const segment = arc(a[0], a[1], b[0], b[1], 30, 0.012);
        pts.push(...segment);
    }
    return pts;
}
function haversineNm(la1, lo1, la2, lo2) {
    const R = 3440, r = Math.PI / 180, dL = (la2 - la1) * r, dO = (lo2 - lo1) * r;
    const a = Math.sin(dL / 2) ** 2 + Math.cos(la1 * r) * Math.cos(la2 * r) * Math.sin(dO / 2) ** 2;
    return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}
const rCol = s => s < 30 ? T.green : s < 60 ? T.amber : T.red;
const rLbl = s => s < 30 ? "LOW" : s < 60 ? "MEDIUM" : "HIGH";
const fmtP = p => p >= 1e6 ? `$${(p / 1e6).toFixed(2)}M` : `$${Math.round(p / 1000)}K`;

/* ─── HEATMAP OVERLAY ────────────────────────────────────────────── */
function buildHeatmap() {
    const W = 2048, H = 1024, cv = document.createElement("canvas");
    cv.width = W; cv.height = H;
    const cx = cv.getContext("2d");
    cx.clearRect(0, 0, W, H);
    RISK_ZONES.forEach(z => {
        const px = (z.lon + 180) / 360 * W, py = (90 - z.lat) / 180 * H;
        const rad = Math.max(55, z.sev * 210);
        const { r, g, b, sev } = z;
        [[2.6, 0.045], [1.5, 0.18], [0.65, 0.42], [0.2, 0.68]].forEach(([sc, al]) => {
            const gd = cx.createRadialGradient(px, py, 0, px, py, rad * sc);
            if (sc > 1.5) { gd.addColorStop(0, `rgba(${r},${Math.round(g * 0.3)},0,${al * sev})`); gd.addColorStop(.6, `rgba(${r},0,0,${al * 0.35 * sev})`); gd.addColorStop(1, "rgba(0,0,0,0)"); }
            else if (sc > 0.4) { gd.addColorStop(0, `rgba(${r},${g},${b},${al * sev})`); gd.addColorStop(.5, `rgba(${r},${Math.round(g * 0.2)},0,${al * 0.45 * sev})`); gd.addColorStop(1, "rgba(0,0,0,0)"); }
            else { gd.addColorStop(0, `rgba(255,245,195,${al * sev})`); gd.addColorStop(.55, `rgba(${r},${Math.round(g * 0.5)},0,${al * 0.55 * sev})`); gd.addColorStop(1, "rgba(0,0,0,0)"); }
            cx.fillStyle = gd; cx.beginPath(); cx.arc(px, py, rad * sc, 0, Math.PI * 2); cx.fill();
        });
    });
    return new THREE.CanvasTexture(cv);
}
const heatTex = buildHeatmap();

/* ─── TUBE MESH ──────────────────────────────────────────────────── */
function tubeMesh(pts, radius, seg, color, opacity, additive = false) {
    return new THREE.Mesh(
        new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), seg, radius, 7, false),
        new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending })
    );
}

/* ─── GLOBE ──────────────────────────────────────────────────────── */
function Globe({ config, onShipClick, onRouteClick, onRouteHover }) {
    const mountRef = useRef(null);
    const S = useRef({
        isDragging: false, hasDragged: false, prevMx: 0, prevMy: 0, downMx: 0, downMy: 0,
        rotX: 0.18, rotY: 2.2, tgtX: 0.18, tgtY: 2.2, zoom: 2.65, tgtZoom: 2.65, entryT: 0,
        shipT: 0, altShipT: 0.38, time: 0, hoveredRoute: null,
        gg: null, camera: null, mainShip: null, altShip: null,
        mainGlowMat: null, altGlowMat: null, mainHLMat: null, altHLMat: null,
        mainPts: [], altPts: [], allRouteMeshes: [], mainMeshes: [], altMeshes: [],
    });

    useEffect(() => {
        const el = mountRef.current;
        const W = el.clientWidth, H = el.clientHeight;
        const R = S.current;

        const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
        renderer.setSize(W, H); renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
        renderer.setClearColor(0, 0); el.appendChild(renderer.domElement);

        const scene = new THREE.Scene();
        const camera = new THREE.PerspectiveCamera(42, W / H, 0.1, 200);
        camera.position.z = 6; R.camera = camera;

        // Soft warm-white sun, gentle fill, strong ambient
        scene.add(new THREE.AmbientLight(0x334466, 3.8));
        const sun = new THREE.DirectionalLight(0xfff0d8, 1.5); sun.position.set(5, 2, 4); scene.add(sun);
        const fill = new THREE.DirectionalLight(0x445577, 0.4); fill.position.set(-5, -2, -4); scene.add(fill);

        // Stars
        function mkStars(n, rMin, rMax, sz, col, op) {
            const g = new THREE.BufferGeometry(), v = [];
            for (let i = 0; i < n; i++) { const t = Math.random() * Math.PI * 2, p = Math.acos(Math.random() * 2 - 1), r = rMin + Math.random() * (rMax - rMin); v.push(r * Math.sin(p) * Math.cos(t), r * Math.cos(p), r * Math.sin(p) * Math.sin(t)); }
            g.setAttribute("position", new THREE.Float32BufferAttribute(v, 3));
            return new THREE.Points(g, new THREE.PointsMaterial({ color: col, size: sz, transparent: true, opacity: op }));
        }
        scene.add(mkStars(5000, 55, 90, 0.05, 0x88aaff, 0.55));
        scene.add(mkStars(600, 55, 85, 0.13, 0xffffff, 0.88));

        const gg = new THREE.Group(); scene.add(gg); R.gg = gg;

        // Load high-resolution textures
        const tLoader = new THREE.TextureLoader();
        const map = tLoader.load('https://unpkg.com/three-globe/example/img/earth-blue-marble.jpg');
        const bMap = tLoader.load('https://unpkg.com/three-globe/example/img/earth-topology.png');

        // Earth sphere — HIGH DENSITY
        const earthGeo = new THREE.SphereGeometry(1, 128, 128);
        const earthMat = new THREE.MeshPhongMaterial({
            map: map,
            bumpMap: bMap,
            bumpScale: 0.015,
            specular: new THREE.Color(0x1a2a3a),
            shininess: 15,
            emissive: new THREE.Color(0x000408),
            emissiveIntensity: 0.5,
        });
        const earth = new THREE.Mesh(earthGeo, earthMat);
        gg.add(earth);

        // Heatmap additive overlay
        gg.add(new THREE.Mesh(
            new THREE.SphereGeometry(1.002, 96, 96),
            new THREE.MeshBasicMaterial({ map: heatTex, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false })
        ));

        // Atmosphere
        gg.add(new THREE.Mesh(new THREE.SphereGeometry(1.022, 48, 48), new THREE.MeshPhongMaterial({ color: 0x004488, transparent: true, opacity: 0.06, side: THREE.FrontSide, depthWrite: false })));
        scene.add(new THREE.Mesh(new THREE.SphereGeometry(1.12, 48, 48), new THREE.MeshPhongMaterial({ color: 0x002255, transparent: true, opacity: 0.09, side: THREE.BackSide, depthWrite: false })));
        gg.add(new THREE.Mesh(new THREE.SphereGeometry(1.055, 48, 48), new THREE.MeshBasicMaterial({ color: 0x0033aa, transparent: true, opacity: 0.06, side: THREE.BackSide, depthWrite: false, blending: THREE.AdditiveBlending })));

        // Port markers
        PORTS.forEach(p => {
            const pos = ll2v(p.lat, p.lon, 1.019);
            const dot = new THREE.Mesh(new THREE.SphereGeometry(0.008, 8, 8), new THREE.MeshBasicMaterial({ color: 0x00ddff }));
            dot.position.copy(pos); gg.add(dot);
            const ring = new THREE.Mesh(new THREE.RingGeometry(0.013, 0.019, 20), new THREE.MeshBasicMaterial({ color: 0x0099cc, side: THREE.DoubleSide, transparent: true, opacity: 0.65, depthWrite: false }));
            ring.position.copy(pos); ring.lookAt(new THREE.Vector3(0, 0, 0)); gg.add(ring);
        });

        // Routes
        const orig = config.origin, dest = config.destination;
        const mPts = getRoutePath(orig, dest, "main");
        const aPts = getRoutePath(orig, dest, "alt");
        R.mainPts = mPts; R.altPts = aPts;

        const mainGlow = tubeMesh(mPts, 0.009, 200, 0x1166ff, 0.28, true);
        const mainCore = tubeMesh(mPts, 0.0032, 200, 0x66ccff, 1.00, false);
        gg.add(mainGlow); gg.add(mainCore); R.mainGlowMat = mainGlow.material;

        const altGlow = tubeMesh(aPts, 0.008, 200, 0x00ff88, 0.22, true);
        const altCore = tubeMesh(aPts, 0.0032, 200, 0x00ffbb, 1.00, false);
        gg.add(altGlow); gg.add(altCore); R.altGlowMat = altGlow.material;

        const mainHL = tubeMesh(mPts, 0.017, 200, 0x88ccff, 0.00, true);
        const altHL = tubeMesh(aPts, 0.017, 200, 0x88ffcc, 0.00, true);
        gg.add(mainHL); gg.add(altHL); R.mainHLMat = mainHL.material; R.altHLMat = altHL.material;

        R.mainMeshes = [mainGlow, mainCore]; R.altMeshes = [altGlow, altCore];
        R.allRouteMeshes = [...R.mainMeshes, ...R.altMeshes];

        // Ships
        function mkShip(col) {
            const g = new THREE.Group();
            const body = new THREE.Mesh(new THREE.ConeGeometry(0.013, 0.044, 6), new THREE.MeshBasicMaterial({ color: col }));
            body.rotation.z = Math.PI / 2; g.add(body);
            g.add(new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false })));
            return g;
        }
        R.mainShip = mkShip(0x55ccff); gg.add(R.mainShip);
        R.altShip = mkShip(0x00ffbb); gg.add(R.altShip);

        // Animation loop
        let raf;
        const animate = () => {
            raf = requestAnimationFrame(animate);
            R.time += 0.012;
            R.entryT = Math.min(1, R.entryT + 0.006);
            const ez = 1 - Math.pow(1 - R.entryT, 3);
            camera.position.z = 6 + (R.tgtZoom - 6) * ez;
            if (!R.isDragging) R.tgtY += 0.0009;
            R.rotX += (R.tgtX - R.rotX) * 0.06; R.rotY += (R.tgtY - R.rotY) * 0.06;
            gg.rotation.x = R.rotX; gg.rotation.y = R.rotY;
            R.zoom += (R.tgtZoom - R.zoom) * 0.08;
            if (R.entryT >= 1) camera.position.z = R.zoom;
            if (R.mainPts.length > 1) {
                R.shipT = (R.shipT + 0.0013) % 1; R.altShipT = (R.altShipT + 0.0010) % 1;
                const mI = Math.min(Math.floor(R.shipT * (R.mainPts.length - 1)), R.mainPts.length - 2);
                const aI = Math.min(Math.floor(R.altShipT * (R.altPts.length - 1)), R.altPts.length - 2);
                R.mainShip.position.copy(R.mainPts[mI]); R.mainShip.lookAt(R.mainPts[mI + 1]);
                R.altShip.position.copy(R.altPts[aI]); R.altShip.lookAt(R.altPts[aI + 1]);
            }
            const p = (Math.sin(R.time * 2.4) + 1) / 2;
            R.mainGlowMat.opacity = 0.18 + p * 0.20; R.altGlowMat.opacity = 0.14 + p * 0.18;
            const wM = R.hoveredRoute === "main" ? 0.28 : 0, wA = R.hoveredRoute === "alt" ? 0.28 : 0;
            R.mainHLMat.opacity += (wM - R.mainHLMat.opacity) * 0.16;
            R.altHLMat.opacity += (wA - R.altHLMat.opacity) * 0.16;
            renderer.render(scene, camera);
        };
        animate();

        // Mouse handlers
        const onDown = e => { R.isDragging = true; R.hasDragged = false; R.prevMx = e.clientX; R.prevMy = e.clientY; R.downMx = e.clientX; R.downMy = e.clientY; };
        const onMove = e => {
            if (R.isDragging) {
                R.tgtY += (e.clientX - R.prevMx) * 0.005; R.tgtX += (e.clientY - R.prevMy) * 0.005;
                R.tgtX = Math.max(-1.2, Math.min(1.2, R.tgtX));
                R.prevMx = e.clientX; R.prevMy = e.clientY;
                if (Math.sqrt((e.clientX - R.downMx) ** 2 + (e.clientY - R.downMy) ** 2) > 4) R.hasDragged = true;
            }
            if (!R.isDragging && R.allRouteMeshes.length > 0) {
                const rect = el.getBoundingClientRect();
                const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1, ny = -((e.clientY - rect.top) / rect.height) * 2 + 1;
                const ray = new THREE.Raycaster(); ray.params.Mesh = { threshold: 0.01 }; ray.setFromCamera({ x: nx, y: ny }, camera);
                const hits = ray.intersectObjects(R.allRouteMeshes, false);
                const hov = hits.length > 0 ? (R.mainMeshes.includes(hits[0].object) ? "main" : "alt") : null;
                if (hov !== R.hoveredRoute) { R.hoveredRoute = hov; el.style.cursor = hov ? "pointer" : "grab"; onRouteHover(hov); }
            }
        };
        const onUp = () => { R.isDragging = false; };
        const onWheel = e => { R.tgtZoom = Math.max(1.5, Math.min(5, R.tgtZoom + e.deltaY * 0.003)); };
        const onClick = e => {
            if (R.hasDragged) return;
            const rect = el.getBoundingClientRect();
            const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1, ny = -((e.clientY - rect.top) / rect.height) * 2 + 1;
            const ray = new THREE.Raycaster(); ray.params.Mesh = { threshold: 0.01 }; ray.setFromCamera({ x: nx, y: ny }, camera);
            const sH = ray.intersectObjects([R.mainShip, R.altShip], true);
            if (sH.length > 0) { onShipClick(sH[0].object.parent === R.altShip ? "alt" : "main"); return; }
            const rH = ray.intersectObjects(R.allRouteMeshes, false);
            if (rH.length > 0) onRouteClick(R.mainMeshes.includes(rH[0].object) ? "main" : "alt");
        };
        el.addEventListener("mousedown", onDown);
        window.addEventListener("mousemove", onMove);
        window.addEventListener("mouseup", onUp);
        el.addEventListener("wheel", onWheel, { passive: true });
        el.addEventListener("click", onClick);
        const onResize = () => { const w = el.clientWidth, h = el.clientHeight; camera.aspect = w / h; camera.updateProjectionMatrix(); renderer.setSize(w, h); };
        window.addEventListener("resize", onResize);

        return () => {
            cancelAnimationFrame(raf);
            el.removeEventListener("mousedown", onDown); window.removeEventListener("mousemove", onMove);
            window.removeEventListener("mouseup", onUp); el.removeEventListener("wheel", onWheel);
            el.removeEventListener("click", onClick); window.removeEventListener("resize", onResize);
            renderer.dispose(); map.dispose(); bMap.dispose(); heatTex.dispose();
            if (el.contains(renderer.domElement)) el.removeChild(renderer.domElement);
        };
    }, [config]);

    return <div ref={mountRef} style={{ width: "100%", height: "100%", cursor: "grab" }} />;
}

/* ─── UI PRIMITIVES ──────────────────────────────────────────────── */
const SLabel = ({ children }) => (
    <div style={{ fontSize: T.xs, letterSpacing: 3, color: T.label, marginBottom: 10, textTransform: "uppercase", fontWeight: 600 }}>{children}</div>
);
function InfoRow({ label, value, accent, noBorder }) {
    return (
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "7px 0", borderBottom: noBorder ? "none" : `1px solid ${T.rowDiv}` }}>
            <span style={{ fontSize: T.xs, letterSpacing: 2, color: T.dim, textTransform: "uppercase" }}>{label}</span>
            <span style={{ fontSize: T.sm, color: accent || T.body, fontWeight: accent ? 600 : 400 }}>{value}</span>
        </div>
    );
}
function Panel({ children, style = {} }) {
    return (
        <div style={{ background: T.panelBg, border: `1px solid ${T.panelBord}`, padding: "14px 15px", backdropFilter: "blur(20px)", WebkitBackdropFilter: "blur(20px)", borderRadius: 3, ...style }}>
            {children}
        </div>
    );
}


/* ─── SIDEBAR ────────────────────────────────────────────────────── */
function Sidebar({ sel, config, telemetry, onClose, onSelectRoute }) {
    if (!sel) return null;
    const isShip = sel.type === "ship", isAlt = sel.variant === "alt";
    const dist = haversineNm(config.origin.lat, config.origin.lon, config.destination.lat, config.destination.lon);
    // Use live AI risk score — same number everywhere
    const rs = telemetry ? telemetry.risk_score : (isAlt ? 21 : 57);
    const altRs = telemetry ? Math.max(5, Math.round(telemetry.risk_score * 0.42)) : 21;
    const displayRs = isAlt ? altRs : rs;
    // Use backend risk to calculate premium dynamically
    const riskMultiplier = (displayRs / 100) * 1.5;
    const prem = isAlt
        ? Math.round(dist * 180 * (1 - (rs - altRs) / 100))
        : Math.round(dist * 180 * (1 + riskMultiplier));
    const WHY = ["Avoids Gulf of Aden piracy corridor", "Bypasses N. Atlantic storm belt", "Lower port congestion via waypoint", "Reduced geopolitical exposure"];
    return (
        <div style={{ position: "absolute", top: 0, right: 0, width: 340, height: "100%", background: "rgba(3,12,28,0.97)", borderLeft: `1px solid ${T.panelBord}`, backdropFilter: "blur(24px)", display: "flex", flexDirection: "column", zIndex: 30, animation: "sIn .26s ease" }}>
            <style>{`@keyframes sIn{from{transform:translateX(100%);opacity:0}to{transform:translateX(0);opacity:1}}`}</style>
            <div style={{ padding: "18px 18px 14px", borderBottom: `1px solid ${T.rowDiv}`, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <div>
                    <div style={{ fontSize: T.xs, letterSpacing: 3, color: T.label, marginBottom: 4, textTransform: "uppercase" }}>{isShip ? "Vessel Intel" : isAlt ? "Alternate Route" : "Primary Route"}</div>
                    <div style={{ fontSize: T.xl, color: T.heading, fontWeight: 700 }}>{isShip ? config.vessel.name : isAlt ? "Route Alpha-2" : "Route Alpha-1"}</div>
                </div>
                <button onClick={onClose} style={{ background: "none", border: "none", color: T.body, cursor: "pointer", fontSize: 20, padding: 4 }}>✕</button>
            </div>
            <div style={{ flex: 1, overflowY: "auto", padding: 18, display: "flex", flexDirection: "column", gap: 14 }}>
                <div style={{ padding: 15, background: "rgba(0,12,40,0.6)", border: `1px solid ${rCol(rs)}30`, borderRadius: 3 }}>
                    <SLabel>Risk Assessment</SLabel>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
                        <span style={{ fontSize: 34, fontWeight: 700, color: rCol(displayRs), lineHeight: 1 }}>{displayRs}</span>
                        <span style={{ fontSize: T.xs, color: rCol(displayRs), padding: "4px 9px", border: `1px solid ${rCol(displayRs)}`, letterSpacing: 2, fontWeight: 600 }}>{rLbl(displayRs)}</span>
                    </div>
                    <div style={{ height: 4, background: "rgba(255,255,255,0.08)", borderRadius: 2, overflow: "hidden" }}>
                        <div style={{ height: "100%", width: `${displayRs}%`, background: `linear-gradient(90deg,#00e890,${rCol(displayRs)})`, transition: "width .8s" }} />
                    </div>
                </div>
                <div style={{ padding: 15, background: "rgba(0,60,180,0.07)", border: "1px solid rgba(56,200,240,0.22)", borderRadius: 3 }}>
                    <SLabel>Insurance Estimate</SLabel>
                    <div style={{ fontSize: 32, fontWeight: 700, color: T.cyan, letterSpacing: -1 }}>{fmtP(prem)}</div>
                    <div style={{ fontSize: T.xs, color: T.body, marginTop: 4 }}>Voyage premium · All-risk cover</div>
                </div>
                {isShip ? <>
                    <InfoRow label="Vessel Type" value={config.vessel.type} />
                    <InfoRow label="Flag State" value={config.vessel.flag} />
                    <InfoRow label="IMO" value={config.vessel.imo} />
                    <InfoRow label="Cargo" value={config.cargo} />
                    <InfoRow label="Speed" value={telemetry ? `${telemetry.speed} kn` : "14.2 kn"} accent={telemetry ? T.cyan : undefined} />
                    <InfoRow label="Engine Mode" value={telemetry?.engine_mode ?? "CRUISING"} />
                    <InfoRow label="Risk Score" value={telemetry ? `${telemetry.risk_score}` : "—"} accent={telemetry ? rCol(telemetry.risk_score) : undefined} />
                    <InfoRow label="AIS Alert" value={telemetry?.is_anomaly ? "⚠️ ANOMALY" : "NOMINAL"} accent={telemetry?.is_anomaly ? T.red : T.green} noBorder />
                </> : <>
                    <InfoRow label="Distance" value={`${dist.toLocaleString()} nm`} />
                    <InfoRow label="Duration" value={`${config.duration} days`} />
                    <InfoRow label="Origin" value={config.origin.name} />
                    <InfoRow label="Destination" value={config.destination.name} />
                    <InfoRow label="Waypoints" value={isAlt ? "2 (safe corridor)" : "Direct"} />
                    <InfoRow label="Weather Risk" value={isAlt ? "Low" : "Moderate"} accent={isAlt ? T.green : T.amber} />
                    <InfoRow label="Piracy Risk" value={isAlt ? "Low" : "High"} accent={isAlt ? T.green : T.red} noBorder />
                </>}

                {isAlt && !isShip && (
                    <div style={{ padding: 15, background: "rgba(0,232,144,0.04)", border: "1px solid rgba(0,232,144,0.22)", borderRadius: 3 }}>
                        <SLabel>Why This Route Is Cheaper</SLabel>
                        {WHY.map((w, i) => (
                            <div key={i} style={{ display: "flex", gap: 10, marginBottom: 9, alignItems: "flex-start" }}>
                                <div style={{ width: 5, height: 5, background: T.green, borderRadius: "50%", marginTop: 6, flexShrink: 0 }} />
                                <div style={{ fontSize: T.sm, color: T.body, lineHeight: 1.55 }}>{w}</div>
                            </div>
                        ))}
                        <div style={{ marginTop: 10, paddingTop: 10, borderTop: "1px solid rgba(0,232,144,0.15)", fontSize: T.sm, color: T.green, fontWeight: 600 }}>Savings vs primary route: ~32%</div>
                    </div>
                )}
            </div>
            {!isShip && (
                <div style={{ padding: 18, borderTop: `1px solid ${T.rowDiv}` }}>
                    <button onClick={() => onSelectRoute(sel.variant)} style={{ width: "100%", padding: 13, background: isAlt ? "rgba(0,232,144,0.10)" : "rgba(56,200,240,0.10)", border: `1px solid ${isAlt ? T.green : T.cyan}`, color: isAlt ? T.green : T.cyan, cursor: "pointer", fontSize: T.xs, letterSpacing: 3, fontFamily: "'Courier New',monospace", fontWeight: 600 }}>
                        SELECT THIS ROUTE →
                    </button>
                </div>
            )}
        </div>
    );
}
/* ─── CONFIRM MODAL ──────────────────────────────────────────────── */
function ConfirmModal({ config, onClose }) {
    const [sent, setSent] = useState(false);
    const refId = useRef(Math.random().toString(36).substr(2, 8).toUpperCase());
    if (sent) return (
        <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.88)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 100, fontFamily: "'Courier New',monospace" }}>
            <Panel style={{ maxWidth: 380, textAlign: "center", padding: 44 }}>
                <div style={{ fontSize: 36, color: T.green, marginBottom: 14 }}>✓</div>
                <div style={{ fontSize: T.xs, letterSpacing: 4, color: T.green, marginBottom: 6, textTransform: "uppercase" }}>Report Transmitted</div>
                <div style={{ fontSize: T.xl, color: T.heading, marginBottom: 10 }}>Voyage Risk Report Sent</div>
                <div style={{ fontSize: T.sm, color: T.body, marginBottom: 22 }}>Reference: MRI-{refId.current}</div>
                <button onClick={onClose} style={{ padding: "10px 22px", background: "rgba(0,232,144,0.12)", border: `1px solid ${T.green}`, color: T.green, cursor: "pointer", fontSize: T.xs, letterSpacing: 2, fontFamily: "inherit", fontWeight: 600 }}>CLOSE</button>
            </Panel>
        </div>
    );
    return (
        <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.88)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 100, fontFamily: "'Courier New',monospace" }}>
            <Panel style={{ maxWidth: 460, width: "90%" }}>
                <SLabel>Confirm Transmission</SLabel>
                <div style={{ fontSize: T.xl, color: T.heading, marginBottom: 20, lineHeight: 1.4 }}>Send Voyage Risk Report to Insurance Provider?</div>
                {[["Vessel", config.vessel.name], ["Route", `${config.origin.name} → ${config.destination.name}`], ["Cargo", config.cargo], ["Duration", `${config.duration} days`]].map(([k, v]) => (
                    <InfoRow key={k} label={k} value={v} />
                ))}
                <div style={{ fontSize: T.sm, color: T.body, margin: "18px 0 22px", lineHeight: 1.6 }}>Transmits a full risk assessment including vessel details, route analysis, weather data and piracy intelligence to your underwriter.</div>
                <div style={{ display: "flex", gap: 10 }}>
                    <button onClick={onClose} style={{ flex: 1, padding: 12, background: "transparent", border: `1px solid ${T.dim}`, color: T.body, cursor: "pointer", fontSize: T.xs, letterSpacing: 2, fontFamily: "inherit" }}>CANCEL</button>
                    <button onClick={() => setSent(true)} style={{ flex: 2, padding: 12, background: "rgba(56,200,240,0.14)", border: `1px solid ${T.cyan}`, color: T.heading, cursor: "pointer", fontSize: T.xs, letterSpacing: 2, fontFamily: "inherit", fontWeight: 600 }}>SEND REPORT →</button>
                </div>
            </Panel>
        </div>
    );
}

/* ─── DASHBOARD ──────────────────────────────────────────────────── */
function Dashboard({ config, setConfig }) {
    const [sel, setSel] = useState(null);
    const [selRoute, setSelRoute] = useState("main");
    const [modal, setModal] = useState(false);
    const [hovRoute, setHovRoute] = useState(null);
    const [telemetry, setTelemetry] = useState(null);        // ← must be BEFORE
    const [wsStatus, setWsStatus] = useState("CONNECTING");
    const [ghostAlert, setGhostAlert] = useState(false);
    const [dismissedAnomaly, setDismissedAnomaly] = useState(false);
    const prevReroute = useRef(false);
    const wsRef = useRef(null);
    const [predictedPremium, setPredictedPremium] = useState(null);

    useEffect(() => {
        // Delay slightly to survive React StrictMode double-mount
        const timer = setTimeout(() => {
            if (wsRef.current) return; // already connected
            const ws = new WebSocket("ws://127.0.0.1:8000/ws");
            wsRef.current = ws;
            ws.onopen = () => {
                setWsStatus("LIVE");
                // Tell backend which route we're on
                ws.send(JSON.stringify({
                    origin: config.origin.name,
                    destination: config.destination.name,
                }));
            };
            ws.onmessage = (e) => {
                try {
                    const data = JSON.parse(e.data);
                    setTelemetry(data);
                    if (data.is_anomaly && !dismissedAnomaly) setGhostAlert(true);
                    // Follow AI route recommendation
                    if (data.recommended_route && data.recommended_route !== prevReroute.current) {
                        setSelRoute(data.recommended_route);
                        prevReroute.current = data.recommended_route;
                        console.log(`🔀 AI recommends: ${data.recommended_route.toUpperCase()} route`);
                    }
                } catch { }
            };
            ws.onerror = () => setWsStatus("ERROR");
            ws.onclose = () => { setWsStatus("OFFLINE"); wsRef.current = null; };
        }, 100);
        return () => {
            clearTimeout(timer);
            if (wsRef.current) {
                wsRef.current.close();
                wsRef.current = null;
            }
        };
    }, []);

    useEffect(() => {
        if (!telemetry) return;
        fetch("http://127.0.0.1:8000/predict", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                cargo_value_millions: 150,
                start_port: config.origin.name,
                end_port: config.destination.name,
                sog: telemetry.speed,
                wind_speed: telemetry.wind_speed ?? 12.0,
                wave_height: telemetry.wave_height ?? 1.5,
                distance_to_conflict: 300.0
            })
        })
            .then(r => r.json())
            .then(data => { if (data.final_premium) setPredictedPremium(data.final_premium); })
            .catch(() => { });
    }, [telemetry?.risk_score, config.origin.id, config.destination.id]);

    const dist = haversineNm(config.origin.lat, config.origin.lon, config.destination.lat, config.destination.lon);
    const prem = selRoute === "alt" ? Math.round(dist * 180 * 0.68) : dist * 180;
    const isAlt = selRoute === "alt";
    const rzCol = z => z.r > 180 && z.g < 80 ? T.red : z.g > 80 ? T.amber : "#cc44ff";
    return (
        <div style={{ width: "100vw", height: "100vh", background: "#020c18", position: "relative", overflow: "hidden", fontFamily: "'Courier New',monospace" }}>
            <div style={{ position: "absolute", inset: 0 }}><Globe config={config} onShipClick={v => setSel({ type: "ship", variant: v })} onRouteClick={v => setSel({ type: "route", variant: v })} onRouteHover={setHovRoute} /></div>
            <div style={{ position: "absolute", inset: 0, backgroundImage: "repeating-linear-gradient(0deg,transparent,transparent 2px,rgba(0,0,0,0.018) 2px,rgba(0,0,0,0.018) 4px)", pointerEvents: "none", zIndex: 1 }} />
            <div style={{ position: "absolute", top: 0, left: 0, right: 0, zIndex: 20, padding: "0 24px", height: 54, display: "flex", alignItems: "center", justifyContent: "space-between", background: "linear-gradient(180deg,rgba(2,10,24,0.97) 0%,rgba(2,10,24,0) 100%)", borderBottom: `1px solid ${T.rowDiv}` }}>
                <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
                    <div>
                        <div style={{ fontSize: T.xs, letterSpacing: 5, color: T.label, textTransform: "uppercase" }}>Maritime Risk Intelligence</div>
                        <div style={{ fontSize: T.lg, color: T.heading, fontWeight: 700, letterSpacing: 1, marginTop: 1 }}>{config.vessel.name}</div>
                    </div>
                    <div style={{ width: 1, height: 30, background: T.rowDiv }} />
                    <div style={{ fontSize: T.sm, color: T.body }}>{config.origin.name} <span style={{ color: T.dim, margin: "0 4px" }}>→</span> {config.destination.name}</div>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 22 }}>
                    <div style={{ textAlign: "right" }}>
                        <div style={{ fontSize: T.xs, letterSpacing: 3, color: T.dim, textTransform: "uppercase" }}>UTC</div>
                        <div style={{ fontSize: T.sm, color: T.body, marginTop: 1 }}>{new Date().toUTCString().slice(17, 22)}</div>
                    </div>
                    <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                        <div style={{ width: 8, height: 8, borderRadius: "50%", background: wsStatus === "LIVE" ? T.green : T.red, boxShadow: `0 0 8px ${wsStatus === "LIVE" ? T.green : T.red}`, animation: "bl 2s infinite" }} />
                        <style>{`@keyframes bl{0%,100%{opacity:1}50%{opacity:.3}}`}</style>
                        <span style={{ fontSize: T.xs, color: wsStatus === "LIVE" ? T.green : wsStatus === "ERROR" ? T.red : T.amber, letterSpacing: 2, fontWeight: 600 }}>{wsStatus}</span>
                    </div>
                </div>
            </div>
            <div style={{ position: "absolute", top: 68, left: 18, zIndex: 20, width: 222, display: "flex", flexDirection: "column", gap: 9 }}>
                <Panel>
                    <SLabel>Voyage Parameters</SLabel>
                    <div style={{ marginBottom: 12 }}>
                        <div style={{ fontSize: T.xs, color: T.dim, textTransform: "uppercase", letterSpacing: 1, marginBottom: 4 }}>Origin Port</div>
                        <select
                            value={config.origin.id}
                            onChange={(e) => setConfig(c => ({ ...c, origin: PORTS.find(p => p.id === e.target.value) }))}
                            style={{ width: "100%", background: "rgba(255,255,255,0.05)", border: `1px solid ${T.panelBord}`, color: T.heading, padding: 6, fontSize: T.sm, fontFamily: "inherit" }}
                        >
                            {PORTS.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                        </select>
                    </div>
                    <div style={{ marginBottom: 12 }}>
                        <div style={{ fontSize: T.xs, color: T.dim, textTransform: "uppercase", letterSpacing: 1, marginBottom: 4 }}>Destination Port</div>
                        <select
                            value={config.destination.id}
                            onChange={(e) => setConfig(c => ({ ...c, destination: PORTS.find(p => p.id === e.target.value) }))}
                            style={{ width: "100%", background: "rgba(255,255,255,0.05)", border: `1px solid ${T.panelBord}`, color: T.heading, padding: 6, fontSize: T.sm, fontFamily: "inherit" }}
                        >
                            {PORTS.map(p => <option key={p.id} value={p.id} disabled={p.id === config.origin.id}>{p.name}</option>)}
                        </select>
                    </div>
                    {[["Cargo", config.cargo], ["Duration", `${config.duration} days`], ["Vessel Class", config.vessel.type]].map(([k, v]) => (
                        <InfoRow key={k} label={k} value={v} />
                    ))}
                </Panel>
                <Panel>
                    <SLabel>Routes</SLabel>
                    {[{ id: "main", label: "Primary Route", col: "#66ccff", sub: null }, { id: "alt", label: "Alternate Route", col: T.green, sub: "−32% premium" }].map(r => {
                        const isSel = sel?.type === "route" ? sel.variant === r.id : selRoute === r.id;
                        return (
                            <div key={r.id} onClick={() => setSel({ type: "route", variant: r.id })} style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 9, padding: "7px 9px", background: isSel ? "rgba(56,200,240,0.10)" : hovRoute === r.id ? "rgba(56,200,240,0.05)" : "transparent", border: `1px solid ${isSel ? T.panelBord : "transparent"}`, borderRadius: 2, cursor: "pointer", transition: "all .2s" }}>
                                <div style={{ width: 24, height: 3, background: r.col, boxShadow: `0 0 8px ${r.col}`, borderRadius: 2, flexShrink: 0 }} />
                                <div>
                                    <div style={{ fontSize: T.sm, color: T.heading, fontWeight: 500 }}>{r.label}</div>
                                    {r.sub && <div style={{ fontSize: T.xs, color: T.green, marginTop: 2, fontWeight: 600 }}>{r.sub}</div>}
                                </div>
                            </div>
                        )
                    })}
                </Panel>

                <Panel>
                    <SLabel>Live Telemetry</SLabel>
                    <InfoRow label="Speed" value={telemetry ? `${telemetry.speed} kn` : "—"} accent={telemetry ? T.cyan : T.dim} />
                    <InfoRow label="Risk Score" value={telemetry ? `${telemetry.risk_score}` : "—"} accent={telemetry ? rCol(telemetry.risk_score) : T.dim} />
                    <InfoRow label="Wind" value={telemetry ? `${telemetry.wind_speed} kn` : "—"} />
                    <InfoRow label="Wave" value={telemetry ? `${telemetry.wave_height}m` : "—"} />
                    <InfoRow label="Engine" value={telemetry?.engine_mode ?? "—"} accent={T.body} />
                    <InfoRow label="AIS Status" value={telemetry?.is_anomaly ? "⚠️ ANOMALY" : "NOMINAL"} accent={telemetry?.is_anomaly ? T.red : T.green} noBorder />
                </Panel>
                <Panel>
                    <SLabel>AI Route Analysis</SLabel>
                    <InfoRow label="Primary Risk" value={telemetry ? `${telemetry.main_route_risk}` : "—"} accent={telemetry ? rCol(telemetry.main_route_risk) : T.dim} />
                    <InfoRow label="Worst Zone" value={telemetry?.main_worst_zone ?? "—"} accent={T.amber} />
                    <InfoRow label="Alt Risk" value={telemetry ? `${telemetry.alt_route_risk}` : "—"} accent={telemetry ? rCol(telemetry.alt_route_risk) : T.dim} />
                    <InfoRow label="Alt Worst" value={telemetry?.alt_worst_zone ?? "—"} accent={T.dim} />
                    <InfoRow
                        label="AI Decision"
                        value={telemetry?.recommended_route === "alt" ? "⇢ ALT ROUTE" : "⇢ PRIMARY"}
                        accent={telemetry?.recommended_route === "alt" ? T.green : T.cyan}
                        noBorder
                    />
                </Panel>
                <Panel>
                    <SLabel>Active Risk Zones</SLabel>
                    {RISK_ZONES.slice(0, 6).map(z => {
                        const c = rzCol(z);
                        return (
                            <div key={z.id} style={{ display: "flex", gap: 9, marginBottom: 9, alignItems: "flex-start" }}>
                                <div style={{ width: 8, height: 8, borderRadius: "50%", background: c, boxShadow: `0 0 6px ${c}`, flexShrink: 0, marginTop: 3 }} />
                                <div>
                                    <div style={{ fontSize: T.sm, color: T.body, fontWeight: 500 }}>{z.name}</div>
                                    <div style={{ fontSize: T.xs, color: T.dim, marginTop: 1 }}>{z.type}</div>
                                </div>
                            </div>
                        );
                    })}
                </Panel>
            </div>
            <div style={{ position: "absolute", top: 68, left: "50%", transform: "translateX(-50%)", zIndex: 20, textAlign: "center", pointerEvents: "none" }}>
                <Panel style={{ display: "inline-block", padding: "14px 30px", borderColor: isAlt ? "rgba(0,232,144,0.30)" : "rgba(56,200,240,0.28)", transition: "border-color .4s" }}>
                    <div style={{ fontSize: T.xs, letterSpacing: 4, color: T.label, marginBottom: 5, textTransform: "uppercase" }}>Estimated Voyage Insurance</div>
                    <div style={{ fontSize: 36, fontWeight: 700, color: isAlt ? T.green : T.cyan, letterSpacing: -1, textShadow: `0 0 30px ${isAlt ? "rgba(0,232,144,0.25)" : "rgba(56,200,240,0.25)"}`, transition: "color .4s" }}>
                        {predictedPremium ? fmtP(isAlt ? Math.round(predictedPremium * 0.68) : predictedPremium) : fmtP(prem)}
                    </div>
                    {telemetry && (
                        <div style={{ marginTop: 8, paddingTop: 8, borderTop: `1px solid ${T.rowDiv}`, fontSize: T.xs, color: rCol(telemetry.risk_score), letterSpacing: 2, fontWeight: 600, transition: "color 0.5s" }}>
                            LIVE AI RISK: {telemetry.risk_score} · {telemetry.is_anomaly ? "⚠️ ANOMALY" : telemetry.message}
                        </div>
                    )}

                </Panel>
            </div>
            {selRoute !== "alt" && (
                <div onClick={() => setSel({ type: "route", variant: "alt" })} style={{ position: "absolute", top: 200, left: "50%", transform: "translateX(-50%)", zIndex: 20, cursor: "pointer", animation: "fy 3.2s ease-in-out infinite" }}>
                    <style>{`@keyframes fy{0%,100%{transform:translateX(-50%) translateY(0)}50%{transform:translateX(-50%) translateY(-7px)}}`}</style>
                    <div style={{ background: "rgba(0,232,144,0.08)", border: "1px solid rgba(0,232,144,0.45)", padding: "8px 18px", display: "flex", alignItems: "center", gap: 10, backdropFilter: "blur(12px)", boxShadow: "0 0 22px rgba(0,232,144,0.12)" }}>
                        <div style={{ width: 8, height: 8, borderRadius: "50%", background: T.green, boxShadow: `0 0 9px ${T.green}`, animation: "bl 1.5s infinite" }} />
                        <span style={{ fontSize: T.sm, color: T.green, letterSpacing: 2, fontWeight: 600 }}>LOWER RISK ROUTE AVAILABLE · SAVE 32%</span>
                    </div>
                </div>
            )}
            {hovRoute && !sel && (
                <div style={{ position: "absolute", bottom: 78, left: "50%", transform: "translateX(-50%)", zIndex: 20, pointerEvents: "none", animation: "fi .15s ease" }}>
                    <style>{`@keyframes fi{from{opacity:0;transform:translateX(-50%) translateY(5px)}to{opacity:1;transform:translateX(-50%) translateY(0)}}`}</style>
                    <div style={{ background: "rgba(3,12,28,0.94)", border: `1px solid ${hovRoute === "alt" ? "rgba(0,232,144,0.35)" : "rgba(56,200,240,0.35)"}`, padding: "7px 18px", fontSize: T.sm, color: hovRoute === "alt" ? T.green : T.cyan, letterSpacing: 2, backdropFilter: "blur(14px)", fontWeight: 600 }}>
                        {hovRoute === "alt" ? "Alternate Route — click for details" : "Primary Route — click for details"}
                    </div>
                </div>
            )}
            <div style={{ position: "absolute", bottom: 0, left: 0, right: sel ? 340 : 0, zIndex: 20, padding: "14px 24px", background: "linear-gradient(0deg,rgba(2,10,24,0.97) 0%,rgba(2,10,24,0) 100%)", borderTop: `1px solid ${T.rowDiv}`, display: "flex", alignItems: "center", justifyContent: "space-between", transition: "right .3s" }}>
                <span style={{ fontSize: T.xs, color: T.dim, letterSpacing: 1 }}>Drag · rotate &nbsp;|&nbsp; Scroll · zoom &nbsp;|&nbsp; Click route or ship for details</span>
                <button onClick={() => setModal(true)} style={{ padding: "12px 26px", background: "rgba(56,200,240,0.12)", border: `1px solid ${T.cyan}`, color: T.heading, cursor: "pointer", fontSize: T.xs, letterSpacing: 3, fontFamily: "inherit", fontWeight: 600, boxShadow: "0 0 18px rgba(56,200,240,0.12)", transition: "all .2s" }}>
                    SEND VOYAGE RISK REPORT →
                </button>
            </div>
            {sel && <Sidebar sel={sel} config={config} telemetry={telemetry} onClose={() => setSel(null)} onSelectRoute={v => { setSelRoute(v); setSel(null); }} />}            {modal && <ConfirmModal config={config} onClose={() => setModal(false)} />}
        </div>
    );
}

/* ─── ROOT ───────────────────────────────────────────────────────── */

export default function App() {
    const location = useLocation();
    const state = location.state || {};

    // Map MissionControl port names to Dashboard PORTS objects
    const findPort = (name) => {
        if (!name) return null;
        const clean = name.split(",")[0].trim(); // "Shanghai, CN (Asia)" → "Shanghai"
        return PORTS.find(p => p.name.toLowerCase() === clean.toLowerCase()) || null;
    };

    const [cfg, setCfg] = useState({
        vessel: VESSELS[0],
        origin: findPort(state.startPort) || PORTS[0],
        destination: findPort(state.endPort) || PORTS[1],
        duration: 30,
        cargo: CARGO[0]
    });
    return <Dashboard config={cfg} setConfig={setCfg} />;
}
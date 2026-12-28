/* Shared by all three sites: 3D models (quad, VPS module, satellite, jammer), scroll timeline, form and nav behaviour.
   Looks (colour, type, layout) live in each site's own index.html. Needs three.js loaded first. */
window.Stride = (() => {
  const T = window.THREE, S = {};
  S.reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  S.small = () => innerWidth < 860;
  S.clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
  S.mix = (a, b, t) => a + (b - a) * t;
  S.step = (a, b, x) => { const t = S.clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
  S.rand = (seed) => () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

  /* ---------- scroll timeline ----------
     Every [data-ch] element is a chapter. value() is a smooth number: 0 when the first chapter is centred, 1 for the second, 2.5 halfway... */
  S.timeline = (sel = "[data-ch]") => {
    const els = [...document.querySelectorAll(sel)]; let mids = [], cur = null;
    const measure = () => { mids = els.map((e) => { const r = e.getBoundingClientRect(), top = r.top + scrollY; return e.dataset.hold ? [top, top + r.height - innerHeight] : [top + r.height / 2 - innerHeight / 2, top + r.height / 2 - innerHeight / 2]; }); if (mids[0]) mids[0][0] = Math.min(0, mids[0][0]); };
    measure(); addEventListener("resize", measure); addEventListener("load", measure); document.fonts?.ready.then(measure);
    new ResizeObserver(measure).observe(document.body);
    const raw = () => {
      const y = scrollY; if (!mids.length || y <= mids[0][1]) return 0;
      for (let i = 0; i < mids.length - 1; i++) { if (y <= mids[i][1]) return i; if (y < mids[i + 1][0]) return i + (y - mids[i][1]) / (mids[i + 1][0] - mids[i][1]); }
      return mids.length - 1;
    };
    return { els, raw, local: (i) => { const m = mids[i]; return m && m[1] > m[0] ? S.clamp((scrollY - m[0]) / (m[1] - m[0])) : 0; },
      value: (dt) => { const r = raw(); cur = cur === null || S.reduce ? r : cur + (r - cur) * (1 - Math.exp(-dt * 6)); return cur; } };
  };
  /* piecewise keyframes: keys[i] is the value at chapter i (number or array) */
  S.key = (keys, s) => {
    const i = Math.min(keys.length - 1, Math.floor(s)), j = Math.min(keys.length - 1, i + 1), t = S.step(0, 1, s - i), a = keys[i], b = keys[j];
    return Array.isArray(a) ? a.map((v, k) => S.mix(v, b[k], t)) : S.mix(a, b, t);
  };

  /* ---------- page behaviour ---------- */
  S.page = () => {
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("shown"); io.unobserve(e.target); } }), { threshold: 0.18, rootMargin: "0px 0px -6% 0px" });
    document.querySelectorAll("[data-r]").forEach((e) => io.observe(e));
    const nav = document.querySelector("header"), burger = document.getElementById("menu");
    const on = () => nav.classList.toggle("scrolled", scrollY > 30); on(); addEventListener("scroll", on, { passive: true });
    const setOpen = (o) => { nav.classList.toggle("open", o); burger.setAttribute("aria-expanded", o); burger.textContent = o ? "Close" : "Menu"; };
    burger.addEventListener("click", () => setOpen(!nav.classList.contains("open")));
    nav.querySelectorAll("a").forEach((a) => a.addEventListener("click", () => setOpen(false)));
    addEventListener("keydown", (e) => e.key === "Escape" && setOpen(false));
    const type = document.getElementById("who");
    document.querySelectorAll("[data-who]").forEach((a) => a.addEventListener("click", () => { type.value = a.dataset.who; }));
    document.querySelector("form").addEventListener("submit", (e) => {
      e.preventDefault(); const f = new FormData(e.target), g = (k) => String(f.get(k) || "").trim();
      const body = `Name: ${g("name")}\nOrganisation: ${g("org") || "-"}\nEmail: ${g("email")}\nWho: ${g("who")}\n\n${g("message")}`;
      location.href = `mailto:info@stridedynamics.com?subject=${encodeURIComponent(`[${g("who")}] Enquiry from ${g("org") || g("name")}`)}&body=${encodeURIComponent(body)}`;
      document.getElementById("sent").textContent = "Your email app should have opened with the message ready. If it didn't, write to info@stridedynamics.com.";
    });
  };
  /* render loop that pauses when the canvas is off screen or the tab is hidden */
  S.loop = (canvas, fn) => {
    let vis = true, last = performance.now();
    new IntersectionObserver(([e]) => (vis = e.isIntersecting)).observe(canvas);
    const tick = (now) => { requestAnimationFrame(tick); const dt = Math.min(0.05, (now - last) / 1000); last = now; if (vis) fn(S.reduce ? 0 : now / 1000, dt); };
    requestAnimationFrame(tick);
  };
  S.renderer = (canvas, opt = {}) => {
    const r = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, ...opt });
    r.setPixelRatio(Math.min(devicePixelRatio, S.small() ? 1.5 : 1.75)); r.outputColorSpace = T.SRGBColorSpace;
    r.toneMapping = T.ACESFilmicToneMapping; r.shadowMap.enabled = true; r.shadowMap.type = T.PCFSoftShadowMap; return r;
  };
  if (!T) return S;

  /* ---------- materials ---------- */
  const P = (o) => new T.MeshPhysicalMaterial(o), M = {
    body: P({ color: 0x26282b, roughness: 0.5, metalness: 0.35, clearcoat: 0.25, clearcoatRoughness: 0.5 }),
    fin: P({ color: 0x1b1d20, roughness: 0.55, metalness: 0.4 }),
    black: P({ color: 0x101214, roughness: 0.45, metalness: 0.2 }),
    shell: P({ color: 0xf1f1ee, roughness: 0.4, clearcoat: 0.6, clearcoatRoughness: 0.25 }),
    carbon: P({ color: 0x24272b, roughness: 0.35, metalness: 0.3, clearcoat: 1, clearcoatRoughness: 0.15 }),
    steel: P({ color: 0xc9cdd1, metalness: 1, roughness: 0.28 }),
    amber: P({ color: 0xf0a30a, roughness: 0.4, clearcoat: 0.4 }),
    pcb: P({ color: 0x14503c, roughness: 0.5, clearcoat: 0.5 }),
    chip: P({ color: 0x17191c, roughness: 0.35 }),
    gold: P({ color: 0xd9a441, metalness: 1, roughness: 0.3 }),
    glass: P({ color: 0x07090d, roughness: 0.04, clearcoat: 1, iridescence: 0.9, iridescenceIOR: 1.7, iridescenceThicknessRange: [200, 600] }),
    panel: P({ color: 0x1c3a86, roughness: 0.25, metalness: 0.4, clearcoat: 1 }),
    foil: P({ color: 0xe0b45a, metalness: 0.9, roughness: 0.35 }),
  };
  S.M = M;
  const mesh = (g, m) => { const o = new T.Mesh(g, m); o.castShadow = o.receiveShadow = true; return o; };
  const at = (o, x, y, z) => { o.position.set(x, y, z); return o; };
  const box = (w, h, d, m, r = 0.02) => mesh(new T.RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2.1, h / 2.1, d / 2.1)), m);
  const cyl = (r1, r2, h, m, n = 32) => mesh(new T.CylinderGeometry(r1, r2, h, n), m);
  Object.assign(S, { mesh, at, box, cyl });

  /* ---------- the VPS module, after the real unit: one lens, chevron fins, blower fan, USB-C + amber power ----------
     Lens faces -Y. Parts are separate groups so a page can pull them apart (userData.parts). */
  S.module = ({ len = 2.6, wid = 1.5, detail = true } = {}) => {
    const g = new T.Group(), L = len, W = wid, H = 0.44, parts = {};
    const part = (n) => (parts[n] = new T.Group(), g.add(parts[n]), parts[n]);
    // lid with mounting lugs
    const lid = part("lid"); lid.add(at(box(L, 0.08, W, M.body, 0.03), 0, 0.26, 0));
    for (const x of [-1, 1]) for (const z of [-1, 1]) { const lug = new T.Group(); lug.add(cyl(0.1, 0.1, 0.16, M.body)); lug.add(at(cyl(0.045, 0.045, 0.165, M.black), 0, 0.002, 0)); lid.add(at(lug, x * (L / 2 + 0.05), 0.22, z * (W / 2 - 0.14))); }
    // compute board
    const board = part("board"); board.add(box(L - 0.3, 0.035, W - 0.25, M.pcb, 0.01));
    board.add(at(box(0.52, 0.06, 0.52, M.chip), 0.18, 0.045, 0)); board.add(at(box(0.3, 0.02, 0.3, M.steel, 0.005), 0.18, 0.085, 0));
    for (const z of [-0.36, 0.36]) board.add(at(box(0.28, 0.045, 0.18, M.chip), -0.32, 0.04, z));
    if (detail) { const r = S.rand(7), pads = new T.InstancedMesh(new T.BoxGeometry(0.045, 0.03, 0.025), M.gold, 60), o = new T.Object3D(); for (let i = 0; i < 60; i++) { o.position.set((r() - 0.5) * (L - 0.5), 0.028, (r() > 0.5 ? 1 : -1) * (W / 2 - 0.2 - r() * 0.12)); o.updateMatrix(); pads.setMatrixAt(i, o.matrix); } board.add(pads); }
    // motion sensor (IMU) and barometer on a small carrier
    const imu = part("imu"); imu.add(box(0.62, 0.03, 0.44, M.pcb, 0.008)); imu.add(at(box(0.22, 0.09, 0.22, M.steel, 0.02), -0.14, 0.06, 0)); imu.add(at(cyl(0.075, 0.075, 0.07, M.steel), 0.17, 0.05, 0)); imu.add(at(cyl(0.014, 0.014, 0.075, M.black), 0.17, 0.051, 0));
    // housing: walls plus finned floor
    const house = part("house");
    for (const z of [-1, 1]) house.add(at(box(L, H, 0.07, M.body, 0.02), 0, 0, z * (W / 2 - 0.035)));
    for (const x of [-1, 1]) house.add(at(box(0.07, H, W - 0.1, M.body, 0.02), x * (L / 2 - 0.035), 0, 0));
    house.add(at(box(L - 0.06, 0.05, W - 0.06, M.body, 0.02), 0, -0.2, 0));
    const lx = -L / 2 + 0.52, fx = L / 2 - 0.55;
    for (let i = 0; i < 9; i++) { // chevron fins between lens and fan
      const z = (i - 4) * ((W - 0.24) / 8), run = fx - 0.52 - (lx + 0.5), k = 0.26 * (1 - Math.abs(i - 4) / 4.6);
      house.add(at(box(run - k, 0.09, 0.04, M.fin, 0.012), (lx + 0.5 + fx - 0.52 + k) / 2, -0.26, z));
      const c = box(0.3, 0.09, 0.04, M.fin, 0.012); c.rotation.y = i < 4 ? -0.7 : i > 4 ? 0.7 : 0; if (i !== 4 && i > 0 && i < 8) house.add(at(c, lx + 0.42 + k, -0.26, z + (i < 4 ? -0.08 : 0.08)));
    }
    // ports on the side
    const zf = W / 2 + 0.002; house.add(at(box(0.24, 0.1, 0.03, M.steel, 0.045), 0.42, 0, zf)); house.add(at(box(0.18, 0.045, 0.034, M.black, 0.02), 0.42, 0, zf + 0.002));
    house.add(at(box(0.24, 0.17, 0.09, M.amber, 0.02), 0.8, 0, zf)); for (const x of [-0.05, 0.05]) { const pin = cyl(0.022, 0.022, 0.1, M.gold, 12); pin.rotation.x = Math.PI / 2; house.add(at(pin, 0.8 + x, 0, zf + 0.015)); }
    const c = document.createElement("canvas"); c.width = 1024; c.height = 256; const x = c.getContext("2d"), tex = new T.CanvasTexture(c);
    const drawLogo = () => { x.clearRect(0, 0, 1024, 256); x.fillStyle = "#fff"; x.font = "700 118px Archivo, 'Red Hat Display', 'Familjen Grotesk', Arial, sans-serif"; x.letterSpacing = "10px"; x.fillText("STRIDE", 10, 112); x.fillText("DYNAMICS", 10, 232); tex.needsUpdate = true; };
    drawLogo(); document.fonts?.ready.then(drawLogo); tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = 8;
    const label = new T.Mesh(new T.PlaneGeometry(1.0, 0.25), new T.MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false })); house.add(at(label, -0.6, 0.01, W / 2 + 0.002));
    // camera
    const cam = part("camera"); cam.add(cyl(0.27, 0.29, 0.1, M.black, 48)); const ring = mesh(new T.TorusGeometry(0.235, 0.028, 16, 56), M.body); ring.rotation.x = Math.PI / 2; cam.add(at(ring, 0, -0.06, 0));
    const lens = mesh(new T.SphereGeometry(0.3, 40, 16, 0, Math.PI * 2, 0, 0.8), M.glass); lens.rotation.x = Math.PI; cam.add(at(lens, 0, 0.13, 0)); cam.add(at(cyl(0.16, 0.16, 0.3, M.black), 0, 0.16, 0));
    // blower fan
    const fan = part("fan"); fan.add(box(0.86, 0.08, W - 0.34, M.black, 0.02)); const wheel = new T.Group(); wheel.add(cyl(0.17, 0.17, 0.05, M.body)); for (let i = 0; i < 26; i++) { const b = box(0.018, 0.045, 0.085, M.steel, 0.004), a = (i / 26) * Math.PI * 2; b.position.set(Math.cos(a) * 0.255, 0, Math.sin(a) * 0.255); b.rotation.y = -a + 0.5; wheel.add(b); } fan.add(at(wheel, 0, -0.04, 0));
    for (const a of [-1, 1]) for (const b of [-1, 1]) fan.add(at(cyl(0.05, 0.05, 0.05, M.steel, 16), a * 0.36, -0.035, b * (W / 2 - 0.24)));
    const home = { lid: [0, 0, 0], board: [0, 0.1, 0], imu: [-0.62, 0.0, 0], house: [0, 0, 0], camera: [lx, -0.24, 0], fan: [fx, -0.25, 0] };
    for (const k in home) parts[k].position.set(...home[k]);
    g.userData = { parts, home, wheel }; return g;
  };

  /* ---------- quadcopter, module slung underneath; nose at +X ---------- */
  S.quad = ({ accent = 0xf0a30a, module = true } = {}) => {
    const g = new T.Group(), spin = [], ac = P({ color: accent, roughness: 0.4, clearcoat: 0.5 });
    const hull = mesh(new T.SphereGeometry(0.5, 40, 24), M.shell); hull.scale.set(1.35, 0.42, 0.8); g.add(hull);
    const can = mesh(new T.SphereGeometry(0.4, 32, 20), M.black); can.scale.set(1.0, 0.45, 0.72); g.add(at(can, 0.22, 0.09, 0));
    const stripe = mesh(new T.SphereGeometry(0.503, 40, 24, 0, Math.PI * 2, 1.35, 0.13), ac); stripe.scale.set(1.35, 0.42, 0.8); g.add(stripe);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const a = Math.atan2(sz * 0.95, sx * 1.0), len = 1.2, arm = cyl(0.045, 0.06, len, M.carbon, 20); arm.rotation.z = Math.PI / 2; const h = new T.Group(); h.rotation.y = -a; h.add(at(arm, 0.3 + len / 2, 0, 0)); arm.rotation.z = -Math.PI / 2;
      const m = new T.Group(); m.add(cyl(0.12, 0.12, 0.16, M.black)); m.add(at(cyl(0.125, 0.125, 0.03, ac), 0, 0.05, 0)); const pr = new T.Group();
      for (const f of [0, Math.PI]) { const b = mesh(new T.BoxGeometry(0.62, 0.012, 0.085), M.black); b.geometry.translate(0.33, 0, 0); b.rotation.set(0.18, f, 0, "YXZ"); pr.add(b); }
      const disc = new T.Mesh(new T.CircleGeometry(0.64, 40), new T.MeshBasicMaterial({ color: 0x20242a, transparent: true, opacity: 0.09, side: T.DoubleSide, depthWrite: false })); disc.rotation.x = -Math.PI / 2;
      m.add(at(pr, 0, 0.12, 0), at(disc, 0, 0.12, 0)); h.add(at(m, 1.5, 0.05, 0)); spin.push([pr, sx * sz]); g.add(h);
    }
    for (const z of [-1, 1]) { for (const xx of [-0.35, 0.35]) { const l = cyl(0.022, 0.022, 0.52, M.carbon, 12); l.rotation.x = -z * 0.35; g.add(at(l, xx, -0.36, z * 0.4)); } const s = cyl(0.028, 0.028, 1.2, M.carbon, 12); s.rotation.z = Math.PI / 2; g.add(at(s, 0, -0.6, z * 0.49)); }
    let mod = null; if (module) { mod = S.module({ detail: false }); mod.scale.setScalar(0.31); g.add(at(mod, 0, -0.27, 0)); }
    g.userData = { spin, mod }; g.userData.tick = (dt) => { if (!S.reduce) for (const [p, d] of spin) p.rotation.y += dt * 32 * d; }; return g;
  };
  S.satellite = () => {
    const g = new T.Group(); g.add(box(0.5, 0.6, 0.5, M.foil)); const dish = mesh(new T.SphereGeometry(0.3, 32, 12, 0, Math.PI * 2, 0, 1.0), new T.MeshPhysicalMaterial({ color: 0xf4f4f2, roughness: 0.5, side: T.DoubleSide })); dish.rotation.x = 0; g.add(at(dish, 0, -0.62, 0)); g.add(at(cyl(0.015, 0.015, 0.4, M.steel), 0, -0.45, 0));
    for (const s of [-1, 1]) { g.add(at(cyl(0.02, 0.02, 0.3, M.steel), s * 0.35, 0, 0)); g.children.at(-1).rotation.z = Math.PI / 2; for (let i = 0; i < 3; i++) g.add(at(box(0.46, 0.03, 0.62, M.panel, 0.01), s * (0.72 + i * 0.5), 0, 0)); }
    g.rotation.set(0.35, 0.3, 0.12); return g;
  };
  S.jammer = () => {
    const g = new T.Group(), red = P({ color: 0xe23a22, roughness: 0.5 }), wh = P({ color: 0xf4f2ee, roughness: 0.6 }), h = 3.2;
    const leg = (x1, z1, x2, z2, y1, y2, m) => { const a = new T.Vector3(x1, y1, z1), b = new T.Vector3(x2, y2, z2), o = cyl(0.035, 0.035, a.distanceTo(b), m, 8); o.position.copy(a).lerp(b, 0.5); o.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), b.sub(a).normalize()); g.add(o); };
    const w = (t) => 0.65 * (1 - t) + 0.12, c = [[1, 1], [1, -1], [-1, -1], [-1, 1]], n = 5;
    for (let i = 0; i < n; i++) { const a = i / n, b = (i + 1) / n, m = i % 2 ? wh : red; for (let k = 0; k < 4; k++) { const p = c[k], q = c[(k + 1) % 4]; leg(p[0] * w(a), p[1] * w(a), p[0] * w(b), p[1] * w(b), a * h, b * h, m); leg(p[0] * w(a), p[1] * w(a), q[0] * w(b), q[1] * w(b), a * h, b * h, m); leg(p[0] * w(b), p[1] * w(b), q[0] * w(b), q[1] * w(b), b * h, b * h, m); } }
    g.add(at(cyl(0.05, 0.05, 0.9, red), 0, h + 0.4, 0)); g.add(at(mesh(new T.SphereGeometry(0.12, 20, 14), red), 0, h + 0.9, 0)); return g;
  };
  S.studio = (scene, renderer, k = 0.8) => { const p = new T.PMREMGenerator(renderer); scene.environment = p.fromScene(new T.RoomEnvironment(), 0.04).texture; scene.environmentIntensity = k; };
  /* ---------- fixed-wing VTOL (nose at +X), for VPS Flagship ---------- */
  const foil = (chord, span, th = 0.13) => {
    const n = 24, yt = (x) => 5 * th * (0.2969 * Math.sqrt(x) - 0.126 * x - 0.3516 * x * x + 0.2843 * x ** 3 - 0.1036 * x ** 4), s = new T.Shape(), px = (i) => 0.5 * (1 + Math.cos((Math.PI * i) / n));
    for (let i = 0; i <= n; i++) { const x = px(i); i ? s.lineTo(chord * (0.5 - x), yt(x) * chord) : s.moveTo(chord * (0.5 - x), yt(x) * chord); }
    for (let i = n - 1; i > 0; i--) { const x = px(i); s.lineTo(chord * (0.5 - x), -yt(x) * chord); }
    const g = new T.ExtrudeGeometry(s, { depth: span, bevelEnabled: false }); g.translate(0, 0, -span / 2); g.computeVertexNormals(); return g;
  };
  S.vtol = ({ accent = 0xf0a30a } = {}) => {
    const g = new T.Group(), ac = P({ color: accent, roughness: 0.4, clearcoat: 0.5 }), pts = [], spin = [];
    for (let i = 0; i <= 40; i++) { const t = i / 40, r = t < 0.24 ? 0.25 * Math.sqrt(1 - ((0.24 - t) / 0.24) ** 2) : t < 0.6 ? 0.25 : 0.25 - 0.17 * ((t - 0.6) / 0.4) ** 1.3; pts.push(new T.Vector2(Math.max(r, 0.001), 1.5 - t * 2.9)); }
    const fus = mesh(new T.LatheGeometry(pts, 40), new T.MeshPhysicalMaterial({ color: 0xf1f1ee, roughness: 0.4, clearcoat: 0.6, side: T.DoubleSide })); fus.rotation.z = -Math.PI / 2; g.add(fus);
    const can = mesh(new T.SphereGeometry(0.2, 32, 16), M.black); can.scale.set(1.7, 0.55, 0.75); g.add(at(can, 0.85, 0.16, 0)); g.add(at(mesh(foil(0.78, 4.4), M.shell), 0.08, 0.2, 0));
    const prop = (r) => { const p = new T.Group(); for (const f of [0, Math.PI]) { const b = mesh(new T.BoxGeometry(r, 0.01, 0.07), M.black); b.geometry.translate(r / 2, 0, 0); b.rotation.set(0.18, f, 0, "YXZ"); p.add(b); } p.add(cyl(0.04, 0.04, 0.05, M.steel, 16)); spin.push([p, 1]); return p; };
    for (const s of [-1, 1]) {
      g.add(at(mesh(foil(0.8, 0.34, 0.135), ac), 0.08, 0.2, 1.95 * s)); const boom = cyl(0.035, 0.035, 2.9, M.carbon, 16); boom.rotation.z = Math.PI / 2; g.add(at(boom, -0.17, 0.12, 1.15 * s));
      for (const x of [1, -1.2]) { g.add(at(cyl(0.08, 0.08, 0.14, M.black), x, 0.21, 1.15 * s)); g.add(at(prop(0.44), x, 0.31, 1.15 * s)); }
      const fin = foil(0.46, 0.55); fin.rotateX(-Math.PI / 2); fin.translate(0, 0.275, 0); g.add(at(mesh(fin, M.shell), -1.55, 0.13, 1.15 * s));
    }
    g.add(at(mesh(foil(0.42, 2.42), M.shell), -1.58, 0.15, 0)); const push = new T.Group(); push.rotation.z = Math.PI / 2; push.add(prop(0.42)); g.add(at(push, -1.5, 0, 0));
    const mod = S.module({ detail: false }); mod.scale.setScalar(0.27); g.add(at(mod, 0.15, -0.3, 0)); g.userData = { mod, spin, tick: (dt) => { if (!S.reduce) for (const [p] of spin) p.rotation.y += dt * 32; } }; return g;
  };
  /* one still render of a model as a transparent PNG, for product pictures */
  S.snap = (jobs) => {
    const c = document.createElement("canvas"), r = new T.WebGLRenderer({ canvas: c, antialias: true, alpha: true, preserveDrawingBuffer: true }); r.toneMapping = T.ACESFilmicToneMapping; r.shadowMap.enabled = true; r.shadowMap.type = T.PCFSoftShadowMap;
    const sc = new T.Scene(); S.studio(sc, r, 0.9); const k = new T.DirectionalLight(0xffffff, 2.4); k.position.set(4, 8, 5); k.castShadow = true; k.shadow.mapSize.set(1024, 1024); Object.assign(k.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4 }); k.shadow.normalBias = 0.02; const under = new T.DirectionalLight(0xffffff, 1.4); under.position.set(2, -5, 5); sc.add(k, under);
    for (const { el, obj, az, elv, dist, fov = 26, look = [0, 0, 0] } of jobs) {
      const w = 1200, h = Math.round(w / (el.dataset.ratio || 1.5)); r.setSize(w, h, false); sc.add(obj); const cam = new T.PerspectiveCamera(fov, w / h, 0.1, 60), l = new T.Vector3(...look);
      cam.position.set(dist * Math.cos(elv) * Math.sin(az), dist * Math.sin(elv), dist * Math.cos(elv) * Math.cos(az)).add(l); cam.lookAt(l); r.render(sc, cam); el.src = c.toDataURL("image/png"); sc.remove(obj);
    }
    r.dispose(); r.forceContextLoss();
  };
  return S;
})();

/* ---------- line drawings for the three in-house layers. Colours come from CSS: --l line, --f fill, --k accent ---------- */
Stride.art = {
  mech: () => { let fins = ""; for (let i = 0; i < 9; i++) { const y = 92 + i * 27, k = 26 - Math.abs(i - 4) * 6; fins += `<path d="M${236 + k} ${y}L${262 + k} ${200 + (i - 4) * 27}H470" />`; }
    return `<svg viewBox="0 0 760 400" role="img" aria-label="Drawing of the module seen from below: lens, cooling fins and fan"><g fill="none" stroke="var(--l)" stroke-width="2"><rect x="90" y="60" width="580" height="280" rx="14" fill="var(--f)" /><g class="draw">${fins}</g><rect x="494" y="84" width="154" height="232" rx="6" /><circle cx="571" cy="200" r="62" /><circle cx="571" cy="200" r="38" />${Array.from({ length: 24 }, (_, i) => { const a = i / 24 * 6.283; return `<path d="M${571 + 42 * Math.cos(a)} ${200 + 42 * Math.sin(a)}L${571 + 58 * Math.cos(a + .2)} ${200 + 58 * Math.sin(a + .2)}" />`; }).join("")}<circle cx="168" cy="200" r="50" /><circle cx="168" cy="200" r="36" fill="var(--k)" />${[[78, 96], [78, 304], [682, 96], [682, 304]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="17" fill="var(--f)" /><circle cx="${x}" cy="${y}" r="7" />`).join("")}<path d="M90 372H670M90 362v20M670 362v20" stroke="var(--k)" /></g></svg>`; },
  pcb: () => { const r = Stride.rand(11); let t = "", v = ""; for (let i = 0; i < 15; i++) { const y = 92 + i * 15.5, d = r() > .5 ? 1 : -1, y2 = Math.max(46, Math.min(354, y + d * (20 + r() * 60))), x = 460 + r() * 60, e = 600 + r() * 90; t += `<path d="M446 ${y}H${x}L${x + Math.abs(y2 - y)} ${y2}H${Math.max(e, x + Math.abs(y2 - y) + 14)}" />`; v += `<circle cx="${Math.max(e, x + Math.abs(y2 - y) + 14)}" cy="${y2}" r="5" />`; const x3 = 300 - r() * 60, y3 = Math.max(46, Math.min(354, y - d * (20 + r() * 60))), e3 = Math.min(90 + r() * 80, x3 - Math.abs(y3 - y) - 14); t += `<path d="M314 ${y}H${x3}L${x3 - Math.abs(y3 - y)} ${y3}H${e3}" />`; v += `<circle cx="${e3}" cy="${y3}" r="5" />`; }
    return `<svg viewBox="0 0 760 400" role="img" aria-label="Drawing of the carrier board: processor, traces and connectors"><g fill="none" stroke="var(--l)" stroke-width="2"><rect x="40" y="24" width="680" height="352" rx="12" fill="var(--f)" /><g class="draw">${t}</g><g fill="var(--f)">${v}</g><rect x="314" y="76" width="132" height="248" rx="6" fill="var(--f)" /><rect x="336" y="156" width="88" height="88" rx="4" fill="var(--k)" stroke="none" /></g></svg>`; },
  match: () => { const r = Stride.rand(5), pts = Array.from({ length: 17 }, () => [70 + r() * 220, 80 + r() * 240]); const field = (x) => `<g transform="translate(${x} 0)"><rect x="40" y="50" width="280" height="300" fill="var(--f)" /><path d="M40 140L320 96M40 262L320 226M128 50L160 350M236 50L252 350M40 318C130 300 210 340 320 300" /></g>`;
    return `<svg viewBox="0 0 760 400" role="img" aria-label="Drawing of landmarks in the live camera view matched to the stored map"><g fill="none" stroke="var(--l)" stroke-width="2">${field(0)}${field(400)}<g class="draw" stroke="var(--k)" stroke-width="1.5">${pts.map(([x, y]) => `<path d="M${x} ${y}L${x + 400} ${y}" />`).join("")}</g>${pts.map(([x, y]) => `<path d="M${x - 7} ${y}h14M${x} ${y - 7}v14M${x + 393} ${y}h14M${x + 400} ${y - 7}v14" stroke-width="3" />`).join("")}</g></svg>`; },
};
document.querySelectorAll("[data-art]").forEach((e) => { e.innerHTML = Stride.art[e.dataset.art](); });

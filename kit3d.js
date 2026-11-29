/* ============================================================
   EDTU · kit 3D compartido
   Lo que todos los juegos 3D nuevos repiten: escena de Three.js,
   sonidos, récords, menú de inicio y de fin, avisos, marcador y
   el botón lateral del mouse para volver al selector.
   Cada juego carga primero three.min.js (r128) y después este archivo.
   ============================================================ */
(function () {
  const K = {};
  K.$ = id => document.getElementById(id);

  /* ---------- récords (localStorage puede fallar: siempre con try) ---------- */
  K.leer = clave => { try { return parseInt(localStorage.getItem(clave) || "0", 10) || 0; } catch (e) { return 0; } };
  K.guardar = (clave, v) => { try { localStorage.setItem(clave, String(v)); } catch (e) {} };

  /* ---------- sonidos con el sintetizador del navegador ---------- */
  let audio = null;
  K.tono = (f, d, tipo, vol, subida) => {
    try {
      if (!audio) audio = new (window.AudioContext || window.webkitAudioContext)();
      const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime;
      o.type = tipo || "square"; o.frequency.setValueAtTime(f, t);
      if (subida) o.frequency.exponentialRampToValueAtTime(f * subida, t + d);
      g.gain.setValueAtTime(vol || 0.07, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      o.connect(g); g.connect(audio.destination); o.start(t); o.stop(t + d);
    } catch (e) {}
  };
  K.fanfarria = () => [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => K.tono(f, 0.14, "triangle", 0.07), i * 90));

  /* ---------- estilos comunes ---------- */
  K.estilo = (acento) => {
    const a = acento || "#0cf", s = document.createElement("style");
    s.textContent = `
*{box-sizing:border-box;margin:0;padding:0;-webkit-tap-highlight-color:transparent}
html,body{height:100%;overflow:hidden;font-family:"Segoe UI",system-ui,sans-serif;user-select:none;background:#02030a;color:#eaf6ff}
canvas.k3d{display:block;touch-action:none}
#hud{position:absolute;top:12px;left:16px;right:16px;display:flex;justify-content:space-between;align-items:flex-start;pointer-events:none;font-weight:900;font-size:20px;text-shadow:0 0 10px #000}
#hud .dorado{color:#ffd12e;text-shadow:0 0 10px #ffd12e} #hud .rojo{color:#ff3b5c} #hud .acento{color:${a};text-shadow:0 0 10px ${a}}
#aviso{position:absolute;top:28%;left:0;right:0;text-align:center;font-size:30px;font-weight:900;pointer-events:none;opacity:0}
#menu,#fin{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;background:rgba(2,3,10,.88);text-align:center;padding:20px;z-index:10}
#fin{display:none;background:rgba(2,3,10,.74)}
#menu h1,#fin h1{font-size:38px;letter-spacing:4px;color:#fff;text-shadow:0 0 6px #fff,0 0 18px ${a},0 0 40px ${a}}
#menu p,#fin p{margin:14px 0 22px;line-height:1.6;font-size:16px;max-width:480px;color:#cfdcea}
#menu button,#fin button{cursor:pointer;padding:16px 42px;border-radius:14px;border:2px solid ${a};background:rgba(0,0,0,.6);color:#fff;font-size:20px;font-weight:900;letter-spacing:2px;box-shadow:0 0 14px ${a}}
.k-stats{margin-top:18px;color:#ffd12e;font-weight:800}
.k-teclas{margin-top:10px;color:#9aa;font-size:13px;line-height:1.6;max-width:520px}`;
    document.head.appendChild(s);
  };

  /* ---------- escena de Three.js ---------- */
  K.escena = (o) => {
    o = o || {};
    const render = new THREE.WebGLRenderer({ antialias: true });
    render.setPixelRatio(Math.min(2, devicePixelRatio));
    render.domElement.className = "k3d";
    document.body.insertBefore(render.domElement, document.body.firstChild);
    const escena = new THREE.Scene();
    escena.background = new THREE.Color(o.fondo != null ? o.fondo : 0x02030a);
    if (o.niebla) escena.fog = new THREE.Fog(o.fondo != null ? o.fondo : 0x02030a, o.niebla[0], o.niebla[1]);
    const fov = o.fov || 60;
    const cam = new THREE.PerspectiveCamera(fov, 1, 0.05, o.lejos || 300);
    escena.add(new THREE.HemisphereLight(0xdfe6ff, o.suelo || 0x202030, o.amb != null ? o.amb : 0.8));
    const sol = new THREE.DirectionalLight(0xffffff, o.sol != null ? o.sol : 0.65); sol.position.set(4, 12, 6); escena.add(sol);
    function ajustar() { const w = innerWidth, h = innerHeight; render.setSize(w, h); cam.aspect = w / h; cam.fov = w < h ? Math.min(90, fov * 1.35) : fov; cam.updateProjectionMatrix(); }
    addEventListener("resize", ajustar); ajustar();
    return { render, escena, cam, sol };
  };

  /* ---------- bucle con tiempo real (dt en segundos) ---------- */
  K.bucle = (fn, dibujar) => {
    let ultimo = performance.now(), cuadros = 0;
    (function cuadro() {
      requestAnimationFrame(cuadro);
      const ahora = performance.now(), dt = Math.min(0.05, (ahora - ultimo) / 1000); ultimo = ahora;
      fn(dt);
      if (dibujar) dibujar();
      if (avisoT > 0) { avisoT -= dt; const a = K.$("aviso"); if (a) a.style.opacity = Math.min(1, avisoT * 2); }
      if (++cuadros === 20) window.__listo = true;
    })();
  };

  /* ---------- aviso grande en el centro ---------- */
  let avisoT = 0;
  K.aviso = (texto, color, seg) => {
    let a = K.$("aviso"); if (!a) { a = document.createElement("div"); a.id = "aviso"; document.body.appendChild(a); }
    a.textContent = texto; a.style.color = color || "#fff"; a.style.textShadow = "0 0 16px " + (color || "#0cf"); avisoT = seg || 1.4;
  };

  /* ---------- marcador de arriba: K.hud(["vidas","puntos","nivel"]) crea spans con esos ids ---------- */
  K.hud = (ids, clases) => {
    const h = document.createElement("div"); h.id = "hud";
    ids.forEach((id, i) => { const s = document.createElement("span"); s.id = id; if (clases && clases[i]) s.className = clases[i]; h.appendChild(s); });
    document.body.appendChild(h);
  };
  K.pon = (id, txt) => { const e = K.$(id); if (e) e.textContent = txt; };

  /* ---------- pantallas de inicio y de fin ---------- */
  K.pantallas = (o) => {
    const m = document.createElement("div"); m.id = "menu";
    m.innerHTML = "<h1>" + o.titulo + "</h1><p>" + o.texto + "</p><button id='empezar'>" + (o.boton || "JUGAR") + "</button>" +
      (o.teclas ? "<div class='k-teclas'>" + o.teclas + "</div>" : "") + "<div class='k-stats' id='kStats'></div>";
    const f = document.createElement("div"); f.id = "fin";
    f.innerHTML = "<h1 id='finT'></h1><p id='finP'></p><button id='otra'>" + (o.otra || "OTRA VEZ") + "</button>";
    document.body.appendChild(m); document.body.appendChild(f);
    const empezar = () => { m.style.display = "none"; f.style.display = "none"; o.alEmpezar(); };
    K.$("empezar").onclick = empezar; K.$("otra").onclick = empezar;
    addEventListener("keydown", e => { if (f.style.display === "flex" && (e.key === " " || e.key === "Enter")) { e.preventDefault(); empezar(); } });
    K.$("kStats").textContent = o.stats ? o.stats() : "";
    K.finJuego = (titulo, texto) => { K.$("finT").textContent = titulo; K.$("finP").textContent = texto; f.style.display = "flex"; };
  };

  /* ---------- convertir pantalla -> punto en un plano 3D ---------- */
  const ray = new THREE.Raycaster(), v2 = new THREE.Vector2(), hit = new THREE.Vector3();
  K.alPlano = (e, cam, plano) => { v2.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1); ray.setFromCamera(v2, cam); return ray.ray.intersectPlane(plano, hit) ? hit.clone() : null; };
  K.rayo = (e, cam) => { v2.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1); ray.setFromCamera(v2, cam); return ray; };

  /* ---------- teclas apretadas ---------- */
  K.tecla = {};
  addEventListener("keydown", e => { const k = e.key.toLowerCase(); K.tecla[k] = true; if (k.startsWith("arrow") || k === " ") e.preventDefault(); });
  addEventListener("keyup", e => { K.tecla[e.key.toLowerCase()] = false; });
  K.ejes = () => ({ x: (K.tecla.arrowright || K.tecla.d ? 1 : 0) - (K.tecla.arrowleft || K.tecla.a ? 1 : 0), y: (K.tecla.arrowup || K.tecla.w ? 1 : 0) - (K.tecla.arrowdown || K.tecla.s ? 1 : 0) });

  /* ---------- material de neón y chispas ---------- */
  K.neon = (col, brillo) => new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: brillo != null ? brillo : 0.45, roughness: 0.45 });
  const geoChispa = new THREE.BoxGeometry(0.12, 0.12, 0.12);
  K.chispas = [];
  K.explota = (escena, pos, col, n, fuerza) => { for (let i = 0; i < (n || 14); i++) { const m = new THREE.Mesh(geoChispa, new THREE.MeshBasicMaterial({ color: col })); m.position.copy(pos); escena.add(m); const f = fuerza || 6; K.chispas.push({ m, escena, v: new THREE.Vector3((Math.random() - 0.5) * f, Math.random() * f, (Math.random() - 0.5) * f), vida: 0.7 }); } };
  K.moverChispas = (dt) => { K.chispas.forEach(c => { c.vida -= dt; c.v.y -= 12 * dt; c.m.position.addScaledVector(c.v, dt); }); K.chispas = K.chispas.filter(c => { if (c.vida <= 0) { c.escena.remove(c.m); return false; } return true; }); };

  /* ---------- botón lateral del mouse: avisa a EDTU para volver atrás ---------- */
  ["mousedown", "mouseup", "auxclick"].forEach(ev => {
    document.addEventListener(ev, e => {
      if (e.button === 3 || e.button === 4) { e.preventDefault(); e.stopPropagation();
        if (ev === "mouseup" && e.button === 3) { try { window.parent.postMessage({ edtuAtras: 1 }, "*"); } catch (x) {} } }
    }, true);
  });

  window.K = K;
})();

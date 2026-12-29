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
      /* arrancar / reintentar con el botón A del mando cuando hay un menú a la vista */
      if (K._empezarMando && K.boton(0)) {
        const mv = K._menu && K._menu.style.display !== "none", fv = K._fin && K._fin.style.display === "flex";
        if (mv || fv) K._empezarMando();
      }
      K.pad.antes = K.pad.botones; /* para que K.boton() detecte el próximo apretón */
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
    K._empezarMando = empezar; K._menu = m; K._fin = f; /* para arrancar con el botón A del mando */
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
  /* ---------- mando (joystick): llega desde juegos.html por postMessage (edtuPad) ---------- */
  K.pad = { ejes: [0, 0, 0, 0], botones: [], antes: [] };
  addEventListener("message", e => {
    const d = e.data;
    if (!d || !d.edtuPad) return;
    K.pad.ejes = d.axes || [0, 0, 0, 0];
    K.pad.botones = d.buttons || [];
    K.pad.std = !!d.std;
  });
  /* ¿se acaba de apretar este botón del mando? (0=A, 1=B, 2=X, 3=Y, en mando estándar) */
  K.boton = n => !!(K.pad.botones[n] && !K.pad.antes[n]);
  /* ¿está apretado ahora mismo? */
  K.apretado = n => !!K.pad.botones[n];
  const zona = v => Math.abs(v) < 0.18 ? 0 : v; /* zona muerta del joystick */

  K.ejes = () => {
    let x = (K.tecla.arrowright || K.tecla.d ? 1 : 0) - (K.tecla.arrowleft || K.tecla.a ? 1 : 0);
    let y = (K.tecla.arrowup || K.tecla.w ? 1 : 0) - (K.tecla.arrowdown || K.tecla.s ? 1 : 0);
    if (!x && !y && K.palancaXY) return { x: K.palancaXY.x, y: K.palancaXY.y };
    if (!x && !y) { const px = zona(K.pad.ejes[0] || 0), py = zona(K.pad.ejes[1] || 0); if (px || py) return { x: px, y: -py }; }
    return { x, y };
  };

  /* ---------- material de neón y chispas ---------- */
  K.neon = (col, brillo) => new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: brillo != null ? brillo : 0.45, roughness: 0.45 });
  const geoChispa = new THREE.BoxGeometry(0.12, 0.12, 0.12);
  K.chispas = [];
  K.explota = (escena, pos, col, n, fuerza) => { for (let i = 0; i < (n || 14); i++) { const m = new THREE.Mesh(geoChispa, new THREE.MeshBasicMaterial({ color: col })); m.position.copy(pos); escena.add(m); const f = fuerza || 6; K.chispas.push({ m, escena, v: new THREE.Vector3((Math.random() - 0.5) * f, Math.random() * f, (Math.random() - 0.5) * f), vida: 0.7 }); } };
  K.moverChispas = (dt) => { K.chispas.forEach(c => { c.vida -= dt; c.v.y -= 12 * dt; c.m.position.addScaledVector(c.v, dt); }); K.chispas = K.chispas.filter(c => { if (c.vida <= 0) { c.escena.remove(c.m); return false; } return true; }); };

  /* ---------- muñeco 3D (zombis, vaqueros, ninjas...). Mira hacia -z ---------- */
  K.persona = (o) => {
    o = o || {};
    const g = new THREE.Group(), mat = c => new THREE.MeshLambertMaterial({ color: c });
    const piel = mat(o.piel != null ? o.piel : 0xf0c8a0), ropa = mat(o.ropa != null ? o.ropa : 0x3b7bff), pant = mat(o.pantalon != null ? o.pantalon : 0x333344);
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.7, 0.35), ropa); torso.position.y = 1.05; g.add(torso);
    const cabeza = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.42, 0.42), piel); cabeza.position.y = 1.65; g.add(cabeza);
    const miembro = (w, h, m, x, y) => { const piv = new THREE.Group(); piv.position.set(x, y, 0); const p = new THREE.Mesh(new THREE.BoxGeometry(w, h, w), m); p.position.y = -h / 2; piv.add(p); g.add(piv); return piv; };
    const brazoI = miembro(0.18, 0.65, ropa, -0.4, 1.38), brazoD = miembro(0.18, 0.65, ropa, 0.4, 1.38);
    const piernaI = miembro(0.22, 0.7, pant, -0.15, 0.7), piernaD = miembro(0.22, 0.7, pant, 0.15, 0.7);
    [-0.1, 0.1].forEach(x => { const ojo = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.02), new THREE.MeshBasicMaterial({ color: o.ojos != null ? o.ojos : 0x111111 })); ojo.position.set(x, 1.7, -0.22); g.add(ojo); });
    g.userData = { cabeza, torso, brazoI, brazoD, piernaI, piernaD };
    return g;
  };
  K.caminar = (g, fase, amp) => { const u = g.userData, a = Math.sin(fase) * (amp != null ? amp : 0.6); u.piernaI.rotation.x = a; u.piernaD.rotation.x = -a; u.brazoI.rotation.x = -a * 0.8; u.brazoD.rotation.x = a * 0.8; };

  /* ---------- mira en el centro de la pantalla ---------- */
  K.mira = (color) => {
    const c = color || "#fff", m = document.createElement("div"); m.id = "mira";
    m.style.cssText = "position:absolute;left:50%;top:50%;width:26px;height:26px;margin:-13px 0 0 -13px;border:2px solid " + c + ";border-radius:50%;pointer-events:none;z-index:4;box-shadow:0 0 6px #000";
    m.innerHTML = "<div style='position:absolute;left:50%;top:50%;width:4px;height:4px;margin:-2px;background:" + c + ";border-radius:50%'></div>";
    document.body.appendChild(m); return m;
  };

  /* ---------- barras (vida, energía...) debajo del marcador ---------- */
  K.barra = (id, color, etiqueta) => {
    let c = K.$("barras"); if (!c) { c = document.createElement("div"); c.id = "barras"; c.style.cssText = "position:absolute;top:44px;left:16px;display:flex;flex-direction:column;gap:5px;pointer-events:none;z-index:3"; document.body.appendChild(c); }
    const b = document.createElement("div"); b.style.cssText = "width:170px;height:13px;border-radius:6px;background:rgba(0,0,0,.55);border:1px solid rgba(255,255,255,.3);overflow:hidden;position:relative";
    b.innerHTML = "<div id='" + id + "' style='height:100%;width:100%;background:" + color + ";box-shadow:0 0 8px " + color + "'></div>" + (etiqueta ? "<span style='position:absolute;left:6px;top:-1px;font-size:10px;font-weight:900;color:#fff;text-shadow:0 0 3px #000'>" + etiqueta + "</span>" : "");
    c.appendChild(b);
  };
  K.llenar = (id, f) => { const e = K.$(id); if (e) e.style.width = Math.max(0, Math.min(1, f)) * 100 + "%"; };

  /* ---------- palanca táctil: un dedo en la mitad izquierda mueve (se suma a K.ejes) ---------- */
  K.palancaXY = null;
  K.palanca = () => {
    const base = document.createElement("div"), bola = document.createElement("div");
    base.style.cssText = "position:absolute;width:110px;height:110px;border-radius:50%;border:2px solid rgba(255,255,255,.35);background:rgba(255,255,255,.06);display:none;pointer-events:none;z-index:6";
    bola.style.cssText = "position:absolute;left:35px;top:35px;width:40px;height:40px;border-radius:50%;background:rgba(255,255,255,.4)";
    base.appendChild(bola); document.body.appendChild(base);
    let id = null, cx = 0, cy = 0;
    addEventListener("pointerdown", e => { if (e.pointerType !== "touch" || id !== null || e.clientX > innerWidth * 0.45 || e.target.tagName === "BUTTON") return; id = e.pointerId; cx = e.clientX; cy = e.clientY; base.style.display = "block"; base.style.left = cx - 55 + "px"; base.style.top = cy - 55 + "px"; K.palancaXY = { x: 0, y: 0 }; });
    addEventListener("pointermove", e => { if (e.pointerId !== id) return; let dx = e.clientX - cx, dy = e.clientY - cy; const d = Math.hypot(dx, dy), m = 45; if (d > m) { dx *= m / d; dy *= m / d; } bola.style.left = 35 + dx + "px"; bola.style.top = 35 + dy + "px"; K.palancaXY = { x: dx / m, y: -dy / m }; });
    const suelta = e => { if (e.pointerId !== id) return; id = null; base.style.display = "none"; K.palancaXY = null; };
    addEventListener("pointerup", suelta); addEventListener("pointercancel", suelta);
  };
  /* el dedo que maneja la palanca no debe disparar */
  K.esPalanca = e => e.pointerType === "touch" && e.clientX < innerWidth * 0.45;
  K.tactil = matchMedia("(pointer:coarse)").matches;

  /* ---------- botón grande para el celular (solo aparece en pantallas táctiles) ---------- */
  K.botonTactil = (txt, alApretar, alSoltar, abajo, derecha) => {
    const b = document.createElement("button"); b.textContent = txt;
    b.style.cssText = "position:absolute;bottom:" + (abajo || 24) + "px;right:" + (derecha || 24) + "px;width:78px;height:78px;border-radius:50%;border:2px solid rgba(255,255,255,.5);background:rgba(0,0,0,.35);color:#fff;font-size:26px;z-index:7;touch-action:none;display:" + (K.tactil ? "block" : "none");
    b.addEventListener("pointerdown", e => { e.preventDefault(); e.stopPropagation(); alApretar && alApretar(); });
    if (alSoltar) { b.addEventListener("pointerup", alSoltar); b.addEventListener("pointercancel", alSoltar); }
    document.body.appendChild(b); return b;
  };

  /* ---------- cámara en primera persona: puntero bloqueado en PC, arrastrar el dedo (mitad derecha) en el celu ---------- */
  K.mirar = (o) => {
    o = o || {};
    const s = { yaw: o.yaw || 0, pitch: 0, sens: o.sens || 0.0022, bloq: false, max: o.max || 1.3 };
    const lienzo = document.querySelector("canvas.k3d");
    const tope = () => { s.pitch = Math.max(-s.max, Math.min(s.max, s.pitch)); };
    s.bloquear = () => { if (K.tactil) return; try { const p = lienzo.requestPointerLock(); if (p && p.catch) p.catch(() => {}); } catch (e) {} };
    lienzo.addEventListener("mousedown", () => { if (!s.bloq && (!o.activo || o.activo())) s.bloquear(); });
    document.addEventListener("pointerlockchange", () => { s.bloq = document.pointerLockElement === lienzo; if (!s.bloq && o.alSoltar) o.alSoltar(); });
    addEventListener("mousemove", e => { if (!s.bloq && !(e.buttons & 1)) return; const f = s.sens * (o.zoom ? o.zoom() : 1); s.yaw -= e.movementX * f; s.pitch -= e.movementY * f; tope(); });
    let dedo = null, px = 0, py = 0;
    addEventListener("pointerdown", e => { if (e.pointerType !== "touch" || dedo !== null || e.clientX < innerWidth * 0.45 || e.target.tagName === "BUTTON") return; dedo = e.pointerId; px = e.clientX; py = e.clientY; });
    addEventListener("pointermove", e => { if (e.pointerId !== dedo) return; const f = 0.005 * (o.zoom ? o.zoom() : 1); s.yaw -= (e.clientX - px) * f; s.pitch -= (e.clientY - py) * f; tope(); px = e.clientX; py = e.clientY; });
    const suelta = e => { if (e.pointerId === dedo) dedo = null; }; addEventListener("pointerup", suelta); addEventListener("pointercancel", suelta);
    /* joystick DERECHO del mando gira la cámara (llamar s.mando(dt) en el bucle) */
    s.mando = (dt) => { const zx = v => Math.abs(v) < 0.2 ? 0 : v; const rx = zx(K.pad.ejes[2] || 0), ry = zx(K.pad.ejes[3] || 0); const vel = 2.6 * (o.zoom ? o.zoom() : 1); if (rx) s.yaw -= rx * vel * dt; if (ry) { s.pitch -= ry * vel * dt; tope(); } };
    s.aplicar = (cam, pos) => { if (pos) cam.position.copy(pos); cam.rotation.set(s.pitch, s.yaw, 0, "YXZ"); };
    s.adelante = () => new THREE.Vector3(-Math.sin(s.yaw), 0, -Math.cos(s.yaw));
    s.derecha = () => new THREE.Vector3(Math.cos(s.yaw), 0, -Math.sin(s.yaw));
    return s;
  };

  /* ---------- botón lateral del mouse: avisa a EDTU para volver atrás ---------- */
  ["mousedown", "mouseup", "auxclick"].forEach(ev => {
    document.addEventListener(ev, e => {
      if (e.button === 3 || e.button === 4) { e.preventDefault(); e.stopPropagation();
        if (ev === "mouseup" && e.button === 3) { try { window.parent.postMessage({ edtuAtras: 1 }, "*"); } catch (x) {} } }
    }, true);
  });

  window.K = K;
})();

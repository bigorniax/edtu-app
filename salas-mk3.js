// ============================================================
//  Salas online de MK3: un relevo de WebSocket dentro del servidor de EDTU.
//  Cada sala tiene un código de 6 números. El servidor solo reparte mensajes:
//  lo que manda un jugador les llega a todos los demás de la misma sala.
//  Aguanta muchos jugadores (pensado para un curso entero, 15-40 por sala).
// ============================================================
const { WebSocketServer } = require("ws");

const MAX_POR_SALA = 40;
const MAX_MENSAJE = 16 * 1024;

function iniciarSalas(server) {
  const wss = new WebSocketServer({ server, path: "/mk3-red", maxPayload: MAX_MENSAJE });
  const salas = new Map(); // código -> { jugadores: Map(id -> {ws, pres, orden}), host: id, n }

  const lista = (sala) => [...sala.jugadores.entries()].map(([id, j]) => Object.assign({}, j.pres, { id, host: id === sala.host }));
  const aTodos = (sala, msg, menos) => { const txt = typeof msg === "string" ? msg : JSON.stringify(msg); for (const [id, j] of sala.jugadores) if (id !== menos && j.ws.readyState === 1) j.ws.send(txt); };
  const avisaPresencia = (sala) => aTodos(sala, { t: "pres", lista: lista(sala) });

  function sacar(ws) {
    const sala = ws.sala && salas.get(ws.sala); if (!sala) return;
    const j = sala.jugadores.get(ws.id); if (!j || j.ws !== ws) return;
    sala.jugadores.delete(ws.id);
    if (!sala.jugadores.size) { salas.delete(ws.sala); return; }
    if (sala.host === ws.id) {
      // el anfitrión se fue: el que llegó primero pasa a ser el nuevo anfitrión
      const nuevo = [...sala.jugadores.entries()].sort((a, b) => a[1].orden - b[1].orden)[0][0];
      sala.host = nuevo; const jn = sala.jugadores.get(nuevo); if (jn.ws.readyState === 1) jn.ws.send(JSON.stringify({ t: "eresHost" }));
    }
    avisaPresencia(sala);
  }

  wss.on("connection", (ws) => {
    ws.vivo = true; ws.on("pong", () => { ws.vivo = true; });
    ws.on("message", (data) => {
      let m; try { m = JSON.parse(data); } catch (e) { return; }
      if (m.t === "hola") {
        const cod = String(m.sala || "").replace(/\D/g, "").slice(0, 6), id = String(m.id || "").slice(0, 40);
        if (cod.length !== 6 || !id) return ws.send(JSON.stringify({ t: "error", motivo: "codigo" }));
        let sala = salas.get(cod);
        if (!sala) {
          if (!m.crear) return ws.send(JSON.stringify({ t: "nosala" }));
          sala = { jugadores: new Map(), host: id, n: 0 }; salas.set(cod, sala);
        }
        if (sala.echados && sala.echados.has(id)) return ws.send(JSON.stringify({ t: "echado" }));
        if (sala.jugadores.size >= MAX_POR_SALA && !sala.jugadores.has(id)) return ws.send(JSON.stringify({ t: "llena" }));
        const antes = sala.jugadores.get(id); if (antes && antes.ws !== ws) { try { antes.ws.close(); } catch (e) {} }
        ws.sala = cod; ws.id = id;
        sala.jugadores.set(id, { ws, pres: m.pres || {}, orden: antes ? antes.orden : sala.n++ });
        if (m.crear && !sala.jugadores.has(sala.host)) sala.host = id;
        ws.send(JSON.stringify({ t: "dentro", host: sala.host === id }));
        avisaPresencia(sala);
        return;
      }
      const sala = ws.sala && salas.get(ws.sala); if (!sala) return;
      if (m.t === "pres") { const j = sala.jugadores.get(ws.id); if (j) { j.pres = m.pres || {}; avisaPresencia(sala); } return; }
      if (m.t === "echar") {
        // solo el anfitrión puede sacar a alguien
        if (sala.host !== ws.id) return; const id = String(m.id || ""); if (!id || id === ws.id) return;
        (sala.echados = sala.echados || new Set()).add(id);
        const j = sala.jugadores.get(id); if (j) { try { j.ws.send(JSON.stringify({ t: "echado" })); } catch (e) {} sacar(j.ws); setTimeout(() => { try { j.ws.close(); } catch (e) {} }, 300); }
        return;
      }
      if (m.t === "b") aTodos(sala, JSON.stringify({ t: "b", ev: m.ev, p: m.p }), ws.id);
    });
    ws.on("close", () => sacar(ws));
    ws.on("error", () => sacar(ws));
  });

  // cada 20 s: se sacan las conexiones muertas (celular apagado, wifi cortado)
  const latido = setInterval(() => {
    for (const ws of wss.clients) { if (!ws.vivo) { try { ws.terminate(); } catch (e) {} sacar(ws); continue; } ws.vivo = false; try { ws.ping(); } catch (e) {} }
  }, 20000);
  wss.on("close", () => clearInterval(latido));
  return { wss, salas };
}

module.exports = { iniciarSalas };

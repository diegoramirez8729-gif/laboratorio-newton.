(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

  // Navegación entre los tres experimentos.
  document.querySelectorAll(".tab").forEach((tab) => {
    tab.addEventListener("click", () => {
      document.querySelectorAll(".tab").forEach((item) => {
        item.classList.remove("active");
        item.setAttribute("aria-selected", "false");
      });
      document.querySelectorAll(".panel").forEach((panel) => panel.classList.remove("active"));
      tab.classList.add("active");
      tab.setAttribute("aria-selected", "true");
      $("panel-" + tab.dataset.tab).classList.add("active");
      resizeCanvases();
    });
  });

  function setupCanvas(id) {
    const canvas = $(id);
    const ctx = canvas.getContext("2d");
    let width = 0, height = 0, dpr = 1;

    function resize() {
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = rect.width;
      height = rect.height;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function clear() {
      ctx.clearRect(0, 0, width, height);
    }

    function track() {
      const y = height * 0.72;
      ctx.strokeStyle = "#9fb4c5";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(22, y);
      ctx.lineTo(width - 22, y);
      ctx.stroke();
      ctx.strokeStyle = "#d7e1e9";
      ctx.lineWidth = 1;
      for (let x = 30; x < width - 20; x += 22) {
        ctx.beginPath();
        ctx.moveTo(x, y + 5);
        ctx.lineTo(x + 9, y + 12);
        ctx.stroke();
      }
      return y;
    }

    function cart(x, y, color, label, scale = 1) {
      const w = 62 * scale, h = 34 * scale;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.roundRect(x - w / 2, y - h, w, h, 7);
      ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,.85)";
      ctx.fillRect(x - w / 2 + 8 * scale, y - h + 7 * scale, w - 16 * scale, 5 * scale);
      ctx.fillStyle = "#34495e";
      ctx.beginPath(); ctx.arc(x - 18 * scale, y, 7 * scale, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(x + 18 * scale, y, 7 * scale, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#fff";
      ctx.font = `700 ${10 * scale}px Arial`;
      ctx.textAlign = "center";
      ctx.fillText(label, x, y - 12 * scale);
    }

    function arrow(x1, y1, x2, y2, color, text) {
      const angle = Math.atan2(y2 - y1, x2 - x1);
      const head = 9;
      ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x2, y2);
      ctx.lineTo(x2 - head * Math.cos(angle - Math.PI / 6), y2 - head * Math.sin(angle - Math.PI / 6));
      ctx.lineTo(x2 - head * Math.cos(angle + Math.PI / 6), y2 - head * Math.sin(angle + Math.PI / 6));
      ctx.closePath(); ctx.fill();
      if (text) {
        ctx.font = "700 11px Arial"; ctx.textAlign = "center";
        ctx.fillText(text, (x1 + x2) / 2, y1 - 9);
      }
    }

    return { canvas, ctx, get width() { return width; }, get height() { return height; }, resize, clear, track, cart, arrow };
  }

  const canvases = {
    inercia: setupCanvas("canvas-inercia"),
    dinamica: setupCanvas("canvas-dinamica"),
    accion: setupCanvas("canvas-accion")
  };

  function resizeCanvases() {
    Object.values(canvases).forEach(c => c.resize());
    drawAll();
  }
  window.addEventListener("resize", resizeCanvases);

  // PRIMERA LEY: fuerza aplicada durante un intervalo breve; después fuerza neta cero.
  const inertia = {
    x: 0, v: 0, mass: 5, force: 10, friction: false,
    running: false, pushing: false, pushTime: 0, last: 0, raf: 0
  };

  function resetInertia() {
    cancelAnimationFrame(inertia.raf);
    inertia.x = 0; inertia.v = 0; inertia.running = false; inertia.pushing = false;
    inertia.pushTime = 0;
    $("inercia-estado").textContent = "En reposo";
    $("inercia-velocidad").textContent = "0.00 m/s";
    $("inercia-fuerza-neta").textContent = "0 N";
    $("inercia-start").textContent = "Aplicar fuerza";
    drawInertia();
  }

  function drawInertia() {
    const c = canvases.inercia; if (!c.width) return;
    c.clear(); const y = c.track();
    const x = 48 + inertia.x;
    c.cart(clamp(x, 34, c.width - 34), y, "#2879b9", "CARRO");
    if (inertia.pushing && Math.abs(inertia.force) > 0) {
      const direction = Math.sign(inertia.force);
      c.arrow(x + direction * 42, y - 55, x + direction * 92, y - 55, "#ed9840", `${inertia.force} N`);
    } else if (Math.abs(inertia.v) > .02) {
      c.arrow(x, y - 55, x + 52 * Math.sign(inertia.v), y - 55, "#2879b9", "v");
    }
  }

  function inertiaFrame(timestamp) {
    if (!inertia.running) return;
    const dt = Math.min((timestamp - inertia.last) / 1000 || 0, .04);
    inertia.last = timestamp;

    if (inertia.pushing) {
      const a = inertia.force / inertia.mass;
      inertia.v += a * dt;
      inertia.pushTime -= dt;
      if (inertia.pushTime <= 0) {
        inertia.pushing = false;
        $("inercia-fuerza-neta").textContent = inertia.friction ? "Fricción" : "0 N";
      }
    } else if (inertia.friction && Math.abs(inertia.v) > 0) {
      const decel = 1.2;
      inertia.v -= Math.sign(inertia.v) * decel * dt;
      if (Math.sign(inertia.v) !== Math.sign(inertia.v + Math.sign(inertia.v) * decel * dt) || Math.abs(inertia.v) < .015) inertia.v = 0;
    }

    inertia.x += inertia.v * 35 * dt;
    const maxX = Math.max(0, canvases.inercia.width - 96);
    if (inertia.x > maxX) { inertia.x = maxX; inertia.v = 0; }
    if (inertia.x < 0) { inertia.x = 0; inertia.v = 0; }

    $("inercia-velocidad").textContent = `${inertia.v.toFixed(2)} m/s`;
    $("inercia-estado").textContent = Math.abs(inertia.v) < .015 ? "En reposo" : (inertia.pushing ? "Acelerando" : "Movimiento constante");
    drawInertia();
    inertia.raf = requestAnimationFrame(inertiaFrame);
  }

  $("inercia-masa").addEventListener("input", e => {
    inertia.mass = Number(e.target.value);
    $("inercia-masa-out").textContent = `${inertia.mass} kg`;
  });
  $("inercia-fuerza").addEventListener("input", e => {
    inertia.force = Number(e.target.value);
    $("inercia-fuerza-out").textContent = `${inertia.force} N`;
  });
  $("inercia-friccion").addEventListener("change", e => { inertia.friction = e.target.checked; });
  $("inercia-start").addEventListener("click", () => {
    if (inertia.running) return;
    if (Math.abs(inertia.force) < .001) {
      $("inercia-estado").textContent = "Fuerza cero: no cambia su movimiento";
      return;
    }
    inertia.running = true; inertia.pushing = true; inertia.pushTime = .65;
    $("inercia-fuerza-neta").textContent = `${inertia.force} N`;
    inertia.last = performance.now();
    inertia.raf = requestAnimationFrame(inertiaFrame);
  });
  $("inercia-pause").addEventListener("click", () => {
    inertia.running = false; cancelAnimationFrame(inertia.raf);
    $("inercia-estado").textContent = "Pausado";
  });
  $("inercia-reset").addEventListener("click", resetInertia);

  // SEGUNDA LEY: aceleración constante F/m, integrando velocidad y posición.
  const dynamics = { x: 0, v: 0, distance: 0, mass: 10, force: 20, running: false, last: 0, raf: 0 };
  function updateDynamicsReadout() {
    const a = dynamics.force / dynamics.mass;
    $("dinamica-masa-out").textContent = `${dynamics.mass} kg`;
    $("dinamica-fuerza-out").textContent = `${dynamics.force} N`;
    $("dinamica-aceleracion").innerHTML = `${a.toFixed(2)} <small>m/s²</small>`;
    $("dinamica-procedimiento").textContent = `a = F / m = ${dynamics.force} / ${dynamics.mass}`;
  }
  function drawDynamics() {
    const c = canvases.dinamica; if (!c.width) return;
    c.clear(); const y = c.track();
    const x = 48 + dynamics.x;
    c.cart(clamp(x, 34, c.width - 34), y, "#2879b9", "CARRO");
    if (dynamics.force > 0) c.arrow(x + 40, y - 54, x + 100, y - 54, "#ed9840", `${dynamics.force} N`);
  }
  function dynamicsFrame(timestamp) {
    if (!dynamics.running) return;
    const dt = Math.min((timestamp - dynamics.last) / 1000 || 0, .04);
    dynamics.last = timestamp;
    const a = dynamics.force / dynamics.mass;
    dynamics.v += a * dt;
    const dx = dynamics.v * dt;
    dynamics.x += dx * 35;
    dynamics.distance += Math.abs(dx);
    const maxX = Math.max(0, canvases.dinamica.width - 96);
    if (dynamics.x >= maxX || dynamics.force === 0) {
      dynamics.x = Math.min(dynamics.x, maxX);
      if (dynamics.x >= maxX) dynamics.running = false;
    }
    $("dinamica-velocidad").textContent = `${dynamics.v.toFixed(2)} m/s`;
    $("dinamica-distancia").textContent = `${dynamics.distance.toFixed(2)} m`;
    drawDynamics();
    if (dynamics.running) dynamics.raf = requestAnimationFrame(dynamicsFrame);
  }
  function resetDynamics() {
    dynamics.running = false; cancelAnimationFrame(dynamics.raf);
    dynamics.x = 0; dynamics.v = 0; dynamics.distance = 0;
    $("dinamica-velocidad").textContent = "0.00 m/s";
    $("dinamica-distancia").textContent = "0.00 m";
    $("dinamica-start").textContent = "Iniciar movimiento";
    drawDynamics();
  }
  $("dinamica-masa").addEventListener("input", e => { dynamics.mass = Number(e.target.value); updateDynamicsReadout(); });
  $("dinamica-fuerza").addEventListener("input", e => { dynamics.force = Number(e.target.value); updateDynamicsReadout(); });
  $("dinamica-start").addEventListener("click", () => {
    if (dynamics.running) return;
    if (dynamics.force <= 0) return;
    dynamics.running = true; dynamics.last = performance.now();
    dynamics.raf = requestAnimationFrame(dynamicsFrame);
  });
  $("dinamica-pause").addEventListener("click", () => { dynamics.running = false; cancelAnimationFrame(dynamics.raf); });
  $("dinamica-reset").addEventListener("click", resetDynamics);

  // TERCERA LEY: fuerzas de interacción iguales y opuestas; aceleraciones F/m.
  const action = { xA: 0, xB: 0, vA: 0, vB: 0, massA: 5, massB: 10, force: 20, running: false, last: 0, raf: 0 };
  function updateActionReadout() {
    $("accion-masa-a-out").textContent = `${action.massA} kg`;
    $("accion-masa-b-out").textContent = `${action.massB} kg`;
    $("accion-fuerza-out").textContent = `${action.force} N`;
    $("accion-fa").textContent = `${action.force} N →`;
    $("accion-fb").textContent = `← ${action.force} N`;
    $("accion-aa").textContent = `${(action.force / action.massA).toFixed(2)} m/s²`;
    $("accion-ab").textContent = `${(action.force / action.massB).toFixed(2)} m/s²`;
  }
  function drawAction() {
    const c = canvases.accion; if (!c.width) return;
    c.clear(); const y = c.track();
    const center = c.width / 2;
    const ax = center - 48 + action.xA;
    const bx = center + 48 + action.xB;
    c.cart(clamp(ax, 34, c.width - 34), y, "#2879b9", "A", .9);
    c.cart(clamp(bx, 34, c.width - 34), y, "#8265c7", "B", .9);
    if (action.running || Math.abs(action.vA) + Math.abs(action.vB) > .01) {
      c.arrow(ax + 2, y - 57, ax - 44, y - 57, "#ed9840", `${action.force} N`);
      c.arrow(bx - 2, y - 57, bx + 44, y - 57, "#ed9840", `${action.force} N`);
    } else {
      c.arrow(center - 8, y - 57, center - 52, y - 57, "#ed9840", `${action.force} N`);
      c.arrow(center + 8, y - 57, center + 52, y - 57, "#ed9840", `${action.force} N`);
    }
  }
  function actionFrame(timestamp) {
    if (!action.running) return;
    const dt = Math.min((timestamp - action.last) / 1000 || 0, .04);
    action.last = timestamp;
    action.vA += (-action.force / action.massA) * dt;
    action.vB += (action.force / action.massB) * dt;
    action.xA += action.vA * dt * 35;
    action.xB += action.vB * dt * 35;
    const limit = Math.max(20, canvases.accion.width * .34);
    if (Math.abs(action.xA) > limit || Math.abs(action.xB) > limit) action.running = false;
    drawAction();
    if (action.running) action.raf = requestAnimationFrame(actionFrame);
  }
  function resetAction() {
    action.running = false; cancelAnimationFrame(action.raf);
    action.xA = 0; action.xB = 0; action.vA = 0; action.vB = 0;
    drawAction();
  }
  $("accion-masa-a").addEventListener("input", e => { action.massA = Number(e.target.value); updateActionReadout(); });
  $("accion-masa-b").addEventListener("input", e => { action.massB = Number(e.target.value); updateActionReadout(); });
  $("accion-fuerza").addEventListener("input", e => { action.force = Number(e.target.value); updateActionReadout(); drawAction(); });
  $("accion-start").addEventListener("click", () => {
    if (action.running) return;
    action.running = true; action.last = performance.now();
    action.raf = requestAnimationFrame(actionFrame);
  });
  $("accion-pause").addEventListener("click", () => { action.running = false; cancelAnimationFrame(action.raf); });
  $("accion-reset").addEventListener("click", resetAction);

  function drawAll() { drawInertia(); drawDynamics(); drawAction(); }
  updateDynamicsReadout();
  updateActionReadout();
  resizeCanvases();
  resetInertia();
  resetDynamics();
  resetAction();
})();

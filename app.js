(() => {
  const TARGET = 603;
  const MIN_ACCURACY = 25;       // abaikan titik GPS yang terlalu meleset
  const START_SPEED_KMH = 3.0;   // mulai saat gerak terdeteksi
  const el = id => document.getElementById(id);
  const ui = {
    gpsDot:el("gpsDot"), gpsStatus:el("gpsStatus"), distance:el("distance"),
    progressBar:el("progressBar"), progressPct:el("progressPct"), timer:el("timer"),
    runStatus:el("runStatus"), speed:el("speed"), accuracy:el("accuracy"),
    start:el("startBtn"), reset:el("resetBtn"), resultTag:el("resultTag"),
    resultTime:el("resultTime"), resultDistance:el("resultDistance"), resultDate:el("resultDate")
  };

  let mode = "idle"; // idle, arming, running, finished
  let startPoint = null, previousPoint = null, distance = 0;
  let startedAt = 0, elapsed = 0, lastGoodAt = 0;
  let gpsReady = false, lastSpeed = 0, timerFrame = null;
  let positions = [];

  const formatTime = ms => {
    const t = Math.max(0, ms);
    const minutes = Math.floor(t / 60000);
    const seconds = Math.floor((t % 60000) / 1000);
    const millis = Math.floor(t % 1000);
    return `${String(minutes).padStart(2,"0")}:${String(seconds).padStart(2,"0")}.${String(millis).padStart(3,"0")}`;
  };

  function setGps(active, label) {
    ui.gpsStatus.textContent = label;
    ui.gpsDot.parentElement.classList.toggle("active", active);
  }

  function render() {
    ui.distance.textContent = distance.toFixed(1);
    const pct = Math.min(100, distance / TARGET * 100);
    ui.progressBar.style.width = pct + "%";
    ui.progressPct.textContent = Math.floor(pct) + "%";
    ui.speed.innerHTML = `${lastSpeed.toFixed(1)} <small>km/j</small>`;
    ui.timer.textContent = formatTime(mode === "running" ? performance.now() - startedAt : elapsed);
  }

  function saveResult() {
    const result = { time: elapsed, distance: distance, date: new Date().toLocaleString("id-ID") };
    try { localStorage.setItem("dragTimerV2Last", JSON.stringify(result)); } catch (_) {}
    showResult(result);
  }

  function showResult(result) {
    ui.resultTag.textContent = "SELESAI";
    ui.resultTime.textContent = formatTime(result.time);
    ui.resultDistance.textContent = `${result.distance.toFixed(1)} m`;
    ui.resultDate.textContent = result.date;
  }

  function loadResult() {
    try {
      const data = JSON.parse(localStorage.getItem("dragTimerV2Last") || "null");
      if (data) showResult(data);
    } catch (_) {}
  }

  function finishRun() {
    if (mode !== "running") return;
    distance = TARGET;
    elapsed = performance.now() - startedAt;
    mode = "finished";
    cancelAnimationFrame(timerFrame);
    ui.runStatus.textContent = "603 meter tercapai — hasil tersimpan.";
    ui.start.textContent = "START LAGI";
    ui.start.disabled = false;
    ui.reset.disabled = false;
    saveResult();
    render();
  }

  function onPosition(p) {
    gpsReady = true;
    setGps(true, "GPS AKTIF");
    ui.accuracy.innerHTML = `${Math.round(p.accuracy)} <small>m</small>`;
    lastSpeed = p.speed != null && Number.isFinite(p.speed) ? p.speed * 3.6 : 0;

    if (p.accuracy > MIN_ACCURACY) {
      ui.runStatus.textContent = `GPS kurang akurat (${Math.round(p.accuracy)} m). Menunggu sinyal lebih baik…`;
      return;
    }

    const point = { lat:p.lat, lon:p.lon };
    if (mode === "arming") {
      // Simpan titik diam sebagai patokan. Start timer setelah gerak terdeteksi.
      if (!startPoint) {
        startPoint = point;
        previousPoint = point;
        ui.runStatus.textContent = "Siap. Mulai bergerak untuk menjalankan timer.";
      } else {
        const step = DragGPS.distanceMeters(previousPoint, point);
        const displacement = DragGPS.distanceMeters(startPoint, point);
        const inferredSpeed = step > 0.8 ? step : 0;
        if (lastSpeed >= START_SPEED_KMH || (inferredSpeed >= 1.5 && displacement >= 2.5)) {
          mode = "running";
          startedAt = performance.now();
          previousPoint = point;
          ui.runStatus.textContent = "RUNNING — menuju 603 meter";
          tick();
        } else if (displacement > 8) {
          // Jika GPS bergeser saat motor diam, geser titik awal perlahan.
          startPoint = point;
          previousPoint = point;
        } else {
          previousPoint = point;
        }
      }
    } else if (mode === "running") {
      const step = DragGPS.distanceMeters(previousPoint, point);
      const dt = lastGoodAt ? (Date.now() - lastGoodAt) / 1000 : 0;
      // Filter loncatan GPS yang tidak masuk akal, tetapi jangan menambah jarak saat sinyal buruk.
      if (step < 35 && (dt <= 0 || step / Math.max(dt, 0.5) < 70)) {
        distance += step;
        previousPoint = point;
        lastGoodAt = Date.now();
        if (distance >= TARGET) finishRun();
      } else {
        previousPoint = point;
        lastGoodAt = Date.now();
      }
    }
    render();
  }

  function tick() {
    if (mode !== "running") return;
    render();
    timerFrame = requestAnimationFrame(tick);
  }

  function start() {
    if (mode === "running" || mode === "arming") return;
    distance = 0; elapsed = 0; startPoint = null; previousPoint = null;
    lastGoodAt = 0; lastSpeed = 0; positions = [];
    mode = "arming";
    ui.start.disabled = true;
    ui.start.textContent = "MENUNGGU GERAK";
    ui.reset.disabled = false;
    ui.runStatus.textContent = "Mengaktifkan GPS presisi tinggi…";
    setGps(false, "MENCARI GPS");
    const ok = DragGPS.start(onPosition, message => {
      setGps(false, "GPS ERROR");
      ui.runStatus.textContent = message;
      ui.start.disabled = false;
      ui.start.textContent = "COBA LAGI";
      mode = "idle";
    });
    if (!ok) {
      mode = "idle";
      ui.start.disabled = false;
    }
  }

  function reset() {
    DragGPS.stop();
    cancelAnimationFrame(timerFrame);
    mode = "idle"; distance = 0; elapsed = 0; startPoint = null; previousPoint = null;
    lastGoodAt = 0; lastSpeed = 0; gpsReady = false;
    setGps(false, "GPS OFF");
    ui.accuracy.innerHTML = '-- <small>m</small>';
    ui.runStatus.textContent = "Tekan START untuk mengaktifkan GPS";
    ui.start.disabled = false; ui.start.textContent = "START";
    ui.reset.disabled = true;
    render();
  }

  ui.start.addEventListener("click", start);
  ui.reset.addEventListener("click", reset);
  window.addEventListener("pagehide", () => DragGPS.stop());
  loadResult();
  render();

  if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
    window.addEventListener("load", () => navigator.serviceWorker.register("./sw.js").catch(() => {}));
  }
})();

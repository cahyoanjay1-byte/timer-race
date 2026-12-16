/* GPS helper: browser geolocation, no internet/API required. */
window.DragGPS = (() => {
  let watchId = null;
  let callback = null;
  let latest = null;

  function start(onPosition, onError) {
    if (!("geolocation" in navigator)) {
      onError?.("Perangkat/browser tidak mendukung GPS.");
      return false;
    }
    if (watchId !== null) return true;
    callback = onPosition;
    watchId = navigator.geolocation.watchPosition(
      position => {
        latest = {
          lat: position.coords.latitude,
          lon: position.coords.longitude,
          accuracy: position.coords.accuracy,
          speed: position.coords.speed
        };
        callback?.(latest);
      },
      error => {
        const messages = {
          1: "Izin lokasi ditolak. Aktifkan izin lokasi untuk browser.",
          2: "Sinyal lokasi belum tersedia. Coba di area terbuka.",
          3: "GPS terlalu lama merespons. Coba lagi."
        };
        onError?.(messages[error.code] || "GPS mengalami kendala.");
      },
      { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 }
    );
    return true;
  }

  function stop() {
    if (watchId !== null) navigator.geolocation.clearWatch(watchId);
    watchId = null;
  }

  function getLatest() { return latest; }

  function distanceMeters(a, b) {
    const rad = value => value * Math.PI / 180;
    const R = 6371000;
    const dLat = rad(b.lat - a.lat);
    const dLon = rad(b.lon - a.lon);
    const x = Math.sin(dLat/2)**2 +
      Math.cos(rad(a.lat))*Math.cos(rad(b.lat))*Math.sin(dLon/2)**2;
    return 2 * R * Math.atan2(Math.sqrt(x), Math.sqrt(1-x));
  }

  return { start, stop, getLatest, distanceMeters };
})();

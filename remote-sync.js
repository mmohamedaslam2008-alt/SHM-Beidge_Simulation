(() => {
  // mobile-alert.html-ல போட்ட அதே Firebase DB URL இங்கேயும் போடுங்க (முடிவில் / இல்லாமல்):
  const DB_URL = "https://shm-bridge-simulation-default-rtdb.asia-southeast1.firebasedatabase.app/:null";
  const LOCAL_KEY = "shm_telemetry_latest";
  const F0 = 20.0;
  const remoteOn = !DB_URL.includes("YOUR-PROJECT-ID");

  const num = (v) =>
    v === null || v === undefined || v === "" || typeof v === "boolean" || !Number.isFinite(Number(v))
      ? null
      : Number(v);

  function normalizePayload(input) {
    const d = input && typeof input === "object" ? input : { freq: input };
    let freq = num(d.freq);
    const givenShi = num(d.shi);
    if (freq === null && givenShi !== null) {
      freq = F0 * Math.sqrt(Math.max(givenShi, 0) / 100);
    }
    if (freq === null || freq < 0) return null;

    const stiffness = num(d.stiffness) ?? (freq / F0) ** 2;
    const shi = givenShi ?? Math.min(stiffness * 100, 100);
    const shift = num(d.shift) ?? ((freq - F0) / F0) * 100;
    const status =
      d.status ||
      (shi < 65
        ? "CRITICAL ALERT"
        : shi >= 95
        ? "HEALTHY"
        : shi >= 80
        ? "MINOR SHIFT"
        : "MODERATE DAMAGE");

    const message =
      d.message ||
      (shi < 65
        ? "Critical resonance drop detected. Inspect bridge immediately!"
        : shi >= 95
        ? "Baseline 20.0 Hz locked. Structural stiffness optimal."
        : shi >= 80
        ? "Minor frequency shift. Monitoring continues."
        : "Noticeable stiffness reduction. Structural check advised.");

    return {
      freq: Number(freq.toFixed(2)),
      stiffness: Number(stiffness.toFixed(4)),
      shi: Number(shi.toFixed(2)),
      shift: Number(shift.toFixed(2)),
      status,
      message,
      timestamp: num(d.timestamp) ?? Date.now()
    };
  }

  async function syncTelemetry(input) {
    const payload = normalizePayload(input);
    if (!payload) return;

    try {
      localStorage.setItem(LOCAL_KEY, JSON.stringify(payload));
    } catch (_) {}

    if (remoteOn) {
      try {
        await Promise.all([
          fetch(`${DB_URL}/shm/latest.json`, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload)
          }),
          fetch(`${DB_URL}/shm/frequency.json`, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload.freq)
          })
        ]);
      } catch (_) {}
    }
  }

  // app.js அல்லது index.html-ல இருந்து எளிதாக அழைக்க:
  window.pushShmTelemetry = syncTelemetry;
  window.remoteSync = { push: syncTelemetry, normalize: normalizePayload };

  // app.js-ல window.setBridgeFreq / setFrequency மாதிரி ஏதாவது இருந்தால் தானாக hook செய்ய:
  const hookNames = ["setBridgeFreq", "setFrequency", "updateTelemetry", "onFreqChange"];
  for (const fnName of hookNames) {
    const existing = window[fnName];
    if (typeof existing === "function" && !existing.__shmHooked) {
      const wrapped = function (...args) {
        const res = existing.apply(this, args);
        syncTelemetry(args[0]);
        return res;
      };
      wrapped.__shmHooked = true;
      window[fnName] = wrapped;
    }
  }
})();

// mi-scale-discover.js
// Temporary discovery script: publishes one MQTT message per BLE
// advertisement that carries service_data for UUID 0x181B (Body
// Composition service used by the Mi Body Composition Scale 2).
// Use to capture the scale's MAC and confirm payload shape.

let CONFIG = {
  topic: "mi-scale/discover",
  rssi_thr: -95,
};

function b(s, i)   { return s.charCodeAt(i) & 0xFF; }
function u16(s, i) { return b(s, i) | (b(s, i + 1) << 8); }
function toHex(s) {
  let o = "";
  for (let i = 0; i < s.length; i++) {
    let h = b(s, i).toString(16);
    o += (h.length === 1 ? "0" : "") + h;
  }
  return o;
}

function onScan(result, ev) {
  if (ev !== BLE.Scanner.SCAN_RESULT) return;
  if (!result || !result.addr) return;
  if (typeof result.rssi === "number" && result.rssi < CONFIG.rssi_thr) return;
  let sd = result.service_data;
  if (!sd) return;
  // check both common key variants
  let payload = sd["181b"] || sd["0x181b"] || sd["181B"] || sd["0x181B"];
  if (!payload) return;

  let msg = {
    addr: result.addr,
    rssi: result.rssi,
    local_name: result.local_name || null,
    sd_key: sd["181b"] ? "181b" : (sd["0x181b"] ? "0x181b" : (sd["181B"] ? "181B" : "0x181B")),
    sd_hex: toHex(payload),
    sd_len: payload.length,
    flags_le: payload.length >= 2 ? u16(payload, 0) : null,
    impedance_raw: payload.length >= 11 ? u16(payload, 9) : null,
    weight_raw: payload.length >= 13 ? u16(payload, 11) : null,
  };
  MQTT.publish(CONFIG.topic, JSON.stringify(msg), 0, false);
  print("0x181B from", result.addr, "rssi", result.rssi, "hex", msg.sd_hex);
}

BLE.Scanner.Start(
  { duration_ms: BLE.Scanner.INFINITE_SCAN, active: false },
  onScan
);
print("mi-scale-discover: scanning for 0x181B advertisements");

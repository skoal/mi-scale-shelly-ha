// mi-scale-to-mqtt.js - Shelly 1PM Gen4 (Matter firmware)
// Listens for Mi Body Composition Scale 2 (XMTZC02HM / XMTZC05HM)
// advertisements, decodes weight + impedance, publishes JSON to MQTT.
// Also publishes HA MQTT-Discovery configuration topics once.
//
// Flag bits derived empirically from a real Mi scale advertisement:
//   bit 9  (0x0200) - impedance measurement complete (imp value valid)
//   bit 10 (0x0400) - weight stabilized (weight value valid)
//   bit 13 (0x2000) - impedance pass started (scale engaged bioimpedance)
//   bit 15 (0x8000) - final/cache frame (broadcast of last reading)

let CONFIG = {
  // REPLACE with your scale's BLE MAC. Use mi-scale-discover.js once,
  // step on the scale, and read the addr field from the published payload.
  mac:               "aa:bb:cc:dd:ee:ff",
  topic_state:       "mi-scale/bathroom/state",
  topic_availability:"mi-scale/bathroom/available",
  discovery_prefix:  "homeassistant",
  device_id:         "mi_scale_bathroom",
  device_name:       "Bathroom scale",
  rssi_thr:          -95,
  // User-identification gate: drop readings outside this weight range so a
  // partner/guest stepping on the scale does not pollute the owner's history
  // or recompute body-composition metrics against the wrong profile. Set to
  // a window around your own usual weight; widen or remove if you don't
  // need single-user gating.
  weight_min_kg:     50,
  weight_max_kg:     120,
};

function b(s, i)   { return s.charCodeAt(i) & 0xFF; }
function u16(s, i) { return b(s,i) | (b(s,i+1) << 8); }

function decode(sd) {
  if (!sd || sd.length < 13) return null;
  let flags = u16(sd, 0);
  let impedance_raw = u16(sd, 9);
  let weight_raw    = u16(sd, 11);

  let w_stab   = (flags & 0x0400) !== 0;
  let i_stab   = (flags & 0x0200) !== 0;
  let is_final = (flags & 0x8000) !== 0;
  let lbs      = (flags & 0x0080) !== 0;
  let jin      = (flags & 0x0020) !== 0;

  let weight_kg;
  if (lbs)      weight_kg = weight_raw / 100 * 0.45359237;
  else if (jin) weight_kg = weight_raw / 200;
  else          weight_kg = weight_raw / 200;

  return {
    weight_kg: Math.round(weight_kg * 100) / 100,
    impedance_ohm: i_stab ? impedance_raw : null,
    w_stab: w_stab, i_stab: i_stab, is_final: is_final,
    ts: { y: u16(sd,2), m: b(sd,4), d: b(sd,5),
          h: b(sd,6), mi: b(sd,7), s: b(sd,8) },
  };
}

function pad(n) { return n < 10 ? "0" + n : "" + n; }
function iso(t) {
  return t.y + "-" + pad(t.m) + "-" + pad(t.d) + "T" +
         pad(t.h) + ":" + pad(t.mi) + ":" + pad(t.s) + "Z";
}

let last_emitted_key = null;

function keyOf(d) {
  return iso(d.ts) + "|" + d.weight_kg + "|" + (d.impedance_ohm == null ? "-" : d.impedance_ohm);
}

function onScan(ev, data) {
  if (ev !== BLE.Scanner.SCAN_RESULT) return;
  if (!data || !data.addr) return;
  if (data.addr.toLowerCase() !== CONFIG.mac) return;
  if (typeof data.rssi === "number" && data.rssi < CONFIG.rssi_thr) return;

  let sd = data.service_data && data.service_data["181b"];
  if (!sd) return;

  let d = decode(sd);
  if (!d) return;
  if (!d.w_stab) return;
  // User-identification gate
  if (d.weight_kg < CONFIG.weight_min_kg || d.weight_kg > CONFIG.weight_max_kg) {
    print("skip (out of range):", d.weight_kg);
    return;
  }
  let k = keyOf(d);
  if (k === last_emitted_key) return;
  last_emitted_key = k;

  let payload = {
    weight_kg:     d.weight_kg,
    impedance_ohm: d.impedance_ohm,
    stabilized:    d.w_stab,
    impedance_stabilized: d.i_stab,
    final:         d.is_final,
    timestamp:     iso(d.ts),
    rssi:          data.rssi,
  };
  MQTT.publish(CONFIG.topic_state, JSON.stringify(payload), 0, true);
  print("pub", JSON.stringify(payload));
}

function publishDiscovery() {
  let base = CONFIG.discovery_prefix + "/sensor/" + CONFIG.device_id;
  let dev = {
    identifiers: [CONFIG.device_id],
    name: CONFIG.device_name,
    model: "Mi Body Composition Scale 2 (XMTZC02HM)",
    manufacturer: "Xiaomi",
    via_device: "shelly1pmg4-a085e3bcf5cc"
  };
  let avail = [{ topic: CONFIG.topic_availability }];

  function pub(id, cfg) {
    MQTT.publish(base + "_" + id + "/config", JSON.stringify(cfg), 0, true);
  }

  pub("weight", {
    name: "Weight",
    unique_id: CONFIG.device_id + "_weight",
    state_topic: CONFIG.topic_state,
    value_template: "{{ value_json.weight_kg }}",
    unit_of_measurement: "kg",
    device_class: "weight",
    state_class: "measurement",
    suggested_display_precision: 2,
    availability: avail,
    device: dev,
  });

  pub("impedance", {
    name: "Impedance",
    unique_id: CONFIG.device_id + "_impedance",
    state_topic: CONFIG.topic_state,
    value_template: "{{ value_json.impedance_ohm | default('', true) }}",
    unit_of_measurement: String.fromCharCode(0xCE) + String.fromCharCode(0xA9),
    state_class: "measurement",
    availability: avail,
    device: dev,
  });

  pub("rssi", {
    name: "RSSI",
    unique_id: CONFIG.device_id + "_rssi",
    state_topic: CONFIG.topic_state,
    value_template: "{{ value_json.rssi }}",
    unit_of_measurement: "dBm",
    device_class: "signal_strength",
    state_class: "measurement",
    entity_category: "diagnostic",
    availability: avail,
    device: dev,
  });

  pub("ts", {
    name: "Last reading",
    unique_id: CONFIG.device_id + "_ts",
    state_topic: CONFIG.topic_state,
    value_template: "{{ value_json.timestamp }}",
    device_class: "timestamp",
    entity_category: "diagnostic",
    availability: avail,
    device: dev,
  });
}

publishDiscovery();
MQTT.publish(CONFIG.topic_availability, "online", 0, true);

BLE.Scanner.Subscribe(onScan);
if (!BLE.Scanner.isRunning()) {
  BLE.Scanner.Start({ duration_ms: BLE.Scanner.INFINITE_SCAN, active: false });
}
print("mi-scale-to-mqtt: scanning for " + CONFIG.mac);

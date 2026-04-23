---
name: shelly-ble-scripting
description: How the Shelly Gen2+ mJS runtime exposes BLE scans and MQTT publishing, enough to build a Mi-scale gateway
type: reference
---

# Shelly BLE scripting (mJS)

**Summary**: Shelly Gen2/Gen3/Gen4 devices run an embedded JavaScript (mJS) interpreter that exposes `BLE.Scanner`, `MQTT.publish`, AES primitives (Gen3/4) and `ArrayBuffer`. Together these are enough to scan arbitrary BLE advertisements, decode them, and publish JSON to MQTT — no firmware replacement needed.

**Sources**:
- [Shelly API docs — BLE component](https://shelly-api-docs.shelly.cloud/gen2/ComponentsAndServices/BLE/)
- [ALLTERCO/shelly-script-examples — SHELLY_MJS.md](https://github.com/ALLTERCO/shelly-script-examples/blob/main/SHELLY_MJS.md)
- [ALLTERCO/shelly-script-examples — ble-pasv-mqtt-gw.shelly.js](https://github.com/ALLTERCO/shelly-script-examples/blob/main/ble/ble-pasv-mqtt-gw.shelly.js) (raw copy in `docs/raw/ble-pasv-mqtt-gw.shelly.js`)
- [Shelly forum — Bluetooth Advertisements to MQTT](https://shelly-forum.com/thread/29917-bluetooth-advertisements-to-mqtt/)

**Last updated**: 2026-04-23.

---

## Requirements

- Firmware **0.12.0-beta1 or newer** for BLE scripting (most Gen4 firmwares in 2026 are well past this).
- Device left in **WiFi/BLE mode** — not Zigbee mode. On Gen4 specifically, "Bluetooth Scan is not supported in Zigbee mode."
- The built-in Bluetooth radio must be enabled (*Settings → Bluetooth → On*). "Enable Bluetooth Gateway" is **not** required for scripts — scripts bypass that feature entirely.
- MQTT configured in the Shelly itself (*Settings → MQTT*) with the broker set to `mqtt.home.skoal.name` and appropriate credentials; `MQTT.publish()` reuses that connection.

## Scanner API

```javascript
// Start an infinite, passive scan (best for listeners that must not drain battery devices)
BLE.Scanner.Start(
  { duration_ms: BLE.Scanner.INFINITE_SCAN, active: false },
  function (result, event_name) {
    // ... one callback per scan result
  }
);

// Or use the event bus:
BLE.Scanner.Subscribe(function (ev, data) {
  if (ev !== BLE.Scanner.SCAN_RESULT) return;
  // data is the same object shape as the Start() callback
});
```

Each scan-result object has at minimum:

| field               | type     | notes                                                |
|---------------------|----------|------------------------------------------------------|
| `addr`              | string   | MAC address, lowercase, colon-separated              |
| `addr_type`         | number   | 0=public, 1=random                                    |
| `rssi`              | number   | dBm                                                   |
| `local_name`        | string   | from AD, may be empty                                 |
| `manufacturer_data` | object   | keyed by 16-bit company ID, values are hex strings    |
| `service_data`      | object   | keyed by 16-bit UUID, values are **binary strings**   |
| `advData`           | string   | full raw AD, hex — available in some firmwares        |

Passive scan (`active: false`) is preferred for listening to beaconing devices like Mi scales — it's cheaper and doesn't trigger scan-responses.

The scanner de-duplicates identical frames within a 3-second window.

## Working with payload bytes

Shelly mJS represents BLE service/manufacturer data as **binary strings** (one character per byte, `0x00–0xFF`). Handy idiom:

```javascript
function byteAt(bs, i)   { return bs.charCodeAt(i) & 0xFF; }
function u16le(bs, i)    { return byteAt(bs,i) | (byteAt(bs,i+1) << 8); }
function i16le(bs, i)    { let v = u16le(bs,i); return v >= 0x8000 ? v - 0x10000 : v; }
function toHex(bs) {
  let s = "";
  for (let i = 0; i < bs.length; i++) {
    let h = byteAt(bs,i).toString(16);
    s += (h.length === 1 ? "0" : "") + h;
  }
  return s;
}
```

Gen3/4 also expose `ArrayBuffer` and AES primitives (`shelly-api-docs` lists `AES-256-ECB`, referenced in `lora-send-encrypted-msg.shelly.js`), which you don't need for the Mi scale — its 0x181B payload is plaintext — but would need if you ever target encrypted MiBeacon v4/v5 devices.

## Publishing to MQTT

```javascript
MQTT.publish(topic, payload, qos, retain);
// e.g.
MQTT.publish("mi-scale/bathroom", JSON.stringify({ weight_kg: 72.35 }), 0, true);
```

`MQTT.publish()` only works while the Shelly is connected to its configured broker. `MQTT.isConnected()` is available if you want to gate publishes. The Shelly doesn't do Home Assistant MQTT autodiscovery for you — the `ble-pasv-mqtt-gw.shelly.js` script demonstrates how to synthesise autodiscovery config topics if that's desired.

## Reference: `ble-pasv-mqtt-gw.shelly.js`

ALLTERCO ships a ~400-line production-grade example that scans BLE, decodes Mijia thermometer, ATC/pvvx firmware variants, and BTHome v2, and forwards everything as HA MQTT-discovery sensors. **It does not include a decoder for service UUID 0x181B (body-composition)** — it only handles the Xiaomi FE95 (MiBeacon) service used by thermometers and plant sensors. That means for the scale you either extend that script or write a slimmer dedicated one. See [[shelly-mi-scale-script]] for the latter.

A local snapshot is at `docs/raw/ble-pasv-mqtt-gw.shelly.js`.

## Related pages

- [[shelly-1pm-gen4]]
- [[mi-body-composition-scale-2]]
- [[shelly-mi-scale-script]]
- [[shelly-ble-bthome-vs-scripting]]

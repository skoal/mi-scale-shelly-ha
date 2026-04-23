---
name: shelly-1pm-gen4
description: Shelly 1PM Gen4 (S4SW-001P16EU) specs and what its BLE, Zigbee and Matter radios can actually do
type: reference
---

# Shelly 1PM Gen4

**Summary**: The Shelly 1PM Gen4 (S4SW-001P16EU) is a WiFi/BLE/Zigbee/Matter relay with 16 A switching and power metering. Its BLE radio can be used as a Shelly BLU gateway, and via user scripts it can scan arbitrary BLE advertisements and publish them to MQTT.

**Sources**:
- [Shelly KB — 1PM Gen4](https://kb.shelly.cloud/knowledge-base/shelly-1pm-gen4)
- [Shelly Europe — 1PM Gen4 product page](https://www.shelly.com/products/shelly-1pm-gen4)
- [Shelly API docs — BLE component (Gen2+)](https://shelly-api-docs.shelly.cloud/gen2/ComponentsAndServices/BLE/)
- [Shelly community — 1PM mini Gen4 as BT gateway](https://community.shelly.cloud/topic/12399-1pm-mini-gen4-as-bluetooth-gateway/)

**Last updated**: 2026-04-23.

---

## Hardware at a glance

- Model: **S4SW-001P16EU** (EU variant).
- Radios: WiFi 802.11 b/g/n/ax, **Bluetooth 5.0**, Zigbee (802.15.4), Matter.
- Relay: 16 A, with embedded power metering (PM).
- BLE range: ~10 m indoors, ~30 m outdoors (source: Shelly KB).
- Generation: Gen4 — same scripting engine family as Gen2/Gen3 (see [[shelly-ble-scripting]]).

## BLE modes

The Shelly can use its BLE radio in two distinct ways. These are **not interchangeable**; they serve different audiences:

### 1. Built-in BLE gateway (for Shelly BLU only)

When you toggle *Bluetooth → Enable Bluetooth Gateway* in the Shelly UI, the device advertises itself as a **BTHome component** and forwards BLU-family advertisements (`Shelly BLU Button`, `BLU H&T`, `BLU Door/Window`, …) to whichever upstream it's paired with.

- With the **HA Shelly integration**, BLU devices show up as auto-discovered BTHome sensors in Home Assistant.
- HA community reports and the Shelly forum are consistent: **this path does not reliably work for non-Shelly BLE devices** such as Xiaomi scales, Inkbird thermometers, etc. It is not a drop-in replacement for the ESPHome `bluetooth_proxy`.

This is the hard limitation that rules out the "flip one toggle, done" approach for the Mi scale. See [[shelly-ble-bthome-vs-scripting]] for why.

### 2. User scripts via `BLE.Scanner`

Gen2/Gen3/Gen4 firmware ships an mJS scripting engine. A script can:

- Call `BLE.Scanner.Start({ duration_ms: BLE.Scanner.INFINITE_SCAN, active: false })` to begin a passive scan.
- Subscribe to `BLE.Scanner.SCAN_RESULT` events, each of which exposes `addr`, `rssi`, `local_name`, `manufacturer_data`, and **`service_data`** (keyed by 16-bit UUID).
- Decode payloads in JavaScript (Gen3/Gen4 also expose AES and `ArrayBuffer`).
- Publish anywhere via `MQTT.publish(topic, payload)` — the Shelly's main MQTT client connection is reused.

This is what makes a Mi-scale integration on the Shelly feasible without replacing firmware. See [[shelly-ble-scripting]] and [[shelly-mi-scale-script]].

**Caveat noted in the docs**: *"Bluetooth Scan is not supported on Gen 4 devices in Zigbee mode."* This is stronger than it reads. On the Gen4 **ZB firmware variant** (`app: S1PMG4ZB`), `BLE.Scanner` is **not exposed to scripts at all** — even with Zigbee disabled via `Zigbee.SetConfig`. HA's own `aioshelly_ble_integration` script fails with `Cannot read property 'isRunning' of undefined` on ZB firmware (see HA issue #148945).

**Fix**: switch to the Matter firmware variant with
```bash
curl -X POST http://<shelly>/rpc/Shelly.InstallAlt \
     -H 'Content-Type: application/json' -d '{"app":"S1PMG4"}'
```
The device reboots into the alternative image. **WiFi credentials are preserved; all other settings reset**. After the switch `BLE.Scanner.Start`, `.Subscribe`, `.isRunning`, `.INFINITE_SCAN`, `.SCAN_RESULT` are all accessible. Confirmed on this project's device 2026-04-23.

## Relevance to this project

- The 1PM Gen4's BLE radio is physically capable of receiving the Mi scale's advertisements if the device is within ~10 m of the scale.
- The scale's payload is **unencrypted** (see [[mi-body-composition-scale-2]]), so no bindkey plumbing is needed — just byte-level parsing.
- The clean integration into HA requires either (a) publishing parsed data to MQTT and defining MQTT sensors, or (b) using a separate Bluetooth proxy and the native Xiaomi BLE integration. See [[integration-options]].

## Related pages

- [[shelly-ble-scripting]]
- [[shelly-ble-bthome-vs-scripting]]
- [[mi-body-composition-scale-2]]
- [[integration-options]]

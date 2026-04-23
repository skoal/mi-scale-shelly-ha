---
name: integration-options
description: Three concrete ways to get Mi Body Composition Scale 2 data into Home Assistant, with trade-offs and a recommendation
type: project
---

# Integration options — Mi scale → Home Assistant

**Summary**: Three viable paths: a native HA Bluetooth adapter, an ESPHome Bluetooth proxy on an ESP32, or a custom Shelly 1PM Gen4 script that publishes to MQTT. The Shelly's built-in "BLE gateway" toggle alone **cannot** do this job.

**Why**: The user already owns a Shelly 1PM Gen4 (S4SW-001P16EU, `http://172.28.86.105/`), a working HA (`https://homeassistant.home.skoal.name/`) and an MQTT broker (`mqtt://mqtt.home.skoal.name/`). The question is which combination of these is the least friction for the scale.

**How to apply**: Pick based on (a) where the Shelly is physically installed vs. the bathroom, (b) appetite for writing/pasting a script, and (c) whether any other BLE sensors will want the same infrastructure later.

**Sources**: see individual linked pages.

**Last updated**: 2026-04-23.

---

## Option A — ESPHome Bluetooth proxy on an ESP32 *(recommended)*

**What you do**: Flash a €5 ESP32 dev board with ESPHome, enable `bluetooth_proxy`, place it within ~10 m of the bathroom scale. HA auto-discovers it; the existing `xiaomi_ble` integration decodes the scale's advertisements natively.

**Pros**
- Zero custom code. Weight and impedance appear in HA as entities automatically.
- Works for every future Xiaomi/BTHome sensor in that room — reusable infrastructure.
- Robust: the path is very well-travelled in the HA community.

**Cons**
- Requires ordering/owning a spare ESP32 and a USB-C power source in the bathroom.
- One more device to babysit.

**See**: [[home-assistant-xiaomi-ble]], [[mi-body-composition-scale-2]].

---

## Option B — Custom script on the Shelly 1PM Gen4 → MQTT → HA ✅ *deployed 2026-04-23*

**What you do**: Paste a ~150-line mJS script into the Shelly's *Scripts* tab. It scans for the scale's MAC, decodes the 13-byte 0x181B payload and publishes JSON to `mi-scale/<room>` on the MQTT broker. HA consumes it via an MQTT sensor (plain YAML or a Mosquitto MQTT Discovery message). As-built notes and known prerequisites: [[shelly-mi-scale-script]].

**Pros**
- No new hardware — reuses the Shelly you already have.
- All local; no third-party cloud.
- The Shelly's BT radio is already mains-powered and WiFi-connected.

**Cons**
- Requires the Shelly to be physically within ~10 m of the scale; a Shelly in the living room can't hear a scale in an upstairs bathroom.
- Custom code to maintain. The ALLTERCO reference script (`ble-pasv-mqtt-gw.shelly.js`) doesn't include a 0x181B decoder, so this is net-new JS.
- MQTT sensors in HA are more manual than the `xiaomi_ble` native integration — you define state topics, value templates, device classes yourself. Workable, just more config.
- Shelly's `BLE.Scanner` de-duplicates adverts within 3 s — fine for a scale that broadcasts for tens of seconds, but worth knowing.
- You cannot simultaneously use the Shelly 1PM Gen4 as a Zigbee coordinator *and* scan BLE (firmware limitation).

**See**: [[shelly-1pm-gen4]], [[shelly-ble-scripting]], [[shelly-mi-scale-script]].

---

## Option C — Native HA Bluetooth

**What you do**: Plug a USB Bluetooth adapter into the HA host (or use its built-in BT if it's a Pi), put HA within BLE range of the scale. The `xiaomi_ble` integration picks it up.

**Pros**
- Simplest setup if the HA box happens to be near the scale.
- No extra hardware if HA is already a Pi with BT.

**Cons**
- HA typically lives in a utility closet / server rack, not a bathroom; range is the usual blocker.
- Host BT radios often have poor antennas vs. an ESP32 with a PCB antenna.

**See**: [[home-assistant-xiaomi-ble]].

---

## What "flip a Shelly toggle" gets you

Nothing for the Mi scale. Enabling the Shelly's built-in "Bluetooth Gateway" mode only forwards Shelly BLU family devices. This is documented behaviour, reinforced by community experience. [[shelly-ble-bthome-vs-scripting]].

## Recommendation

- **If the Shelly is already installed in or next to the bathroom**: Option B is the pragmatic choice — no new hardware, one script file. The decoder is tiny because the payload is unencrypted.
- **If the Shelly is far from the scale, or you'd prefer the tidy HA-native integration**: Option A, drop an ESP32 proxy near the bathroom. This also future-proofs for any other Xiaomi sensor you might add.
- **If HA is already physically near the scale**: Option C.

In all three options, the HA entity surface ends up the same (weight + impedance). The difference is the data path and which device is responsible for staying alive.

## Related pages

- [[shelly-1pm-gen4]]
- [[shelly-ble-scripting]]
- [[shelly-ble-bthome-vs-scripting]]
- [[shelly-mi-scale-script]]
- [[mi-body-composition-scale-2]]
- [[home-assistant-xiaomi-ble]]

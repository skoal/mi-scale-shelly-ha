---
name: shelly-ble-bthome-vs-scripting
description: Why Shelly's built-in "BLE gateway" toggle is limited to Shelly BLU devices, and how scripting bypasses that
type: reference
---

# Shelly BLE: BTHome gateway vs. scripting

**Summary**: The "Enable Bluetooth Gateway" toggle in a Shelly's UI exposes the device as a **BTHome** component — a Shelly-BLU-only forwarder. For arbitrary BLE devices like Xiaomi scales, Victron MPPT trackers, Inkbird thermometers, etc., you must use the **scripting** path (`BLE.Scanner` + `MQTT.publish`) instead.

**Sources**:
- [HA community — Shelly Gen 3 Bluetooth Proxy](https://community.home-assistant.io/t/shelly-gen-3-bluetooth-proxy/804394)
- [Peyanski — Gen2 Shelly devices as HA Bluetooth Proxy](https://peyanski.com/gen2-shelly-devices-as-home-assistant-bluetooth-proxy/)
- [Shelly KB — Connecting smart Bluetooth device to a Shelly BT Home enabled device](https://kb.shelly.cloud/knowledge-base/kbsa-smart-home-automation-connecting-smart-blueto)
- [Shelly forum — BLU to MQTT scripts (template archive)](https://shelly-forum.com/thread/20395-shelly-script-blu-to-mqtt-v1-4/)

**Last updated**: 2026-04-23.

---

## The two paths

| Path                     | What it is                                                                 | Covers                            | Non-Shelly BLE?        |
|--------------------------|-----------------------------------------------------------------------------|-----------------------------------|------------------------|
| *Enable Bluetooth Gateway* | Built-in BTHome scanner/forwarder; exposed to upstream as a BTHome component | Shelly BLU (Button, H&T, DW, etc.) | ❌ Not reliably         |
| User scripts (mJS)       | `BLE.Scanner` subscribes to every AD seen; user JS handles the rest         | Anything on-air                   | ✅ Yes, by construction |

The wording in Shelly's KB is carefully "Bridge between your Shelly BLU devices and the wider Shelly ecosystem." It is **not** a general-purpose HA Bluetooth proxy. The HA community thread on Shelly Gen3 BT proxy is blunt about this:

> "They can provide Active and Passive scanning for the Shelly Blu range of devices and expose these to home assistant, but they cannot … act as generic bluetooth proxies."

Some users reported partial success proxying other devices via the Bermuda custom integration, but the behaviour is not a documented feature and shouldn't be relied on.

## Why this matters for the Mi scale

The Mi Body Composition Scale 2 broadcasts in the **Body Composition service (0x181B)**, not in BTHome or in Shelly-BLU manufacturer data. Turning on "Enable Bluetooth Gateway" in the Shelly UI will therefore **not** produce a weight sensor in HA. You need the scripting path, or a different piece of hardware acting as a real HA BT proxy (e.g. ESPHome `bluetooth_proxy` on an ESP32).

## Practical consequences

- If you want "zero code, one toggle" integration, the Shelly 1PM Gen4 alone **cannot** do it for the Mi scale.
- If you're OK writing (or copying) one Shelly script, you keep the single-device solution. See [[shelly-mi-scale-script]].
- If you'd rather have a more robust long-term BT proxy that works with any Xiaomi/BTHome/etc. device HA supports, add a cheap ESP32 flashed with ESPHome's `bluetooth_proxy`. See [[integration-options]].

## Related pages

- [[shelly-1pm-gen4]]
- [[shelly-ble-scripting]]
- [[integration-options]]

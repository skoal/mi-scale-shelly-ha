---
name: home-assistant-xiaomi-ble
description: HA's native Xiaomi BLE integration — what it supports for the Mi scale and what data source it needs
type: reference
---

# Home Assistant Xiaomi BLE integration

**Summary**: HA's built-in `xiaomi_ble` integration decodes MiBeacon and the BLE protocols used by MiScale and MiFora. Mi Scale v1 and v2 (including impedance) are supported since HA 2023.8. The integration does not care *how* the advertisement reaches HA — it just needs a Bluetooth adapter or a Bluetooth proxy that does.

**Sources**:
- [HA docs — Xiaomi BLE](https://www.home-assistant.io/integrations/xiaomi_ble/)
- [HA community — Add Xiaomi Mi Scale to Xiaomi BLE](https://community.home-assistant.io/t/add-xiaomi-mi-scale-to-xiaomi-ble/447150) (Ernst's 2023.8 announcement)
- [HA community — Impedance sensor for Mi Body Composition Scale 2](https://community.home-assistant.io/t/xiaomi-ble-integration-doesnt-have-impedance-sensor-for-mi-body-composition-scale-2/651561)
- [GitHub issue — Add support for Xiaomi Mi Smart Scales to Xiaomi BLE integration](https://github.com/home-assistant/core/issues/87791)

**Last updated**: 2026-04-23.

---

## What it supports

- MiBeacon thermometers, plant sensors (MiFlora/HHCCJCY01), door/window sensors, motion sensors — the broad Xiaomi/Mijia range.
- **Mi Scale v1** (XMTZC01HM/XMTZC04HM): weight.
- **Mi Scale v2** (XMTZC02HM/XMTZC05HM): weight **and impedance**.
- Encrypted MiBeacon v4/v5 needs a bindkey; unencrypted devices (including the body-composition scale) don't.

## Data sources it accepts

The integration is a decoder, not a radio. It ingests advertisements via whatever the HA Bluetooth stack has access to:

1. **A local BT adapter** on the HA host (USB dongle or SoC radio). The radio must be within ~10 m of the scale.
2. **ESPHome `bluetooth_proxy`** on any ESP32 — advertisements flow to HA over WiFi and are handed to `xiaomi_ble` just like local ones.
3. **MQTT is not used** by this integration. If you only have data in MQTT (e.g. published by a Shelly script), you need to use MQTT sensors instead of `xiaomi_ble`.

## Common pitfalls

- **Missing impedance**: the scale only broadcasts the stabilized+impedance frame after a brief pause. Stay on the scale until the display turns itself off.
- **Duplicate entities**: don't run both `xiaomi_ble` (ingesting the raw advertisement) and a custom MQTT sensor for the same measurement — you'll get two sets of entities that disagree about history.
- **Bluetooth range**: HA's host needs a line-of-sight-ish BT path to the scale. A bathroom on the far side of the house typically requires a nearby proxy.

## Derived metrics

The built-in integration reports raw weight (kg) and impedance (Ω). For body-composition metrics (fat %, muscle mass, bone mass, etc.) the community custom integration [`bodymiscale`](https://github.com/dckiller51/bodymiscale) computes them from `xiaomi_ble` (or MQTT) inputs plus the user's height, age and sex. Totally optional — start without it.

## Related pages

- [[mi-body-composition-scale-2]]
- [[integration-options]]

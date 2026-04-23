---
name: mi-body-composition-scale-2
description: Xiaomi Mi Body Composition Scale 2 (XMTZC02HM/XMTZC05HM) BLE advertisement format — service UUID, byte layout, flag bits and formulas
type: reference
---

# Mi Body Composition Scale 2 — BLE protocol

**Summary**: The XMTZC02HM/XMTZC05HM broadcasts unencrypted measurement data inside the standard Bluetooth SIG **Body Composition service (UUID 0x181B)**. The 13-byte payload carries a control/flags word, timestamp, impedance and weight. No pairing, no bindkey — a passive listener is all you need.

**Sources**:
- [Theengs decoder — XMTZC05HM](https://decoder.theengs.io/devices/XMTZC05HM.html)
- [wiecosystem — huami.health.scale2 protocol](https://github.com/wiecosystem/Bluetooth/blob/master/doc/devices/huami.health.scale2.md)
- [openScale wiki — Xiaomi Bluetooth Mi Scale](https://github.com/oliexdev/openScale/wiki/Xiaomi-Bluetooth-Mi-Scale)
- [ESPHome — xiaomi_miscale component](https://esphome.io/components/sensor/xiaomi_miscale/)
- [dev.to — Reading Mi Scale data with Web Bluetooth](https://dev.to/henrylim96/reading-xiaomi-mi-scale-data-with-web-bluetooth-scanning-api-1mb9)

**Last updated**: 2026-04-23.

---

## Identification

- Model number on the device label: **XMTZC02HM** (original) or **XMTZC05HM** (refresh; identical on-air protocol).
- Advertised local name: usually starts with `MIBFS` or `MI_SCALE`.
- Xiaomi internal name: `huami.health.scale2`.

The original Mi Scale (XMTZC01HM/XMTZC04HM) uses a different service (0x181D, Weight Scale) and does **not** report impedance. This page only covers the v2 body-composition variant.

## Advertisement structure

Advertisements contain a **Service Data** block keyed by UUID `0x181B`. The payload inside that service data is **13 bytes** (the 4-byte AD header Theengs references is the BLE AD structure wrapping it, so at the application level you work with 13 bytes).

| Offset | Length | Field                        | Notes                           |
|-------:|-------:|------------------------------|---------------------------------|
|      0 |      2 | Control / flags              | Little-endian, see below        |
|      2 |      2 | Year                         | Little-endian                   |
|      4 |      1 | Month                        | 1–12                            |
|      5 |      1 | Day                          | 1–31                            |
|      6 |      1 | Hour                         | 0–23                            |
|      7 |      1 | Minute                       | 0–59                            |
|      8 |      1 | Second                       | 0–59                            |
|      9 |      2 | **Impedance** (Ω)            | Little-endian, 0 if not ready   |
|     11 |      2 | **Weight** (raw)             | Little-endian, see conversion   |

(Offsets above are relative to the start of the 13-byte service-data payload, not the raw BLE frame.)

## Control bits

The first two bytes form a 16-bit flags word (LSB first). The bits you care about:

- **bit 0** — weight unit: `lbs` when set (alongside bit 4 below).
- **bit 4** — weight unit: `jin` (catty) when set.
- **bit 5** — *stabilized* measurement (the scale has settled).
- **bit 7** — *weight removed* (you stepped off); current event is the final reading.
- **bit 1** (high byte) — impedance stabilized / present.

Different sources describe these bits slightly differently because community reverse-engineering has drifted over time. The practical rule:

> Wait for a frame where **both** the stabilized flag and the impedance-present flag are set, then emit weight + impedance and stop. That's the single "real" reading.

Some sources count bits from a different end — the wiecosystem doc lists bits "5, 7, 8, 9, 10, 14" because it's treating the flags as a 16-bit field with wraparound indexing. Cross-reference with the ESPHome `xiaomi_miscale` component source if you need authoritative bit numbers; it's the de-facto reference implementation.

## Weight conversion

```
if unit == lbs:  kg = raw / 100 * 0.45359237
if unit == jin:  kg = raw / 100 * 0.5
else          :  kg = raw / 200
```

So a raw weight field of `0x1F40` (= 8000) with no unit flags set = 40.00 kg.

## Impedance

- 16-bit unsigned, little-endian, unit = Ohms.
- Typical adult range: ~300–700 Ω.
- Zero means "not yet measured" — only valid once the impedance-stabilized flag is set.

## Example decode

Raw service-data (hex): `02 A2 E8 07 01 0F 0A 1E 00 C2 01 40 1F`

- Flags = `0xA202` — stabilized + impedance present.
- Date = 2024-01-15 10:30:00.
- Impedance = `0x01C2` = 450 Ω.
- Weight raw = `0x1F40` = 8000 → **40.00 kg**.

## Home Assistant support

- HA's **Xiaomi BLE** integration (`xiaomi_ble`) supports Mi Scale v1 and v2 natively since release **2023.8** (Ernst's announcement on the HA community forum).
- Weight **and** impedance are reported. The most common user complaint is impedance showing as missing — the fix is to stand on the scale until the display switches itself off, so the scale gets to broadcast the "stabilized with impedance" frame.
- HA needs a Bluetooth data source within range: the host's built-in BT, an ESPHome BT proxy, or (in principle) anything that forwards raw BLE adverts to HA.

## Related pages

- [[shelly-ble-scripting]]
- [[shelly-mi-scale-script]]
- [[home-assistant-xiaomi-ble]]
- [[integration-options]]

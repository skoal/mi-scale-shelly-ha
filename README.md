# mi-scale

Xiaomi Mi Body Composition Scale 2 → Home Assistant, via a Shelly 1PM Gen4 acting as a BLE → MQTT gateway with on-device decoding. No cloud, no phone app, no ESP32 add-on.

**Status:** live since 2026-04-23.

## What it does

The Shelly 1PM Gen4 scans for the scale's BLE advertisements (service UUID `0x181B`, Body Composition Measurement), decodes weight + impedance from the 13-byte payload, and publishes JSON to an MQTT broker with Home Assistant Discovery configs. HA auto-registers the raw sensors, and a YAML package on the HA side derives the full body-composition suite (body fat %, muscle mass, water %, bone mass, BMI, BMR, visceral fat, metabolic age, protein %, ideal weight) using the reverse-engineered Xiaomi / Zepp Life formulas.

## Architecture

```
  ┌───────────────────────────┐
  │ Mi Body Composition       │   BLE advertisement
  │ Scale 2 (XMTZC02HM)       │─── service 0x181B ──────┐
  └───────────────────────────┘                         │
                                                        v
  ┌─────────────────────────────────────────────────────────┐
  │ Shelly 1PM Gen4  (Matter firmware, S1PMG4)              │
  │   scripts/shelly/mi-scale-to-mqtt.js   (script slot 1)  │
  │   - filters by scale MAC                                │
  │   - decodes flags / impedance / weight                  │
  │   - MQTT.publish(...) — retained JSON                   │
  │   - publishes HA MQTT-Discovery configs on boot         │
  └─────────────────────────────────────────────────────────┘
                           │
                           │  mi-scale/bathroom/state  (retained)
                           │  homeassistant/sensor/mi_scale_bathroom_*/config
                           v
  ┌─────────────────────────────────────────────────────────┐
  │ Mosquitto MQTT broker  (172.28.86.22:1883, user hass)   │
  └─────────────────────────────────────────────────────────┘
                           │
                           │  MQTT Discovery auto-discovery
                           v
  ┌─────────────────────────────────────────────────────────┐
  │ Home Assistant 2026.4.3                                 │
  │                                                         │
  │   ┌── MQTT-discovered raw sensors ──────────────────┐   │
  │   │  sensor.bathroom_scale_bathroom_scale_weight    │   │
  │   │  sensor.bathroom_scale_bathroom_scale_impedance │   │
  │   │  sensor.bathroom_scale_bathroom_scale_rssi      │   │
  │   │  sensor.bathroom_scale_bathroom_scale_last_…    │   │
  │   └─────────────────────────────────────────────────┘   │
  │                           │                             │
  │   ┌── packages/mi_scale.yaml ───────────────────────┐   │
  │   │  template sensors (Xiaomi Zepp Life formulas):  │   │
  │   │  body_fat, water, bone_mass, muscle_mass,       │   │
  │   │  protein, bmi, bmr, visceral_fat,               │   │
  │   │  metabolic_age, lbm, fat_mass, age,             │   │
  │   │  ideal_weight                                   │   │
  │   │                                                 │   │
  │   │  profile helpers (editable in UI):              │   │
  │   │  input_number.mi_scale_height_cm                │   │
  │   │  input_datetime.mi_scale_birthdate              │   │
  │   │  input_select.mi_scale_gender                   │   │
  │   └─────────────────────────────────────────────────┘   │
  │                           │                             │
  │                           v                             │
  │   dashboards/mi_scale.yaml:                             │
  │   - "Body composition" view  (core cards + gauges)      │
  │   - "Trends" view            (ApexCharts history)       │
  └─────────────────────────────────────────────────────────┘
```

## Hardware

| Role                 | Device                                         | Network              |
|----------------------|------------------------------------------------|----------------------|
| Sensor               | Xiaomi Mi Body Composition Scale 2 (XMTZC02HM) | BLE (random address) |
| BLE-to-MQTT gateway  | Shelly 1PM Gen4 (S4SW-001P16EU)                | `172.28.86.105`      |
| MQTT broker          | Mosquitto                                      | `172.28.86.22:1883`  |
| Home Assistant       | v2026.4.3, Docker                              | `172.28.86.6`        |

## Repo layout

```
.
├── CLAUDE.md                        # Agent working guidelines
├── README.md                        # (this file)
├── docs/
│   ├── CLAUDE.md                    # Wiki ingest workflow
│   ├── raw/                         # Immutable source captures
│   │   ├── ble-pasv-mqtt-gw.shelly.js   # ALLTERCO reference Shelly BLE-to-MQTT script
│   │   └── bodymiscale/             # Canonical Xiaomi body-composition formulas
│   └── wiki/                        # Interlinked notes (Obsidian-style)
│       ├── index.md
│       ├── log.md
│       ├── shelly-1pm-gen4.md               # Hardware + Matter-firmware caveat
│       ├── mi-body-composition-scale-2.md   # BLE payload byte layout
│       ├── shelly-ble-scripting.md          # mJS runtime API
│       ├── shelly-ble-bthome-vs-scripting.md
│       ├── home-assistant-xiaomi-ble.md     # Native HA integration (not used)
│       ├── integration-options.md           # Three paths (we picked B)
│       └── shelly-mi-scale-script.md        # As-built for Option B
├── scripts/shelly/
│   ├── mi-scale-discover.js         # Temporary BLE dump for bootstrapping
│   └── mi-scale-to-mqtt.js          # Production script (slot 1 on the Shelly)
└── homeassistant/
    ├── README.md                    # HA-side deploy instructions
    ├── packages/mi_scale.yaml       # Template sensors + profile helpers
    └── dashboards/mi_scale.yaml     # Lovelace dashboard (two views)
```

## Quickstart — HA side

Assuming the Shelly is already deployed (see `docs/wiki/shelly-mi-scale-script.md`):

```bash
# On the HA host (wherever /config is bind-mounted)
cp homeassistant/packages/mi_scale.yaml   <config>/packages/
cp homeassistant/dashboards/mi_scale.yaml <config>/dashboards/
# Ensure configuration.yaml has:
#   homeassistant:
#     packages: !include_dir_named packages
```

Restart HA. The bootstrap automation seeds profile defaults (192 cm / 1981-08-18 / male); adjust from *Settings → Devices & Services → Helpers*. For the *Trends* dashboard view, install **Apexcharts Card** from HACS → Frontend. Full instructions: [`homeassistant/README.md`](homeassistant/README.md).

## Redeploying the Shelly script

```bash
# scripts/shelly/mi-scale-to-mqtt.js has to stay pure ASCII — Shelly's
# Script.PutCode rejects any byte > 0x7F with HTTP 500. The Ω in the
# impedance unit is therefore built at runtime from two-byte UTF-8.
# Upload in ≤1 KB chunks; see docs/wiki/shelly-mi-scale-script.md.
```

Credentials are in macOS Keychain:

```bash
security find-generic-password -s homeassistant.home.skoal.name -a api-token -w   # HA long-lived token
security find-generic-password -s mqtt.home.skoal.name         -a hass      -w   # MQTT password
```

## Documentation index

Deep dives live in `docs/wiki/`:

- [`shelly-1pm-gen4`](docs/wiki/shelly-1pm-gen4.md) — what the Gen4 can and can't do, including the **Matter firmware requirement** for BLE scripting on the ZB variant.
- [`mi-body-composition-scale-2`](docs/wiki/mi-body-composition-scale-2.md) — BLE advertisement byte layout with empirically-verified flag-bit meanings.
- [`shelly-ble-scripting`](docs/wiki/shelly-ble-scripting.md) — the mJS `BLE.Scanner` + `MQTT.publish` surface.
- [`shelly-ble-bthome-vs-scripting`](docs/wiki/shelly-ble-bthome-vs-scripting.md) — why the built-in "Bluetooth Gateway" toggle only forwards Shelly BLU devices.
- [`home-assistant-xiaomi-ble`](docs/wiki/home-assistant-xiaomi-ble.md) — HA's native Xiaomi BLE integration (alternative we didn't take).
- [`integration-options`](docs/wiki/integration-options.md) — the three paths considered and why Option B won.
- [`shelly-mi-scale-script`](docs/wiki/shelly-mi-scale-script.md) — as-built.

New knowledge from the web goes through `docs/raw/` → `docs/wiki/` per the rules in [`docs/CLAUDE.md`](docs/CLAUDE.md).

## Pitfalls worth remembering

1. **Gen4 ZB firmware doesn't expose `BLE.Scanner`** — the device must be in Matter profile (`app: S1PMG4`). Switch remotely via `Shelly.InstallAlt {"app":"S1PMG4"}`; WiFi is preserved but everything else resets.
2. **Shelly `Script.PutCode` is ASCII-only**. HTTP 500 on any non-ASCII byte. Build Unicode strings at runtime from two-byte constructions.
3. **1 KB chunk limit** on `Script.PutCode`. First chunk `append:false`, continuations `append:true`.
4. **Mi scale uses a random BLE address.** A factory reset may change it; `CONFIG.mac` in the script would need to be updated.
5. **Impedance requires bare-foot contact for ~20 s.** The first frames report `impedance: null`; only later stabilized frames have the actual value.

All of these are in memory notes alongside the project so they come back into context next session.

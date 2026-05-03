# mi-scale

Xiaomi Mi Body Composition Scale 2 → Home Assistant, via a Shelly 1PM Gen4 acting as a BLE → MQTT gateway with on-device decoding. No cloud, no phone app, no ESP32 add-on. Optional bridge to Apple Health.

## What it does

The Shelly 1PM Gen4 scans for the scale's BLE advertisements (service UUID `0x181B`, Body Composition Measurement), decodes weight + impedance from the 13-byte payload, and publishes JSON to an MQTT broker with Home Assistant Discovery configs. HA auto-registers the raw sensors, and a YAML package on the HA side derives the full body-composition suite (body fat %, muscle mass, water %, bone mass, BMI, BMR, visceral fat, metabolic age, protein %, ideal weight) using the reverse-engineered Xiaomi / Zepp Life formulas.

An optional second package (`mi_scale_apple_health.yaml`) sends an actionable iOS notification per weighing; tapping it launches a one-tap iOS Shortcut that writes Weight, Body Fat %, Lean Body Mass, and BMI to Apple Health. Build guide: [`homeassistant/apple_health.md`](homeassistant/apple_health.md).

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
  │ Mosquitto MQTT broker                                   │
  └─────────────────────────────────────────────────────────┘
                           │
                           │  MQTT Discovery auto-discovery
                           v
  ┌─────────────────────────────────────────────────────────┐
  │ Home Assistant                                          │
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
  │                                                         │
  │   packages/mi_scale_apple_health.yaml (optional):       │
  │   actionable iOS push -> tap -> Shortcut writes to      │
  │   Apple Health on the iPhone                            │
  └─────────────────────────────────────────────────────────┘
```

## Hardware

| Role                 | Device                                         |
|----------------------|------------------------------------------------|
| Sensor               | Xiaomi Mi Body Composition Scale 2 (XMTZC02HM) |
| BLE-to-MQTT gateway  | Shelly 1PM Gen4 (S4SW-001P16EU)                |
| MQTT broker          | Mosquitto (any broker reachable from Shelly)   |
| Home Assistant       | 2024.1+ (any deployment)                       |

The Shelly 1PM Gen4 must be on **Matter firmware** (`app: S1PMG4`). The factory ZB firmware does not expose `BLE.Scanner` to scripts. Switch via the Shelly RPC: `POST /rpc/Shelly.InstallAlt {"app":"S1PMG4"}`. WiFi is preserved across the swap; everything else (MQTT config, scripts) needs to be re-applied.

## Repo layout

```
.
├── README.md                               # (this file)
├── scripts/shelly/
│   ├── mi-scale-discover.js                # Temporary BLE dump for finding the scale's MAC
│   └── mi-scale-to-mqtt.js                 # Production script (loaded into slot 1 on the Shelly)
└── homeassistant/
    ├── README.md                           # HA-side install instructions
    ├── apple_health.md                     # iOS Shortcut build guide for the Apple Health bridge
    ├── packages/
    │   ├── mi_scale.yaml                   # Template sensors + profile helpers
    │   └── mi_scale_apple_health.yaml      # Optional: actionable iOS push for Apple Health
    └── dashboards/mi_scale.yaml            # Lovelace dashboard (two views)
```

## Quickstart

### 1. Find the scale's MAC

Edit `scripts/shelly/mi-scale-discover.js` if you want, then upload it to your Shelly (any script slot will do). Step on the scale once. The Shelly publishes one MQTT message per seen 0x181B advertisement to topic `mi-scale/discover`. Subscribe with any MQTT client and read the `addr` field — that's your scale's BLE MAC.

```bash
mosquitto_sub -h <broker> -u <user> -P <password> -t 'mi-scale/discover' -v
```

### 2. Configure and deploy the production script

In `scripts/shelly/mi-scale-to-mqtt.js`, set `CONFIG.mac` to the MAC you found. Optionally adjust `weight_min_kg` / `weight_max_kg` (a single-user gate that drops other people's weighings — set to a window around your usual weight, or widen for a household). Upload to script slot 1 on the Shelly.

The Shelly script is pure ASCII (Shelly's `Script.PutCode` rejects non-ASCII bytes with HTTP 500); the Ω in the impedance unit is built at runtime from two-byte UTF-8. Upload in ≤1 KB chunks.

### 3. HA-side install

```bash
# On the HA host (wherever /config is bind-mounted)
cp homeassistant/packages/mi_scale.yaml             <config>/packages/
cp homeassistant/packages/mi_scale_apple_health.yaml <config>/packages/  # optional
cp homeassistant/dashboards/mi_scale.yaml           <config>/dashboards/
# Ensure configuration.yaml has:
#   homeassistant:
#     packages: !include_dir_named packages
```

Restart HA. The bootstrap automation seeds placeholder profile defaults; **change them to your own** via *Settings → Devices & Services → Helpers* — body-composition formulas will be wrong otherwise.

For the *Trends* dashboard view, install **Apexcharts Card** from HACS → Frontend. Full instructions: [`homeassistant/README.md`](homeassistant/README.md).

### 4. (Optional) Apple Health bridge

Edit `mi_scale_apple_health.yaml` and replace `notify.mobile_app_my_iphone` with your iPhone's actual mobile_app entity, then build the iOS Shortcut following [`homeassistant/apple_health.md`](homeassistant/apple_health.md). HealthKit writes are iOS-only; the Shortcut must be built and run on the iPhone.

## Pitfalls worth knowing

1. **Gen4 ZB firmware doesn't expose `BLE.Scanner`** — the device must be in Matter profile (`app: S1PMG4`).
2. **Shelly `Script.PutCode` is ASCII-only**. HTTP 500 on any non-ASCII byte. Build Unicode strings at runtime from two-byte constructions.
3. **1 KB chunk limit** on `Script.PutCode`. First chunk `append:false`, continuations `append:true`.
4. **Mi scale uses a random BLE address.** A factory reset may change it; `CONFIG.mac` in the script would need updating.
5. **Impedance requires bare-foot contact for ~5–8 s.** The first frames report `impedance: null`; only later stabilized frames have the actual value. The Apple Health bridge automation accounts for this by triggering on impedance update, not weight timestamp.

## Credits

The Xiaomi/Zepp Life body-composition formulas come from the reverse-engineering work in the [`bodymiscale`](https://github.com/dckiller51/bodymiscale) HACS integration; this project just transcribes them into HA template sensors so you don't need a custom integration.

## License

No license file is bundled. If you want to use this commercially or redistribute, open an issue.

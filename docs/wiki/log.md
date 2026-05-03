# Wiki Log

## [2026-04-23] bootstrap | project initialized

## [2026-04-23] research | Mi scale ↔ Shelly 1PM Gen4 integration
- Added: shelly-1pm-gen4, mi-body-composition-scale-2, shelly-ble-scripting, shelly-ble-bthome-vs-scripting, home-assistant-xiaomi-ble, integration-options, shelly-mi-scale-script.
- Saved raw: `raw/ble-pasv-mqtt-gw.shelly.js` (ALLTERCO reference for the Shelly BLE→MQTT pattern; does not include 0x181B decoder).
- Key finding: Shelly's built-in "BLE gateway" toggle only forwards Shelly BLU devices, not the Mi scale. Integration requires either a custom Shelly script (Option B) or an ESPHome `bluetooth_proxy` on an ESP32 (Option A). HA's native `xiaomi_ble` integration supports Mi Scale v1+v2 natively since HA 2023.8.

## [2026-05-03] empirical | Body Fat Percentage takes raw % not fraction
- Logging `0.3769` (the HealthKit underlying fraction) produces Health entry
  displayed as `0.4%`. Shortcuts' Log Health Sample wants raw percentage
  (`37.69`). Updated guide and wiki page; Calculate divisor changed from
  `10000` to `100`.

## [2026-05-03] empirical | iOS 26.3.1 Log Health Sample decimal-truncation bug
- Confirmed by stepping on the scale and inspecting Health → Show All Data:
  Apple's Log Health Sample silently truncates decimals when Sample Value comes
  from a Text magic variable like `"132.8"` — stored as `132 kg`. Calculate
  `+ 0` does not fix it (truncation happens at the text→Number parse, before
  Calculate sees the value). Setting Unit=g doesn't auto-convert; the raw
  number is stored against the unit label literally.
- Working pattern: emit integer-scaled value from Render Template
  (`* 1000 | int` for kg, `* 100 | int` for ratios), then re-scale with a
  Calculate `÷ N` immediately before Log Health Sample. The division produces
  a fractional Number that survives storage. Net +4 actions in the Shortcut.
- Updated `homeassistant/apple_health.md` with the integer-and-Calculate
  pattern and a "why" subsection. Updated wiki page with empirical evidence.

## [2026-05-02] research | iOS 26.3.1 Shortcut UX for the Apple Health bridge
- Verified against Apple Support and HA Companion docs (sources cited inside the wiki page).
- Added: `wiki/ios-shortcuts-apple-health-bridge.md`.
- Key findings folded back into `homeassistant/apple_health.md`:
  - HealthKit `Body Mass` is labelled **"Weight"** in the Shortcuts type picker (alphabetical W, not B).
  - **Magic-variable rename UX is broken in iOS 26.3.1** — Apple's documented "tap chip → Variable Name row" flow does not surface in practice. Switched the canonical guide to the **Set Variable** workaround (Apple's officially-documented manual-variable path), one Set Variable per value.
  - HA Companion's current action set is 7: Call Service, Fire Event, Get Camera Image, Perform Action, Render Template, Send Location, Update Sensors. *Get state of an entity* no longer exists.
  - Health/HealthKit is iOS-only; the Shortcut must be built and run on the iPhone, not Mac. iCloud syncs the definition.

## [2026-04-23] deploy | Option B live end-to-end
- Switched Shelly 1PM Gen4 (`172.28.86.105`) from ZB to Matter firmware via `Shelly.InstallAlt {"app":"S1PMG4"}` — needed because ZB firmware does not expose `BLE.Scanner` to scripts (HA issue #148945). WiFi preserved; MQTT config had to be re-applied.
- Captured scale MAC `cf:14:56:71:6a:93` and validated full payload during a real weighing (133.90 kg, impedance 419 Ω).
- Reverse-engineered flag bits: bit 10 = weight stable, bit 9 = impedance valid, bit 13 = bioimpedance engaged, bit 15 = final frame. Community docs were partly wrong.
- Deployed `scripts/shelly/mi-scale-to-mqtt.js` on Shelly script slot 1. Publishes retained JSON to `mi-scale/bathroom/state` + HA MQTT Discovery on `homeassistant/sensor/mi_scale_bathroom_*/config`.
- HA entities live: `sensor.bathroom_scale_bathroom_scale_weight` and 3 more.
- Scripts under version: `scripts/shelly/mi-scale-discover.js` (temporary MAC/payload discoverer), `scripts/shelly/mi-scale-to-mqtt.js` (production).
- Gotcha: `Script.PutCode` rejects non-ASCII source bytes. Upload in ≤1 KB chunks. Build Ω at runtime via `String.fromCharCode(0xCE)+String.fromCharCode(0xA9)` — single-char form produces invalid UTF-8 in mJS.

---
name: shelly-mi-scale-script
description: As-built — Shelly 1PM Gen4 (Matter firmware) script reads Mi Body Composition Scale 2 BLE adverts and publishes to MQTT with HA Discovery
type: project
---

# Shelly 1PM Gen4 -> Mi scale -> MQTT -> HA (as-built)

**Summary**: Deployed and live on 2026-04-23. Shelly at `172.28.86.105` runs `mi-scale-to-mqtt.js` on script slot 1. Scans BLE for MAC `cf:14:56:71:6a:93`, decodes the Body Composition Service (0x181B) payload, publishes weight + impedance + RSSI + timestamp as JSON to MQTT. Home Assistant auto-registers entities via MQTT Discovery.

**Why**: User picked Option B (reuse the Shelly). Worked end-to-end after two prerequisite hurdles were overcome: (1) switching the Shelly from Zigbee to Matter firmware variant to expose `BLE.Scanner` to scripts, and (2) rewriting the script to pure ASCII because Shelly's `Script.PutCode` rejects non-ASCII bytes in the uploaded code.

**How to apply**: Re-deploy by re-running `scripts/shelly/mi-scale-to-mqtt.js` via `Script.PutCode` (chunk at 1024 bytes). To change scale MAC or HA device naming, edit the `CONFIG` block at the top of the script.

**Sources**: [[shelly-ble-scripting]], [[shelly-ble-bthome-vs-scripting]], [[mi-body-composition-scale-2]], [[integration-options]].

**Last updated**: 2026-04-23.

---

## Architecture as deployed

```
[Mi Scale 2, cf:14:56:71:6a:93]
   | BLE advert, service 0x181B, 13-byte payload
   v
[Shelly 1PM Gen4 @ 172.28.86.105, Matter fw, script slot 1]
   | decodes + MQTT.publish() to mi-scale/bathroom/state (retained JSON)
   v
[Mosquitto @ 172.28.86.22:1883, user=hass]
   | HA Discovery on homeassistant/sensor/mi_scale_bathroom_*/config
   v
[Home Assistant 2026.4.3]
   sensor.bathroom_scale_bathroom_scale_weight      (kg)
   sensor.bathroom_scale_bathroom_scale_impedance   (ohm)
   sensor.bathroom_scale_bathroom_scale_rssi        (dBm, diagnostic)
   sensor.bathroom_scale_bathroom_scale_last_reading (timestamp, diagnostic)
```

## Prerequisites that were not obvious

1. **Shelly must be on Matter firmware**. The Gen4 ZB firmware variant (`app: S1PMG4ZB`) does not expose `BLE.Scanner` to scripts — `typeof BLE.Scanner === "undefined"` even with Zigbee disabled. The HA-installed `aioshelly_ble_integration` script fails identically on ZB firmware (HA issue #148945).
   - Switch remotely: `POST /rpc/Shelly.InstallAlt {"app":"S1PMG4"}`. Device reboots into the alternative image. WiFi config is preserved; everything else (MQTT, BLE enable, scripts, device name) resets.
2. **Shelly scripting runtime strips non-ASCII on upload**. `Script.PutCode` returns HTTP 500 if the code has any byte > 0x7F. Use unicode construction at runtime instead — e.g. `String.fromCharCode(0xCE) + String.fromCharCode(0xA9)` for the Ω symbol. Native `String.fromCharCode(0x3A9)` produces an invalid-UTF-8 single-byte char that trips `JSON.stringify`.
3. **Script size chunking**. `Script.PutCode` accepts ~1 KB per call; larger scripts must be uploaded in chunks with `append:true` on the continuations.

## Flag-bit mapping (confirmed against the user's scale)

The community docs on MiScale v2 flags disagree on bit numbers. What actually works on this unit, derived from a sequence of captured frames during a real weighing:

| flags word | interpretation                                        |
|-----------:|-------------------------------------------------------|
| `0x0002`   | "format" / protocol indicator, always set              |
| `0x0020`   | jin (catty) unit                                       |
| `0x0080`   | pound (lbs) unit                                       |
| `0x0200`   | **bit 9 — impedance valid** (value in bytes 9-10)      |
| `0x0400`   | **bit 10 — weight stabilized**                         |
| `0x2000`   | bit 13 — bioimpedance pass engaged (value still noisy) |
| `0x8000`   | bit 15 — final/cache broadcast frame                   |

The production script emits exactly one MQTT publish per `(timestamp, weight, impedance)` triple, gated on `bit 10` (weight stabilized). Impedance is reported only if `bit 9` is set; otherwise it's JSON `null`.

## MQTT topics

| topic                                    | retained | payload                                   |
|------------------------------------------|---------:|-------------------------------------------|
| `mi-scale/bathroom/state`                | yes      | JSON: weight_kg, impedance_ohm, stabilized, impedance_stabilized, final, timestamp, rssi |
| `mi-scale/bathroom/available`            | yes      | `online` (plain text)                     |
| `homeassistant/sensor/mi_scale_bathroom_weight/config`     | yes | HA Discovery config |
| `homeassistant/sensor/mi_scale_bathroom_impedance/config`  | yes | HA Discovery config |
| `homeassistant/sensor/mi_scale_bathroom_rssi/config`       | yes | HA Discovery config |
| `homeassistant/sensor/mi_scale_bathroom_ts/config`         | yes | HA Discovery config |

## Re-deploying

```bash
# Source file: scripts/shelly/mi-scale-to-mqtt.js (pure ASCII; Ω built at runtime)

# 1. Stop any existing script on slot 1
curl -sS -X POST http://172.28.86.105/rpc/Script.Stop \
  -H 'Content-Type: application/json' -d '{"id":1}'

# 2. Upload in 1 KB chunks (first chunk: append=false, subsequent: append=true)
#    (use the python uploader referenced in the Git history; chunks > 1 KB fail on Gen4)

# 3. Start
curl -sS -X POST http://172.28.86.105/rpc/Script.Start \
  -H 'Content-Type: application/json' -d '{"id":1}'
```

Credentials:
- MQTT user/password: Keychain entry `mqtt.home.skoal.name` / `hass`.
- HA long-lived token: Keychain entry `homeassistant.home.skoal.name` / `api-token`.
- Both retrievable via `security find-generic-password -s <service> -a <account> -w`.

## Known limitations

- Scale uses a **BLE random address** (prefix `cf` = static random). If the scale is factory-reset, the address may change and `CONFIG.mac` must be updated. Ship a version that also accepts local-name matching if robustness becomes an issue.
- Impedance requires bare-foot contact + ~20 s of standing. Emit logic is "publish when weight stabilizes"; if impedance hasn't caught up, the entity reads `null`. Subsequent frames with impedance will update it.
- Script dedupe is in-memory; restarting the Shelly causes the last-seen measurement to be re-published once.

## Related pages

- [[shelly-1pm-gen4]]
- [[shelly-ble-scripting]]
- [[mi-body-composition-scale-2]]
- [[integration-options]]

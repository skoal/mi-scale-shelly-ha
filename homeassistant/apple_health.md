# Apple Health bridge — iOS Shortcut build guide

HealthKit cannot be written from a server. The bridge is a small iOS Shortcut that pulls the latest values from Home Assistant and logs them to Apple Health. A HA actionable notification (defined in `packages/mi_scale_apple_health.yaml`) launches the Shortcut whenever a new weighing lands.

You build the Shortcut once on your iPhone. The steps below assume you have the Home Assistant Companion app installed and signed in — the Shortcut uses the companion app's "Get the state of an entity" action so no access token has to live inside the Shortcut.

## 1. Name

Create a new shortcut in the Shortcuts app. Name it **`MiScaleToHealth`** exactly — the HA notification URL is `shortcuts://run-shortcut?name=MiScaleToHealth` and depends on this spelling.

## 2. Steps

Add these actions in order. Each "Get state" uses the *Home Assistant → Get the state of an entity* action (from the Home Assistant Companion app's Shortcut extension).

1. **Get state** — `sensor.bathroom_scale_bathroom_scale_weight`.
   Rename the output variable to **Weight**.
2. **Get state** — `sensor.mi_scale_body_fat`. Rename output to **Fat**.
3. **Get state** — `sensor.mi_scale_lbm`. Rename output to **LBM**.
4. **Get state** — `sensor.mi_scale_bmi`. Rename output to **BMI**.
5. **Get state** — `sensor.bathroom_scale_bathroom_scale_last_reading`. Rename output to **ReadingTS**.
6. **Get dates from input** (optional) — input ReadingTS. This converts the ISO timestamp string to a Date value. Rename output to **MeasuredAt**.
7. **Log Health Sample**
   - Type: **Body Mass**
   - Value: **Weight**
   - Unit: **kg**
   - Date: **MeasuredAt**
8. **Log Health Sample**
   - Type: **Body Fat Percentage**
   - Value: `Fat ÷ 100` (use the *Calculate* action first: `Fat / 100`). HealthKit body-fat is stored as a fraction (0.0–1.0), not a percentage.
   - Date: **MeasuredAt**
9. **Log Health Sample**
   - Type: **Lean Body Mass**
   - Value: **LBM**
   - Unit: **kg**
   - Date: **MeasuredAt**
10. **Log Health Sample**
    - Type: **Body Mass Index**
    - Value: **BMI**
    - Date: **MeasuredAt**
11. (Optional) **Show Notification** or **Haptic Feedback** so you know it ran.

## 3. Permissions

On the first run iOS will ask Shortcuts for permission to write to each HealthKit type you used. Grant them. You can revisit them later via *Settings → Privacy & Security → Health → Shortcuts*.

## 4. Testing

- Open the shortcut and tap the **▷** play button. It should silently write your latest measurement.
- Check the Health app → *Browse → Body Measurements → Weight*. The latest entry should have the scale's timestamp and "Shortcuts" as the source.
- Weigh in again; you should get an HA notification. Tap it → it runs the Shortcut → Health updates.

## 5. Disabling the bridge

Toggle `input_boolean.mi_scale_apple_health_enabled` off in HA (it's on by default). No iPhone notifications will fire; the raw HA entities keep updating as usual.

## Why not fully hands-off

iOS restricts "run a Shortcut automatically when X happens" to a small set of triggers (time, location, NFC, Focus mode changes, certain app activity). A notification from an app is *not* one of them — you can *suggest* running a shortcut on notification tap, but you cannot make it run without user interaction. One tap per weighing is the minimum without building a custom iOS app.

## Fields that stay in HA only

HealthKit has no native types for impedance (Ω), body water %, visceral fat rating, bone mass (as a separate quantity from Lean Body Mass), metabolic age, or Xiaomi's BMR. Those stay in HA and the Mi Scale dashboard — they won't appear in Apple Health.

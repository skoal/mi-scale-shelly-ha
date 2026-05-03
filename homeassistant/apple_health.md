# Apple Health bridge — iOS Shortcut build guide

HealthKit cannot be written from a server. The bridge is a small iOS Shortcut that pulls the latest values from Home Assistant and logs them to Apple Health. A HA actionable notification (defined in `packages/mi_scale_apple_health.yaml`) launches the Shortcut whenever a new weighing lands.

You build the Shortcut once on your iPhone. The steps below assume you have the Home Assistant Companion app installed and signed in — the Shortcut uses the companion app's "Get the state of an entity" action so no access token has to live inside the Shortcut.

## 0. Big picture (where the "notification URL" lives)

There are two halves to wire together. They live in different places:

| Half | Lives on | What it does |
|------|----------|--------------|
| **HA notification** (incl. the `shortcuts://…` URL) | Home Assistant — file `packages/mi_scale_apple_health.yaml` | Sends an iPhone push when a new weighing arrives. The `url:` field tells iOS what to open when you tap it. |
| **iOS Shortcut** | Your iPhone, in the Shortcuts app | Reads HA sensor values and writes them to HealthKit. |

The URL `shortcuts://run-shortcut?name=MiScaleToHealth` is **already hard-coded in the YAML** (see `packages/mi_scale_apple_health.yaml` lines 59 and 64). You do not set it on the iPhone — iOS looks up the Shortcut by *name* whenever it receives that URL. The only thing you have to make sure of on the phone is that your Shortcut is named exactly `MiScaleToHealth`.

So the install order is:

1. Build and name the Shortcut on your iPhone (steps 1–2 below).
2. Install the HA YAML package and edit the `notify.mobile_app_…` target if your iPhone is registered under a different name (step 6).
3. Test (step 4).

## 1. Name

Create a new shortcut in the Shortcuts app. Name it **`MiScaleToHealth`** exactly — the HA notification URL is `shortcuts://run-shortcut?name=MiScaleToHealth` and depends on this spelling.

## 2. Steps

Add these actions in order. Entity-state lookups use the **Render Template** action provided by the Home Assistant Companion app (in the action search, look for the entries with the *blue* HA icon, not Apple's orange HomeKit icon — Apple's "Get state" only sees HomeKit accessories).

> Older HA Companion versions exposed a dedicated *"Get the state of an entity"* action. It was removed; **Render Template** with a `{{ states('…') }}` expression replaces it.

> How to add an action in the Shortcuts app:
> 1. Tap the **search bar** at the bottom (or the *+* if you're on iPad).
> 2. Search for the action name (e.g. `Render Template`, `Set Variable`, `Log Health Sample`, `Calculate`).
> 3. Tap it to add it to the bottom of your Shortcut.

> **Naming variables in iOS 26.3.1:** Apple's documented "tap the magic-variable chip → Variable Name row → rename" flow is missing or broken in iOS 26.3.1 — the editor doesn't surface a rename row in practice. The reliable path is to add a **Set Variable** action immediately after each Render Template. Set Variable's first parameter is a plain text field where you type the name; its Input field auto-picks the previous action's output. This is also Apple's officially-documented workaround (*"Add a manual variable to an action"*).

For steps 1–10, alternate **Render Template** + **Set Variable** five times. Build the Render Template with the Jinja body in column 2, then add Set Variable below it with the name in column 3. Set Variable's Input field auto-fills with the Render Template's *Provided Input* — leave it.

| # | Render Template body | Set Variable name |
|---|---|---|
| 1 → 2 | `{{ states('sensor.bathroom_scale_bathroom_scale_weight') }}` | `Weight` |
| 3 → 4 | `{{ states('sensor.mi_scale_body_fat') }}` | `Fat` |
| 5 → 6 | `{{ states('sensor.mi_scale_lbm') }}` | `LBM` |
| 7 → 8 | `{{ states('sensor.mi_scale_bmi') }}` | `BMI` |
| 9 → 10 | `{{ states('sensor.bathroom_scale_bathroom_scale_last_reading') }}` | `ReadingTS` |

11. **Get dates from input** (optional) — Input: `ReadingTS`. Converts the ISO timestamp to a Date. Add another **Set Variable** below if you want this named: `MeasuredAt`. (Or just use the Get-dates output's *Provided Input* directly in the next four actions; it'll be unambiguous because it's the most recent.)

12. **Calculate** — `Fat ÷ 100`. HealthKit body-fat is stored as a fraction (0.0–1.0), not a percentage. Add **Set Variable** below: `FatFraction`.

13. **Log Health Sample**
    - Type: **Weight** *(alphabetical type picker, scroll to W; Apple labels the underlying `BodyMass` HealthKit identifier as **Weight** in the UI)*
    - Sample Value: `Weight`
    - Unit: **kg**
    - Date: `MeasuredAt`

14. **Log Health Sample**
    - Type: **Body Fat Percentage**
    - Sample Value: `FatFraction`
    - Date: `MeasuredAt`

15. **Log Health Sample**
    - Type: **Lean Body Mass**
    - Sample Value: `LBM`
    - Unit: **kg**
    - Date: `MeasuredAt`

16. **Log Health Sample**
    - Type: **Body Mass Index**
    - Sample Value: `BMI`
    - Date: `MeasuredAt`

17. (Optional) **Show Notification** or **Haptic Feedback** so you know it ran.

### MVP first — get one value working before adding the others

If anything's unclear, build only steps 1–2 + 13 (Render Template for weight, Set Variable to `Weight`, Log Health Sample as Weight in kg). Run it. Once Health shows the new entry, mechanically repeat for the other four.

## 3. Permissions

On the first run iOS will ask Shortcuts for permission to write to each HealthKit type you used. Grant them. You can revisit them later via *Settings → Privacy & Security → Health → Shortcuts*.

## 4. Testing

- Open the shortcut and tap the **▷** play button. It should silently write your latest measurement.
- Check the Health app → *Browse → Body Measurements → Weight*. The latest entry should have the scale's timestamp and "Shortcuts" as the source.
- Weigh in again; you should get an HA notification. Tap it → it runs the Shortcut → Health updates.

## 5. Disabling the bridge

Toggle `input_boolean.mi_scale_apple_health_enabled` off in HA (it's on by default). No iPhone notifications will fire; the raw HA entities keep updating as usual.

## 6. Install the HA side (the actual notification URL)

The notification, the URL, and the action button are all defined in `packages/mi_scale_apple_health.yaml`. To deploy:

1. Make sure packages are enabled in `$HA_CONFIG/configuration.yaml`:
   ```yaml
   homeassistant:
     packages: !include_dir_named packages
   ```
2. Copy the file in:
   ```
   cp homeassistant/packages/mi_scale_apple_health.yaml $HA_CONFIG/packages/
   ```
3. **Edit the notify target.** Open the file and change line 48 if your iPhone's mobile_app entity differs from `notify.mobile_app_sk0al_s_iphone`. To find your device's service name in HA: *Developer Tools → Actions → type `notify.mobile_app_` and look at the suggestions*. Pick the one that matches your iPhone.
4. Restart HA (full restart the first time, so the `input_boolean` helper appears).
5. Verify *Settings → Automations & Scenes* shows **"Mi scale: prompt iPhone to log reading to Apple Health"** with state *On*.

The URL itself (`shortcuts://run-shortcut?name=MiScaleToHealth`) appears twice in the YAML:

- `data.url:` — what opens when you tap the notification body.
- `data.actions[0].uri:` — what opens when you tap the **"Log to Apple Health"** action button.

You only need to change either of those if you renamed the iOS Shortcut to something other than `MiScaleToHealth`. Both must match the Shortcut's name on your iPhone exactly (case-sensitive, spaces matter).

## Why not fully hands-off

iOS restricts "run a Shortcut automatically when X happens" to a small set of triggers (time, location, NFC, Focus mode changes, certain app activity). A notification from an app is *not* one of them — you can *suggest* running a shortcut on notification tap, but you cannot make it run without user interaction. One tap per weighing is the minimum without building a custom iOS app.

## Fields that stay in HA only

HealthKit has no native types for impedance (Ω), body water %, visceral fat rating, bone mass (as a separate quantity from Lean Body Mass), metabolic age, or Xiaomi's BMR. Those stay in HA and the Mi Scale dashboard — they won't appear in Apple Health.

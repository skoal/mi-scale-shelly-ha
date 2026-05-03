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

For each value, alternate **Render Template** + **Set Variable**. The Render Template body emits the source data as an *integer* (multiplied by 1000 for kg or 100 for unitless ratios) — this sidesteps an iOS 26.3.1 bug where Apple's text-to-Number parser silently truncates decimal strings (`"132.8"` ends up parsed as `132`). The decimals are restored downstream by a `Calculate ÷ N` step that produces a real fractional Number magic variable, which Log Health Sample stores correctly.

Templates (the `|` characters are pipe — the renderer needs HTML entities here so the markdown table doesn't break, but what shows in your browser and what you paste into HA both contain real pipes):

1. **WeightG** (grams):
   ```jinja
   {{ (states('sensor.bathroom_scale_bathroom_scale_weight') | float * 1000) | int }}
   ```
2. **FatX100** (per-cent × 100):
   ```jinja
   {{ (states('sensor.mi_scale_body_fat') | float * 100) | int }}
   ```
3. **LBMG** (grams):
   ```jinja
   {{ (states('sensor.mi_scale_lbm') | float * 1000) | int }}
   ```
4. **BMIX100** (BMI × 100):
   ```jinja
   {{ (states('sensor.mi_scale_bmi') | float * 100) | int }}
   ```
5. **ReadingTS** (ISO timestamp, no truncation issue so left as text):
   ```jinja
   {{ states('sensor.bathroom_scale_bathroom_scale_last_reading') }}
   ```

11. **Get dates from input** (optional) — Input: `ReadingTS`. Converts the ISO timestamp to a Date. Use the output directly in the four Log Health Sample Date fields (it'll be unambiguous because it's the most recent magic variable).

For each Log Health Sample, add a **Calculate** action immediately above it that re-scales the integer back to the unit HealthKit expects, then point Log Health Sample's Sample Value at the Calculation Result.

12. **Calculate** `WeightG ÷ 1000` → fed to step 13.
13. **Log Health Sample** — Type: **Weight** (under W in the alphabetical picker), Sample Value: *Calculation Result* from step 12, Unit: **kg**.

14. **Calculate** `FatX100 ÷ 100` → fed to step 15. The HealthKit underlying type is a 0.0–1.0 fraction, but Apple's Shortcuts *Log Health Sample* takes the value as raw percentage (e.g. `37.69` for 37.69%) and applies the % conversion internally — divide by `100`, not `10000`.
15. **Log Health Sample** — Type: **Body Fat Percentage**, Sample Value: *Calculation Result* from step 14.

16. **Calculate** `LBMG ÷ 1000` → fed to step 17.
17. **Log Health Sample** — Type: **Lean Body Mass**, Sample Value: *Calculation Result* from step 16, Unit: **kg**.

18. **Calculate** `BMIX100 ÷ 100` → fed to step 19.
19. **Log Health Sample** — Type: **Body Mass Index**, Sample Value: *Calculation Result* from step 18.

20. (Optional) **Show Notification** so you know it ran. Body example: *"Logged \[step-12 Calc Result] kg, \[step-14 Calc Result × 100]% fat, BMI \[step-18 Calc Result]"*. The Calculation Results are already in display units, so just reference those magic variables in the body — no further math needed.

### Why the integer-and-Calculate dance

Empirically on iOS 26.3.1: Apple's Log Health Sample receives Sample Value as a Number, but the *parser* that converts a Text magic variable to Number drops decimals from strings like `"132.8"` → `132`. A trailing `+ 0` Calculate doesn't help (the truncation already happened). What does work: emit an integer string from the template (`"132800"`), parse it cleanly to Number, then perform a fractional division (`÷ 1000`) which produces a real fractional Number that survives storage. Net cost: one extra Calculate action per value.

### MVP first — get one value working before adding the others

Build only steps 1–2, 12, 13 first (Render Template for weight in grams, Set Variable `WeightG`, Calculate `WeightG ÷ 1000`, Log Health Sample as Weight in kg using the Calculation Result). Run it. Once Health → Show All Data shows the new entry with the decimal preserved (e.g. `132.8 kg`), mechanically repeat for the other three values.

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

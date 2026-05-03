# iOS Shortcuts → Apple Health bridge for the Mi scale

**Summary**: Verified mechanics for the iPhone Shortcut that reads HA sensor states and writes them to HealthKit, as of iOS 26.3.1 / latest Home Assistant Companion. Documents the specific naming and UX gotchas that bit during build.

**Sources**:
- [HA Companion — Siri Shortcuts docs](https://companion.home-assistant.io/docs/integrations/siri-shortcuts/)
- [Apple — Adjust variables in Shortcuts](https://support.apple.com/guide/shortcuts/adjust-variables-apda36b9018b/ios)
- [Apple — Use variables in Shortcuts](https://support.apple.com/guide/shortcuts/use-variables-apdd02c2780c/ios)
- [HowToGeek — iPhone weight Shortcut walk-through (iOS 26)](https://www.howtogeek.com/this-iphone-shortcut-makes-it-much-easier-to-track-your-weight/)
- [Automators forum — renaming magic variables](https://talk.automators.fm/t/how-to-rename-magic-variables/3158)

**Last updated**: 2026-05-02

---

## HA Companion's Shortcut actions (current set)

The iOS/macOS HA Companion app exposes exactly these seven actions to Apple Shortcuts (source: official Companion docs):

1. **Call Service**
2. **Fire Event**
3. **Get Camera Image**
4. **Perform Action**
5. **Render Template** ← used to read entity state
6. **Send Location**
7. **Update Sensors**

There is **no longer** a dedicated *"Get the state of an entity"* action. The replacement is **Render Template** with a `{{ states('sensor.…') }}` Jinja expression. Older HA Companion builds (pre-2024) shipped *Get state*; current builds don't.

## Renaming a magic variable — broken in iOS 26.3.1; use Set Variable

Apple's documented "tap variable token → Variable Name row → rename" flow (from [*Adjust variables in Shortcuts*](https://support.apple.com/guide/shortcuts/adjust-variables-apda36b9018b/ios)) is missing or broken in iOS 26.3.1 — verified empirically 2026-05-02. The variable editor either doesn't appear or doesn't surface a Variable Name row when tapping the chip. iOS 26 release notes mention only "Improved drag and drop and variable selection" — no documented removal.

The reliable workaround is the **Set Variable** action, which Apple itself documents as *"Add a manual variable to an action"* in the [Use variables](https://support.apple.com/guide/shortcuts/use-variables-apdd02c2780c/ios) guide:

1. After Render Template, add a **Set Variable** action.
2. Set Variable's two parameters:
   - **Variable Name** — plain text input on the action itself; type the desired name (no popover, no chip-tapping).
   - **Input** — auto-fills with the previous action's *Provided Input* magic variable.
3. Downstream actions can reference the named variable directly via the variable picker.

This pattern (Render Template → Set Variable) is now the canonical path in `homeassistant/apple_health.md`. Cost: one extra action per value (10 actions instead of 5 for the five readings).

## Body Fat Percentage takes raw percentage, not fraction

Empirical (verified 2026-05-03): Apple's Shortcuts *Log Health Sample* with Type=*Body Fat Percentage* expects the Sample Value as the raw percentage (`37.69` for 37.69%), not the underlying HealthKit fraction (`0.3769`). Logging `0.3769` produces a Health entry that displays as `0.4%` (rounded from `0.3769%`). The HealthKit storage layer documents body-fat as a 0.0–1.0 ratio, but the Shortcuts UI applies the `%` interpretation internally.

Net effect on the integer-and-Calculate pattern:
- For Weight / LBM: emit `* 1000 | int` from Render Template, divide back by `1000` in Calculate, log with Unit=kg. Correct.
- For Body Fat: emit `* 100 | int` from Render Template (preserving 2 decimals), divide back by **`100`** in Calculate (NOT 10000). The result is the raw percentage.
- For BMI: emit `* 100 | int`, divide by `100`. The result is the raw BMI scalar.

## Decimal precision — iOS 26.3.1 truncates Text→Number with decimals

Empirical (verified 2026-05-02): when Log Health Sample's *Sample Value* is a Text magic variable like `"132.8"` (the natural output of Render Template), Apple's text-to-Number parser silently truncates the decimal — Health stores `132 kg`. Inserting a Calculate `+ 0` between Render Template and Log Health Sample doesn't help, because the truncation has already happened by the time Calculate sees the value (it gets `132`, adds 0, returns `132`). Setting Unit=g doesn't help either: HealthKit accepts the unit label literally, so emitting `"132800"` with Unit=g still stores as `132800 g`, but more importantly the truncation issue *also* applies to the body-fat fraction (`0.3769` → `0`).

The working pattern, applied uniformly across all four logged metrics:

1. **Render Template emits an integer string** by multiplying with `* 1000` (kg → g) or `* 100` (per-cent or BMI), then `| int`. No decimals in the string → no parser truncation.
2. **Set Variable** stores it under a name like `WeightG`, `FatX100`, `LBMG`, `BMIX100`.
3. **Calculate** divides by the same factor immediately before the Log Health Sample. The division produces a real fractional Number magic variable that Log Health Sample stores correctly.
4. **Log Health Sample** uses *Calculation Result* as Sample Value, with the natural unit (kg for Weight/LBM, no unit for the unitless types).

Net cost: one extra Calculate action per value (4 extra actions). Decimals are preserved end-to-end.

## "Body Mass" vs "Weight" — Apple's UI naming

The HealthKit identifier for weight is `HKQuantityTypeIdentifierBodyMass`. Apple's Shortcuts app surfaces it in the Log Health Sample type picker as **"Weight"**, not "Body Mass". Alphabetical position is under **W**, not B. The B-section only contains *Body Fat Percentage*, *Body Mass Index*, *Body Temperature* — no plain "Body Mass".

Other types relevant to this project, with Apple's UI labels:

| HealthKit identifier | UI label in Shortcuts |
|---|---|
| HKQuantityTypeIdentifierBodyMass | **Weight** |
| HKQuantityTypeIdentifierBodyFatPercentage | Body Fat Percentage |
| HKQuantityTypeIdentifierLeanBodyMass | Lean Body Mass |
| HKQuantityTypeIdentifierBodyMassIndex | Body Mass Index |

Body Fat Percentage is stored in HealthKit as a fraction `0.0–1.0`, not a percentage — divide the HA `sensor.mi_scale_body_fat` value (which is in %) by 100 with a *Calculate* action before logging.

## macOS vs iOS

- HA Companion has separate iOS and macOS app installs. Shortcut actions are provided by whichever is installed on the editing device — building on Mac requires the Mac HA Companion.
- **Health / HealthKit does not exist on macOS.** *Log Health Sample* is unavailable on Mac. The Shortcut must be built and run on the iPhone for HealthKit writes to land. iCloud syncs the Shortcut definition between devices, so Mac is fine for the Render Template steps but not the Log steps.

## Why one-tap, not zero-tap

iOS only auto-runs Shortcuts for a small allowlist of personal-automation triggers (time, location, NFC, Focus, certain app activity). A push notification arrival is not on that list. The HA actionable notification (defined in `packages/mi_scale_apple_health.yaml`) opens the Shortcut via `shortcuts://run-shortcut?name=MiScaleToHealth`, but iOS still requires a user tap to launch it. One tap per weighing is the floor without a custom iOS app.

## Related pages

- [[shelly-mi-scale-script]] — upstream data pipeline (Shelly → MQTT → HA sensors).

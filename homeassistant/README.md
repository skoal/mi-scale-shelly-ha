# Home Assistant configuration for the Mi scale project

Artefacts:

- `packages/mi_scale.yaml` — body-composition template sensors (BMI, body fat %, muscle mass, water %, bone mass, BMR, visceral fat, metabolic age, protein %, ideal weight) computed from the Shelly-published weight/impedance plus a profile (height + birthdate + sex) exposed as editable HA helpers. Formulas are the reverse-engineered Xiaomi/Zepp Life algorithm (same as the [`bodymiscale`](https://github.com/dckiller51/bodymiscale) HACS integration).
- `packages/mi_scale_apple_health.yaml` — optional bridge to Apple Health. Sends an actionable iPhone notification on every new weighing; tapping it launches an iOS Shortcut that writes Weight, Body Fat %, Lean Body Mass and BMI to HealthKit. See [`apple_health.md`](apple_health.md) for the Shortcut build.
- `dashboards/mi_scale.yaml` — a two-view Lovelace dashboard: *Body composition* (current values + gauges) and *Trends* (90-day charts via ApexCharts, plus RSSI/impedance raw history).

## Install

HA config dir assumed to be `$HA_CONFIG` (your Docker bind-mount target for `/config`).

### 1. Enable packages (one-time)

Add this to `$HA_CONFIG/configuration.yaml` if not already present:

```yaml
homeassistant:
  packages: !include_dir_named packages
```

### 2. Drop in the package

```
mkdir -p $HA_CONFIG/packages
cp packages/mi_scale.yaml $HA_CONFIG/packages/
```

Restart HA (or *Developer Tools → YAML → Reload All YAML Configuration* is not enough here — you need a full restart the first time to pick up the `input_*` helpers).

On the next HA start the bootstrap automation will populate the profile helpers with placeholder defaults (height `175 cm`, birthdate `1990-01-01`, gender `male`). **Change them to your own values** from *Settings → Devices & Services → Helpers* — all derived sensors recompute automatically. The body-composition formulas are wrong without an accurate profile.

### 3. Install the ApexCharts frontend card

Only needed once for the *Trends* dashboard view:

1. HACS → Frontend → search for **Apexcharts Card** → Download.
2. After download, HACS prompts to reload your browser.

If you'd rather not add a HACS card, delete the `Trends` view from `dashboards/mi_scale.yaml` before importing — the *Body composition* view uses only core cards.

### 4. Import the dashboard

In HA: *Settings → Dashboards → Add dashboard → From the left sidebar → Blank dashboard → start with an empty dashboard*. Once created, open it, click *Edit Dashboard* → kebab menu (⋮) → **Raw configuration editor** → paste the contents of `dashboards/mi_scale.yaml`, save.

Alternatively, define it as a YAML-mode dashboard in `configuration.yaml`:

```yaml
lovelace:
  mode: storage
  dashboards:
    mi-scale:
      mode: yaml
      filename: dashboards/mi_scale.yaml
      title: Mi Scale
      icon: mdi:scale-bathroom
      show_in_sidebar: true
```

(Then copy `dashboards/mi_scale.yaml` to `$HA_CONFIG/dashboards/`.)

## How the numbers flow

```
Mi scale --BLE 0x181B--> Shelly 1PM Gen4
   |
   |  mJS script (scripts/shelly/mi-scale-to-mqtt.js)
   v
MQTT broker (your-broker:1883)
   |
   |  HA MQTT Discovery + subscription
   v
HA sensors:
   sensor.bathroom_scale_bathroom_scale_weight        (kg)
   sensor.bathroom_scale_bathroom_scale_impedance     (ohm)
   sensor.bathroom_scale_bathroom_scale_rssi          (dBm)
   sensor.bathroom_scale_bathroom_scale_last_reading  (ts)
   |
   |  template sensors in packages/mi_scale.yaml
   v
HA derived sensors:
   sensor.mi_scale_age, .lbm, .body_fat, .water, .bone_mass,
   .muscle_mass, .protein, .bmi, .bmr, .visceral_fat,
   .metabolic_age, .ideal_weight, .fat_mass
```

## Trend history

Charts render from HA's **recorder** database. Out of the box this keeps 10 days of detailed state history; the `group_by: 1d` aggregation in the dashboard collapses noise. If you want longer-term trends at higher fidelity, either:

- bump `recorder.purge_keep_days` in `configuration.yaml`, or
- rely on HA's **long-term statistics** (computed hourly by the `state_class: measurement` sensors in the package already) — ApexCharts pulls these transparently when spans exceed 10 days.

## Changing your profile

- **Height** — `input_number.mi_scale_height_cm` slider.
- **Birthdate** — `input_datetime.mi_scale_birthdate` date picker (age recomputes daily).
- **Gender** — `input_select.mi_scale_gender` dropdown.

All three are on the *Profile* section of the *Body composition* dashboard view.

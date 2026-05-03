# Knowledge Base Index

> Purpose: gathering data from bluetooth scale — **live since 2026-04-23** via [[shelly-mi-scale-script]].

## Hardware

- [[shelly-1pm-gen4]] — Shelly 1PM Gen4 (S4SW-001P16EU): radios, BLE modes, **Matter firmware required for BLE scripting**.
- [[mi-body-composition-scale-2]] — Xiaomi XMTZC02HM/XMTZC05HM: BLE service 0x181B, byte layout, flag bits, weight/impedance formulas.

## Shelly BLE

- [[shelly-ble-scripting]] — `BLE.Scanner`, `MQTT.publish`, mJS payload-handling idioms.
- [[shelly-ble-bthome-vs-scripting]] — Why the built-in "Bluetooth Gateway" toggle only covers Shelly BLU devices.

## Home Assistant

- [[home-assistant-xiaomi-ble]] — Native `xiaomi_ble` integration (supports Mi Scale v1+v2 natively).

## Plan & deployment

- [[integration-options]] — Three paths (ESP32 proxy, Shelly script, local HA BT) — Option B deployed.
- [[shelly-mi-scale-script]] — As-built Shelly 1PM Gen4 → Mi scale → MQTT → HA.
- [[ios-shortcuts-apple-health-bridge]] — iPhone Shortcut + HA actionable notification → HealthKit writes (iOS 26.3.1 verified).

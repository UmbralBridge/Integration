# Private access (preview)

Use a matching Windows build with device pairing support on a test instance of Home Assistant 2026.6 or newer. Back up your configuration first. This fork shares the upstream `hass_agent` domain. Do not install both together. Live pairing and PC control still need testing.

## Install from the Marketplace

After the matching release is published, open **Settings > Marketplace > Add from link** and enter `https://github.com/genio720/HASS.Agent.NET10-Integration`. Connect GitHub when prompted and choose **Integration** if asked. This is a custom repository. The v10.15.0-beta.1 release predates device credentials. Update the integration before Windows. The default branch `main` tracks the conventional upstream integration. Do not install that branch for private access.

If the beta is unavailable, use the release archive instead. Extract it to an empty directory and copy only `custom_components/hass_agent` into the configuration's `custom_components` directory. The card ships inside that directory. Remove any old dashboard resource pointing to `/local/private-pc-card.js` to avoid loading a stale copy.

## Setup

1. Restart Home Assistant and add **HASS.Agent .NET10 Integration (private)** under Devices & services. An existing empty `hass_agent:` YAML section can also load the private channel. Use a single setup method.
2. Reload the browser after setup. Add **HASS.Agent · Private PCs** from the dashboard card picker or add a manual card with `type: custom:private-pc-card`. The integration registers the module automatically. The card contains no credentials.
3. Sign in with your usual Home Assistant account and choose **Pair a PC**. Enter the HTTPS origin and your own one-time code in Windows within two minutes. Select **Save and connect on startup** for persistent pairing. No Home Assistant account token is needed.
4. Use the same account to manage the PC. **Unpair** revokes the credential, including on the next report of an open connection. Without a saved credential, unpair the previous entry and generate a new code after stopping the session. A new pairing creates a new device ID. Review any automations that reference the old sensor.
5. Ask the recipient for the user ID shown on their own card. Under **Manage access**, enter that ID, select the complete set of permissions and choose **Replace permissions**. **Revoke all** removes that account's access. **Unpair** removes the PC and all grants.

## Scope

The same account can pair multiple PCs. Complete each pairing before generating another code. In **Rename PC**, enter up to 64 printable characters and choose **Save name**. Save an empty name to restore the default. The last eight characters of the device ID remain visible. Renaming preserves permissions, pending commands and automation references.

Only the owner sees the private name and the connection IP. The new device socket uses the client address resolved by Home Assistant, which may reflect a proxy or VPN. It can change or be identical across PCs. It is never used for identity or access checks. The integration keeps the IP in memory until the activity report expires. Neither field is included in shared sensors. Older account-based clients do not report a connection IP on this channel.

The card reads private replies every two seconds. The agent sends window and media titles directly over WSS. The private registry stores device IDs, account IDs, grants and the activity sharing preference. Activity sharing is off by default. The native client connects to `/api/hass_agent/device` over WSS. The first frame exchanges the code for a random 256-bit credential, or resumes a pairing. Only a SHA-256 digest is persisted on the server. The device can report its own status and receive authorized actions. Dashboard requests still use the authenticated Home Assistant WebSocket.

Older beta clients can still use the separate transport account. When migrating, unpair the old PC, revoke the old account token in Home Assistant and pair again. Legacy entries cannot start conventional transports. Remove the old Windows service before upgrading. Stop any other publishers separately. Previously recorded history and retained MQTT messages are unaffected.

An administrator has no implicit grant. The server, dashboard resources and Windows account must be trusted. Server operators can inspect traffic or change the code. Keep debug logging disabled. Revocation stops new reads and pending commands, but cannot recall previous responses or commands already delivered. Offline data expires after eight seconds on the server. A disconnected or hidden card clears its display. The card cannot report whether Windows successfully executed a command.

## PC activity and power

In the Windows private form choose the idle threshold (default five minutes). Windows remembers the threshold and music preference per user. The manual hold resets when the app closes. The owner can see the state on the card without enabling sharing.

* Any playing Windows media session counts as use, even with no input for hours. Music counts by default. Unchecking music ignores only sessions explicitly tagged as music, which can include some browser videos.
* After playback stops, allow two minutes for buffering or a short pause. Recent input also keeps the PC active. The timers overlap.
* Players that do not publish a Windows media session can look idle. Select **Keep PC in use until unchecked** for these players. This does not change Windows sleep settings. Locking takes precedence.
* Activity describes PC use, not physical presence. If Windows cannot report playback and input is stale, activity is unknown. Display power is independent.

Only the owner can choose **Share activity with Home Assistant**. This creates a sensor such as `sensor.pc_1234abcd_activity` using the suffix shown on the card. Check the actual entity ID in Developer Tools. Home Assistant users may see the sensor and its history. Stopping sharing makes the sensor unavailable and clears its live attributes. Previously recorded states remain. No window or media titles are sent to this sensor.

The state is `active`, `playing`, `held`, `grace`, `idle`, `locked`, `unknown`, `suspending`, `resuming`, `shutting_down` or `offline`. Attributes are `in_use` (true, false or null), `monitor_power_state` and `power_state`. A missing report for eight seconds means offline with unknown power. Windows may suspend or shut down before the transition reaches the server. Shutdown includes restart and suspend may include hibernation. Neither is proof of a completed power change.

Example automation for testing before controlling a TV. Replace the entity ID. Only sustained idle triggers the notification.

```yaml
alias: PC idle check
triggers:
  - trigger: state
    entity_id: sensor.pc_1234abcd_activity
    to: "idle"
    for: "00:05:00"
actions:
  - action: persistent_notification.create
    data:
      message: "The PC has been idle for five minutes."
```

## Test

Run `python tests/test_private_access.py` and `node --test tests/private-card.test.mjs`. On a test instance check owner and administrator in separate sessions, grant only media access and revoke it while the other card is open. Test session switching, disconnect, restart and unpair. Confirm the test titles are absent from states, events, history and logs before using real data.

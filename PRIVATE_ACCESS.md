# Private access (preview)

Use [Windows 10.15.0-beta.1](https://github.com/genio720/HASS.Agent.NET10/releases/tag/v10.15.0-beta.1) with this preview on a test instance of Home Assistant 2026.6 or newer. Back up your configuration first. This fork shares the upstream `hass_agent` domain. Do not install both together. Live pairing and PC control still need testing.

## Install from the Marketplace

After the beta is published, open **Settings > Marketplace > Add from link** and enter `https://github.com/genio720/HASS.Agent.NET10-Integration`. Connect GitHub when prompted and choose **Integration** if asked. This is a custom repository. Check that the selected version is **v10.15.0-beta.1** before installing. The default branch `main` tracks the conventional upstream integration. Do not install that branch for private access.

If the beta is unavailable, use the release archive instead. Extract it to an empty directory and copy only `custom_components/hass_agent` into the configuration's `custom_components` directory. The card ships inside that directory. Remove any old dashboard resource pointing to `/local/private-pc-card.js` to avoid loading a stale copy.

## Setup

1. Restart Home Assistant and add **HASS.Agent .NET10 Integration (private)** under Devices & services. An existing empty `hass_agent:` YAML section can also load the private channel. Use a single setup method.
2. Reload the browser after setup. Add **HASS.Agent · Private PCs** from the dashboard card picker or add a manual card with `type: custom:private-pc-card`. The integration registers the module automatically. The card contains no credentials.
3. Create a dedicated non-admin Home Assistant user for the Windows connection. This account still has the normal Home Assistant user permissions. Use its long-lived token only in the Windows form.
4. As the human owner, select **Pair a PC**. Enter the code on your own Windows desktop after launching the Windows app normally. The code expires in two minutes and works once. The owner account and PC account must differ.
5. Ask the recipient for the user ID shown on their own card. Under **Manage access**, enter that ID, select the complete set of permissions and choose **Replace permissions**. **Revoke all** removes that account's access. **Unpair** removes the PC and all grants.

## Scope

The card reads private replies every two seconds. The agent sends window and media titles directly over WSS. The private registry stores device IDs, account IDs, grants and the activity sharing preference. Activity sharing is off by default. The agent retains the token in memory for reconnects until the private connection is stopped. Legacy entries cannot start conventional transports. Remove the old Windows service before upgrading. Stop any other publishers separately. Previously recorded history and retained MQTT messages are unaffected.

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

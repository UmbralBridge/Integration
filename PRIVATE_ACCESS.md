# UmbralBridge setup

Use Home Assistant 2026.6 or newer. Back up your configuration, install custom_components/umbral_bridge from this project and restart Home Assistant. When updating UmbralBridge, keep existing pairings and the dashboard card. When migrating from HASS.Agent, pair again, recreate the card and review automation targets.

## Setup

1. Restart Home Assistant and add **UmbralBridge** under Devices & services. An existing empty `umbral_bridge:` YAML section can also load the private channel. Use a single setup method.
2. Reload the browser after setup. Add **UmbralBridge · Private PCs** from the dashboard card picker or add a manual card with `type: custom:umbral-bridge-card`. The integration registers the module automatically. The card configuration contains no credentials. If old controls persist, reload the page without cache and check for an obsolete manual dashboard resource.
3. Sign in with your usual Home Assistant account and choose **Pair my session**. Use **Copy** or select the code manually. Enter the HTTPS origin and your own one-time code in Windows within two minutes. Select **Remember and reconnect at startup** for persistent pairing. No Home Assistant account token is needed.
4. Use the same account to manage the PC. **Unpair** revokes the credential, including on the next report of an open connection. Without a saved credential, unpair the previous entry and generate a new code after stopping the session. A new pairing creates a new device ID. Review any automations that reference the old sensor.
5. Ask the recipient for the user ID shown on their own card. Under **Manage access**, enter that ID, select the complete set of permissions and choose **Replace permissions**. **Revoke all** removes that account's access. **Unpair** removes the PC and all grants.

## Optional machine service

Install this integration before running the matching Windows installer. A Home Assistant administrator authorizes a new machine once under **Private PCs → Administration → Pair physical PC**. Over HTTPS, choose **Copy for Windows Setup** and paste into the first field of the Windows dialog. Check the address before confirming. If clipboard access is unavailable, enter the physical PC code and HTTPS address separately. The single-use code expires after two minutes. The machine works before Windows sign-in and requires no personal pairing. Credentials from HASS.Agent cannot be reused.

The physical PC appears automatically on the owner's full and compact cards. Under the gear → **Share basic status**, the owner can grant or revoke read access per Home Assistant user ID. Recipients see the alias, connection status, power and disconnect reason on their own cards. They receive no controls, personal session data or management permissions. Other administrators receive no implicit access. Pre-existing devices stay private until shared.

The owner may separately publish power, disconnect reason and the chosen alias to an automation sensor. No user sessions are correlated by IP. A missing heartbeat expires after eight seconds. Shutdown and restart labels describe requests observed before loss of contact. Offline status alone cannot confirm a power-off. Unpairing revokes the machine credential on the next report and leaves personal pairings intact.

The physical PC owner's card displays the last state change observed by Home Assistant, Windows uptime when available, and the last power request followed by a disconnect. Times use the Home Assistant time zone. The request time can precede detection of the disconnect. Repeated reports do not change either timestamp. A request followed by an awake report without a disconnect is discarded. These timestamps are kept in memory until integration reload or Home Assistant restart. Windows uptime may include sleep and can survive Fast Startup. None of these times are published to a sensor or included in a basic read grant.

## Pairing and old sensors

Pairings are saved together using atomic writes. Adding the physical PC preserves existing personal credentials and permissions. If a saved connection is rejected, verify the account and existing entries before pairing again. A new code creates a new ID. Never use an IP address to infer a link to a previous account.

The shared sensor shows the alias only while the owner publishes the name. Its ID stays stable. Under **Administration → Review unlinked sensors**, an administrator can check unavailable restored sensors from this integration. Review automation references before confirming removal. The integration checks again that no paired PC uses that sensor. Nothing is removed automatically.

## Dashboard views

Choose a view in the visual card editor. The gear next to each PC opens its owner settings, including renaming, automation permissions, access grants and connection details.

- **Compact** (`mode: compact`) lists every available PC with its status. Expand rows independently to see details and controls. This is the default for new cards added through the picker.
- **Full** (`mode: full`) shows all PCs with details. Use the dropdown to focus on one PC without changing the shared dashboard. Existing cards without a mode keep this view.
- **Individual** (`mode: individual`) shows only the PC selected in the editor. For YAML, set `device` to the permanent PC ID. Renaming the PC preserves the selection. If access is revoked, the card does not substitute another PC.

## Scope

The same account can pair multiple PCs. Complete each pairing before generating another code. In **Rename PC**, enter up to 64 printable characters and choose **Save name**. Save an empty name to restore the default. The heading shows the saved name or a temporary label. Use **Connection details** to copy the permanent ID. The last eight characters identify the shared sensor. Renaming preserves permissions, pending commands and automation references.

By default only the owner sees the private name and the connection IP. The new device socket uses the client address resolved by Home Assistant, which may reflect a proxy or VPN. It can change or be identical across PCs. It is never used for identity or access checks. The integration keeps the IP in memory until the activity report expires. Publishing either field can expose it in history. Older account-based clients do not report a connection IP on this channel.

The card reads private replies every two seconds. Windows sends titles over WSS unless disabled in **Privacy and local rules**. The private registry stores device IDs, account IDs, names, grants and automation permissions. Activity sharing is off by default. The native client connects to `/api/umbral_bridge/device` over WSS. The first frame exchanges the code for a random 256-bit credential, or resumes a pairing. Only a SHA-256 digest is persisted on the server. The device can report its own status and receive authorized actions. Dashboard requests still use the authenticated Home Assistant WebSocket.

To switch from HASS.Agent, first back up your configuration and record automation permissions. Stop the old publishers and service during cutover. Pair the machine and each personal session separately using new codes. Check the new entity IDs, update automations and verify access before retiring the old installation and revoking its credentials. Existing history and retained MQTT messages are unaffected.

An administrator has no implicit grant. The server, dashboard resources and Windows account must be trusted. Server operators can inspect traffic or change the code. Keep debug logging disabled. Revocation stops new reads and pending commands, but cannot recall previous responses or commands already delivered. Offline data expires after eight seconds on the server. A disconnected or hidden card clears its display. The card cannot report whether Windows successfully executed a command.

## PC activity and power

In the Windows private form choose the idle threshold (default five minutes). Windows remembers the threshold and music preference per user. The manual hold resets when the app closes. The owner can see the state on the card without enabling sharing.

* Music counts as use by default. Excluding it lets the PC become idle during music or experimental audio-only detection. Video still counts. A playing Windows session of unspecified type counts as use.
* After playback stops, allow two minutes for buffering or a short pause. Recent input also keeps the PC active. The timers overlap.
* Players that do not publish a Windows media session can look idle. Select **Keep PC in use until unchecked** for these players. This does not change Windows sleep settings. Locking takes precedence.
* Activity describes PC use, not physical presence. If Windows cannot report playback and input is stale, activity is unknown. Display power is independent.

### Automation permissions

The owner can select an individual session or pause all compatible sessions, videos or music. The controls appear above changing titles. Each group action keeps its place while multiple sessions are present. A disabled action has no eligible targets or is waiting for the previous command. The number on the button counts eligible targets. Resume group only includes sessions that Companion successfully paused through a group command and subsequently observed paused. Multiple pauses accumulate until playback resumes, the session disappears, the desktop locks or the connection resets. Playback that was already paused stays paused. New sessions cannot join an in-flight command. Group commands require a matching Companion and use private session IDs. Shared users and automations cannot send a target list.

The private card checks media control availability separately from automation permissions. With a compatible Windows client, keep the player in the foreground if it does not register a Windows media session. Wait for a pending command to clear before trying again. Delivery to Windows does not guarantee that the player changed state.

Windows can include a custom name with each live rule result. The private card displays the name only to users allowed to read that rule. The name disappears when the result expires or the PC locks. Automation attributes keep their numbered keys and contain only boolean results. Changing the name or condition preserves existing permissions.

Only the owner can select **Automation permissions**. Each field and command is off by default. Existing activity sharing enables only activity, power and screen. **Manage access** separately grants individual users access to data and controls on the private card. These grants cannot restrict access to data published on a shared entity.

Selecting data creates a sensor such as `sensor.pc_1234abcd_activity`. Check the entity ID in Developer Tools. Home Assistant users may see published values in states, history and automation traces. Removing a permission clears the live attribute, not previous records. Title fields (`window`, `media`), `ip`, `name` and rule results (`rule_1` through `rule_4`) are independent attributes. Avoid publishing sensitive fields. For example, set Windows rule 1 to match a foreground app, enable only rule 1 here, then trigger on attribute `rule_1` changing from false to true. Disabled or unavailable results are absent. The state is `online` when neither activity nor power is selected and reports are arriving.

The following playback attributes are individually opt-in and independent of titles and numbered rules. A compatible companion reports them only while awake and unlocked. Missing values are unavailable, so check explicitly for true or false.

* `media_playing` indicates detected playback, including excluded music.
* `media_type` is `music`, `video` or `unknown`. A paused session may retain its type.
* `media_counts_as_activity` indicates whether playback itself currently keeps the PC in use. Recent input, manual hold and pause grace can keep `in_use` true independently.

* `media_state` is `playing`, `paused`, `stopped` or `unknown`. A paused session can still have a title.
* `media_player` is the automatic player's Windows application label, if available.
* `media_session_count` counts tracked playing and paused sessions. A decoder without an identifiable player can produce playback without a session.

With multiple sessions, the owner can select a player on each card. The list contains up to 16 sessions. The selection targets only the playback button. PC metrics, automations and other cards continue using automatic selection. If the target disappears or changes playback state, the queued command is discarded. No list, session ID or selection is published as an entity attribute. Guests can only control the automatic player with the playback grant. A foreground video without metadata may show the window caption on the owner's card when both title options are enabled. This fallback stays out of the media attribute.

For example, after the idle timeout with music excluded, the sensor can be `idle` with `in_use: false`, `media_playing: true`, `media_type: music` and `media_counts_as_activity: false`. Existing playback rules also detect excluded music. Review any automations that use these rules to infer presence.

Enable each command separately to use `umbral_bridge.private_command` with `device` (full ID under Connection details) and `action` (`play_pause` or `lock`). An automation without a user context can issue an enabled command. Calls with a user context additionally need that user's PC permission. Check who can edit or trigger automations. A successful call queues the command for up to five seconds and does not confirm execution.

With all three coarse fields selected the state is `active`, `playing`, `held`, `grace`, `idle`, `locked`, `unknown`, `suspending`, `resuming`, `shutting_down` or `offline`. Attributes are `in_use` (true, false or null), `monitor_power_state` and `power_state`. A missing report for eight seconds means offline with unknown power. Windows may suspend or shut down before the transition reaches the server. Shutdown includes restart and suspend may include hibernation. Neither is proof of a completed power change.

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

Run `python tests/test_private_access.py` and `node --test tests/private-card.test.mjs`. On a test instance check owner and administrator in separate sessions, grant only media access and revoke it while the other card is open. Test session switching, disconnect, restart and unpair. With title publication disabled, confirm the test titles are absent from states, events, history and logs before using real data.

### Why a PC went offline

Enable `disconnect_reason` separately for automations or other users. It appears only while offline and clears on the next report. The integration keeps this information in memory. Publishing it can leave a record in Home Assistant history.

- `manual` means the client explicitly disconnected or exited.
- `logoff` means Windows confirmed a personal session sign-out.
- `shutdown`, `restart` and `suspend` indicate a reported request. They cannot confirm completion.
- `connection_lost` means reports expired without a recognized power transition. This includes network failures and missed shutdown notices.
- `unknown` means there is insufficient information, including after a Home Assistant restart.

For power automations, require a suitable reason and recheck that the PC remains offline after a delay. Do not infer shutdown from offline status alone.

# Private access (preview)

Use matching privacy branches of the Windows app and this integration on an isolated test instance. No Home Assistant Core installation or live PC has been used to validate this preview.

## Setup

1. Copy `custom_components/hass_agent` to the test configuration's `custom_components` directory. Load the integration at startup with an empty `hass_agent:` section in configuration.yaml if no entry loads it. Restart Home Assistant. Avoid a second copy of the same domain.
2. Copy `private-pc-card.js` to `www` under the configuration directory. Add `/local/private-pc-card.js` as a JavaScript module in dashboard resources. Add a manual card with `type: custom:private-pc-card`. The card contains no credentials.
3. Create a dedicated non-admin Home Assistant user for the Windows connection. This account still has the normal Home Assistant user permissions. Use its long-lived token only in the Windows form.
4. As the human owner, select **Pair a PC**. Enter the code on your own Windows desktop running with `--private`. The code expires in two minutes and works once. The owner account and PC account must differ.
5. Ask the recipient for the user ID shown on their own card. Under **Manage access**, enter that ID, select the complete set of permissions and choose **Replace permissions**. **Revoke all** removes that account's access. **Unpair** removes the PC and all grants.

## Scope

The card reads private replies every two seconds. The agent sends window and media titles directly over WSS. Only the device ID, account IDs and grants are saved by this feature. No standard entities or service calls are created for a private PC. Ordinary MQTT, service and tray connections remain independent and are outside this policy. Stop them before testing. Existing recorder data is unaffected.

An administrator has no implicit grant. The server, dashboard resources and Windows account must be trusted. Server operators can inspect traffic or change the code. Keep debug logging disabled. Revocation stops new reads and pending commands, but cannot recall previous responses or commands already delivered. Offline data expires after eight seconds on the server. A disconnected or hidden card clears its display. The card cannot report whether Windows successfully executed a command.

## Test

Run `python tests/test_private_access.py` and `node --check private-pc-card.js`. On a test instance check owner and administrator in separate sessions, grant only media access and revoke it while the other card is open. Test session switching, disconnect, restart and unpair. Confirm the test titles are absent from states, events, history and logs before using real data.

# Tests

The integration's tests run on Home Assistant itself, through
[pytest-homeassistant](https://github.com/home-assistant/core/tree/dev/packages/pytest-homeassistant),
Home Assistant's own test package. The private lifecycle tests use the actual UmbralBridge entry points.
Tests in `legacy/` use test-only setup hooks and a mocked MQTT client to exercise historical transports.
The socket suite uses a local loopback server. None of the tests require a Windows PC.

| File | What it covers |
|------|----------------|
| `test_private_lifecycle.py` | private setup, unload, reload and rejection of legacy connections |
| `test_device_socket.py` | local WebSocket pairing, reconnection, power reports and commands |
| `private-card.test.mjs` | rendering, privacy controls and dashboard configuration |
| `test_notify.py` | the notification action: fields of their own winning over `data`, pictures on this Home Assistant signed and sent with the internal and the external address, MQTT and HA API delivery |
| `test_sensor.py` | custom sensors: values of every kind, texts cut to the state limit, a text with a unit turning into unknown with a single log line |
| `test_services.py` | the actions are registered and refuse bad input |
| `test_init.py` | the announce request waits until Home Assistant has started |
| `test_setup.py` | a PC on the HA API set up, reloaded and unloaded the way Home Assistant does it, and the announce request a moment after each setup |
| `test_hardening.py` | what a PC, or anything that can publish to the broker, must not be able to do: speak for another PC, take its name, send its notifications elsewhere, link a release outside GitHub, have a picture path signed that is not one |
| `test_ws_commands.py` | the HA API commands for a PC with a Home Assistant user of its own: approval of a new user, only its own events and commands, the user an administrator creates for it, never a token for a person's account |
| `test_update.py` | the update entity after an update: no old "update available" while the new version comes online, only what the PC sends next; no Install for a PC that installs updates only at the PC |

They need Linux (or WSL) and Python 3.14.2 or newer, like Home Assistant 2026.12:

```bash
python -m pip install -r requirements_test.txt
# aiohttp TestServer uses real loopback sockets, which the HA plugin blocks.
python -m unittest tests.test_device_socket
python -m pytest -q --ignore=tests/test_device_socket.py
node --test tests/private-card.test.mjs
```

GitHub Actions runs them on every pull request and on main (`.github/workflows/tests.yaml`).
Every bug fix comes with a test that fails without the fix.

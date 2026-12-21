<picture>
  <source media="(prefers-color-scheme: dark)" srcset="branding/dark.svg">
  <img alt="UmbralBridge" src="branding/light.svg" width="380">
</picture>

# UmbralBridge Integration

Windows power status and private desktop sessions for Home Assistant. Version 1.0.0.

[Illustrated user guide](docs/manual.md) · [Manual ilustrado en español](docs/manual.es.md)

See the [setup guide](PRIVATE_ACCESS.md). Add the UmbralBridge card with type `custom:umbral-bridge-card`.

## Migrating from HASS.Agent

Back up Home Assistant and record your current automations before switching. UmbralBridge uses new credentials and settings. Pair again and check sensor references before retiring the previous installation. Home Assistant remains a trusted server.

## Credits

Derived from [HASS.Agent.NET10-Integration](https://github.com/v1k70rk4/HASS.Agent.NET10-Integration) and the [private access fork](https://github.com/genio720/HASS.Agent.NET10-Integration). See [MIT license](LICENSE).

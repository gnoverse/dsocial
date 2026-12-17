# dSocial services

The dSocial indexer and the notification service, on a server that runs Traefik (the external network
`traefik_default`, a certificate resolver). One instance per chain:

| Instance (`NET`) | Chain | Indexer | Notification | Reads the tx-indexer |
|---|---|---|---|---|
| `onyx` | onyx-1 | `https://indexer-onyx.gno.berty.io` | `https://notification-onyx.gno.berty.io` | `onyx-tx-indexer:8546` on `gno-onyx` |
| `berty` | Berty dev (gnodev, chain id `dev`) | `https://indexer.gno.berty.io` | `https://notification.gno.berty.io` | `dev-tx-indexer:8546` on `gno-dev` |

- **indexer**: the dSocial indexer (`tools/indexer-service`) for the realm `gno.land/r/nym-berty000/social`.
- **notification**: the notification service (`tools/notification-service`), with its database in
  `./data/<net>/notification`.

Each instance is its own compose project (`dsocial-<net>`), with its settings in `<net>.env` (see
`<net>.env.example`). The two share the images, built from this checkout: check out the ref to run (e.g.
`feat/moderation` before it is merged) and pull before `make up`.

Only dSocial's services are here. The chains' nodes and tx-indexers run on the same machine from Berty's infra
repository, which creates the Docker networks these stacks join; start them first:

- onyx-1: `svc-ams-1/gno` (the onyx-1 node under gnovisor, its tx-indexer);
- Berty dev: `svc-ams-1/gno-dev` (gnodev with dSocial's realm, the faucets, the tx-indexer).

## Run

```bash
cd tools/infra
cp onyx.env.example onyx.env     # and berty.env.example to berty.env; the hostnames need their DNS records
make up NET=onyx
make up NET=berty
```

Update: `git pull`, then `make up NET=onyx` and `make up NET=berty`. The app's presets
(`mobile/src/constants/networks.ts`) use these hostnames.

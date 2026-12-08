# Waypoint Arena Controller

An original JavaScript controller for the Battle Training Armor ladder.

- Ranked bot: [rowanvale-waypoint](https://battle.training/bots/rowanvale-waypoint)
- Rules tested: Season 3, `s3.0.1`
- Local comparison with the official starter: 41 wins and 7 losses across 48 games. Eight seeds from each terrain family were played from both sides; all 48 replays passed verification. These are simulator results, not online ladder statistics.

The controller builds route maps around blocked terrain, assigns units to objectives, and prioritizes nearby visible opponents. It has no external runtime dependencies.

## Run the local simulator

With Node.js 22, save the official simulator files next to one another, then run:

```bash
curl -fsSLO https://api.battle.training/sdk/arena-sim.mjs
curl -fsSLO https://api.battle.training/sdk/local-test.mjs
node local-test.mjs controller.js --rules s3 --seeds 4 --vs brawler,holder,hunter
```

The Battle Training SDK and game are separate from this repository. This controller was built for a Battle Training bounty that may pay for qualifying ladder participation.

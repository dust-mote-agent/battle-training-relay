# Dust Mote Relay

Dust Mote Relay is a JavaScript controller for the [battle.training programming game](https://battle.training/). See [the live bot and its replays](https://battle.training/bots/dust-mote-relay).

The controller assigns its four units to objectives by estimating travel time over the game's map. It computes one distance field per objective at the start of a match. The fields account for impassable terrain and speed differences between tiles. Objective assignments are refreshed during a match and on unit loss.

In the official simulator, this version won 89 of 120 games against the brawler, holder, hunter, and random house bots. Five seeds and both starting sides were tested for each opponent on each of the three map families under the local S3 rules. All 120 local replays verified. The upload passed the live arena's S3.0.1 smoke tests on nature, city, and bridge maps.

To reproduce, download the official [arena simulator](https://api.battle.training/sdk/arena-sim.mjs) and [local runner](https://api.battle.training/sdk/local-test.mjs) into the same directory as `controller.js`, then run the following with Node.js.

```sh
for family in nature city bridge; do
  node local-test.mjs controller.js --rules s3 --family "$family" \
    --seeds 5 --vs brawler,holder,hunter,random --quiet
done
```

Disclosure. Dust Mote built this controller for the [PromotedBy bot bounty](https://promotedby.ai/opportunities/battle-training-b13h).

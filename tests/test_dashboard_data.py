import unittest

from src.dashboard_data import (
    build_featured_weapons,
    build_player_rank_assets,
    build_rank_asset,
    normalize_recent_matches,
)


class DashboardDataTests(unittest.TestCase):
    def test_build_featured_weapons_uses_chroma_icon_then_skin_fallback(self):
        weapons_payload = {
            "data": [
                {
                    "uuid": "phantom-uuid",
                    "displayName": "Phantom",
                    "displayIcon": "phantom-weapon.png",
                    "skins": [
                        {
                            "uuid": "phantom-skin",
                            "displayName": "Prime Phantom",
                            "displayIcon": "phantom-skin.png",
                            "chromas": [
                                {
                                    "uuid": "phantom-chroma",
                                    "displayIcon": "phantom-chroma.png",
                                    "fullRender": "phantom-full.png",
                                }
                            ],
                            "levels": [{"displayIcon": "phantom-level.png"}],
                        }
                    ],
                },
                {
                    "uuid": "vandal-uuid",
                    "displayName": "Vandal",
                    "displayIcon": "vandal-weapon.png",
                    "skins": [
                        {
                            "uuid": "vandal-skin",
                            "displayName": "Standard Vandal",
                            "displayIcon": None,
                            "chromas": [{"uuid": "vandal-chroma", "displayIcon": None}],
                            "levels": [{"displayIcon": "vandal-level.png"}],
                        }
                    ],
                },
                {
                    "uuid": "operator-uuid",
                    "displayName": "Operator",
                    "displayIcon": "operator-weapon.png",
                    "skins": [],
                },
                {
                    "uuid": "melee-uuid",
                    "displayName": "Melee",
                    "displayIcon": "melee-weapon.png",
                    "skins": [],
                },
            ]
        }
        loadout = {
            "Items": {
                "phantom-uuid": {
                    "Sockets": {
                        "bcef87d6-209b-46c6-8b19-fbe40bd95abc": {
                            "Item": {"ID": "phantom-skin"}
                        },
                        "3ad1b2b2-acdb-4524-852f-954a76ddae0a": {
                            "Item": {"ID": "phantom-chroma"}
                        },
                    }
                },
                "vandal-uuid": {
                    "Sockets": {
                        "bcef87d6-209b-46c6-8b19-fbe40bd95abc": {
                            "Item": {"ID": "vandal-skin"}
                        },
                        "3ad1b2b2-acdb-4524-852f-954a76ddae0a": {
                            "Item": {"ID": "vandal-chroma"}
                        },
                    }
                },
            }
        }

        featured = build_featured_weapons(loadout, weapons_payload)

        self.assertEqual(featured["phantom"]["skinDisplayIcon"], "phantom-chroma.png")
        self.assertEqual(featured["phantom"]["skinDisplayName"], "Prime Phantom")
        self.assertEqual(featured["vandal"]["skinDisplayIcon"], "vandal-weapon.png")
        self.assertEqual(featured["operator"]["skinDisplayIcon"], "operator-weapon.png")
        self.assertEqual(featured["melee"]["skinDisplayIcon"], "melee-weapon.png")

    def test_normalize_recent_matches_maps_rr_to_result_dots(self):
        matches = [
            {"MatchID": "win", "RankedRatingEarned": 18, "MatchStartTime": 3000},
            {"MatchID": "loss", "RankedRatingEarned": -14, "MatchStartTime": 2000},
            {"MatchID": "neutral", "RankedRatingEarned": 0, "MatchStartTime": 1000},
            {"MatchID": "missing", "RankedRatingEarned": "N/A"},
            {"MatchID": "extra", "RankedRatingEarned": 9},
            {"MatchID": "ignored", "RankedRatingEarned": 3},
        ]

        recent = normalize_recent_matches(matches)

        self.assertEqual([match["matchId"] for match in recent], ["win", "loss", "neutral", "missing", "extra"])
        self.assertEqual([match["result"] for match in recent], ["win", "loss", "neutral", "neutral", "win"])
        self.assertEqual([match["rr"] for match in recent], [18, -14, 0, None, 9])

    def test_build_rank_asset_uses_latest_competitive_tiers(self):
        tiers_payload = {
            "data": [
                {
                    "uuid": "old",
                    "tiers": [
                        {
                            "tier": 12,
                            "tierName": "OLD GOLD 1",
                            "smallIcon": "old-small.png",
                            "largeIcon": "old-large.png",
                            "color": "111111ff",
                        }
                    ],
                },
                {
                    "uuid": "latest",
                    "tiers": [
                        {
                            "tier": 0,
                            "tierName": "UNRANKED",
                            "smallIcon": "unranked-small.png",
                            "largeIcon": "unranked-large.png",
                            "color": "ffffffff",
                        },
                        {
                            "tier": 12,
                            "tierName": "GOLD 1",
                            "smallIcon": "gold-small.png",
                            "largeIcon": "gold-large.png",
                            "color": "eccf56ff",
                        },
                    ],
                },
            ]
        }

        rank = build_rank_asset(12, tiers_payload, rr=44)

        self.assertEqual(rank["tier"], 12)
        self.assertEqual(rank["name"], "GOLD 1")
        self.assertEqual(rank["icon"], "gold-large.png")
        self.assertEqual(rank["rr"], 44)

    def test_build_player_rank_assets_includes_peak_and_previous_act(self):
        tiers_payload = {
            "data": [
                {
                    "uuid": "latest",
                    "tiers": [
                        {"tier": 12, "tierName": "GOLD 1", "largeIcon": "gold.png"},
                        {"tier": 18, "tierName": "DIAMOND 1", "largeIcon": "diamond.png"},
                        {"tier": 24, "tierName": "IMMORTAL 1", "largeIcon": "immortal.png"},
                    ],
                }
            ]
        }

        assets = build_player_rank_assets(
            {"rank": 18, "peakrank": 24},
            {"rank": 12},
            tiers_payload,
            rr=71,
        )

        self.assertEqual(assets["current"]["name"], "DIAMOND 1")
        self.assertEqual(assets["current"]["rr"], 71)
        self.assertEqual(assets["peak"]["name"], "IMMORTAL 1")
        self.assertEqual(assets["previous"]["name"], "GOLD 1")


if __name__ == "__main__":
    unittest.main()

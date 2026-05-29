import unittest

from src.player_stats import PlayerStats


class FakeConfig:
    def get_table_flag(self, key):
        return False


class FakeResponse:
    ok = True
    status_code = 200

    def json(self):
        return {
            "Matches": [
                {"MatchID": "match-1", "RankedRatingEarned": 22},
                {"MatchID": "match-2", "RankedRatingEarned": -11},
            ]
        }


class FakeRequests:
    def __init__(self):
        self.endpoints = []

    def fetch(self, url_type, endpoint, method, rate_limit_seconds=5):
        self.endpoints.append(endpoint)
        return FakeResponse()


class PlayerStatsTests(unittest.TestCase):
    def test_get_stats_fetches_recent_matches_without_match_details_when_stats_disabled(self):
        requests = FakeRequests()
        stats = PlayerStats(requests, log=lambda msg: None, config=FakeConfig())

        result = stats.get_stats("player-puuid")

        self.assertEqual([match["result"] for match in result["recentMatches"]], ["win", "loss"])
        self.assertIn("endIndex=5", requests.endpoints[0])
        self.assertEqual(len(requests.endpoints), 1)


if __name__ == "__main__":
    unittest.main()

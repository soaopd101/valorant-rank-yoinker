import time

from src.dashboard_data import normalize_recent_matches


class PlayerStats:
    def __init__(self, Requests, log, config):
        self.Requests = Requests
        self.log = log
        self.config = config
        self.match_details_cache = {}
        self.competitive_updates_cache = {}
        self.competitive_updates_ttl_seconds = 60

    def clear_runtime_cache(self):
        """Clear transient runtime caches (safe to call on MENUS/new match)."""
        self.match_details_cache.clear()

    def _default_stats(self):
        return {
            "kd": "N/A",
            "hs": "N/A",
            "RankedRatingEarned": "N/A",
            "AFKPenalty": "N/A",
            "recentMatches": [],
        }

    def _get_competitive_updates_cached(self, puuid, limit=5):
        now = time.time()
        cached = self.competitive_updates_cache.get(puuid)
        if cached is not None and (now - cached["ts"]) < self.competitive_updates_ttl_seconds:
            return cached["matches"]

        response = self.Requests.fetch(
            "pd",
            f"/mmr/v1/players/{puuid}/competitiveupdates?startIndex=0&endIndex={limit}&queue=competitive",
            "get",
        )
        matches = response.json().get("Matches", [])
        self.competitive_updates_cache[puuid] = {"matches": matches, "ts": now}
        return matches

    def _get_match_details_cached(self, match_id):
        """Fetch /match-details once per match_id for this runtime session."""
        if not match_id:
            return None

        if match_id in self.match_details_cache:
            return self.match_details_cache[match_id]

        match_response = self.Requests.fetch(
            "pd",
            f"/match-details/v1/matches/{match_id}",
            "get",
        )

        if match_response.status_code == 404:
            return None

        match_data = match_response.json()
        self.match_details_cache[match_id] = match_data
        return match_data

    def get_stats(self, puuid):
        # Fetch competitive updates
        try:
            matches = self._get_competitive_updates_cached(puuid)
            recent_matches = normalize_recent_matches(matches)
            if not matches:
                return self._default_stats()
        except Exception as e:
            self.log(f"Error fetching competitive updates: {e}")
            return self._default_stats()

        match_summary = matches[0]
        match_id = match_summary.get("MatchID")
        if not self.config.get_table_flag(
            "headshot_percent"
        ) and not self.config.get_table_flag("kd"):
            stats = self._default_stats()
            stats["recentMatches"] = recent_matches
            return stats

        if not match_id:
            stats = self._default_stats()
            stats["recentMatches"] = recent_matches
            return stats

        try:
            match_data = self._get_match_details_cached(match_id)
            if match_data is None:
                stats = self._default_stats()
                stats["recentMatches"] = recent_matches
                return stats
        except Exception as e:
            self.log(f"Error fetching match details: {e}")
            stats = self._default_stats()
            stats["recentMatches"] = recent_matches
            return stats

        stats = self._process_match_data(puuid, match_data, match_summary)
        stats["recentMatches"] = recent_matches
        return stats

    def _process_match_data(self, puuid, match_data, match_summary):
        total_hits, total_headshots, kills, deaths = 0, 0, 0, 0

        # Extract round stats
        for rround in match_data.get("roundResults", []):
            for player in rround.get("playerStats", []):
                if player.get("subject") == puuid:
                    for hits in player.get("damage", []):
                        total_hits += (
                            hits.get("legshots", 0)
                            + hits.get("bodyshots", 0)
                            + hits.get("headshots", 0)
                        )
                        total_headshots += hits.get("headshots", 0)

        # Extract overall player stats
        for player in match_data.get("players", []):
            if player.get("subject") == puuid:
                stats = player.get("stats", {})
                kills = stats.get("kills", 0)
                deaths = stats.get("deaths", 0)
                break

        # Calculate KD
        kd = round(kills / deaths, 2) if deaths else kills

        ranked_rating_earned = match_summary.get("RankedRatingEarned", "N/A")
        afk_penalty = match_summary.get("AFKPenalty", "N/A")

        # Compile final stats
        final_stats = {
            "kd": kd,
            "hs": round((total_headshots / total_hits) * 100) if total_hits else "N/A",
            "RankedRatingEarned": ranked_rating_earned,
            "AFKPenalty": afk_penalty,
        }
        return final_stats


if __name__ == "__main__":
    from constants import version
    from requestsV import Requests
    from logs import Logging
    from errors import Error
    import urllib3

    urllib3.disable_warnings(urllib3.exceptions.InsecureRequestWarning)

    Logging = Logging()
    log = Logging.log
    ErrorSRC = Error(log)
    Requests = Requests(version, log, ErrorSRC)

    player_stats = PlayerStats(Requests, log, "a")
    result = player_stats.get_stats("963ad672-61e1-537e-8449-06ece1a5ceb7")
    print(result)

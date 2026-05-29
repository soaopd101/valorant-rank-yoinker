import requests


class ValorantAssets:
    def __init__(self, request_get=None, log=None):
        self.request_get = request_get or requests.get
        self.log = log
        self._cache = {}

    def _fetch(self, key, url):
        if key not in self._cache:
            if self.log:
                self.log(f"fetching Valorant asset payload: {key}")
            self._cache[key] = self.request_get(url).json()
        return self._cache[key]

    def weapons(self):
        return self._fetch("weapons", "https://valorant-api.com/v1/weapons")

    def skins(self):
        return self._fetch("skins", "https://valorant-api.com/v1/weapons/skins")

    def agents(self):
        return self._fetch(
            "agents",
            "https://valorant-api.com/v1/agents?isPlayableCharacter=true",
        )

    def sprays(self):
        return self._fetch("sprays", "https://valorant-api.com/v1/sprays")

    def buddies(self):
        return self._fetch("buddies", "https://valorant-api.com/v1/buddies")

    def titles(self):
        return self._fetch("titles", "https://valorant-api.com/v1/playertitles")

    def player_cards(self):
        return self._fetch("player_cards", "https://valorant-api.com/v1/playercards")

    def competitive_tiers(self):
        return self._fetch(
            "competitive_tiers",
            "https://valorant-api.com/v1/competitivetiers",
        )

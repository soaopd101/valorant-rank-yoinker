import unittest

from src.valorant_assets import ValorantAssets


class ValorantAssetsTests(unittest.TestCase):
    def test_fetches_each_public_payload_once(self):
        calls = []

        class FakeResponse:
            def __init__(self, url):
                self.url = url

            def json(self):
                return {"url": self.url}

        def fake_get(url):
            calls.append(url)
            return FakeResponse(url)

        assets = ValorantAssets(request_get=fake_get)

        self.assertEqual(assets.weapons(), assets.weapons())
        self.assertEqual(assets.agents(), assets.agents())

        self.assertEqual(len(calls), 2)
        self.assertIn("weapons", calls[0])
        self.assertIn("agents", calls[1])


if __name__ == "__main__":
    unittest.main()

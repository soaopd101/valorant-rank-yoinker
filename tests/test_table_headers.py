import unittest

from src.table import HEADER_EARNED_RR


class TableHeaderTests(unittest.TestCase):
    def test_earned_rr_header_is_ascii_safe_for_redirected_windows_output(self):
        HEADER_EARNED_RR.encode("ascii")


if __name__ == "__main__":
    unittest.main()

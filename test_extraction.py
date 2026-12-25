import unittest

from extraction import extract


class DateTests(unittest.TestCase):
    def test_holidays_and_reopening(self):
        text = """Date of issue: 24 December 2026
Closed on 25th and 26th December 2026 on account of Christmas and Boxing Day.
Classes resume on 28 December 2026."""
        self.assertEqual([e["stamp"] for e in extract(text)],
                         ["2026-12-25", "2026-12-26", "2026-12-28"])

    def test_exam_columns(self):
        text = """EXAM TIMETABLE
Date: 19-12-2026
EXAM TIME:
10:00 AM to 01:00 PM
30-12-2026
02-01-2027"""
        self.assertEqual([e["stamp"] for e in extract(text)],
                         ["2026-12-30T10:00", "2027-01-02T10:00"])

    def test_notes_without_dates(self):
        self.assertEqual(extract("Unit 4: Routing algorithms"), [])

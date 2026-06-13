"""Unit tests for the streak tracker module."""

import pytest
from unittest.mock import MagicMock

from app.ai.streak_tracker import record_attempt, get_streak, update_streak


# --- record_attempt tests ---


class TestRecordAttempt:
    def test_correct_resets_to_zero(self):
        assert record_attempt(3, True) == 0

    def test_correct_from_zero_stays_zero(self):
        assert record_attempt(0, True) == 0

    def test_wrong_increments_from_zero(self):
        assert record_attempt(0, False) == 1

    def test_wrong_increments_from_nonzero(self):
        assert record_attempt(2, False) == 3

    def test_wrong_increments_from_one(self):
        assert record_attempt(1, False) == 2


# --- get_streak tests ---


class TestGetStreak:
    def test_returns_count_for_existing_concept(self):
        qs = MagicMock()
        qs.streak = {"add_within_10": 2, "sub_within_20": 1}
        assert get_streak(qs, "add_within_10") == 2

    def test_returns_zero_for_missing_concept(self):
        qs = MagicMock()
        qs.streak = {"add_within_10": 2}
        assert get_streak(qs, "mul_basics") == 0

    def test_returns_zero_when_streak_is_none(self):
        qs = MagicMock()
        qs.streak = None
        assert get_streak(qs, "add_within_10") == 0

    def test_returns_zero_when_streak_is_empty(self):
        qs = MagicMock()
        qs.streak = {}
        assert get_streak(qs, "add_within_10") == 0


# --- update_streak tests ---


class TestUpdateStreak:
    def test_sets_nonzero_count(self):
        qs = MagicMock()
        qs.streak = {}
        update_streak(qs, "add_within_10", 2)
        assert qs.streak == {"add_within_10": 2}

    def test_removes_concept_when_count_is_zero(self):
        qs = MagicMock()
        qs.streak = {"add_within_10": 3}
        update_streak(qs, "add_within_10", 0)
        assert "add_within_10" not in qs.streak

    def test_preserves_other_concepts(self):
        qs = MagicMock()
        qs.streak = {"add_within_10": 2, "sub_within_20": 1}
        update_streak(qs, "add_within_10", 0)
        assert qs.streak == {"sub_within_20": 1}

    def test_handles_none_streak(self):
        qs = MagicMock()
        qs.streak = None
        update_streak(qs, "add_within_10", 1)
        assert qs.streak == {"add_within_10": 1}

    def test_overwrites_existing_count(self):
        qs = MagicMock()
        qs.streak = {"add_within_10": 1}
        update_streak(qs, "add_within_10", 3)
        assert qs.streak == {"add_within_10": 3}

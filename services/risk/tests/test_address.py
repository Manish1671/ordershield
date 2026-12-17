import pytest

from ordershield_risk.address import assess_address
from ordershield_risk.pincodes import normalize_state, pincode_matches_state
from ordershield_risk.schemas import AddressIn


def addr(line1: str, line2: str | None = None, **kw: str) -> AddressIn:
    base = {"city": "Pune", "state": "Maharashtra", "pincode": "411001"}
    base.update(kw)
    return AddressIn(line1=line1, line2=line2, **base)


def codes(a: AddressIn) -> set[str]:
    return {i.code for i in assess_address(a).issues}


def test_complete_address_scores_high() -> None:
    q = assess_address(addr("Flat 302, Shanti Residency", "Koregaon Park"))
    assert q.score == 100
    assert q.issues == []


def test_hinglish_landmark_only_address_is_flagged() -> None:
    q = assess_address(addr("hanuman mandir ke paas"))
    found = {i.code for i in q.issues}
    assert {"LANDMARK_ONLY", "NO_HOUSE_NUMBER", "HINGLISH_DIRECTIONS"} <= found
    assert q.score < 50
    assert all(i.suggestion for i in q.issues)


@pytest.mark.parametrize("line1", ["na", "same as before", "call me", "asdfgh", "....."])
def test_placeholders(line1: str) -> None:
    assert "PLACEHOLDER" in codes(addr(line1))


def test_near_landmark_with_house_number_is_not_landmark_only() -> None:
    assert "LANDMARK_ONLY" not in codes(addr("H.No 45, near bus stand", "Civil Lines"))


def test_pincode_state_mismatch() -> None:
    assert "PINCODE_STATE_MISMATCH" in codes(addr("Flat 2, Lake View", "Sector 4", state="Bihar"))
    assert "PINCODE_STATE_MISMATCH" not in codes(addr("Flat 2, Lake View", "Sector 4", state="MH"))


def test_state_normalization() -> None:
    assert normalize_state("U.P.".replace(".", "")) == "uttar pradesh"
    assert normalize_state("Jammu & Kashmir") == "jammu and kashmir"
    assert pincode_matches_state("110001", "NCT of Delhi") is True
    assert pincode_matches_state("999999", "Delhi") is None

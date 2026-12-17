"""Address quality: how likely is a courier to find this address?

Scores 0-100 (100 = complete) with issues a customer can fix. Rules are tuned for Indian
addresses, including Hinglish directions ("mandir ke paas") that describe a spot relative to a
landmark rather than naming a house.
"""

import re

from ordershield_risk.pincodes import pincode_matches_state
from ordershield_risk.schemas import AddressIn, AddressIssue, AddressQuality

_HOUSE_NUMBER = re.compile(
    r"\b(flat|house|h\.?\s?no|plot|door|room|shop|block|wing|floor|bldg|building|apt|"
    r"apartment|quarter|qtr|no\.?)\b|\d",
    re.IGNORECASE,
)
_RELATIVE_DIRECTION = re.compile(
    r"\b(near|opp(osite)?|behind|beside|next to|in front of|ke\s+(paas|pass|saamne|samne|"
    r"peeche|piche|bagal|andar)|wali\s+gali|ke\s+baju)\b",
    re.IGNORECASE,
)
_HINGLISH = re.compile(
    r"\b(ke\s+(paas|pass|saamne|samne|peeche|piche|bagal|andar)|wali|gali|mandir|masjid|"
    r"chowk|mohalla|ghar|ped|nagar\s+ke)\b",
    re.IGNORECASE,
)
_PLACEHOLDER = re.compile(
    r"^\s*(na|n/?a|none|nil|test|xyz|abc|asdf\w*|same( as (before|above))?|call me|"
    r"ghar|home|shop|address|-+|\.+)\s*$",
    re.IGNORECASE,
)
_KEYBOARD_MASH = re.compile(r"(.)\1{4,}|qwert|asdfg|zxcvb", re.IGNORECASE)


def _issue(code: str, message: str, penalty: int, suggestion: str) -> AddressIssue:
    return AddressIssue(code=code, message=message, penalty=penalty, suggestion=suggestion)


def assess_address(address: AddressIn) -> AddressQuality:
    line1 = address.line1.strip()
    line2 = (address.line2 or "").strip()
    body = f"{line1} {line2}".strip()
    issues: list[AddressIssue] = []

    if _PLACEHOLDER.match(line1) or _KEYBOARD_MASH.search(body):
        issues.append(
            _issue(
                "PLACEHOLDER",
                "Address line looks like a placeholder, not an address",
                45,
                "Enter your full address: house/flat number, building, street and area.",
            )
        )
    elif len(body) < 15:
        issues.append(
            _issue(
                "TOO_SHORT",
                "Address is very short",
                25,
                "Add your building name, street and area.",
            )
        )

    if not _HOUSE_NUMBER.search(body):
        issues.append(
            _issue(
                "NO_HOUSE_NUMBER",
                "No house, flat or plot number",
                20,
                "Add your house, flat or plot number.",
            )
        )

    if _RELATIVE_DIRECTION.search(line1) and not re.search(r"\d", line1):
        issues.append(
            _issue(
                "LANDMARK_ONLY",
                "Address line is only directions relative to a landmark",
                25,
                "Keep the landmark, but also give the house number and street.",
            )
        )

    if _HINGLISH.search(f"{body} {address.landmark or ''}"):
        issues.append(
            _issue(
                "HINGLISH_DIRECTIONS",
                "Directions in Hinglish; couriers outside the area may not follow them",
                5,
                "Add a well-known landmark or the street name.",
            )
        )

    if not line2 and "," not in line1:
        issues.append(
            _issue(
                "NO_LOCALITY",
                "No locality or area given",
                10,
                "Add your area or locality (e.g. sector, colony, nagar).",
            )
        )

    if pincode_matches_state(address.pincode, address.state) is False:
        issues.append(
            _issue(
                "PINCODE_STATE_MISMATCH",
                f"PIN code {address.pincode} does not belong to {address.state}",
                25,
                "Check the PIN code: it does not match your state.",
            )
        )

    score = max(0, 100 - sum(i.penalty for i in issues))
    return AddressQuality(score=score, issues=issues)

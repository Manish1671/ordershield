"""PIN code -> postal region checks.

The first digit of an Indian PIN code is the postal region and the first two digits the
sorting district circle (India Post). This lets us catch a PIN code that cannot belong to the
state the customer typed, without shipping a 19,000-row PIN directory.
"""

import re

# First two digits -> states/UTs served (India Post postal circles).
_PREFIX_STATES: dict[str, set[str]] = {
    "11": {"delhi"},
    "12": {"haryana"},
    "13": {"haryana", "punjab"},
    "14": {"punjab", "chandigarh"},
    "15": {"punjab"},
    "16": {"punjab", "chandigarh", "haryana"},
    "17": {"himachal pradesh"},
    "18": {"jammu and kashmir", "ladakh"},
    "19": {"jammu and kashmir", "ladakh"},
    "20": {"uttar pradesh"},
    "21": {"uttar pradesh"},
    "22": {"uttar pradesh"},
    "23": {"uttar pradesh"},
    "24": {"uttar pradesh", "uttarakhand"},
    "25": {"uttar pradesh"},
    "26": {"uttar pradesh", "uttarakhand"},
    "27": {"uttar pradesh"},
    "28": {"uttar pradesh"},
    "30": {"rajasthan"},
    "31": {"rajasthan"},
    "32": {"rajasthan"},
    "33": {"rajasthan"},
    "34": {"rajasthan"},
    "36": {"gujarat", "dadra and nagar haveli and daman and diu"},
    "37": {"gujarat"},
    "38": {"gujarat"},
    "39": {"gujarat", "dadra and nagar haveli and daman and diu"},
    "40": {"maharashtra", "goa"},
    "41": {"maharashtra"},
    "42": {"maharashtra"},
    "43": {"maharashtra"},
    "44": {"maharashtra"},
    "45": {"madhya pradesh"},
    "46": {"madhya pradesh"},
    "47": {"madhya pradesh"},
    "48": {"madhya pradesh"},
    "49": {"chhattisgarh"},
    "50": {"telangana"},
    "51": {"andhra pradesh", "telangana"},
    "52": {"andhra pradesh"},
    "53": {"andhra pradesh"},
    "56": {"karnataka"},
    "57": {"karnataka"},
    "58": {"karnataka"},
    "59": {"karnataka"},
    "60": {"tamil nadu", "puducherry"},
    "61": {"tamil nadu"},
    "62": {"tamil nadu"},
    "63": {"tamil nadu"},
    "64": {"tamil nadu"},
    "67": {"kerala", "lakshadweep"},
    "68": {"kerala", "lakshadweep"},
    "69": {"kerala"},
    "70": {"west bengal"},
    "71": {"west bengal"},
    "72": {"west bengal"},
    "73": {"west bengal", "sikkim"},
    "74": {"west bengal", "andaman and nicobar islands"},
    "75": {"odisha"},
    "76": {"odisha"},
    "77": {"odisha"},
    "78": {"assam", "arunachal pradesh", "meghalaya"},
    "79": {
        "arunachal pradesh",
        "assam",
        "manipur",
        "meghalaya",
        "mizoram",
        "nagaland",
        "tripura",
    },
    "80": {"bihar"},
    "81": {"bihar", "jharkhand"},
    "82": {"bihar", "jharkhand"},
    "83": {"jharkhand"},
    "84": {"bihar"},
    "85": {"bihar", "jharkhand"},
}

_ALIASES: dict[str, str] = {
    "dl": "delhi",
    "nct of delhi": "delhi",
    "new delhi": "delhi",
    "hr": "haryana",
    "pb": "punjab",
    "ch": "chandigarh",
    "hp": "himachal pradesh",
    "jk": "jammu and kashmir",
    "j&k": "jammu and kashmir",
    "up": "uttar pradesh",
    "uk": "uttarakhand",
    "uttaranchal": "uttarakhand",
    "rj": "rajasthan",
    "gj": "gujarat",
    "mh": "maharashtra",
    "ga": "goa",
    "mp": "madhya pradesh",
    "cg": "chhattisgarh",
    "ct": "chhattisgarh",
    "ts": "telangana",
    "tg": "telangana",
    "ap": "andhra pradesh",
    "ka": "karnataka",
    "tn": "tamil nadu",
    "py": "puducherry",
    "pondicherry": "puducherry",
    "kl": "kerala",
    "wb": "west bengal",
    "sk": "sikkim",
    "od": "odisha",
    "or": "odisha",
    "orissa": "odisha",
    "as": "assam",
    "br": "bihar",
    "jh": "jharkhand",
}


def normalize_state(state: str) -> str:
    s = re.sub(r"\s+", " ", state.strip().lower().replace("&", "and"))
    return _ALIASES.get(state.strip().lower(), _ALIASES.get(s, s))


def pincode_matches_state(pincode: str, state: str) -> bool | None:
    """True/False when the PIN prefix is known; None when we cannot tell (unknown prefix)."""
    states = _PREFIX_STATES.get(pincode[:2])
    if states is None:
        return None
    return normalize_state(state) in states

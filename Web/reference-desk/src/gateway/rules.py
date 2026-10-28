import re

ACTIVE_MARKUP = re.compile(
    r"<\s*script\b|\bon[a-z0-9_-]+\s*=|java\s*script\s*:|"
    r"<\s*iframe\b|\bsrcdoc\s*=|"
    r"\bhttp-equiv\s*=\s*['\"]?\s*refresh\b",
    re.I,
)

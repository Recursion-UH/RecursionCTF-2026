const DEFAULT_PREFERENCES = {
  theme: "dark",
};

function parsePreferences(value) {
  if (!value) {
    return { ...DEFAULT_PREFERENCES };
  }

  if (typeof value === "string") {
    try {
      return { ...DEFAULT_PREFERENCES, ...JSON.parse(value) };
    // oxlint-disable-next-line no-unused-vars
    } catch (e) {
      return { ...DEFAULT_PREFERENCES };
    }
  }

  return { ...DEFAULT_PREFERENCES, ...value };
}

module.exports = { DEFAULT_PREFERENCES, parsePreferences };

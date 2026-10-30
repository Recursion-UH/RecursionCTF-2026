import os
import sys

# Support provider selection via CLI flag: --openai or --gemini
if "--openai" in sys.argv:
    sys.argv.remove("--openai")
    import solver_openai
elif "--gemini" in sys.argv:
    sys.argv.remove("--gemini")
    import solver_gemini
else:
    # Check AI_PROVIDER from env or default to Gemini
    provider = os.getenv("AI_PROVIDER", "gemini").lower()
    if provider == "openai":
        import solver_openai
    else:
        import solver_gemini

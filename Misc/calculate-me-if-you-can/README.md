# Calculate Me If You Can

## Description

They say mathematics is the universal language of truth. But in this digital age, time is of the essence.
The server will present you with an equation hidden inside an image.
Can your reflexes solve it before the strict 10-second countdown reaches zero?

Human eyes might hesitate, human fingers might stumble, but an automated mind sees right through the noise.

by `Farrel`

## Difficulty

Medium

## Tags

`misc`

## Flag

`RECURSION{m4th_v1s10n_a1_sp33drunn3r_392019}`

## Deployment

Deploy using Docker Compose:

```bash
docker compose up -d --build
```

The challenge web interface will be available at:
`http://localhost:5000` (or the configured `PORT`).

To stop the service:

```bash
docker compose down
```

---

## Challenge Overview & Architecture

### 1. The Challenge Loop

- When visiting the website or querying `GET /api/question`, the server dynamically generates a random mathematical equation.
- The equation is rendered server-side as a high-contrast PNG image using `matplotlib` mathtext typography with subtle anti-OCR interference lines.
- The user is issued a temporary `session_id`.
- The user must submit the exact integer answer to `POST /api/submit` with `{"session_id": "...", "answer": <int>}` within **12.0 seconds**.
- If correct and within 12.0 seconds, the flag is revealed.

### 2. Procedural Question Generation (> 1,000 Combinations)

The challenge procedurally generates diverse calculus problems across **4 core categories**:

1. **Integral (Single Trigonometric Integrals)**: Single integral combining algebraic/polynomial structures with trigonometric functions ($\sin, \cos, \tan, \sec$). The positions of $\sin$ and $\cos$ are dynamically randomized (front, back, inside, outside parentheses).
    - e.g. `\int_{0}^{\frac{\pi}{2}} \sin(x) \left( 43 + 98 \cos(x) \right) \, dx`
    - e.g. `\int_{0}^{\frac{\pi}{4}} \left( 78 + 146 \tan(x) + 36 \tan^2(x) \right) \sec^2(x) \, dx`
    - e.g. `\int_{0}^{\pi} \left( 77 + 34 \cos(x) + 111 \cos^2(x) \right) \sin(x) \, dx`
2. **Turunan (Derivatives)**: Polynomial and trigonometric derivatives evaluated at a specific point $x = k$.
    - e.g. `\left. \frac{d}{dx} \left( 6x^3 - 4x^2 + 13x + 23\sin(5x) - 12\cos(4x) \right) \right|_{x = 0}`
    - e.g. `\left. \frac{d}{dx} \left( (45x + 30) \sin(x) \right) \right|_{x = \frac{\pi}{2}}`
3. **Limit (Limits)**: Trigonometric indeterminate limits and rational factoring limits.
    - e.g. `\lim_{x \to 0} \frac{16 (1 - \cos(4x))}{x^2}`
    - e.g. `\lim_{x \to 0} \frac{12 \sin(2x) + 6 \tan(3x)}{x}`
    - e.g. `\lim_{x \to 14} \frac{x^2 - 23x + 126}{x - 14}`
4. **Fungsi (Functions)**: Polynomial function evaluations and composite functions $(g \circ f)(k)$.
    - e.g. `f(x) = 3x^2 - 3x + 30, \quad \text{find } f(9)`
    - e.g. `f(x) = 2x + 3, \quad g(x) = 3x^2 - 4x + 10, \quad \text{find } (g \circ f)(1)`

All problems have guaranteed exact integer answers to eliminate floating-point ambiguity.

---

## Solution Guide

See [`solution/README.md`](file:///D:/coding/RecursionCTF-2026/Misc/calculate-me-if-you-can/solution/README.md) for full solver code and details.

Run the automated solver script:

```bash
cd solution
python solver.py http://localhost:5000
```
